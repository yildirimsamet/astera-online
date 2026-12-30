import { COC_LEAGUES } from './cocData.generated.js';
import type { ResourceAmounts } from './loot.js';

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

/**
 * Trophy change for each side: a third of the win offer per star; no star → the loss offer moves to the defender, as far
 * as the attacker has it (owner 2026-12-22): a second account at 0 trophies has nothing to feed a friend with.
 */
export function trophyResult(offer: { win: number; loss: number }, stars: number, attackerTrophies: number): { attacker: number; defender: number } {
  if (stars <= 0) {
    const lost = Math.min(offer.loss, attackerTrophies);
    return { attacker: 0 - lost, defender: lost };
  }
  const gain = Math.round((offer.win * Math.min(3, stars)) / 3);
  return { attacker: gain, defender: -gain };
}

/**
 * EARLY QUIT (owner 2026-12-08: "savaşı başlatıp hemen teslim olursa ... ceza verelim", not when a player truly loses the
 * battle to a dropped connection). The attacker's own end in the first 30 s of the battle, with no star taken: the fleet
 * is upset with its commander and will not raid for an hour, the commander may not raid that player for four hours, and
 * the defender gains no trophies (no feeding a friend). A dropout, the clock or a lost fleet has no end of its own (null).
 */
export const EARLY_QUIT = { ticks: 30 * 30, upsetMs: HOUR, targetMs: 4 * HOUR } as const;
export const isEarlyQuit = (endTick: number | null, stars: number): boolean => endTick !== null && endTick < EARLY_QUIT.ticks && stars === 0;
export const quitTrophies = (offer: { win: number; loss: number }): { attacker: number; defender: number } => ({ attacker: -offer.loss, defender: 0 });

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
 * 1 h guard, and slightly faster production as long as the shield (`RAID_BOOST_PERCENT`, owner 2026-12-29).
 */
export function protectionAfterDefence(now: number, percent: number, commandCenterDestroyed: boolean):
  { shieldUntil?: number; guardUntil?: number; boostUntil?: number } {
  if (percent >= 50 || commandCenterDestroyed) {
    return { shieldUntil: now + 8 * HOUR, guardUntil: now + 9 * HOUR, boostUntil: now + 8 * HOUR };
  }
  return percent >= 25 ? { shieldUntil: now + 4 * HOUR } : {};
}

/** A new base opens under a shield this long (owner 2026-12-22); its commander's own attacks shorten it like any other. */
export const NEW_BASE_SHIELD_MS = 24 * HOUR;

/** What an attack from under a shield takes off it, every time the same (owner 2026-12-22). */
const OWN_ATTACK_SHIELD_MS = 3 * HOUR;
/** The attacker's shield after an attack of their own; the guard is untouched. */
export function shieldAfterOwnAttack(shieldUntil: number, now: number): number {
  return shieldUntil <= now ? shieldUntil : Math.max(now, shieldUntil - OWN_ATTACK_SHIELD_MS);
}

/**
 * THE SAME PLAYER AGAIN (owner 2026-12-22). A raid under 25 % leaves no shield, so nothing else stops one commander from
 * hitting one player all day: they may fight at most this many times in the window.
 */
export const PAIR_RAIDS = { limit: 3, windowMs: 24 * HOUR } as const;
/** When fewer than `limit` of these moments lie in the last `windowMs` again; null while fewer already do. */
export function roomAt(at: readonly number[], limit: number, windowMs: number, now: number): number | null {
  const oldest = [...at].sort((a, b) => b - a)[limit - 1];
  return oldest !== undefined && oldest + windowMs > now ? oldest + windowMs : null;
}
/** When this commander may raid that player again, from the moments their fights ended; null while they still may. */
export const pairOpensAt = (foughtAt: readonly number[], now: number): number | null => roomAt(foughtAt, PAIR_RAIDS.limit, PAIR_RAIDS.windowMs, now);

/** THE REAL REVENGE (owner 2026-12-26): this long after a raid ended, the raider's shield and level do not stop the commander they raided. */
export const REVENGE_MS = 12 * HOUR;
/** A raid that harmed its defender, by a star or by what it took. Whether it was a revenge itself, and so opens none, its flight knows. */
export const opensRevenge = (result: { stars?: number | undefined; loot?: ResourceAmounts | undefined; quit?: boolean | undefined } | null | undefined): boolean =>
  result?.quit !== true && ((result?.stars ?? 0) >= 1 || Object.values(result?.loot ?? {}).some((n) => n > 0));

/** Unopened this long, a base leaves the galaxy for Silent Space until its commander opens the game (owner 2026-12-09). */
export const SILENT_SPACE_AFTER_MS = 3 * 24 * HOUR;

/** A base whose Command Center is more than this many levels under the attacker's is left alone (owner 2026-12-03). */
export const KM_REACH = 2;
/** The lowest Command Center level an attacker of this level may raid. */
export const reachFloor = (attackerKm: number): number => Math.max(1, attackerKm - KM_REACH);
/** The defender's Command Center is out of the attacker's reach: too far below to be raided. */
export const belowReach = (attackerKm: number, defenderKm: number): boolean => defenderKm < reachFloor(attackerKm);
