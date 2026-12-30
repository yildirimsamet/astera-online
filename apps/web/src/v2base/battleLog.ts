import type { FriendlyLogEntry, RaidLogEntry } from '../api/v2Schemas.js';
import type { NewsOutcome } from '../game-ui/index.js';
import { attackWon } from './outcome.js';

const SEEN_KEY = 'astera.v2.logSeenAt';
/** The newest battle shown on this phone (server time); null: none yet, or a broken entry. */
export function readLogSeen(): number | null {
  try {
    const at = Number(localStorage.getItem(SEEN_KEY));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch { return null; }
}
export function writeLogSeen(at: number): void {
  try { localStorage.setItem(SEEN_KEY, String(at)); } catch { /* A blocked store only means the news shows again. */ }
}

/** The rows on screen are read, and only they: one still on its way stays news. Every list of raids says so while it is open. */
export function markLogRead(rows: readonly { resolvedAt: string }[]): void {
  const newest = Math.max(0, ...rows.map((e) => Date.parse(e.resolvedAt)));
  if (newest > (readLogSeen() ?? 0)) writeLogSeen(newest);
}

/** Defences fought since the newest one shown (`seenAt`; null: none): the news on the log button and the Base key. */
export function unseenDefences(rows: readonly { role: 'ATTACKER' | 'DEFENDER'; resolvedAt: string }[], seenAt: number | null): number {
  return rows.filter((e) => e.role === 'DEFENDER' && (seenAt === null || Date.parse(e.resolvedAt) > seenAt)).length;
}

/** The newest raid on the base that nobody here has read yet and that may still be avenged (owner 2026-12-26): the base's card tells it. */
export function newsOfRaid(rows: readonly RaidLogEntry[], seenAt: number | null, now: number): RaidLogEntry | null {
  const open = rows.filter((e) => e.revengeUntil !== undefined && Date.parse(e.revengeUntil) > now && Date.parse(e.resolvedAt) > (seenAt ?? 0));
  return open.sort((a, b) => Date.parse(b.resolvedAt) - Date.parse(a.resolvedAt))[0] ?? null;
}

/** How a logged battle went for the reader: an attack is won with a star, over a pirate fleet by `won`; a defence with none, lost at three. */
export function logOutcome(e: { role: 'ATTACKER' | 'DEFENDER'; result: { stars?: number | undefined; won?: boolean | undefined } | null }): NewsOutcome {
  const stars = e.result?.stars ?? 0;
  if (e.role === 'ATTACKER') return attackWon(e.result) ? 'win' : 'loss';
  return stars === 0 ? 'win' : stars === 3 ? 'loss' : 'partial';
}

export type LogLine = { kind: 'RAID'; at: number; entry: RaidLogEntry } | { kind: 'FRIENDLY'; at: number; entry: FriendlyLogEntry };
/** Raids and friendly battles in one list, newest first (C3). Only raids are ever news. */
export const mergeLog = (raids: readonly RaidLogEntry[], friendly: readonly FriendlyLogEntry[]): LogLine[] => [
  ...raids.map((entry): LogLine => ({ kind: 'RAID', at: Date.parse(entry.resolvedAt), entry })),
  ...friendly.map((entry): LogLine => ({ kind: 'FRIENDLY', at: Date.parse(entry.at), entry })),
].sort((a, b) => b.at - a.at);
