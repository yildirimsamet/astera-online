import type { ShipType } from '@astera/rules/base2d';
import { shipLook } from './shipLook.js';
import { SHIP_H } from './siegeFx.js';

/**
 * THE SHIPS' ENGINES (owner 2026-12-03, H6). VFX brief: the drives that hold a ship up and push it burn out behind it,
 * a short lick while it hovers and, flying, a streak longer than the hull, as the galaxy's ships trail (owner 2026-12-05). Library: Unique Projectiles `trail01` (a flame's
 * teardrop) once in the ship's colour and once, shorter, white-hot. Says: this thing flies, and how fast it is going.
 */
interface Nozzles { side: readonly number[]; back: number; wide: number; color: string }
/** Where a hull's nozzles are, as parts of its length: to each side of its middle, and back from it. */
const NOZZLES: Readonly<Record<ShipType, Nozzles>> = {
  SWARM: { side: [-0.12, 0.12], back: 0.3, wide: 0.15, color: '#3fd8ff' },
  SNIPER: { side: [-0.08, 0.08], back: 0.34, wide: 0.12, color: '#a6ff4a' },
  SHIELD: { side: [-0.17, 0, 0.17], back: 0.34, wide: 0.15, color: '#3f9dff' },
  BOMBER: { side: [-0.12, 0.12], back: 0.3, wide: 0.17, color: '#ff9a2e' },
  HUNTER: { side: [-0.11, 0.11], back: 0.33, wide: 0.13, color: '#ffcf5c' },
  REPAIR: { side: [-0.28, 0.28], back: 0.2, wide: 0.17, color: '#62f0a0' },
  GUARDIAN: { side: [-0.16, 0, 0.16], back: 0.34, wide: 0.15, color: '#5ce0c8' },
  ASSASSIN: { side: [-0.09, 0.09], back: 0.35, wide: 0.13, color: '#ff4f86' },
  LANCER: { side: [-0.09, 0.09], back: 0.35, wide: 0.14, color: '#a49eff' },
  VORTEX: { side: [-0.1, 0.1], back: 0.34, wide: 0.14, color: '#b06bff' },
  EMP: { side: [-0.15, 0.15], back: 0.36, wide: 0.15, color: '#59b4ff' },
};
/** The most nozzles a hull has. */
export const MOST_NOZZLES = 3;

export interface Jet { x: number; y: number; /** The hull's height. */ h: number; /** The way it burns. */ dx: number; dy: number; length: number; width: number; color: string }

/** How fast a ship goes the way its nose points (tiles a second): shoved aside or back in a crowd, it only idles. */
export function forwardPace(dx: number, dy: number, yaw: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.max(0, (dx * Math.sin(yaw) + dy * Math.cos(yaw)) / seconds);
}

/** A ship's flames: `yaw` as `Headings` gives it, `pace` in tiles a second. */
export function jetsOf(u: { idx: number; ship: ShipType; x: number; y: number; h?: number }, yaw: number, pace: number, seconds: number): Jet[] {
  const n = NOZZLES[u.ship];
  const size = shipLook(u.ship);
  const fx = Math.sin(yaw), fy = Math.cos(yaw);
  const push = Math.min(1, pace / 2.4);
  return n.side.map((side, i) => {
    const t = seconds * 31 + u.idx * 2.1 + i * 4.7;
    const flicker = 1 + 0.13 * Math.sin(t) + 0.09 * Math.sin(t * 2.37 + 1);
    return {
      h: u.h ?? SHIP_H, x: u.x - fx * n.back * size + fy * side * size, y: u.y - fy * n.back * size - fx * side * size,
      dx: -fx, dy: -fy, length: size * (0.3 + 1.3 * push) * flicker, width: size * n.wide * (0.92 + 0.08 * Math.sin(t * 1.7)), color: n.color,
    };
  });
}
