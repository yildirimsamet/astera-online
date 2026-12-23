import type { NewsOutcome } from '../game-ui/index.js';

const SEEN_KEY = 'astera.v2.logSeenAt';
/** When the battle log was last opened on this phone (server time); null: never, or a broken entry. */
export function readLogSeen(): number | null {
  try {
    const at = Number(localStorage.getItem(SEEN_KEY));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch { return null; }
}
export function writeLogSeen(at: number): void {
  try { localStorage.setItem(SEEN_KEY, String(at)); } catch { /* A blocked store only means the news shows again. */ }
}

/** Defences fought since the log was last opened (`seenAt`; null: never): the log button's news. */
export function unseenDefences(rows: readonly { role: 'ATTACKER' | 'DEFENDER'; resolvedAt: string }[], seenAt: number | null): number {
  return rows.filter((e) => e.role === 'DEFENDER' && (seenAt === null || Date.parse(e.resolvedAt) > seenAt)).length;
}

/** How a logged battle went for the reader: an attack is won with a star; a defence with none, lost at three. */
export function logOutcome(e: { role: 'ATTACKER' | 'DEFENDER'; result: { stars?: number | undefined } | null }): NewsOutcome {
  const stars = e.result?.stars ?? 0;
  if (e.role === 'ATTACKER') return stars > 0 ? 'win' : 'loss';
  return stars === 0 ? 'win' : stars === 3 ? 'loss' : 'partial';
}
