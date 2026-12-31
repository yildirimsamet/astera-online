import type { ShipType } from '@astera/rules/base2d';
import { bobOf } from './shipLook.js';

/**
 * EACH ROLE SHOWS IN HOW IT MOVES (owner 2026-12-06, plan K7; refined 2026-12-14, 2026-12-31): a Bomber dives on its blow,
 * every gun kicks its ship back by its weight, the heavy ships hold the line. Idle circling (Swarm, Repair), side-to-side
 * strafe sway (Hunter, Assassin), and 360-degree axial spinning (Vortex, EMP, Shredder) are disabled so ships stay steady on
 * their spot. An offset on the DRAWN position, height and heading only (the engine's place stays true), from the
 * clock and the time since the ship last struck or healed.
 */
export interface RoleMotion {
  /** Tiles along the world's x and z; the height in tiles. */
  dx: number; dz: number; dh: number;
  /** Nose down, in radians; turn about its own up axis, in radians. */
  pitch: number; spin: number;
}

/** The furthest a ship is drawn off its place, in tiles. */
export const MOST_OFFSET = 0.35;
export const DIVE_S = 0.18;
export const DIVE_BACK_S = 0.5;
export const RECOIL_S = 0.06;
export const RECOIL_BACK_S = 0.4;
const NONE: RoleMotion = { dx: 0, dz: 0, dh: 0, pitch: 0, spin: 0 };

/** 0 → 1 over `rise` seconds, back to 0 over `fall` more, 0 after; 0 before. */
const pulse = (since: number, rise: number, fall: number): number =>
  since < 0 ? 0 : since < rise ? since / rise : since < rise + fall ? 1 - (since - rise) / fall : 0;

/**
 * How far each ship's own gun throws it back as it fires, in tiles (owner 2026-12-31: every gun is felt; GF-02): the heavier
 * the gun, the further and the longer. A healer, a well and a blade kick nothing; a Bomber dives instead.
 */
const KICK: Readonly<Partial<Record<ShipType, number>>> = {
  SWARM: 0.06, SHIELD: 0.09, HUNTER: 0.1, GUARDIAN: 0.1, MIRROR: 0.1, SHREDDER: 0.12, BULWARK: 0.17, SNIPER: 0.25, LANCER: 0.25, HOOK: 0.25, COLOSSUS: 0.32,
};
const FULL_KICK = 0.25;

/** `yaw` runs from +z towards +x: its nose points (sin yaw, cos yaw), its right (cos yaw, −sin yaw). */
export function roleMotion(ship: ShipType, idx: number, seconds: number, sinceAct: number, yaw: number): RoleMotion {
  if (ship === 'BOMBER') {
    const dive = pulse(sinceAct, DIVE_S, DIVE_BACK_S);
    return { ...NONE, dh: 0 - 0.9 * dive, pitch: 0.35 * dive };
  }
  const kick = KICK[ship] ?? 0;
  const back = kick * pulse(sinceAct, RECOIL_S, RECOIL_BACK_S * Math.min(1, kick / FULL_KICK));
  // The usual bob is in the drawn height already: these hold the line with 0.6 of it.
  const steady = ship === 'SHIELD' || ship === 'BULWARK' || ship === 'GUARDIAN' || ship === 'MIRROR';
  if (back === 0 && !steady) return NONE;
  return { ...NONE, dx: 0 - Math.sin(yaw) * back, dz: 0 - Math.cos(yaw) * back, dh: steady ? -0.4 * bobOf(idx, seconds) : 0 };
}
