import type { ShipSkinId } from '@astera/rules';
import type { CommanderHull, ShipType } from '@astera/rules/base2d';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';
import { KIT_SHIPS } from './kitModels.js';
import { TEAM_MARK, unitLook } from './shipLook.js';
import { SHIP_H } from './siegeFx.js';

/**
 * THE SHIPS' ENGINES (owner 2026-12-03, H6; 2026-12-06: the battle must read by eye, no flame may hide it). VFX brief:
 * - What happens: the drives that push a ship burn out behind it, a short lick idling, a little longer flat out, never
 *   longer than the hull; in battle it burns in its side's colour (`TEAM_MARK`), so a glance tells the sides apart.
 * - Library: Unique Projectiles `trail01` (a flame's teardrop), once in the side's colour and once, shorter, white-hot.
 * - Why: it says this thing flies, which way and whose it is, without streaks crossing the fight.
 */
interface Nozzles { side: readonly number[]; back: number; wide: number }
/** Where a hull's nozzles are, as parts of its length: to each side of its middle, and back from it. */
const NOZZLES: Readonly<Record<ShipType, Nozzles>> = {
  // 2026-12-15 hulls (owner pick): read off each stern's rear view, in the baked hull's units (0.5 = its widest reach).
  SWARM: { side: [-0.123, 0.123], back: 0.4, wide: 0.13 },
  SNIPER: { side: [-0.158, -0.066, 0.066, 0.158], back: 0.44, wide: 0.08 },
  SHIELD: { side: [-0.248, -0.153, 0.153, 0.248], back: 0.41, wide: 0.065 },
  BOMBER: { side: [-0.136, 0, 0.136], back: 0.42, wide: 0.09 },
  BULWARK: { side: [-0.175, -0.097, 0.097, 0.175], back: 0.46, wide: 0.08 },
  SHREDDER: { side: [-0.174, 0.174], back: 0.43, wide: 0.14 },
  HUNTER: { side: [-0.08, 0.08], back: 0.4, wide: 0.09 },
  REPAIR: { side: [-0.071, 0.071], back: 0.44, wide: 0.11 },
  GUARDIAN: { side: [-0.11, 0, 0.11], back: 0.48, wide: 0.1 },
  ASSASSIN: { side: [0], back: 0.41, wide: 0.17 },
  LANCER: { side: [-0.101, 0.101], back: 0.455, wide: 0.14 },
  // 2026-12-16 (owner): Girdap's and EMP's own new hulls.
  VORTEX: { side: [-0.15, 0.15], back: 0.44, wide: 0.12 },
  EMP: { side: [-0.055, 0.055], back: 0.44, wide: 0.1 },
  // 2026-12-24 (owner's hulls): the Hook's two pairs, one over the other and one flame from above; the Mirror's two; the
  // Colossus's row of four.
  HOOK: { side: [-0.091, 0.091], back: 0.465, wide: 0.12 },
  MIRROR: { side: [-0.085, 0.085], back: 0.297, wide: 0.1 },
  COLOSSUS: { side: [-0.155, -0.052, 0.052, 0.155], back: 0.44, wide: 0.09 },
};
/** A look worn on a type burns at its own engines (owner 2026-12-24); `SHIP_SKIN_DRIVES` has them for the galaxy. */
const SKIN_NOZZLES: Readonly<Partial<Record<ShipSkinId, Nozzles>>> = {
  'ship-red-dragon': { side: [0], back: 0.42, wide: 0.17 },
  'ship-skull': { side: [-0.059, 0.059], back: 0.48, wide: 0.09 },
};
/** The most nozzles a hull has. */
export const MOST_NOZZLES = 4;
/** At the base each hull burns in its own drive colour, the galaxy's trail for it (owner 2026-12-15); in battle in its side's (owner 2026-12-22, G-02). */
const driveOf = (ship: ShipType): string => FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]].trail.color;
/** Flame flicker angular rate (rad/s): half the old 31 rad/s so jets breathe cleanly instead of jittering (owner 2026-12-14). */
export const JET_FLICKER_RATE = 4;

export interface Jet { x: number; y: number; /** The hull's height. */ h: number; /** The way it burns. */ dx: number; dy: number; length: number; width: number; color: string }

/** How fast a ship goes the way its nose points (tiles a second): shoved aside or back in a crowd, it only idles. */
export function forwardPace(dx: number, dy: number, yaw: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.max(0, (dx * Math.sin(yaw) + dy * Math.cos(yaw)) / seconds);
}

/** A ship's flames: `yaw` as `Headings` gives it, `pace` in tiles a second; none in stealth (owner 2026-12-09 M2). */
/** A Rage capsule's drive (R5): its own red-violet (the capsule's `#e0367a`), hotter to read over the engines' own. */
export const RAGE_JET = '#ff4a9a';
/**
 * A loaded blow (Run-up full, Avenger's three fallen; 2026-12-24). What happens: the drives take the charge and burn
 * half as long again until the blow is struck. Asset: the same tongue (`trail01`). Why: the player sees which ship is
 * about to hit hard, on the ship itself, with no new mark over the fight.
 */
const CHARGED = 1.55;

/** Commander flagship engine nozzles (read off each polished stern, in normalized hull units). */
const COMMANDER_NOZZLES: Readonly<Record<CommanderHull, Nozzles>> = {
  AKINCI: { side: [-0.14, 0.14], back: 0.44, wide: 0.14 },
  HISAR: { side: [-0.22, -0.08, 0.08, 0.22], back: 0.46, wide: 0.10 },
  KILAVUZ: { side: [-0.15, 0, 0.15], back: 0.45, wide: 0.11 },
};
const COMMANDER_JET_COLOR: Readonly<Record<CommanderHull, string>> = {
  AKINCI: '#ffae42',
  HISAR: '#52c8ff',
  KILAVUZ: '#b48cff',
};

export function jetsOf(u: { idx: number; ship: ShipType; commander?: CommanderHull | undefined; x: number; y: number; h?: number; team?: 'ATTACK' | 'DEFENSE'; faded?: boolean; raged?: boolean; charged?: boolean }, yaw: number, pace: number, seconds: number, skin?: ShipSkinId | null): Jet[] {
  if (u.faded) return [];
  const n = u.commander ? COMMANDER_NOZZLES[u.commander] : ((skin ? SKIN_NOZZLES[skin] : undefined) ?? NOZZLES[u.ship]);
  const size = unitLook(u);
  const fx = Math.sin(yaw), fy = Math.cos(yaw);
  const push = Math.min(1, pace / 2.4);
  const color = u.raged === true
    ? RAGE_JET
    : u.commander
      ? (u.team === 'DEFENSE' ? '#ff7a52' : COMMANDER_JET_COLOR[u.commander])
      : u.team ? TEAM_MARK[u.team] : driveOf(u.ship);
  return n.side.map((side, i) => {
    const t = seconds * JET_FLICKER_RATE + u.idx * 2.1 + i * 4.7;
    const flicker = 1 + 0.13 * Math.sin(t) + 0.09 * Math.sin(t * 2.37 + 1);
    return {
      h: u.h ?? SHIP_H, x: u.x - fx * n.back * size + fy * side * size, y: u.y - fy * n.back * size - fx * side * size,
      dx: -fx, dy: -fy, length: size * (0.18 + 0.38 * push) * flicker * (u.charged === true ? CHARGED : 1), width: size * n.wide * 0.8 * (0.92 + 0.08 * Math.sin(t * 1.7)),
      color,
    };
  });
}
