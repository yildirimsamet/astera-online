import { EARLY_QUIT, opensRevenge, pairOpensAt } from '@astera/rules/base2d';
import { keys } from '../api/keys.js';
import type { RaidLogEntry, RaidView } from '../api/v2Schemas.js';
import { fightsAlone, knownAutoRaids } from './autoRaid.js';

/**
 * A RAID'S CLOCK ON THE PHONE (notebook §11 G5). The flights are the galaxy's; a raid starts when the fleet is over
 * its target: orbit (a few minutes to attack), scout, battle. The server moves it on read, so an orbit whose clock
 * has run out is `due`. While someone else fights over the base the clock stands still (`waiting`).
 */
export type RaidPhase = 'ORBIT' | 'SCOUTING' | 'FIGHTING' | 'DONE';
export interface RaidStatus {
  id: string;
  role: RaidView['role'];
  phase: RaidPhase;
  endsAt: number | null;
  totalMs: number;
  due: boolean;
  waiting: boolean;
  canAbort: boolean;
  canAttack: boolean;
  /** The fleet began the battle on its own: its commander may still take it over (owner 2026-12-26). */
  canJoin: boolean;
}

const PHASE: Readonly<Record<RaidView['status'], RaidPhase>> = { ORBIT_READY: 'ORBIT', SCOUTING: 'SCOUTING', ACTIVE: 'FIGHTING', RESOLVED: 'DONE', TURNED: 'DONE' };

export function raidStatus(raid: RaidView, now: number): RaidStatus {
  const phase = PHASE[raid.status];
  const mine = raid.role === 'ATTACKER';
  const waiting = phase === 'ORBIT' && raid.busy;
  const endsAt = phase === 'ORBIT' && !waiting ? Date.parse(raid.orbitExpiresAt) : null;
  return {
    id: raid.id, role: raid.role, phase, endsAt, waiting,
    totalMs: Date.parse(raid.orbitExpiresAt) - Date.parse(raid.arrivesAt),
    due: endsAt !== null && now >= endsAt,
    canAbort: mine && (phase === 'ORBIT' || phase === 'SCOUTING'),
    canAttack: mine && phase === 'ORBIT' && !waiting,
    canJoin: mine && phase === 'FIGHTING' && raid.auto === true,
  };
}

/** When to ask the server again: the soonest orbit end still ahead. */
export function nextRefresh(raids: readonly RaidView[], now: number): number | null {
  const ends = raids.map((r) => raidStatus(r, now).endsAt).filter((e): e is number => e !== null && e > now);
  return ends.length > 0 ? Math.min(...ends) : null;
}

const open = (r: RaidView): boolean => PHASE[r.status] !== 'DONE';

/** The commander's own fleets over targets, the one that must leave first in front. */
export function myRaids(raids: readonly RaidView[]): RaidView[] {
  return raids.filter((r) => r.role === 'ATTACKER' && open(r)).sort((a, b) => Date.parse(a.orbitExpiresAt) - Date.parse(b.orbitExpiresAt));
}

const WORST: readonly RaidPhase[] = ['FIGHTING', 'SCOUTING', 'ORBIT'];

/** What a raid turned back or fought changes: the raids, the base, the log, the fleet flying home (drawn from `pending`) and the rewards a win opens. */
export const RAID_READS: readonly (readonly string[])[] = [keys.v2Raids, keys.v2Base, keys.v2RaidLog, keys.pending, keys.rewards, keys.v2TrophyRoad, keys.v2VictoryChest];

/** The commander's own scout or battle a dropped page comes back to (A), a battle first; not one closed here (`gone`), nor one the fleet fights alone and nobody joined here. */
export function unfinishedRaid(raids: readonly RaidView[], gone: ReadonlySet<string>): RaidView | null {
  const known = knownAutoRaids();
  const mine = raids.filter((r) => r.role === 'ATTACKER' && (r.status === 'ACTIVE' || r.status === 'SCOUTING') && !gone.has(r.id) && !fightsAlone(r, known));
  return mine.sort((a, b) => WORST.indexOf(PHASE[a.status]) - WORST.indexOf(PHASE[b.status]))[0] ?? null;
}

/** The worst raid over the commander's own base. */
export function overMe(raids: readonly RaidView[]): RaidView | null {
  const over = raids.filter((r) => r.role === 'DEFENDER' && open(r));
  return over.sort((a, b) => WORST.indexOf(PHASE[a.status]) - WORST.indexOf(PHASE[b.status]))[0] ?? null;
}

/** An enemy over the base locks its layout (owner 2026-12-03); upgrading, collecting and spending stay free. */
export const layoutLocked = (raids: readonly RaidView[]): boolean => overMe(raids) !== null;

export interface BaseAlarm { phase: RaidPhase | 'FLYING'; endsAt: number | null; raidId: string | null }

