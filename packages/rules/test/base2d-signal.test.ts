import { describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION, GALAXY, baseProspectorHold, distance, prospectorSpeed, travelExact } from '../src/index.js';
import {
  REBUILD_SHARE, SHIPS, SHIP_TYPES, SIGNAL, SIGNAL_KINDS, armyCapacity, cargoHold, levelsOf, researchLevel, roomForWreck, signalFind, signalKind, signalMinutes,
  signalPlace, signalShown, starterBase, trainLockedAt, wreckScrap, type BaseDoc, type BaseItemType, type SignalFind, type SignalKind,
} from '../src/base2d/index.js';

/**
 * A SIGNAL THE RADAR MAKES OUT (owner 2026-12-26, docs/v2-buyume/faz-09-sinyal.md): first unknown, then its kind, then how
 * much. What is in it comes from its seed alone and is sized by the base that sends the Prospector.
 */
const NOW = Date.UTC(2026, 11, 27, 12);
const SEEDS = Array.from({ length: 6_000 }, (_, i) => `seed-${String(i)}`);
const topAt = (type: BaseItemType, km: number): number => levelsOf(type).filter((l) => l.km <= km).length;
type Sites = Partial<Record<BaseItemType, number>>;
const base = (km: number, sites: Sites = {}): BaseDoc => {
  const doc = starterBase(NOW);
  return { ...doc, econ: { ...doc.econ, buildings: [
    ...doc.econ.buildings.filter((b) => !(b.type in sites)).map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)),
    ...Object.entries(sites).map(([type, level]) => ({ id: type, type: type as BaseItemType, level }))] } };
};
/** What the Command Center allows at its top level. */
const full = (km: number): BaseDoc => base(km, Object.fromEntries((['MINING_DOCK', 'LAUNCH_PAD', 'SHIPYARD', 'FLEET_HANGAR'] as const).map((type) => [type, topAt(type, km)])));
const ofKind = <K extends SignalKind>(kind: K, doc: BaseDoc): Extract<SignalFind, { kind: K }>[] =>
  SEEDS.filter((seed) => signalKind(seed) === kind).map((seed) => signalFind(seed, doc) as Extract<SignalFind, { kind: K }>);

describe('what is in a signal', () => {
  it('never rolls an EMPTY signal (2.4b): every signal holds a real find in its share', () => {
    expect(Object.values(SIGNAL.shares).reduce<number>((a, b) => a + b, 0)).toBe(100);
    expect(SIGNAL.shares.EMPTY).toBe(0);
    expect(SEEDS.filter((seed) => signalKind(seed) === 'EMPTY')).toHaveLength(0);
    for (const kind of SIGNAL_KINDS) {
      const share = (SEEDS.filter((seed) => signalKind(seed) === kind).length * 100) / SEEDS.length;
      expect(Math.abs(share - SIGNAL.shares[kind]), kind).toBeLessThan(2);
    }
  });
  it('is the same for the same seed and base, and its kind for any base', () => {
    for (const seed of SEEDS.slice(0, 200)) {
      expect(signalFind(seed, full(5))).toEqual(signalFind(seed, full(5)));
      expect(signalFind(seed, full(2)).kind).toBe(signalKind(seed));
    }
  });
  it.each([2, 5, 7])('cargo at Command Center %i: alloy and crystal, 80–160 %% of one hold', (km) => {
    const hold = baseProspectorHold(topAt('MINING_DOCK', km));
    const loads = ofKind('CARGO', full(km));
    for (const { alloy, crystal } of loads) {
      expect(Number.isInteger(alloy) && Number.isInteger(crystal)).toBe(true);
      expect(Math.min(alloy, crystal)).toBeGreaterThan(0);
      expect(alloy + crystal).toBeGreaterThanOrEqual(Math.floor(hold * 0.8));
      expect(alloy + crystal).toBeLessThanOrEqual(hold * 1.6);
    }
    expect(Math.min(...loads.map((l) => l.alloy + l.crystal))).toBeLessThan(hold * 0.85);
    expect(Math.max(...loads.map((l) => l.alloy + l.crystal))).toBeGreaterThan(hold * 1.55);
  });
  it.each([2, 5, 7])('a fuel tank at Command Center %i: 40–100 %% of the deuterium the rocket holds', (km) => {
    const tank = cargoHold(topAt('LAUNCH_PAD', km)).DEUTERIUM;
    for (const { deuterium } of ofKind('FUEL', full(km))) {
      expect(Number.isInteger(deuterium)).toBe(true);
      expect(deuterium).toBeGreaterThanOrEqual(Math.floor(tank * 0.4));
      expect(deuterium).toBeLessThanOrEqual(tank);
    }
  });
  it('a derelict is a ship this base can train, hurt too badly to mend by itself and not past flying', () => {
    for (const km of [2, 5, 7]) {
      const doc = full(km);
      const wrecks = ofKind('WRECK', doc);
      for (const { ship, damageBp } of wrecks) {
        expect(trainLockedAt(doc, ship), ship).toBeNull();
        expect(damageBp).toBeGreaterThanOrEqual(3_000);
        expect(damageBp).toBeLessThanOrEqual(6_000);
      }
      expect(new Set(wrecks.map((w) => w.ship)).size).toBe(SHIP_TYPES.filter((ship) => trainLockedAt(doc, ship) === null).length);
    }
  });
  it('a base with no Shipyard, dock or pad yet is given what the first level of each makes', () => {
    const bare = base(2);
    const first = base(2, { MINING_DOCK: 1, LAUNCH_PAD: 1, SHIPYARD: 1 });
    for (const seed of SEEDS.slice(0, 400)) expect(signalFind(seed, bare)).toEqual(signalFind(seed, first));
  });
});

