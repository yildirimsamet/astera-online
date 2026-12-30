import { z } from 'zod';

/** What this phone last showed of a clan's week: the bar runs on from there, and a level's scene is played once. */
const seenSchema = z.object({ week: z.number(), points: z.number(), raisedAt: z.number() });
export type ClanWeekSeen = z.infer<typeof seenSchema>;

const NOTHING: ClanWeekSeen = { week: 0, points: 0, raisedAt: 0 };
const keyOf = (clanId: string): string => `astera:clan-week:${clanId}`;

export function clanWeekSeen(clanId: string): ClanWeekSeen {
  try {
    const parsed = seenSchema.safeParse(JSON.parse(localStorage.getItem(keyOf(clanId)) ?? 'null'));
    return parsed.success ? parsed.data : NOTHING;
  } catch { return NOTHING; }
}
export function rememberClanWeek(clanId: string, seen: Partial<ClanWeekSeen>): void {
  try { localStorage.setItem(keyOf(clanId), JSON.stringify({ ...clanWeekSeen(clanId), ...seen })); } catch { /* A blocked store only means the bar runs again. */ }
}
