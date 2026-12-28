import { V2_WALLS_ENABLED } from '@astera/rules/base2d';
import type { ShipProfile } from '@astera/rules/siege2d';

/** WHAT A SHIP IS FOR (owner 2026-12-05): the one line on its card, read off the battle's own figures. */
export const ROLES = ['repair', 'escort', 'emp', 'vortex', 'hook', 'mirror', 'sweep', 'stealth', 'shipHunter', 'wallBreaker', 'defenceHunter', 'splash', 'longRange', 'tank', 'any'] as const;
export type RoleId = (typeof ROLES)[number];
export type RoleFamily = 'offence' | 'support' | 'control' | 'mobility' | 'armour';

/** First match wins. Flying over walls is a badge of its own, not a role; no ship is a wall breaker while walls are hidden (owner 2026-12-17). */
export function roleOf(p: ShipProfile): RoleId {
  if (p.heal > 0) return 'repair';
  if (p.escort) return 'escort';
  if (p.effect === 'EMP') return 'emp';
  if (p.effect === 'VORTEX') return 'vortex';
  if (p.effect === 'CABLE') return 'hook';
  if (p.effect === 'MIRROR') return 'mirror';
  if (p.effect === 'SWEEP') return 'sweep';
  if (p.stealthSeconds > 0) return 'stealth';
  if (p.prefersShips) return 'shipHunter';
  if (V2_WALLS_ENABLED && p.wallMult > 1) return 'wallBreaker';
  if (p.prefersDefense) return 'defenceHunter';
  if (p.splash > 0) return 'splash';
  if (p.range >= 3) return 'longRange';
  if (p.armourClass === 'HEAVY') return 'tank';
  return 'any';
}

export function familyOf(role: RoleId): RoleFamily {
  if (role === 'repair' || role === 'escort') return 'support';
  if (role === 'emp' || role === 'vortex' || role === 'hook' || role === 'stealth') return 'control';
  if (role === 'tank' || role === 'mirror') return 'armour';
  return 'offence';
}
