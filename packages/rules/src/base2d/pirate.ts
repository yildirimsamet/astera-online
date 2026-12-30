import { seededFrom } from '../rng.js';
import { UNAIDED, distance, fleetTravelExact } from '../travel.js';
import type { Vec3 } from '../types.js';
import type { ArmyShip } from './doc.js';
import { kmPenaltyPercent, type LootTable } from './loot.js';
import { mixedFleet } from './neutral.js';
import type { StoredResource } from './settle.js';
import { SHIPS, SHIP_TYPES, armyCapacity, type ShipType } from './ships.js';
import { templateBase } from './templates.js';

/**
 * THE ROAMING PIRATE FLEET (owner 2026-12-26: "Galakside 2–4 saat duran filo ve ana gemisi; yalnız meydan savaşı, ganimet
 * var, kupa yok"). Three stand in a galaxy at a time, one of each strength. Each stays a few hours and leaves; the next
 * comes an hour or more later, somewhere else. Everybody sees its ships, its line-up, what its mother ship carries and
 * when it goes: whether to fly at it is the player's to weigh. The fight is the field alone (`BattleInput.fieldOnly`).
 */
export const PIRATE_STRENGTHS = ['SMALL', 'MEDIUM', 'LARGE'] as const;
export type PirateStrength = (typeof PIRATE_STRENGTHS)[number];

/**
 * The Command Centers each strength is made for, and how much of such a base's hangars it brings (owner 2026-12-29: "Yarı
 * kapasite ile gitse ve kazansa yine de kabaca kârlı çıksın"). Measured on engine v5.1: 200 battles a level, a mixed fleet of
 * the same level that fills HALF its hangars, in the standard line-up, wins 64.5 % at KM 2, where one ship more or less is a big
 * step, and 70.5 to 78.5 % from KM 3 to 7. A full fleet wins nearly all of them.
 */
const KMS: Readonly<Record<PirateStrength, readonly [number, number]>> = { SMALL: [2, 3], MEDIUM: [4, 5], LARGE: [6, 7] };
export const PIRATE_FILL: Readonly<Record<number, number>> = { 2: 0.45, 3: 0.39, 4: 0.37, 5: 0.4, 6: 0.35, 7: 0.365 };

const HOUR = 3_600_000;
/** How long a fleet stays, and how long its place in the sky is empty after it. */
export const PIRATE_STAY_MS = { min: 2 * HOUR, max: 4 * HOUR } as const;
export const PIRATE_GAP_MS = { min: 1 * HOUR, max: 3 * HOUR } as const;

/** What one fleet is, all of it from its seed: which of the two levels, how long it stays, how long the gap after it is. */
export interface PirateRoll { km: number; stayMs: number; gapMs: number }
export function pirateRoll(strength: PirateStrength, seed: number): PirateRoll {
  const rng = seededFrom('pirate-fleet', strength, seed);
  const within = (range: { min: number; max: number }): number => Math.round((range.min + rng() * (range.max - range.min)) / 60_000) * 60_000;
  return { km: KMS[strength][rng() < 0.5 ? 0 : 1], stayMs: within(PIRATE_STAY_MS), gapMs: within(PIRATE_GAP_MS) };
}

/** The bay its ships are held in for the battle: the field takes the whole fleet from there. */
export const PIRATE_BAY = 'PIRATES';
/** Whose hold the loot is counted from. */
export const MOTHER_SHIP = 'MOTHER_SHIP';

/** The fleet as it arrives: the abandoned bases' own mix and levels at that Command Center (`mixedFleet`). */
export function pirateFleet(km: number, seed: number): ArmyShip[] {
  const hangars = templateBase(km, seed).flatMap((i) => (i.kind === 'BUILDING' && i.type === 'FLEET_HANGAR' ? [{ id: i.id, type: i.type, level: i.level }] : []));
  return mixedFleet(km, seed, Math.floor(armyCapacity(hangars) * (PIRATE_FILL[km] ?? 0)));
}

