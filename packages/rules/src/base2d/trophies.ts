import { COC_ATTACK_SHIELD_REDUCE_HOURS, COC_LEAGUES } from './cocData.generated.js';

/**
 * TROPHIES, STARS, LEAGUES AND PROTECTION (v2 plan §3.6). Server-side settlement only — the
 * battle sim never calls this, so `Math.pow` here does not touch the determinism rule.
 */
const HOUR = 3_600_000;
const WIN_K = 60;
const LOSS_K = 40;

/**
 * Trophies at stake: `win` if the attacker wins outright, `loss` if they take no star. Elo
 * expectation on a 400-point scale, sized so equals give +30 / −20 (plan) — an assumption, CoC
 * does not publish its curve.
 */
export function trophyOffer(attacker: number, defender: number): { win: number; loss: number } {
  const expected = 1 / (1 + Math.pow(10, (defender - attacker) / 400));
  return { win: Math.min(59, Math.round(WIN_K * (1 - expected))), loss: Math.min(39, Math.round(LOSS_K * expected)) };
}

/** Trophy change for each side: a third of the win offer per star; no star → the loss offer moves to the defender. */
export function trophyResult(offer: { win: number; loss: number }, stars: number): { attacker: number; defender: number } {
  if (stars <= 0) return { attacker: -offer.loss, defender: offer.loss };
  const gain = Math.round((offer.win * Math.min(3, stars)) / 3);
  return { attacker: gain, defender: -gain };
}

/** Share of buildings destroyed (walls excluded by the caller), floored: 100 only when all fell. */
export function destructionPercent(destroyed: number, total: number): number {
  return total > 0 ? Math.floor((100 * destroyed) / total) : 0;
}

/** CoC stars: one for 50 %, one for the Command Center, one for 100 %. */
export function starsOf(percent: number, commandCenterDestroyed: boolean): number {
  return (percent >= 50 ? 1 : 0) + (commandCenterDestroyed ? 1 : 0) + (percent >= 100 ? 1 : 0);
}

export function leagueOf(trophies: number): (typeof COC_LEAGUES)[number] {
  let league = COC_LEAGUES[0]!;
  for (const l of COC_LEAGUES) if (trophies >= l.from) league = l;
  return league;
}

/**
 * What a defence leaves the defender (owner 2026-12-02): under 25 % and Command Center standing
 * → nothing; 25–49 % → 4 h shield; 50 % or more, or the Command Center down → 8 h shield, then
 * 1 h guard, and 6 h of ×2 production from now.
 */
export function protectionAfterDefence(now: number, percent: number, commandCenterDestroyed: boolean):
  { shieldUntil?: number; guardUntil?: number; boostUntil?: number } {
  if (percent >= 50 || commandCenterDestroyed) {
    return { shieldUntil: now + 8 * HOUR, guardUntil: now + 9 * HOUR, boostUntil: now + 6 * HOUR };
  }
  return percent >= 25 ? { shieldUntil: now + 4 * HOUR } : {};
}

/** The attacker's shield after their (`priorAttacks` + 1)-th attack from under it; the guard is untouched. */
export function shieldAfterOwnAttack(shieldUntil: number, now: number, priorAttacks: number): number {
  if (shieldUntil <= now) return shieldUntil;
  const hours = COC_ATTACK_SHIELD_REDUCE_HOURS[Math.min(priorAttacks, COC_ATTACK_SHIELD_REDUCE_HOURS.length - 1)]!;
  return Math.max(now, shieldUntil - hours * HOUR);
}
