import type { eventKind, eventStatus } from '../db/schema.js';

type EventKind = typeof eventKind.enumValues[number];
type EventStatus = typeof eventStatus.enumValues[number];
/**
 * `WORLD` IS THE FIFTH AND IT ARRIVED WITH KOLONİ ARIZALARI.
 *
 * The other four answer "whose is this": a commander's own work, a flight that has to
 * land first, the galaxy's clock, a caretaker world's housekeeping. A fault belongs to
 * a WORLD, and a commander transfer does not move worlds — it moves which account
 * drives the commander, leaving every planet id exactly where it was.
 *
 * So the honest disposition is KEEP: the spawn timer, the repair and the leak flush go
 * on working for whoever wakes up holding the commander, which is what a handover of a
 * colony that is currently broken should mean. Calling it GLOBAL would have produced
 * the same behaviour and taught the next reader that "galaxy-wide" and "bolted to one
 * planet" are the same category.
 */
/**
 * `CLAN` IS THE SIXTH, AND IT ARRIVED WITH KLAN ORTAK SAVAŞI. 2026-09-20.
 *
 * A joint war's expiry belongs to a CLAN's operation, which a commander transfer
 * does not touch: the player row, its membership and the operation it is standing
 * in are all exactly where they were, and only the account driving them changed.
 * So the timer keeps running where it is — KEEP — and it is named rather than
 * folded into GLOBAL, because teaching the next reader that "galaxy-wide" and
 * "bolted to one clan" are the same category is how the next event gets it wrong.
 */
/**
 * `ACCOUNT` IS THE EIGHTH, AND IT ARRIVED WITH REWARDED ADS. 2026-11-10.
 *
 * A rewarded-ad settle belongs to the account's ad ledger (`ad_watches`), keyed by
 * the watch, never by the galaxy it was scheduled in. Wherever the commander goes,
 * the event pays the same watch — KEEP — and its retries schedule into whichever
 * season the commander then sits in.
 */
type Policy = 'PERSONAL' | 'BLOCKER' | 'GLOBAL' | 'NEUTRAL' | 'WORLD' | 'CLAN' | 'MONUMENT' | 'ACCOUNT';
export type TransferEventDisposition = 'MOVE' | 'KEEP' | 'DEFER' | 'RECONCILE';

/** Every new persisted kind must decide its transfer semantics before compilation. */
export const TRANSFER_EVENT_POLICIES = {
  mission_arrival: 'BLOCKER',
  radar_warning: 'BLOCKER',
  // A probe battery's shot belongs to the probe in the air (2026-11-24).
  probe_defence: 'BLOCKER',
  // A Bildirim Merkezi push about an inbound raid: pending exactly as long as its radar warning would be.
  paid_alert: 'BLOCKER',
  asteroid_impact: 'BLOCKER',
  season_end: 'GLOBAL',
  season_rollover: 'GLOBAL',
  mining_arrival: 'BLOCKER',
  mining_return: 'BLOCKER',
  season_act: 'GLOBAL',
  neutral_reinforce: 'NEUTRAL',
  death_star_ready: 'PERSONAL',
  // The commander ship's ready news, like the Death Star's: the commander's own clock.
  arena_ship_ready: 'PERSONAL',
  recovery_end: 'BLOCKER',
  occupation_end: 'BLOCKER',
  build_complete: 'PERSONAL',
  strategic_intercept: 'BLOCKER',
  strategic_intercept_impact: 'BLOCKER',
  radiation_bomb_arrival: 'BLOCKER',
  radiation_bomb_intercept: 'BLOCKER',
  radiation_bomb_intercept_impact: 'BLOCKER',
  planet_radiation_boundary: 'WORLD',
  research_complete: 'PERSONAL',
  /** A laboratory batch is the commander's own work, like research (plan 2026-11-24). */
  synthesis_complete: 'PERSONAL',
  galaxy_event_start: 'GLOBAL',
  galaxy_event_end: 'GLOBAL',
  pirate_arrival: 'BLOCKER',
  pirate_return: 'BLOCKER',
  unknown_signal_spawn: 'WORLD',
  unknown_signal_expire: 'WORLD',
  unknown_signal_arrival: 'BLOCKER',
  unknown_signal_return: 'BLOCKER',
  trade_arrival: 'BLOCKER',
  trade_return: 'BLOCKER',
  convoy_arrival: 'BLOCKER',
  convoy_return: 'BLOCKER',
  // A season's hour on the dynamic asteroid field belongs to nobody in particular.
  asteroid_hour: 'GLOBAL',
  fault_spawn: 'WORLD',
  // Kuruluş Saati's two moments are bolted to the capital and told to whoever holds it.
  newcomer_hour: 'WORLD',
  fault_repair_complete: 'WORLD',
  vault_leak_flush: 'WORLD',
  colony_secession: 'WORLD',
  clan_war_expiry: 'CLAN',
  neutral_census: 'GLOBAL',
  // A live support wave blocks a commander transfer on either end (plan §Üyelik).
  clan_support_expiry: 'BLOCKER',
  monument_arrival: 'BLOCKER',
  monument_probe: 'BLOCKER',
  // These clocks belong to the public target, independent of a holder's account.
  monument_loss: 'MONUMENT',
  monument_respawn: 'MONUMENT',
  // A hop in progress holds a transfer back like any flight (E16).
  moon_move_land: 'BLOCKER',
  // Bolted to the moon: whoever holds it when the gate has charged is told (§6.11).
  moon_gate_ready: 'WORLD',
  // Pending Honor Tier -4 production boundary sync blocks transfer until applied.
  honor_penalty_sync: 'BLOCKER', base_due: 'BLOCKER',
  ad_settle: 'ACCOUNT',
} as const satisfies Record<EventKind, Policy>;

/**
 * Only call after typed ref ownership is established. A policy never proves that
 * an arbitrary event belongs to a commander. In particular, GLOBAL stays put and
 * NEUTRAL needs an ownership guard; neither may become a personal completion.
 * The transfer transaction must reread and lock active personal events before
 * using this answer so a concurrent worker claim cannot make it stale.
 */
export function transferEventDisposition(
  kind: string,
  status: EventStatus,
  resolveAt: number,
  now: number,
): TransferEventDisposition {
  if (status === 'done') return 'KEEP';
  const policies: Readonly<Record<string, Policy | undefined>> = TRANSFER_EVENT_POLICIES;
  const policy = policies[kind];
  if (policy === 'GLOBAL' || policy === 'WORLD' || policy === 'CLAN' || policy === 'MONUMENT' || policy === 'ACCOUNT') return 'KEEP';
  if (status !== 'pending') return 'DEFER';
  if (policy === 'PERSONAL') return resolveAt > now ? 'MOVE' : 'DEFER';
  if (policy === 'NEUTRAL') return 'RECONCILE';
  return 'DEFER';
}