/**
 * What the mother ship carries, alloy and crystal each, and deuterium (owner 2026-12-29: less than a full base gives). Metal is
 * three to four times the price of its own ships (a third over it at KM 2), as v1 tied the two, so it never runs away from
 * the fight. Deuterium pays the way of a fleet of half the hangars over some 11 to 20 minutes: a full fleet, or a longer way,
 * costs more than it brings.
 */
const PIRATE_HOLD: Readonly<Record<number, { metal: number; deuterium: number }>> = {
  2: { metal: 2_000, deuterium: 30 }, 3: { metal: 13_000, deuterium: 50 }, 4: { metal: 30_000, deuterium: 90 },
  5: { metal: 65_000, deuterium: 150 }, 6: { metal: 85_000, deuterium: 200 }, 7: { metal: 130_000, deuterium: 300 },
};

/** The loot when its escort is beaten; a bigger commander gets less, as over any smaller base (`kmPenaltyPercent`). */
export function pirateLoot(km: number, attackerKm: number): LootTable {
  const { metal, deuterium } = PIRATE_HOLD[km] ?? { metal: 0, deuterium: 0 };
  const hold: Record<StoredResource, number> = { ALLOY: metal, CRYSTAL: metal, DEUTERIUM: deuterium };
  const share = kmPenaltyPercent(attackerKm, km);
  const cut = (n: number): number => Math.floor((n * share) / 100);
  const total: Record<StoredResource, number> = { ALLOY: cut(hold.ALLOY), CRYSTAL: cut(hold.CRYSTAL), DEUTERIUM: cut(hold.DEUTERIUM) };
  return { perBuilding: { [MOTHER_SHIP]: { ...total } }, total, cap: { ...hold } };
}

/** The strength made for a commander of that level: the nearest one above and below the ranges. */
export const pirateStrengthFor = (km: number): PirateStrength => PIRATE_STRENGTHS.find((s) => km <= KMS[s][1]) ?? 'LARGE';

/** A fleet stands where most of its commanders are this near one way, at full speed, whatever ships they send and with no research. */
export const PIRATE_REACH_MINUTES = 30;
/** The ship a base of that level can build that is the longest under way. */
const slowestShip = (km: number): ShipType => {
  const minutes = (ship: ShipType): number => fleetTravelExact(100, { [ship]: 1 }, UNAIDED);
  return SHIP_TYPES.filter((s) => SHIPS[s].unlockKm <= km).reduce((slow, s) => (minutes(s) > minutes(slow) ? s : slow));
};

/**
 * Where the next fleet of a strength stands: a free address within reach of more than half of its commanders, one of them
 * by the seed; with none so central, the address most of them reach. A galaxy without such a commander counts everybody.
 */
export function piratePlace<T extends Vec3>(free: readonly T[], commanders: readonly { at: Vec3; km: number }[], strength: PirateStrength, seed: number): T | null {
  if (free.length === 0) return null;
  const own = commanders.filter((c) => pirateStrengthFor(c.km) === strength);
  const asked = own.length > 0 ? own : commanders;
  const slowest = new Map([...new Set(asked.map((c) => c.km))].map((km) => [km, { [slowestShip(km)]: 1 }]));
  const near = free.map((slot) => asked.filter((c) => fleetTravelExact(distance(c.at, slot), slowest.get(c.km)!, UNAIDED) <= PIRATE_REACH_MINUTES).length);
  const most = Math.max(...near);
  const enough = asked.length === 0 ? 0 : Math.min(most, Math.floor(asked.length / 2) + 1);
  const good = free.filter((_, i) => near[i]! >= enough);
  return good[Math.floor(seededFrom('pirate-place', strength, seed)() * good.length)] ?? null;
}

/** The name its world row carries, "Pirates-12": the client and the pushes name it in the reader's language. */
export const pirateName = (number: number): string => `Pirates-${String(number)}`;
export const isPirateName = (name: string): boolean => /^Pirates-\d+$/.test(name);
