import { BASE_RULESET_VERSION, baseProspectorHold } from '../baseRuleset.js';
import { GALAXY } from '../constants.js';
import { prospectorSpeed } from '../galaxy.js';
import { seededFrom } from '../rng.js';
import { distance, travelExact } from '../travel.js';
import type { Resources, Rng, Vec3 } from '../types.js';
import { armyRoom, researchLevel } from './army.js';
import { cargoHold } from './asteraBuildings.js';
import type { BaseDoc } from './doc.js';
import type { BaseItemType } from './grid.js';
import { SHIPS, SHIP_TYPES, type ShipType } from './ships.js';

/**
 * A SIGNAL NEAR THE BASE (owner 2026-12-26): the Radar Station finds one now and then, and the one Prospector goes there
 * or to an asteroid. What is in it is settled by its seed when it appears; the radar's level only decides how much of
 * that the commander is told ("önce 'bilinmeyen', sonra türü, sonra miktarı").
 */
export const SIGNAL_KINDS = ['CARGO', 'FUEL', 'WRECK', 'EMPTY'] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

export const SIGNAL = {
  /** Minutes from a Radar Station's first level to its first signal, and from one signal to the next. */
  firstGapMinutes: [2, 10],
  gapMinutes: [120, 240],
  /** Radar Stations that stood before signals did hear their first one spread over this long. */
  backfillGapMinutes: [0, 120],
  lifetimeMinutes: 120,
  /**
   * Prospector flies to a signal at the exact same speed as to an asteroid (owner 2027-01-02):
   * base v2 Prospector speed (`prospectorSpeed([], BASE_RULESET_VERSION)`), lifted further by an orbital Derrick.
   */
  speed: prospectorSpeed([], BASE_RULESET_VERSION),
  /** Inside a level 1 radar's range; at asteroid mining pace, ~25 s to 1 min 15 s one way. */
  distance: [900, 2_700],
  minFromWorld: 250,
  placementAttempts: 40,
  /** Percent. No EMPTY signals (owner 2027-01-02): every signal yields at least cargo, fuel or a derelict. */
  shares: { CARGO: 60, FUEL: 30, WRECK: 10, EMPTY: 0 },
  /** Of one hold; the alloy in it; of the rocket's deuterium; the derelict's wound in basis points. */
  cargo: [0.8, 1.6],
  alloyPart: [0.4, 0.6],
  fuel: [0.4, 1],
  damageBp: [3_000, 6_000],
  /** What a derelict with no room in the hangars is broken up for, of its training price. */
  scrapPercent: 30,
  /** Radar Station levels that make out the kind and the amount. */
  kindFrom: 2,
  amountFrom: 4,
} as const satisfies { shares: Record<SignalKind, number> } & Record<string, unknown>;

export type SignalFind =
  | { kind: 'CARGO'; alloy: number; crystal: number }
  | { kind: 'FUEL'; deuterium: number }
  | { kind: 'WRECK'; ship: ShipType; damageBp: number }
  | { kind: 'EMPTY' };

/** Minutes one way, out and back alike — exact same travel curve as asteroid mining (`travelExact`). */
export const signalMinutes = (reach: number, speed: number = SIGNAL.speed): number => travelExact(reach, speed);

const between = ([min, max]: readonly [number, number], rng: Rng): number => min + rng() * (max - min);

export function signalKind(seed: string): SignalKind {
  let roll = seededFrom('v2-signal:kind', seed)() * 100;
  for (const kind of SIGNAL_KINDS) {
    const share = SIGNAL.shares[kind];
    if (share <= 0) continue;
    roll -= share;
    if (roll < 0) return kind;
  }
  return 'CARGO';
}

/** What the signal of `seed` holds for this base: sized by its dock, its pad and what its Shipyard can train. */
export function signalFind(seed: string, doc: BaseDoc): SignalFind {
  const rng = seededFrom('v2-signal:find', seed);
  const level = (type: BaseItemType): number => Math.max(1, ...doc.econ.buildings.filter((b) => b.type === type).map((b) => b.level));
  const kind = signalKind(seed);
  switch (kind) {
    case 'CARGO': {
      const load = Math.floor(baseProspectorHold(level('MINING_DOCK')) * between(SIGNAL.cargo, rng));
      const alloy = Math.floor(load * between(SIGNAL.alloyPart, rng));
      return { kind, alloy, crystal: load - alloy };
    }
    case 'FUEL': return { kind, deuterium: Math.floor(cargoHold(level('LAUNCH_PAD')).DEUTERIUM * between(SIGNAL.fuel, rng)) };
    case 'WRECK': {
      const yard = level('SHIPYARD');
      const known = SHIP_TYPES.filter((ship) => SHIPS[ship].shipyardLevel <= yard);
      return { kind, ship: known[Math.floor(rng() * known.length)] ?? 'SWARM', damageBp: Math.round(between(SIGNAL.damageBp, rng)) };
    }
    case 'EMPTY': return { kind };
  }
}

export interface SignalShown {
  kind?: SignalKind;
  amount?: { alloy: number; crystal: number } | { deuterium: number } | { ship: ShipType };
}

/** All a commander is told of a find before the Prospector gets there. What is not told is not there to be read. */
export function signalShown(find: SignalFind, radar: number): SignalShown {
  if (radar < SIGNAL.kindFrom) return {};
  if (radar < SIGNAL.amountFrom) return { kind: find.kind };
  switch (find.kind) {
    case 'CARGO': return { kind: find.kind, amount: { alloy: find.alloy, crystal: find.crystal } };
    case 'FUEL': return { kind: find.kind, amount: { deuterium: find.deuterium } };
    case 'WRECK': return { kind: find.kind, amount: { ship: find.ship } };
    case 'EMPTY': return { kind: find.kind };
  }
}

/** A point `SIGNAL.distance` from the base, evenly over that shell, inside the galaxy and clear of every world. */
export function signalPlace(seed: string, home: Vec3, worlds: readonly Vec3[]): Vec3 | null {
  const rng = seededFrom('v2-signal:place', seed);
  const [near, far] = SIGNAL.distance;
  for (let attempt = 0; attempt < SIGNAL.placementAttempts; attempt++) {
    const radius = Math.cbrt(between([near ** 3, far ** 3], rng));
    const angle = rng() * Math.PI * 2;
    const vertical = rng() * 2 - 1;
    const planar = Math.sqrt(1 - vertical ** 2);
    const at = { x: home.x + radius * planar * Math.cos(angle), y: home.y + radius * vertical, z: home.z + radius * planar * Math.sin(angle) };
    if (Math.hypot(at.x, at.y, at.z) > GALAXY.radius) continue;
    if (worlds.some((world) => distance(at, world) < SIGNAL.minFromWorld)) continue;
    return at;
  }
  return null;
}

export const roomForWreck = (doc: BaseDoc, ship: ShipType): boolean => armyRoom(doc) >= SHIPS[ship].housing;

/** What a derelict is broken up into: the share of its price, in all it is paid with. */
export function wreckScrap(doc: BaseDoc, ship: ShipType): Resources {
  const price = SHIPS[ship].trainCost[researchLevel(doc, ship) - 1]!;
  const part = (n: number): number => Math.floor((n * SIGNAL.scrapPercent) / 100);
  return { alloy: part(price.ALLOY), crystal: part(price.CRYSTAL), deuterium: part(price.DEUTERIUM) };
}
