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
    return [{ ship, hangar: pad.id, wx: pad.wx + (circle[0] - 0.5) * pad.size, wz: pad.wz + (circle[1] - 0.5) * pad.size, key: `${pad.id}:${String(Math.floor(i / pads.length))}` }];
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
export function newArrivals(before: ReadonlySet<string> | null, parked: readonly Parked[]): Parked[] {
  return before === null ? [] : parked.filter((p) => !before.has(p.key));
}

const smooth = (u: number): number => u * u * (3 - 2 * u);

/** One arriving ship `t` (0..1) of the way in: where, how far above its parked height, which way it points (0 = parked). */
export function arrivalAt(from: { x: number; z: number }, to: { x: number; z: number }, t: number): { x: number; z: number; up: number; yaw: number } {
  const e = 1 - (1 - t) * (1 - t) * (1 - t);
  const settle = 1 - SETTLE_S / ARRIVAL_S;
  const k = Math.max(0, (t - settle) / (1 - settle));
  const path = Math.atan2(to.x - from.x, to.z - from.z);
  return {
    x: from.x + (to.x - from.x) * e, z: from.z + (to.z - from.z) * e,
    up: ARRIVAL_UP * (1 - smooth(k)),
    yaw: path * (1 - smooth(k)) + 0,
  };
}
