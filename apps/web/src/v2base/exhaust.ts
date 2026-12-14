import type { ShipType } from '@astera/rules/base2d';
import { shipLook } from './shipLook.js';
import { SHIP_H } from './siegeFx.js';

/**
 * THE SHIPS' ENGINES (owner 2026-12-03, H6; 2026-12-06: the battle must read by eye, no flame may hide it). VFX brief:
 * - What happens: the drives that push a ship burn out behind it, a short lick idling, a little longer flat out, never
 *   longer than the hull; our drives burn cold blue-white, the enemy's hot orange, so a glance tells the sides apart.
 * - Library: Unique Projectiles `trail01` (a flame's teardrop), once in the side's colour and once, shorter, white-hot.
 * - Why: it says this thing flies, which way and whose it is, without streaks crossing the fight.
 */
interface Nozzles { side: readonly number[]; back: number; wide: number }
/** Where a hull's nozzles are, as parts of its length: to each side of its middle, and back from it. */
const NOZZLES: Readonly<Record<ShipType, Nozzles>> = {
  SWARM: { side: [-0.12, 0.12], back: 0.3, wide: 0.15 },
  SNIPER: { side: [-0.08, 0.08], back: 0.34, wide: 0.12 },
  SHIELD: { side: [-0.17, 0, 0.17], back: 0.34, wide: 0.15 },
  BOMBER: { side: [-0.12, 0.12], back: 0.3, wide: 0.17 },
  BULWARK: { side: [-0.18, 0, 0.18], back: 0.34, wide: 0.16 },
  SHREDDER: { side: [-0.12, 0.12], back: 0.34, wide: 0.14 },
  HUNTER: { side: [-0.11, 0.11], back: 0.33, wide: 0.13 },
  REPAIR: { side: [-0.28, 0.28], back: 0.2, wide: 0.17 },
  GUARDIAN: { side: [-0.16, 0, 0.16], back: 0.34, wide: 0.15 },
  ASSASSIN: { side: [-0.09, 0.09], back: 0.35, wide: 0.13 },
  LANCER: { side: [-0.09, 0.09], back: 0.35, wide: 0.14 },
  VORTEX: { side: [-0.1, 0.1], back: 0.34, wide: 0.14 },
  EMP: { side: [-0.15, 0.15], back: 0.36, wide: 0.15 },
};
/** The most nozzles a hull has. */
export const MOST_NOZZLES = 3;
/** Our drives and the enemy's. */
export const OWN_JET = '#a9dcff';
export const FOE_JET = '#ff8a3d';
/** Flame flicker angular rate (rad/s): half the old 31 rad/s so jets breathe cleanly instead of jittering (owner 2026-12-14). */
export const JET_FLICKER_RATE = 15.5;

export interface Jet { x: number; y: number; /** The hull's height. */ h: number; /** The way it burns. */ dx: number; dy: number; length: number; width: number; color: string }

/** How fast a ship goes the way its nose points (tiles a second): shoved aside or back in a crowd, it only idles. */
export function forwardPace(dx: number, dy: number, yaw: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.max(0, (dx * Math.sin(yaw) + dy * Math.cos(yaw)) / seconds);
}

/** A ship's flames: `yaw` as `Headings` gives it, `pace` in tiles a second; none in stealth (owner 2026-12-09 M2). */
export function jetsOf(u: { idx: number; ship: ShipType; x: number; y: number; h?: number; team?: 'ATTACK' | 'DEFENSE'; faded?: boolean }, yaw: number, pace: number, seconds: number): Jet[] {
  if (u.faded) return [];
  const n = NOZZLES[u.ship];
  const size = shipLook(u.ship);
  const fx = Math.sin(yaw), fy = Math.cos(yaw);
  const push = Math.min(1, pace / 2.4);
  return n.side.map((side, i) => {
    const t = seconds * JET_FLICKER_RATE + u.idx * 2.1 + i * 4.7;
    const flicker = 1 + 0.13 * Math.sin(t) + 0.09 * Math.sin(t * 2.37 + 1);
    return {
      h: u.h ?? SHIP_H, x: u.x - fx * n.back * size + fy * side * size, y: u.y - fy * n.back * size - fx * side * size,
      dx: -fx, dy: -fy, length: size * (0.18 + 0.38 * push) * flicker, width: size * n.wide * 0.8 * (0.92 + 0.08 * Math.sin(t * 1.7)),
      color: u.team === 'DEFENSE' ? FOE_JET : OWN_JET,
    };
  });
}
