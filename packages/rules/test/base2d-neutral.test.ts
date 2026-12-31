import { describe, expect, it } from 'vitest';
import {
  KM1_GUARDS, km1Guard,
  NEUTRAL_REST_MS,
  SHIPS,
  SHIP_TYPES,
  V2_NEUTRAL_OPENING,
  armyCapacity,
  asBaseNeutralTier,
  canLeave,
  housingOf,
  kmPenaltyPercent,
  neutralFleet,
  neutralKm,
  neutralLayout,
  neutralLoot,
  neutralNumber,
  neutralOpenTo,
  neutralProbeReport,
  neutralRestMs,
  neutralSeed,
  quickRaidsLeft,
  raidMinutes,
  researchStep,
  templateBase,
  topLevelAt,
  v2NeutralDemand,
  validateLayout,
  type BaseBuilding,
  type BaseNeutralTier,
  type ShipType,
} from '../src/base2d/index.js';
import { MULTI_WORLD } from '../src/constants.js';
import { generateGalaxy } from '../src/galaxy.js';
import { FORMATIONS, battleResult, formationPlaces, runBattle } from '../src/siege2d/index.js';
import { neutralOpeningOrder, reservedShellOrder, selectNeutralSlots } from '../src/strategic.js';

const HOUR = 3_600_000;
const TIERS: readonly BaseNeutralTier[] = [0, 1, 2, 3];
const PLANET_IDS = Array.from({ length: 20 }, (_, i) => `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`);

function labMaxLevel(ship: ShipType, km: number): number {
  const lab = topLevelAt('RESEARCH_LAB', km);
  let level = 1;
  for (let step = researchStep(ship, level); step && step.lab <= lab; step = researchStep(ship, level)) {
    level = step.toLevel;
  }
  return level;
}

