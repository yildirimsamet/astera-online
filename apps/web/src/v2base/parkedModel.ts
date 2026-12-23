import { SHIPS, type ShipType } from '@astera/rules/base2d';
import type { SceneItem } from './baseView.js';
import { shipLook } from './shipLook.js';

/**
 * IS MY ARMY READY? (comparison row 10; CoC's army camps show their troops). The trained army stands
 * on the Fleet Hangars' landing circles: as many circles filled as the room is full (at least one
 * ship when there is any), the biggest ships first, dealt over the hangars in turn.
 */
export const PAD_SLOTS = 4;
/** The landing circles on a hangar's pad, as shares of its footprint: a 2 × 2 square, filled back, front, then the sides. */
const CIRCLES: readonly (readonly [number, number])[] = [[0.3, 0.3], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7]];

/** A parked ship is drawn this much of its battle size, and never wider than `PARK_FILL` of the circle it stands in (owner 2026-12-06, 76.png). */
export const PARK_SCALE = 0.8;
export const PARK_FILL = 0.92;
/** The painted landing ring on a pad of `size` tiles: 1.35 tiles on a 4-tile hangar. */
export const padCircle = (size: number): number => size * 0.3375;
/** The widest a parked ship is drawn, on a pad of `size` tiles. */
export const parkedLimit = (size: number): number => PARK_FILL * padCircle(size);
export const parkedSize = (ship: ShipType, padSize: number): number => Math.min(shipLook(ship) * PARK_SCALE, parkedLimit(padSize));

/** `key` is the hangar and the ship's place on it: the same ship keeps it from one render to the next. */
export interface Parked { ship: ShipType; hangar: string; wx: number; wz: number; key: string }

export function parkedShips(items: readonly SceneItem[], army: readonly { ship: ShipType }[], room: { used: number; cap: number }): Parked[] {
  const pads = items.filter((i) => i.type === 'FLEET_HANGAR' && i.level > 0);
  const circles = pads.length * PAD_SLOTS;
  if (circles === 0 || army.length === 0 || room.cap <= 0) return [];
  const shown = Math.min(army.length, Math.max(1, Math.ceil(circles * Math.min(1, room.used / room.cap))));
  const biggest = [...army].sort((a, b) => SHIPS[b.ship].housing - SHIPS[a.ship].housing).slice(0, shown);
  return biggest.flatMap(({ ship }, i) => {
    const pad = pads[i % pads.length];
    const circle = CIRCLES[Math.floor(i / pads.length)];
    if (!pad || !circle) return [];
    return [{ ship, hangar: pad.id, wx: pad.wx + (circle[0] - 0.5) * pad.w, wz: pad.wz + (circle[1] - 0.5) * pad.h, key: `${pad.id}:${String(Math.floor(i / pads.length))}` }];
  });
}

/** A returning ship flies in over 2.6 s, each 0.12 s after the one before, from 18 units out toward the top-right of the base. */
export const ARRIVAL_S = 2.6;
export const ARRIVAL_STAGGER_S = 0.12;
export const ARRIVAL_FROM = { x: 18 / Math.SQRT2, z: -18 / Math.SQRT2 } as const;
/** How high it flies in above its parked height, and how long it takes to sink onto its circle at the end. */
const ARRIVAL_UP = 4;
const SETTLE_S = 0.4;

/** The ships in `parked` not seen in `before`; on the very first look (`before` null) none, they simply stand. */
export function newArrivals(before: Pick<ReadonlySet<string>, 'has'> | null, parked: readonly Parked[]): Parked[] {
  return before === null ? [] : parked.filter((p) => !before.has(p.key));
}

/**
 * The circles joining ships come down on when they were all taken (state review 2026-12-23): the joiners' share of the army,
 * at least one, less the `fresh` ones a new circle already shows. First the circles whose ship changed: that ship is new
 * there. None on the first look (`before` null), and none when nobody joined.
 */
export function joiners(before: ReadonlyMap<string, ShipType> | null, parked: readonly Parked[], fresh: number, { joined, army }: { joined: number; army: number }): Parked[] {
  if (before === null || joined <= 0) return [];
  const seen = Math.min(joined, Math.max(1, Math.round((parked.length * joined) / army)));
  const taken = parked.filter((p) => before.has(p.key));
  const same = (p: Parked): boolean => before.get(p.key) === p.ship;
  return [...taken.filter((p) => !same(p)), ...taken.filter(same)].slice(0, Math.max(0, seen - fresh));
}

const smooth = (u: number): number => u * u * (3 - 2 * u);

/** Counts read off a settled base: ships still in the Shipyard's queue, ships in the army. */
export interface ArmyCounts { training: number; army: number }

/** How many of the ships that joined the army since `before` were trained: the queue got shorter and the army longer by as much. */
export function trainedSince(before: ArmyCounts | null, now: ArmyCounts): number {
  return before === null ? 0 : Math.min(Math.max(0, before.training - now.training), Math.max(0, now.army - before.army));
}

/** A standing Shipyard: its centre on the ground and how high its roof is. */
export interface Yard { wx: number; wz: number; roof: number }
/** Where an arriving ship starts; `roof` set means it takes off from a building's roof. */
export interface Origin { x: number; z: number; roof?: number }

/**
 * Where each ship in `arrivals` starts: the first `trained` leave the Shipyard nearest their landing circle (the base
 * does not record which yard trained a ship), the rest, and all when no Shipyard stands, fly in from the sky like a returning raid.
 */
export function arrivalOrigins(arrivals: readonly Parked[], trained: number, yards: readonly Yard[]): Origin[] {
  return arrivals.map((p, i) => {
    const near = i < trained ? yards.reduce<Yard | null>((best, y) => (best === null || Math.hypot(y.wx - p.wx, y.wz - p.wz) < Math.hypot(best.wx - p.wx, best.wz - p.wz) ? y : best), null) : null;
    return near ? { x: near.wx, z: near.wz, roof: near.roof } : { x: p.wx + ARRIVAL_FROM.x, z: p.wz + ARRIVAL_FROM.z };
  });
}

/** A ship leaving a roof climbs straight up for this share of the flight, then flies the arc. */
const LIFTOFF = 0.2;
const CLIMB = 0.35;

/**
 * One arriving ship `t` (0..1) of the way in: where, how far above its parked height, which way it points (0 = parked).
 * With `roof` it lifts off a building of that height: rises first, then flies the same arc, a little higher than the roof.
 */
export function arrivalAt(from: { x: number; z: number }, to: { x: number; z: number }, t: number, roof?: number): { x: number; z: number; up: number; yaw: number } {
  const moved = roof === undefined ? t : Math.max(0, (t - LIFTOFF) / (1 - LIFTOFF));
  const e = 1 - (1 - moved) * (1 - moved) * (1 - moved);
  const settle = 1 - SETTLE_S / ARRIVAL_S;
  const k = Math.max(0, (t - settle) / (1 - settle));
  const path = Math.atan2(to.x - from.x, to.z - from.z);
  const cruise = roof === undefined ? ARRIVAL_UP : Math.max(ARRIVAL_UP, roof + 1);
  const height = roof === undefined ? cruise : roof + (cruise - roof) * smooth(Math.min(1, t / CLIMB));
  return {
    x: from.x + (to.x - from.x) * e, z: from.z + (to.z - from.z) * e,
    up: height * (1 - smooth(k)),
    yaw: path * (1 - smooth(k)) + 0,
  };
}