describe('what a signal is worth beside a mining flight', () => {
  /** Ore a unit of deuterium stands for: a Lancer costs 3,000 and 90 of it, a Guardian of the same size 4,800 and 6. */
  const ORE_PER_DEUTERIUM = 21;
  const worth = (doc: BaseDoc, find: SignalFind): number => {
    if (find.kind === 'CARGO') return find.alloy + find.crystal;
    if (find.kind === 'FUEL') return find.deuterium * ORE_PER_DEUTERIUM;
    if (find.kind === 'EMPTY') return 0;
    const spec = SHIPS[find.ship];
    const { ALLOY, CRYSTAL, DEUTERIUM } = spec.trainCost[researchLevel(doc, find.ship) - 1]!;
    const price = ALLOY + CRYSTAL + DEUTERIUM * ORE_PER_DEUTERIUM;
    return price * (1 - (find.damageBp / 10_000) * REBUILD_SHARE);
  };
  it.each([2, 3, 4, 5, 6, 7])('averages 70–110 %% of one hold at Command Center %i', (km) => {
    const doc = full(km);
    const mean = SEEDS.reduce((sum, seed) => sum + worth(doc, signalFind(seed, doc)), 0) / SEEDS.length;
    const percent = (mean * 100) / baseProspectorHold(topAt('MINING_DOCK', km));
    expect(percent).toBeGreaterThanOrEqual(70);
    expect(percent).toBeLessThanOrEqual(110);
  });
});

describe('what the radar shows of it', () => {
  const cargo: SignalFind = { kind: 'CARGO', alloy: 300, crystal: 400 };
  const wreck: SignalFind = { kind: 'WRECK', ship: 'SNIPER', damageBp: 4_000 };
  it.each([
    [0, {}, {}], [1, {}, {}],
    [2, { kind: 'CARGO' }, { kind: 'WRECK' }], [3, { kind: 'CARGO' }, { kind: 'WRECK' }],
    [4, { kind: 'CARGO', amount: { alloy: 300, crystal: 400 } }, { kind: 'WRECK', amount: { ship: 'SNIPER' } }],
    [8, { kind: 'CARGO', amount: { alloy: 300, crystal: 400 } }, { kind: 'WRECK', amount: { ship: 'SNIPER' } }],
  ] as const)('at level %i', (radar, ofCargo, ofWreck) => {
    expect(signalShown(cargo, radar)).toStrictEqual(ofCargo);
    expect(signalShown(wreck, radar)).toStrictEqual(ofWreck);
  });
  it('a fuel tank shows its deuterium at level 4, an empty echo nothing more than its kind', () => {
    expect(signalShown({ kind: 'FUEL', deuterium: 28 }, 4)).toStrictEqual({ kind: 'FUEL', amount: { deuterium: 28 } });
    expect(signalShown({ kind: 'EMPTY' }, 4)).toStrictEqual({ kind: 'EMPTY' });
  });
});