describe('neutral ready bases (PvE)', () => {
  it('maps tiers to Command Center levels (1/2/5/7); the smallest rests 2 h, the others 12 h (owner 2026-12-26)', () => {
    expect(neutralKm(0)).toBe(1);
    expect(neutralKm(1)).toBe(2);
    expect(neutralKm(2)).toBe(5);
    expect(neutralKm(3)).toBe(7);
    expect(NEUTRAL_REST_MS).toBe(12 * 3_600_000);
    expect(TIERS.map(neutralRestMs)).toEqual([2 * HOUR, 12 * HOUR, 12 * HOUR, 12 * HOUR]);
  });

  it('reads the stored tier as it is: a KM 1 base is never taken for a KM 2 one', () => {
    expect([0, 1, 2, 3].map(asBaseNeutralTier)).toEqual([0, 1, 2, 3]);
    // A world without a stored tier is a KM 2 base, as before.
    expect([null, undefined, 7].map(asBaseNeutralTier)).toEqual([1, 1, 1]);
  });

  it('opens a KM 1 base to KM 1 and KM 2 only, every other one to everyone (owner 2026-12-26)', () => {
    expect([1, 2, 3, 4, 10].map((km) => neutralOpenTo(1, km))).toEqual([true, true, false, false, false]);
    for (const target of [2, 5, 7]) for (const km of [1, 2, 3, 10]) expect(neutralOpenTo(target, km)).toBe(true);
  });

  it('scales neutral base demand dynamically by player count from 41 opening up to 170 cap', () => {
    expect(V2_NEUTRAL_OPENING.initial).toEqual({ 0: 15, 1: 15, 2: 8, 3: 3 });
    expect(V2_NEUTRAL_OPENING.cap).toEqual({ 0: 40, 1: 76, 2: 38, 3: 16 });
    expect(v2NeutralDemand(0)).toEqual({ 0: 15, 1: 15, 2: 8, 3: 3 });
    expect(v2NeutralDemand(1)).toEqual({ 0: 15, 1: 15, 2: 8, 3: 3 });
    expect(v2NeutralDemand(60)).toEqual({ 0: 15, 1: 15, 2: 8, 3: 3 });
    expect(v2NeutralDemand(100)).toEqual({ 0: 15, 1: 25, 2: 12, 3: 5 });
    expect(v2NeutralDemand(200)).toEqual({ 0: 30, 1: 50, 2: 24, 3: 10 });
    expect(v2NeutralDemand(300)).toEqual({ 0: 40, 1: 75, 2: 36, 3: 15 });
    expect(v2NeutralDemand(320)).toEqual({ 0: 40, 1: 76, 2: 38, 3: 16 });
    expect(v2NeutralDemand(1000)).toEqual({ 0: 40, 1: 76, 2: 38, 3: 16 });
  });

  it('produces at least one gun, one hangar and positive loot on KM 2 tier-1 templates', () => {
    for (const id of PLANET_IDS.slice(0, 5)) {
      const report = neutralProbeReport(neutralKm(1), neutralSeed(id), 2);
      expect(report.km).toBe(2);
      expect(report.guns.length).toBeGreaterThan(0);
      expect(report.loot.ALLOY).toBeGreaterThan(0);
      expect(report.loot.CRYSTAL).toBeGreaterThan(0);
    }
  });

  it('derives a deterministic seed and identical template layout for the same planet id', () => {
    const id = PLANET_IDS[0]!;
    const seed = neutralSeed(id);
    expect(Number.isInteger(seed)).toBe(true);
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(neutralSeed(id)).toBe(seed);
    expect(neutralSeed(PLANET_IDS[1]!)).not.toBe(seed);
    expect(neutralLayout(2, id)).toEqual(templateBase(5, seed));
  });

  it('produces lawful layouts where every FLEET_HANGAR can leave across all tiers and 20 seeds', () => {
    for (const tier of TIERS) {
      const km = neutralKm(tier);
      for (const id of PLANET_IDS) {
        const layout = neutralLayout(tier, id);
        expect(validateLayout(layout, km), `tier ${String(tier)} ${id}`).toEqual({ ok: true });
        const hangars = layout.filter((i) => i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR');
        expect(hangars.length).toBeGreaterThan(0);
        for (const h of hangars) {
          expect(canLeave(layout, h.id), `tier ${String(tier)} ${id} ${h.id}`).toBe(true);
        }
      }
    }
  });

  it('builds neutralFleet filling ~35% of hangar capacity with unlocked ships, lab-max levels, and hangar split', () => {
    for (const tier of TIERS) {
      const km = neutralKm(tier);
      const seed = neutralSeed(PLANET_IDS[tier]!);
      const layout = templateBase(km, seed);
      const hangars: BaseBuilding[] = layout
        .filter((i): i is Extract<(typeof layout)[number], { kind: 'BUILDING' }> => i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR')
        .map((b) => ({ id: b.id, type: b.type, level: b.level }));
      const cap = armyCapacity(hangars);
      // A KM 1 base is a new commander's first raid: one ship keeps it (2026-12-29), and which one is its own (owner 2026-12-31).
      if (km === 1) {
        expect(neutralFleet(km, seed)).toEqual([{ buildingId: hangars[0]!.id, ships: [{ ship: km1Guard(seed), level: 1, hpLost: 0 }] }]);
        continue;
      }
      const target = Math.floor(cap * 0.35);

      const garrisons = neutralFleet(km, seed);
      const ships = garrisons.flatMap((g) => g.ships);
      const counts: Partial<Record<ShipType, number>> = {};
      for (const s of ships) {
        expect(SHIPS[s.ship].unlockKm, `${s.ship} at km ${String(km)}`).toBeLessThanOrEqual(km);
        expect(s.level, `${s.ship} level at km ${String(km)}`).toBe(labMaxLevel(s.ship, km));
        expect(s.hpLost).toBe(0);
        counts[s.ship] = (counts[s.ship] ?? 0) + 1;
      }

      const used = housingOf(counts);
      expect(used).toBeGreaterThan(0);
      expect(used).toBeLessThanOrEqual(target);
      expect(target - used).toBeLessThan(SHIPS.SWARM.housing);

      // KM 2 locks BOMBER/HUNTER/GUARDIAN/LANCER; KM 5 unlocks HUNTER & GUARDIAN; KM 7 unlocks LANCER too. A Shield fits
      // KM 2's small garrison since ships take one room less (owner 2026-12-22), and leaves no room for a Swarm.
      if (km === 2) {
        expect(counts.SHIELD ?? 0).toBe(1);
        expect(counts.BOMBER ?? 0).toBe(0);
        expect(counts.HUNTER ?? 0).toBe(0);
        expect(counts.GUARDIAN ?? 0).toBe(0);
        expect(counts.LANCER ?? 0).toBe(0);
        expect(counts.SNIPER ?? 0).toBeGreaterThan(0);
      } else if (km === 5) {
        expect(counts.SHIELD ?? 0).toBeGreaterThan(0);
        expect(counts.BOMBER ?? 0).toBeGreaterThan(0);
        expect(counts.SNIPER ?? 0).toBeGreaterThan(0);
        expect(counts.HUNTER ?? 0).toBeGreaterThan(0);
        expect(counts.GUARDIAN ?? 0).toBeGreaterThan(0);
        expect(counts.LANCER ?? 0).toBe(0);
      } else {
        expect(counts.SHIELD ?? 0).toBeGreaterThan(0);
        expect(counts.BOMBER ?? 0).toBeGreaterThan(0);
        expect(counts.SNIPER ?? 0).toBeGreaterThan(0);
        expect(counts.HUNTER ?? 0).toBeGreaterThan(0);
        expect(counts.GUARDIAN ?? 0).toBeGreaterThan(0);
        expect(seed % 2 === 1 ? counts.HOOK ?? 0 : counts.LANCER ?? 0).toBeGreaterThan(0);
      }

      // Split across hangars like defenders(): every garrison id is a template hangar and balanced round-robin.
      const hangarIds = new Set(hangars.map((h) => h.id));
      for (const g of garrisons) expect(hangarIds.has(g.buildingId)).toBe(true);
      const sorted = [...ships].sort((a, b) => SHIPS[b.ship].housing - SHIPS[a.ship].housing || SHIP_TYPES.indexOf(a.ship) - SHIP_TYPES.indexOf(b.ship));
      const expected = hangars
        .map((h, i) => ({ buildingId: h.id, ships: sorted.filter((_, k) => k % hangars.length === i) }))
        .filter((h) => h.ships.length > 0);
      expect(garrisons).toEqual(expected);
    }

    // from KM 7 half the bases hold Hooks where the others hold Lancers: two fleets that ask for two answers
    const guns = (km: number, seed: number): string => neutralFleet(km, seed).flatMap((g) => g.ships).filter((s) => s.ship === 'HOOK' || s.ship === 'LANCER').map((s) => s.ship).join();
    expect(guns(7, 12)).toMatch(/^LANCER(,LANCER)*$/);
    expect(guns(7, 13)).toMatch(/^HOOK(,HOOK)*$/);
    expect(guns(6, 13)).toMatch(/^LANCER(,LANCER)*$/);
  });

  it('stocks each tier more than the one below it, spread over the Command Center and storages, with KM penalty (owner 2026-12-22)', () => {
    const POOLS = { 0: { ALLOY: 2_500, DEUTERIUM: 40 }, 1: { ALLOY: 40_000, DEUTERIUM: 200 }, 2: { ALLOY: 100_000, DEUTERIUM: 300 }, 3: { ALLOY: 180_000, DEUTERIUM: 500 } } as const;
    for (const tier of TIERS) {
      const km = neutralKm(tier);
      const layout = neutralLayout(tier, PLANET_IDS[0]!);
      const full = neutralLoot(layout, km, km);
      const wantAlloy = POOLS[tier].ALLOY;
      const wantDeut = POOLS[tier].DEUTERIUM;

      const buildings = layout.filter((i): i is Extract<(typeof layout)[number], { kind: 'BUILDING' }> => i.kind === 'BUILDING');
      expect(full.total).toEqual({ ALLOY: wantAlloy, CRYSTAL: wantAlloy, DEUTERIUM: wantDeut });

      // Only Command Center and storage buildings hold loot; collectors hold none.
      for (const id of Object.keys(full.perBuilding)) {
        const b = buildings.find((x) => x.id === id);
        expect(b).toBeDefined();
        expect(
          b!.type === 'COMMAND_CENTER' || b!.type.endsWith('_STORAGE'),
          `unexpected loot holder ${b!.type}`,
        ).toBe(true);
      }

      // Attacker above neutral KM suffers the standard KM penalty.
      const high = neutralLoot(layout, km, km + 2);
      const penalty = kmPenaltyPercent(km + 2, km);
      expect(penalty).toBe(50);
      expect(high.total.ALLOY).toBe(Math.floor((wantAlloy * penalty) / 100));
    }
  });

  it('builds an unblurred ProbeReport matching the neutral template, loot, and fleet', () => {
    const seed = neutralSeed(PLANET_IDS[2]!);
    const km = neutralKm(3);
    const layout = templateBase(km, seed);
    const report = neutralProbeReport(km, seed, km);
    expect(report.km).toBe(km);
    expect(report.blurred).toBeUndefined();
    expect(report.loot).toEqual(neutralLoot(layout, km, km).total);
    expect(report.guns.some((g) => g.type === 'ARC_PYLON')).toBe(false);
    expect(report.guns.some((g) => g.type === 'BASTION')).toBe(true);
    expect(report.traps).toBeUndefined();
    expect(report.gates).toBeUndefined();

    const fleetTotal = Object.values(report.fleet).reduce((n, c) => n + c, 0);
    const expectedTotal = neutralFleet(km, seed).reduce((n, g) => n + g.ships.length, 0);
    expect(fleetTotal).toBe(expectedTotal);
  });
});

/** THE FIRST THREE RAIDS FLY FAST (owner 2026-12-26): one minute out, one minute home, over an abandoned base. */
describe('quick raids', () => {
  const quick = { neutral: true, pace: 1, left: 3 };
  it('gives a commander three, counted down by fights that were fought', () => {
    expect([0, 1, 2, 3, 40].map((fought) => quickRaidsLeft(fought, 1))).toEqual([3, 2, 1, 0, 0]);
  });
  it('flies one minute at full speed to an abandoned base while one is left, and the usual time otherwise', () => {
    expect(raidMinutes(6.4, quick)).toBe(1);
    expect(raidMinutes(6.4, { ...quick, left: 1 })).toBe(1);
    expect(raidMinutes(6.4, { ...quick, left: 0 })).toBe(6.4);
    expect(raidMinutes(6.4, { ...quick, neutral: false })).toBe(6.4);
    for (const pace of [0.5, 1.25, 1.5]) expect(raidMinutes(6.4, { ...quick, pace })).toBe(6.4);
  });
  /** Owner 2026-12-31: "onboarding harici filolar 1dk da gitmemeli". */
  it('ends with the first steps: from KM 3 on none is left, however few were fought', () => {
    expect(quickRaidsLeft(0, 2)).toBe(3);
    for (const km of [3, 4, 7]) expect(quickRaidsLeft(0, km)).toBe(0);
  });
  it('never makes a shorter flight longer', () => {
    expect(raidMinutes(0.7, quick)).toBe(0.7);
  });
});

/**
 * The first raid of a new commander, fought with the fleet the tutorial leaves (docs/v2-buyume/faz-06-savunma.md, 2026-12-29):
 * one ship keeps a KM 1 base, as two of them behind the v5.1 guns sent some of these fleets home without a star.
 */
describe('the first raid', () => {
  const ships = (ship: ShipType, n: number) => Array.from({ length: n }, () => ({ ship, level: 1, hpLost: 0 }));
  const FLEET = [...ships('SWARM', 3), ...ships('BULWARK', 1), ...ships('SNIPER', 1)];
  const LINE_UPS = {
    standard: formationPlaces(FLEET, 'STANDARD', 'ATTACK'),
    // Set down by hand: the Swarms and the Bulwark ahead, the Sniper far behind.
    'by hand': [{ x: 20.4, y: 43.9 }, { x: 24, y: 45.5 }, { x: 27.6, y: 43.9 }, { x: 24, y: 41.5 }, { x: 24, y: 53.5 }],
  };

  /** Owner 2026-12-31: all three first raids met a Swarm. */
  it('meets one ship at a KM 1 base, a Swarm, a Shield or a Sniper, each at some of them and the same one every time', () => {
    expect(KM1_GUARDS).toEqual(['SWARM', 'SHIELD', 'SNIPER']);
    const met = PLANET_IDS.map((id) => neutralFleet(1, neutralSeed(id)).flatMap((h) => h.ships));
    for (const [i, ships] of met.entries()) expect(ships).toEqual([{ ship: km1Guard(neutralSeed(PLANET_IDS[i]!)), level: 1, hpLost: 0 }]);
    expect(new Set(met.map(([s]) => s!.ship))).toEqual(new Set(KM1_GUARDS));
  });

  for (const [name, places] of Object.entries(LINE_UPS)) {
    it(`always takes a star of a KM 1 base with the tutorial's fleet, and 2.5 on average: ${name}`, { timeout: 60_000 }, () => {
      const stars = Array.from({ length: 32 }, (_, i) => {
        const seed = neutralSeed(`base-${String(i)}`), layout = templateBase(1, seed);
        return battleResult(runBattle({ layout, seed: seed ^ 77, fleet: FLEET, held: neutralFleet(1, seed, layout), formation: FORMATIONS[i % 4]! }, [{ tick: 0, side: 'S', places }], null)).stars;
      });
      expect(Math.min(...stars)).toBeGreaterThanOrEqual(1);
      expect(stars.reduce((n, x) => n + x, 0) / stars.length).toBeGreaterThanOrEqual(2.5);
    });
  }
});

describe('where the KM 1 bases stand', () => {
  const first = MULTI_WORLD.capitalSlots;
  const last = first + MULTI_WORLD.botSlots;
  const slots = generateGalaxy(104_730, MULTI_WORLD.neutralSlotPool).slots;
  const order = reservedShellOrder(104_730, slots);
  it('takes the reserved shell just inside the commanders, every address once, the same way each time', () => {
    expect(order).toHaveLength(MULTI_WORLD.botSlots);
    expect(new Set(order.map((o) => o.slot.index)).size).toBe(MULTI_WORLD.botSlots);
    expect(order.every((o) => o.slot.index >= first && o.slot.index < last)).toBe(true);
    expect(reservedShellOrder(104_730, slots)).toEqual(order);
  });
  it('spreads the first ones out: no two of the opening fifteen are close neighbours', () => {
    const near = (n: readonly { slot: { x: number; y: number; z: number } }[]) => Math.min(...n.flatMap((a, i) => n.slice(i + 1).map((b) =>
      Math.hypot(a.slot.x - b.slot.x, a.slot.y - b.slot.y, a.slot.z - b.slot.z))));
    const byIndex = [...order].sort((a, b) => a.slot.index - b.slot.index);
    expect(near(order.slice(0, 15))).toBeGreaterThan(2 * near(byIndex.slice(0, 15)));
  });
  it('numbers every abandoned base once: KM 1 names begin at T1-101, past the 76 of its neighbour tier', () => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
    const names = neutralOpeningOrder(104_730, selectNeutralSlots(104_730, slots)).map(({ tier }) => {
      counts[tier]! += 1;
      return `Neutral T${String(tier)}-${String(counts[tier]).padStart(2, '0')}`;
    });
    const small = order.map((_, i) => `Neutral T1-${String(101 + i)}`);
    expect(small.slice(0, 2).map(neutralNumber)).toEqual([301, 304]);
    const numbers = [...names, ...small].map(neutralNumber);
    expect(numbers).not.toContain(null);
    expect(new Set(numbers).size).toBe(names.length + small.length);
  });
});
