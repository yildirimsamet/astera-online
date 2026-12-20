import { describe, expect, it } from 'vitest';
import {
  COC_LOOT_PER_KM,
  NEUTRAL_REST_MS,
  SHIPS,
  SHIP_TYPES,
  V2_NEUTRAL_OPENING,
  armyCapacity,
  buildingStorage,
  canLeave,
  housingOf,
  kmPenaltyPercent,
  neutralFleet,
  neutralKm,
  neutralLayout,
  neutralLoot,
  neutralProbeReport,
  neutralSeed,
  researchStep,
  templateBase,
  topLevelAt,
  v2NeutralDemand,
  validateLayout,
  type BaseBuilding,
  type ShipType,
} from '../src/base2d/index.js';
import type { NeutralTier } from '../src/types.js';

const TIERS: readonly NeutralTier[] = [1, 2, 3];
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
  it('maps tiers to Command Center levels (2/5/7) and exports 12 h rest', () => {
    expect(neutralKm(1)).toBe(2);
    expect(neutralKm(2)).toBe(5);
    expect(neutralKm(3)).toBe(7);
    expect(NEUTRAL_REST_MS).toBe(12 * 3_600_000);
  });

  it('scales neutral base demand dynamically by player count from 26 opening up to 130 cap', () => {
    expect(V2_NEUTRAL_OPENING.initial).toEqual({ 1: 15, 2: 8, 3: 3 });
    expect(V2_NEUTRAL_OPENING.cap).toEqual({ 1: 76, 2: 38, 3: 16 });
    expect(v2NeutralDemand(0)).toEqual({ 1: 15, 2: 8, 3: 3 });
    expect(v2NeutralDemand(1)).toEqual({ 1: 15, 2: 8, 3: 3 });
    expect(v2NeutralDemand(60)).toEqual({ 1: 15, 2: 8, 3: 3 });
    expect(v2NeutralDemand(100)).toEqual({ 1: 25, 2: 12, 3: 5 });
    expect(v2NeutralDemand(200)).toEqual({ 1: 50, 2: 24, 3: 10 });
    expect(v2NeutralDemand(320)).toEqual({ 1: 76, 2: 38, 3: 16 });
    expect(v2NeutralDemand(1000)).toEqual({ 1: 76, 2: 38, 3: 16 });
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

      // KM 2 locks SHIELD/BOMBER/HUNTER/GUARDIAN/LANCER; KM 5 unlocks HUNTER & GUARDIAN; KM 7 unlocks LANCER too.
      if (km === 2) {
        expect(counts.SHIELD ?? 0).toBe(0);
        expect(counts.BOMBER ?? 0).toBe(0);
        expect(counts.HUNTER ?? 0).toBe(0);
        expect(counts.GUARDIAN ?? 0).toBe(0);
        expect(counts.LANCER ?? 0).toBe(0);
        expect(counts.SWARM ?? 0).toBeGreaterThan(0);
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
        expect(counts.LANCER ?? 0).toBeGreaterThan(0);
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

    // When SHIELD is locked (KM 2), its 40% share falls back to SWARM.
    const km2 = neutralFleet(2, 17).flatMap((g) => g.ships);
    expect(km2.some((s) => s.ship === 'SHIELD')).toBe(false);
    expect(km2.some((s) => s.ship === 'BOMBER')).toBe(false);
    expect(km2.some((s) => s.ship === 'SWARM')).toBe(true);
    expect(km2.some((s) => s.ship === 'SNIPER')).toBe(true);
  });

  it('spreads 50% of storageCap and deuteriumCap over Command Center and storages, with KM penalty', () => {
    for (const tier of TIERS) {
      const km = neutralKm(tier);
      const layout = neutralLayout(tier, PLANET_IDS[0]!);
      const rule = COC_LOOT_PER_KM[km]!;
      const full = neutralLoot(layout, km, km);
      const wantAlloy = Math.floor(rule.storageCap * 0.5);
      const wantDeut = Math.floor(rule.deuteriumCap * 0.5);

      const buildings = layout.filter((i): i is Extract<(typeof layout)[number], { kind: 'BUILDING' }> => i.kind === 'BUILDING');
      const alloyHolders = buildings.filter((b) => buildingStorage(b.type, b.level, 'ALLOY') > 0);
      const deutHolders = buildings.filter((b) => buildingStorage(b.type, b.level, 'DEUTERIUM') > 0);

      expect(full.total.ALLOY).toBeGreaterThanOrEqual(wantAlloy - alloyHolders.length);
      expect(full.total.ALLOY).toBeLessThanOrEqual(wantAlloy);
      expect(full.total.CRYSTAL).toBeGreaterThanOrEqual(wantAlloy - alloyHolders.length);
      expect(full.total.CRYSTAL).toBeLessThanOrEqual(wantAlloy);
      expect(full.total.DEUTERIUM).toBeGreaterThanOrEqual(wantDeut - deutHolders.length);
      expect(full.total.DEUTERIUM).toBeLessThanOrEqual(wantDeut);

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
      expect(high.total.ALLOY).toBeGreaterThanOrEqual(Math.floor((wantAlloy * penalty) / 100) - alloyHolders.length * 2);
      expect(high.total.ALLOY).toBeLessThanOrEqual(Math.floor((wantAlloy * penalty) / 100));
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
