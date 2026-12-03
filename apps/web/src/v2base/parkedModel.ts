import { SHIPS, type ShipType } from '@astera/rules/base2d';
import type { SceneItem } from './baseView.js';

/**
 * IS MY ARMY READY? (comparison row 10; CoC's army camps show their troops). The trained army stands
 * on the Fleet Hangars' landing circles: as many circles filled as the room is full (at least one
 * ship when there is any), the biggest ships first, dealt over the hangars in turn.
 */
export const PAD_SLOTS = 4;
/** The landing circles on a hangar's pad, as shares of its footprint: a 2 × 2 square, filled back, front, then the sides. */
const CIRCLES: readonly (readonly [number, number])[] = [[0.3, 0.3], [0.7, 0.7], [0.7, 0.3], [0.3, 0.7]];

export interface Parked { ship: ShipType; hangar: string; wx: number; wz: number }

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
    return [{ ship, hangar: pad.id, wx: pad.wx + (circle[0] - 0.5) * pad.size, wz: pad.wz + (circle[1] - 0.5) * pad.size }];
  });
}
