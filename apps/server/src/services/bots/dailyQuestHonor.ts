import { eq, sql } from 'drizzle-orm';
import type { FastifyBaseLogger } from 'fastify';
import { DAILY_QUESTS, DAILY_QUEST_HONOR, hashSeed, mulberry32, utcDay } from '@astera/rules';
import type { Db } from '../../db/client.js';
import { dailyQuestClaims, honorQuestTotals, honorSeasons } from '../../db/schema.js';

/**
 * BOTS' DAILY-QUEST HONOR (owner, 2026-11-29). A bot never flies the four quests, so each UTC day it is
 * credited as if it had finished a random 1–4 of them, at `DAILY_QUEST_HONOR` apiece (read from the rules,
 * so a change to the quests or their Honor needs no edit here).
 *
 * It is filed exactly the way a player's claim is: one `daily_quest_claims` row per finished quest, and the
 * same amount added to `honor_quest_totals`. Resources are 0: a bot's store is not a player's to fill.
 *
 * ONLY WHERE HONOR IS RANKED. A player's quest pays Honor only in a season whose `honor_seasons.mode` is ACTIVE
 * (`dailyQuests.ts`), and `honor_quest_totals` has a foreign key to that row. A bot in any other season is skipped
 * and nothing is written, exactly as for a player.
 *
 * IDEMPOTENT BY CONSTRUCTION. The count and the quests are a pure function of (player, day), and the claim's
 * primary key refuses a second row, so a restart, a second worker or a re-run in the same day pays nothing
 * twice. Honor is added only for rows the insert actually wrote.
 */
export interface BotQuestSeat { playerId: string; seasonId: string }

/** 1..4, never above the number of quests that exist. */
export function botQuestsDone(playerId: string, dayKey: string): readonly (typeof DAILY_QUESTS)[number]['id'][] {
  const rng = mulberry32(hashSeed('astera:bots:daily-quests', playerId, dayKey));
  const count = 1 + Math.floor(rng() * Math.min(4, DAILY_QUESTS.length));
  const ids = DAILY_QUESTS.map((quest) => quest.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  return ids.slice(0, count);
}

/** Days this worker has already settled, so a 20-second sweep does not re-ask the database. Losing it costs one idempotent pass. */
const settledDay = new Map<string, string>();

export async function creditBotDailyQuests(db: Db, bots: readonly BotQuestSeat[], now: Date, log: FastifyBaseLogger): Promise<void> {
  const day = utcDay(now.getTime());
  const pending = bots.filter((bot) => settledDay.get(bot.playerId) !== day.key);
  if (pending.length === 0) return;
  const ranked = new Set((await db.select({ id: honorSeasons.seasonId }).from(honorSeasons).where(eq(honorSeasons.mode, 'ACTIVE'))).map((row) => row.id));
  for (const bot of pending) {
    if (!ranked.has(bot.seasonId)) continue;
    if (settledDay.get(bot.playerId) === day.key) continue;
    try {
      await db.transaction(async (tx) => {
        const written = await tx.insert(dailyQuestClaims)
          .values(botQuestsDone(bot.playerId, day.key).map((questId) => ({
            playerId: bot.playerId, day: day.key, questId, alloy: 0, crystal: 0, honorMicros: DAILY_QUEST_HONOR, claimedAt: now,
          })))
          .onConflictDoNothing().returning({ id: dailyQuestClaims.questId });
        if (written.length === 0) return;
        const micros = written.length * DAILY_QUEST_HONOR;
        await tx.insert(honorQuestTotals).values({ seasonId: bot.seasonId, playerId: bot.playerId, micros })
          .onConflictDoUpdate({
            target: [honorQuestTotals.seasonId, honorQuestTotals.playerId],
            set: { micros: sql`${honorQuestTotals.micros} + ${micros}` },
          });
      });
      settledDay.set(bot.playerId, day.key);
    } catch (err) {
      // One commander's credit failing is that commander's credit; the next sweep retries it.
      log.error({ err, playerId: bot.playerId }, 'bot daily quest honor failed');
    }
  }
}
