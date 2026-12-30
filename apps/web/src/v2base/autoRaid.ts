import type { RaidLogEntry, RaidView } from '../api/v2Schemas.js';

/**
 * A FLEET THAT ATTACKED ON ITS OWN (owner 2026-12-26), on this phone. Its battle never opens by itself: the player joins it
 * from the fleet's card, and once it is over one card tells how it went until they have seen it. What was joined or seen is
 * kept here by raid, apart from the log's own mark: that one is a moment, and would read older defences with it.
 */
const KNOWN_KEY = 'astera.v2.autoRaids';
/** More than the log ever lists. */
const KEPT = 60;

export function knownAutoRaids(): ReadonlySet<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(KNOWN_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
/** Its battle was joined here, or its result was opened or put away. */
export function markAutoRaid(id: string): void {
  try { localStorage.setItem(KNOWN_KEY, JSON.stringify([...new Set([...knownAutoRaids(), id])].slice(-KEPT))); } catch { /* A blocked store only means its card shows again. */ }
}

/** The commander's fleet is fighting with nobody leading it. */
export const fightsAlone = (raid: Pick<RaidView, 'id' | 'role' | 'status' | 'auto'>, known: ReadonlySet<string>): boolean =>
  raid.role === 'ATTACKER' && raid.status === 'ACTIVE' && raid.auto === true && !known.has(raid.id);

/** The attacks fleets made on their own that the player has not seen, as the log lists them: the newest first. */
export const unseenAlone = (log: readonly RaidLogEntry[], known: ReadonlySet<string>, logSeenAt: number | null): RaidLogEntry[] =>
  log.filter((e) => e.role === 'ATTACKER' && e.status === 'RESOLVED' && e.auto === true && !known.has(e.id) && (logSeenAt === null || Date.parse(e.resolvedAt) > logSeenAt));