describe('where it appears', () => {
  const home = { x: 0, y: 3_900, z: 0 };
  it('matches the Prospector asteroid mining flight speed (2.4c), including Derrick speed boost', () => {
    const baseSpeed = prospectorSpeed([], BASE_RULESET_VERSION);
    expect(signalMinutes(SIGNAL.distance[0])).toBeCloseTo(travelExact(SIGNAL.distance[0], baseSpeed), 5);
    expect(signalMinutes(SIGNAL.distance[1])).toBeCloseTo(travelExact(SIGNAL.distance[1], baseSpeed), 5);
    const boosted = prospectorSpeed(['DERRICK'], BASE_RULESET_VERSION);
    expect(signalMinutes(SIGNAL.distance[1], boosted)).toBeCloseTo(travelExact(SIGNAL.distance[1], boosted), 5);
    expect(signalMinutes(SIGNAL.distance[1], boosted)).toBeLessThan(signalMinutes(SIGNAL.distance[1]));
    expect(SIGNAL.distance[0]).toBeGreaterThanOrEqual(400);
  });
  it('stands inside the galaxy, clear of every world, and in the same place for the same seed', () => {
    const worlds = [home, { x: 1_000, y: 3_600, z: 0 }, { x: -900, y: 3_300, z: 700 }];
    for (const seed of SEEDS.slice(0, 500)) {
      const at = signalPlace(seed, home, worlds);
      if (!at) throw new Error(`no place for ${seed}`);
      expect(at).toEqual(signalPlace(seed, home, worlds));
      const away = distance(home, at);
      expect(away).toBeGreaterThanOrEqual(SIGNAL.distance[0] - 1e-6);
      expect(away).toBeLessThanOrEqual(SIGNAL.distance[1] + 1e-6);
      expect(Math.hypot(at.x, at.y, at.z)).toBeLessThanOrEqual(GALAXY.radius);
      for (const world of worlds) expect(distance(world, at)).toBeGreaterThanOrEqual(SIGNAL.minFromWorld);
    }
  });
  it('finds none where worlds leave no room', () => {
    const crowd = Array.from({ length: 21 ** 3 }, (_, i) => ({ x: (i % 21) * 300 - 3_000, y: (Math.floor(i / 21) % 21) * 300 + 900, z: Math.floor(i / 441) * 300 - 3_000 }));
    expect(signalPlace('seed', home, crowd)).toBeNull();
  });
});

describe('a derelict and the hangar', () => {
  it('has room while the hangars do, counting ships in the air and on the line', () => {
    const doc = base(2, { FLEET_HANGAR: 1 });
    const room = armyCapacity(doc.econ.buildings);
    const swarm = { ship: 'SWARM' as const, level: 1, hpLost: 0 };
    const fits = Math.floor(room / SHIPS.SWARM.housing);
    expect(roomForWreck({ ...doc, army: Array.from({ length: fits - 1 }, () => swarm) }, 'SWARM')).toBe(true);
    expect(roomForWreck({ ...doc, army: Array.from({ length: fits }, () => swarm) }, 'SWARM')).toBe(false);
    expect(roomForWreck({ ...doc, army: Array.from({ length: fits - 1 }, () => swarm), away: { SWARM: 1 } }, 'SWARM')).toBe(false);
  });
  it('is scrapped for 30 % of its price at the level this base trains it, in what it is paid with', () => {
    const doc = base(7, { SHIPYARD: topAt('SHIPYARD', 7) });
    for (const [at, ship, level] of [[{ ...doc, research: { SNIPER: 2 } }, 'SNIPER', 2], [doc, 'LANCER', 1], [doc, 'HOOK', 1], [doc, 'MIRROR', 1], [doc, 'COLOSSUS', 1]] as const) {
      const price = SHIPS[ship].trainCost[level - 1]!;
      expect(wreckScrap(at, ship)).toEqual({ alloy: Math.floor(price.ALLOY * 0.3), crystal: Math.floor(price.CRYSTAL * 0.3), deuterium: Math.floor(price.DEUTERIUM * 0.3) });
    }
  });
});
