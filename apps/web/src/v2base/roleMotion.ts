import type { ShipType } from '@astera/rules/base2d';
import { bobOf } from './shipLook.js';

/**
 * EACH ROLE SHOWS IN HOW IT MOVES (owner 2026-12-06, plan K7; refined 2026-12-14): a Bomber dives on its blow, a
 * Sniper/Lancer kicks back on its shot, the heavy ships hold the line, the field generators turn. Idle circling
 * (Swarm, Repair) and side-to-side strafe sway (Hunter, Assassin) are disabled so ships stay steady on their spot.
 * An offset on the DRAWN position, height and heading only (the engine's place stays true), from the clock and the
 * time since the ship last struck or healed. `seconds` is the shared clock; each ship runs its own, a little ahead by
 * its number.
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

/** `yaw` runs from +z towards +x: its nose points (sin yaw, cos yaw), its right (cos yaw, −sin yaw). */
export function roleMotion(ship: ShipType, idx: number, seconds: number, sinceAct: number, yaw: number): RoleMotion {
  const t = seconds + idx * 0.37;
  switch (ship) {
    case 'SWARM':
    case 'HUNTER':
    case 'ASSASSIN':
    case 'REPAIR':
      return NONE;
    case 'BOMBER': {
      const dive = pulse(sinceAct, DIVE_S, DIVE_BACK_S);
      return { ...NONE, dh: 0 - 0.9 * dive, pitch: 0.35 * dive };
    }
    case 'SNIPER': case 'LANCER': {
      const back = 0.25 * pulse(sinceAct, RECOIL_S, RECOIL_BACK_S);
      return { ...NONE, dx: 0 - Math.sin(yaw) * back, dz: 0 - Math.cos(yaw) * back };
    }
    case 'SHIELD': case 'GUARDIAN':
      // The usual bob is in the drawn height already: hold the line with 0.6 of it.
      return { ...NONE, dh: -0.4 * bobOf(idx, seconds) };
    case 'VORTEX': case 'EMP':
      return { ...NONE, spin: 0.8 * t };
  }
}