/** The base's siren: what is over it, else the soonest fleet flying at it. */
export function baseAlarm(raids: readonly RaidView[], incoming: readonly { arriveAt: number }[], now: number): BaseAlarm | null {
  const over = overMe(raids);
  if (over) {
    const status = raidStatus(over, now);
    return { phase: status.phase, endsAt: status.endsAt, raidId: over.id };
  }
  const soonest = incoming.map((f) => f.arriveAt).filter((at) => at > now).sort((a, b) => a - b)[0];
  return soonest === undefined ? null : { phase: 'FLYING', endsAt: soonest, raidId: null };
}

export interface NeutralBaseState { km: number; resting: boolean; restMs: number }

/** Neutral world state on a base season's planet card (G4): its KM and whether it is resting after a raid. */
export function neutralBaseState(
  neutralBase: { km: number; restUntil: Date | null } | undefined,
  now: number,
): NeutralBaseState | null {
  if (!neutralBase) return null;
  const restMs = neutralBase.restUntil ? Math.max(0, neutralBase.restUntil.getTime() - now) : 0;
  return { km: neutralBase.km, resting: restMs > 0, restMs };
}

/** Label for a raid card: neutral raids carry the world's name alone, never a commander. */
export function raidDisplayTitle(raid: Pick<RaidView, 'opponent' | 'neutral'>, world?: string): string {
  if (raid.neutral === true || world === undefined) return raid.opponent;
  return `${world} · ${raid.opponent}`;
}

/** Neutral raids never move trophies (G4): results and battle log entries omit the trophy line. */
export const raidShowsTrophies = (raid: Pick<RaidView, 'neutral'>): boolean => raid.neutral !== true;

/** Why a fleet turned home unfought. A pirate fleet that left in the meantime comes as `RESTING`: the wire's words are fixed (an older app reads them). */
export const turnedWhy = (raid: Pick<RaidView, 'pirate'>, aborted: NonNullable<RaidView['aborted']>) =>
  (raid.pirate === true && aborted === 'RESTING' ? 'base2.pirate.gone' as const : `base2.raid.aborted.${aborted}` as const);

/**
 * An early quit's bans as the galaxy shows them (owner 2026-12-08), read from the commander's own battle log: the
 * fleet is upset for an hour from the newest quit, and each commander's world it ran from is off limits for four.
 */
export function quitBans(log: readonly RaidLogEntry[], now: number): { upsetUntil: number | null; offLimits: ReadonlyMap<string, number> } {
  let upsetUntil: number | null = null;
  const offLimits = new Map<string, number>();
  for (const e of log) {
    if (e.role !== 'ATTACKER' || e.result?.quit !== true) continue;
    const at = Date.parse(e.resolvedAt);
    if (at + EARLY_QUIT.upsetMs > now) upsetUntil = Math.max(upsetUntil ?? 0, at + EARLY_QUIT.upsetMs);
    if (e.neutral !== true && at + EARLY_QUIT.targetMs > now) offLimits.set(e.planetId, Math.max(offLimits.get(e.planetId) ?? 0, at + EARLY_QUIT.targetMs));
  }
  return { upsetUntil, offLimits };
}

/** Each world whose player this commander has fought as often as a day allows, and when it opens again (owner 2026-12-22). */
export function pairLimits(log: readonly RaidLogEntry[], now: number): ReadonlyMap<string, number> {
  const fought = new Map<string, number[]>();
  for (const e of log) {
    if (e.role !== 'ATTACKER' || e.neutral === true || e.status !== 'RESOLVED') continue;
    fought.set(e.planetId, [...(fought.get(e.planetId) ?? []), Date.parse(e.resolvedAt)]);
  }
  return new Map([...fought].flatMap(([planetId, at]) => {
    const until = pairOpensAt(at, now);
    return until === null ? [] : [[planetId, until] as const];
  }));
}

/** The rights to a revenge that stand (owner 2026-12-26), each base with the moment its soonest one ends: until then its shield and level do not stop the reader's fleet. */
export function revenges(log: readonly RaidLogEntry[], now: number): ReadonlyMap<string, number> {
  const open = new Map<string, number>();
  for (const { opponentPlanetId, revengeUntil } of log) {
    if (!opponentPlanetId || revengeUntil === undefined) continue;
    const until = Date.parse(revengeUntil);
    if (until > now) open.set(opponentPlanetId, Math.min(until, open.get(opponentPlanetId) ?? until));
  }
  return open;
}

/** Who may take revenge for this raid of one's own: the player it harmed. Nobody for an abandoned base, nor for a revenge. */
export const avengerOf = (raid: Pick<RaidView, 'neutral' | 'opponent' | 'revenge'>, result: RaidView['result']): string | undefined =>
  raid.neutral !== true && raid.revenge !== true && opensRevenge(result) ? raid.opponent : undefined;
