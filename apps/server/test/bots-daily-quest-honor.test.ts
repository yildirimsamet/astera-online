import { pino } from 'pino';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { DAILY_QUESTS, DAILY_QUEST_HONOR } from '@astera/rules';
import { dailyQuestClaims, honorQuestTotals } from '../src/db/schema.js';
import { botQuestsDone, creditBotDailyQuests } from '../src/services/bots/dailyQuestHonor.js';
import { prepareHonorSeason } from '../src/services/honorLedger.js';
import { seedWorld, testDb, type Fixture } from './helpers.js';

describe('botQuestsDone', () => {
  it('is 1..4 distinct real quests, stable per (player, day), and varies across days', () => {
    const counts = new Set<number>();
    for (let d = 1; d <= 60; d++) {
      const day = `2026-11-${String(d).padStart(2, '0')}`;
      const done = botQuestsDone('bot-1', day);
      expect(done.length).toBeGreaterThanOrEqual(1);
      expect(done.length).toBeLessThanOrEqual(Math.min(4, DAILY_QUESTS.length));
      expect(new Set(done).size).toBe(done.length);
      for (const id of done) expect(DAILY_QUESTS.some((q) => q.id === id)).toBe(true);
      expect(botQuestsDone('bot-1', day)).toEqual(done);
      counts.add(done.length);
    }
    expect(counts.size).toBeGreaterThan(1);
  });
});

describe('creditBotDailyQuests (database)', () => {
  const silent = pino({ level: 'silent' });
  let f: Fixture;
  beforeEach(async () => { f = await seedWorld(4, 7731); });
  afterAll(async () => { await (await testDb()).close(); });

  const seats = () => f.playerIds.map((playerId) => ({ playerId, seasonId: f.seasonId }));
  const claims = () => f.db.select().from(dailyQuestClaims);
  const totals = () => f.db.select().from(honorQuestTotals);

  it('pays nothing and writes nothing where the season has no ranked Honor', async () => {
    const errors: unknown[] = [];
    const log = Object.assign(pino({ level: 'silent' }), { error: (...a: unknown[]) => { errors.push(a); } });
    await creditBotDailyQuests(f.db, seats(), f.clock.now(), log);
    expect(errors).toEqual([]);
    expect(await claims()).toEqual([]);
    expect(await totals()).toEqual([]);
  });

  it('pays 1–4 quarter-Honors once per day in an ACTIVE season, and again the next day', async () => {
    await f.db.transaction((tx) => prepareHonorSeason(tx, f.seasonId, 'ACTIVE', f.clock));
    await creditBotDailyQuests(f.db, seats(), f.clock.now(), silent);
    await creditBotDailyQuests(f.db, seats(), f.clock.now(), silent);
    for (const playerId of f.playerIds) {
      const mine = (await claims()).filter((c) => c.playerId === playerId);
      expect(mine.length).toBeGreaterThanOrEqual(1);
      expect(mine.length).toBeLessThanOrEqual(4);
      expect((await totals()).find((t) => t.playerId === playerId)?.micros).toBe(mine.length * DAILY_QUEST_HONOR);
    }
  });
});
