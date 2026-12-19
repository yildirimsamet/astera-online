import type { RadiationBombLevel, RadiationBombType } from '../radiationBomb.js';
import { shipMaxHp } from './army.js';
import type { ArmyShip, BaseDoc } from './doc.js';
import { V2_WALLS_ENABLED } from './flags.js';

/**
 * Strategic weapons in v2 (Radiation Bomb, Death Star, Weapons Workshop, Interception Ramp) are
 * hidden until redesigned (owner 2026-12-13). Flip to `true` to re-enable without restoring deleted code.
 */
const V2_WEAPONS_FLAGS: Readonly<{ enabled: boolean }> = { enabled: false };
export const V2_STRATEGIC_WEAPONS_ENABLED = V2_WEAPONS_FLAGS.enabled;

/** Base buildings hidden from v2 shop, placement, CC unlock previews, and templates: strategic weapons and walls while off. */
export const V2_HIDDEN_BUILDINGS: ReadonlySet<string> = new Set([
  ...(V2_STRATEGIC_WEAPONS_ENABLED ? [] : ['WEAPONS_WORKSHOP', 'INTERCEPT_RAMP']),
  ...(V2_WALLS_ENABLED ? [] : ['ENERGY_WALL']),
]);

/**
 * THE WEAPONS WORKSHOP'S WEAPONS (owner 2026-12-03, G7b). The old game's two strategic weapons, made on the base and
 * launched from the galaxy. Over a base the Death Star is an EMP: guns and barrier are silent for 15 minutes, and a
 * battle that starts in them is fought without either. The radiation bomb wounds every ship at home and kills none;
 * the dock mends them. Prices and times to be calibrated in play (old prices about ×15–40, a Command Center level apart).
 */
export type BaseWeapon = 'DEATH_STAR' | RadiationBombType;
export const BASE_WEAPONS: Readonly<Record<BaseWeapon, { cost: { alloy: number; crystal: number; deuterium: number }; seconds: number }>> = {
  RADIATION_BOMB_L1: { cost: { alloy: 400_000, crystal: 250_000, deuterium: 500 }, seconds: 2 * 3600 },
  RADIATION_BOMB_L2: { cost: { alloy: 800_000, crystal: 500_000, deuterium: 1500 }, seconds: 4 * 3600 },
  RADIATION_BOMB_L3: { cost: { alloy: 1_200_000, crystal: 800_000, deuterium: 3000 }, seconds: 6 * 3600 },
  DEATH_STAR: { cost: { alloy: 1_500_000, crystal: 1_000_000, deuterium: 4000 }, seconds: 12 * 3600 },
};

/** One charge on the Interception Ramp (G7c): one shot, at the first Death Star or bomb its radar sees come. */
export const BASE_INTERCEPTOR = { cost: { alloy: 240_000, crystal: 140_000, deuterium: 300 }, seconds: 3600 } as const;

/** What a workshop of that level makes: the heaviest bomb (0 none), and the Death Stars it may hold. */
const MAKES = [{ bomb: 0, deathStars: 0 }, { bomb: 1, deathStars: 0 }, { bomb: 2, deathStars: 0 }, { bomb: 2, deathStars: 1 }, { bomb: 3, deathStars: 2 }] as const;
export const weaponsOf = (level: number): { bomb: 0 | RadiationBombLevel; deathStars: number } => MAKES[Math.max(0, Math.min(level, MAKES.length - 1))]!;

export const BASE_EMP_MINUTES = 15;

/** The part of its hull each ship at home loses. */
export const BOMB_WOUND: Readonly<Record<RadiationBombLevel, number>> = { 1: 0.2, 2: 0.35, 3: 0.5 };

/** A bomb's hit on a settled base: every ship at home (not those on the dock or away) is hurt, none lost. */
export function woundFleet(doc: BaseDoc, level: RadiationBombLevel): { doc: BaseDoc; wounded: number } {
  let wounded = 0;
  const hurt = (s: ArmyShip): ArmyShip => {
    const max = shipMaxHp(s.ship, s.level);
    wounded++;
    return { ...s, hpLost: Math.max(s.hpLost, Math.min(max - 1, s.hpLost + Math.round(max * BOMB_WOUND[level]))) };
  };
  return { doc: { ...doc, army: doc.army.map(hurt) }, wounded };
}
