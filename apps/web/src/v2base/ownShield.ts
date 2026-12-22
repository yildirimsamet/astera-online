import type { TFunction } from 'i18next';
import { shieldAfterOwnAttack } from '@astera/rules/base2d';
import { countdown, duration } from '../lib/time.js';

/**
 * WHAT A BATTLE COSTS THE COMMANDER'S OWN SHIELD (owner 2026-12-22). The server cuts it as the battle starts
 * (`siege.commitRaid`); every screen on the way there says how much, from the same rule.
 */
export interface ShieldCost { left: number; cut: number; ends: boolean }

/** `at`: when the battle can start at the earliest (the fleet's arrival). Null: no shield will be up then. */
export function shieldCost(shieldUntil: string | null | undefined, now: number, at = now): ShieldCost | null {
  const until = shieldUntil ? Date.parse(shieldUntil) : 0;
  if (!(until > at)) return null;
  const after = shieldAfterOwnAttack(until, at, 0);
  return { left: until - now, cut: until - after, ends: after <= at };
}

export const shieldLine = (cost: ShieldCost, t: TFunction): string =>
  cost.ends ? t('base2.launch.shieldEnds', { left: countdown(cost.left) })
    : t('base2.launch.shieldCut', { cut: duration(cost.cut / 60_000), left: countdown(cost.left) });
