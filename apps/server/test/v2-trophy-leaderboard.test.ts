import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { z } from 'zod';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION } from '@astera/rules';
import { buildApp } from '../src/app.js';
import { TokenService } from '../src/auth/tokens.js';
import { FixedClock } from '../src/clock.js';
import { clanMemberships, clans, players, seasons, v2Bases } from '../src/db/schema.js';
import { joinSeason } from '../src/services/player.js';
import { createSeason } from '../src/services/season.js';
import { makeAccount, testDb, testEnv, truncateAll } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const leaderboardResponse = z.object({
  ranking: z.enum(['HONOR', 'DOMINION', 'TROPHIES']),
  honorEnabled: z.boolean(),
  ladder: z.array(z.object({
    rank: z.number(),
    playerId: z.string(),
    username: z.string(),
    country: z.string(),
    score: z.number(),
    km: z.number().optional(),
    clan: z.object({ id: z.string(), name: z.string(), tag: z.string() }).nullable(),
  })),
  you: z.object({ rank: z.number(), score: z.number(), km: z.number().optional() }).nullable(),
});

const clanLeaderboardResponse = z.object({
  ranking: z.enum(['DOMINION', 'TROPHIES']).optional(),
  clans: z.array(z.object({
    id: z.string(),
    name: z.string(),
    tag: z.string(),
    rank: z.number(),
    memberCount: z.number(),
    score: z.number(),
  })),
});

describe('trophy leaderboard in a base season', () => {
  let clean: (() => Promise<void>) | null = null;
  afterEach(async () => {
    if (clean) { await clean(); clean = null; }
  });

  it('orders by trophies desc, then Command Center level desc, then name asc, scoped to this season', async () => {
    const t = await v2App(new Date('2026-12-02T12:00:00.000Z'));
    clean = t.close;
    const alpha = await t.commander('Beta');
    const bravo = await t.commander('Alpha');
    const charlie = await t.commander('Charlie');
    const top = await t.commander('TopDog');
    for (const who of [alpha, bravo, charlie, top]) await who.call('GET', '/api/v2/base');

    // Same trophies (500): charlie has km 5, bravo & alpha both have km 3 -> Alpha before Beta.
    await t.db.update(v2Bases).set({ trophies: 900, km: 4 }).where(eq(v2Bases.accountId, top.id));
    await t.db.update(v2Bases).set({ trophies: 500, km: 5 }).where(eq(v2Bases.accountId, charlie.id));
    await t.db.update(v2Bases).set({ trophies: 500, km: 3 }).where(eq(v2Bases.accountId, alpha.id));
    await t.db.update(v2Bases).set({ trophies: 500, km: 3 }).where(eq(v2Bases.accountId, bravo.id));

    // Another base season with a high-trophy commander must not appear here.
    const { season: otherSeason } = await createSeason(t.db, {
      shardCode: 'EU-OTHER', seed: 9012, startsAt: t.clock.now(), playerCap: 20,
    });
    await t.db.update(seasons).set({ rulesetVersion: BASE_RULESET_VERSION }).where(eq(seasons.id, otherSeason.id));
    const outsider = await makeAccount(t.db, 'Outsider');
    const joined = await joinSeason(t.db, outsider.id, otherSeason.id, t.clock);
    const topRow = await t.row(top);
    await t.db.insert(v2Bases).values({
      accountId: outsider.id,
      planetId: joined.planetId,
      doc: topRow.doc,
      km: 10,
      trophies: 9999,
    });

    const res = await top.call('GET', '/api/leaderboard');
    expect(res.statusCode, res.body).toBe(200);
    const body = leaderboardResponse.parse(res.json());
    expect(body.ranking).toBe('TROPHIES');
    expect(body.honorEnabled).toBe(false);
    expect(body.ladder.map((r) => ({ rank: r.rank, name: r.username, score: r.score, km: r.km }))).toEqual([
      { rank: 1, name: 'TopDog', score: 900, km: 4 },
      { rank: 2, name: 'Charlie', score: 500, km: 5 },
      { rank: 3, name: 'Alpha', score: 500, km: 3 },
      { rank: 4, name: 'Beta', score: 500, km: 3 },
    ]);
    expect(body.you).toMatchObject({ rank: 1, score: 900, km: 4 });
  });

  it('ranks clans by the sum of current members’ trophies only', async () => {
    const t = await v2App(new Date('2026-12-02T12:00:00.000Z'));
    clean = t.close;
    const a1 = await t.commander('One');
    const a2 = await t.commander('Two');
    const b1 = await t.commander('Three');
    const leftMember = await t.commander('Former');
    for (const who of [a1, a2, b1, leftMember]) await who.call('GET', '/api/v2/base');

    await t.db.update(v2Bases).set({ trophies: 400 }).where(eq(v2Bases.accountId, a1.id));
    await t.db.update(v2Bases).set({ trophies: 350 }).where(eq(v2Bases.accountId, a2.id));
    await t.db.update(v2Bases).set({ trophies: 600 }).where(eq(v2Bases.accountId, b1.id));
    await t.db.update(v2Bases).set({ trophies: 5000 }).where(eq(v2Bases.accountId, leftMember.id));

    const playerOf = async (accountId: string) => {
      const [p] = await t.db.select().from(players).where(eq(players.accountId, accountId));
      return p!;
    };
    const [pA1, pA2, pB1, pLeft] = await Promise.all([a1, a2, b1, leftMember].map((c) => playerOf(c.id)));
    const seasonId = pA1!.seasonId;
    const now = t.clock.now();

    const [clanA] = await t.db.insert(clans).values({
      seasonId, name: 'Vanguard', nameKey: 'vanguard', tag: 'VNG',
      description: '', recruiting: true, createdAt: now,
    }).returning();
    const [clanB] = await t.db.insert(clans).values({
      seasonId, name: 'SoloStar', nameKey: 'solostar', tag: 'SOL',
      description: '', recruiting: true, createdAt: now,
    }).returning();

    await t.db.insert(clanMemberships).values([
      { seasonId, clanId: clanA!.id, playerId: pA1!.id, role: 'LEADER' as const, slot: 1, joinedAt: now, matureAt: now, aidPolicyChangedAt: now },
      { seasonId, clanId: clanA!.id, playerId: pA2!.id, role: 'MEMBER' as const, slot: 2, joinedAt: now, matureAt: now, aidPolicyChangedAt: now },
      { seasonId, clanId: clanB!.id, playerId: pB1!.id, role: 'LEADER' as const, slot: 1, joinedAt: now, matureAt: now, aidPolicyChangedAt: now },
      // Former member left clanB: must not add 5000 trophies or member count.
      { seasonId, clanId: clanB!.id, playerId: pLeft!.id, role: 'MEMBER' as const, slot: 2, joinedAt: now, matureAt: now, aidPolicyChangedAt: now, leftAt: now },
    ]);

    const res = await a1.call('GET', '/api/clans/leaderboard');
    expect(res.statusCode, res.body).toBe(200);
    const body = clanLeaderboardResponse.parse(res.json());
    expect(body.ranking).toBe('TROPHIES');
    expect(body.clans.map((c) => ({ rank: c.rank, tag: c.tag, members: c.memberCount, score: c.score }))).toEqual([
      { rank: 1, tag: 'VNG', members: 2, score: 750 },
      { rank: 2, tag: 'SOL', members: 1, score: 600 },
    ]);
  });

  it('keeps v1 seasons on DOMINION without km', async () => {
    const { db } = await testDb();
    await truncateAll(db);
    const clock = new FixedClock(new Date('2026-12-02T12:00:00.000Z'));
    const built = buildApp({ db, clock, env: testEnv({ ASTERA_ENGINE_MODE: 'v1' }), logger: pino({ level: 'silent' }) });
    await built.app.ready();
    clean = built.close;

    const { season } = await createSeason(db, { shardCode: 'EU-V1', seed: 1234, startsAt: clock.now(), playerCap: 20 });
    const account = await makeAccount(db, 'Classic');
    await joinSeason(db, account.id, season.id, clock);
    const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
    const authorization = `Bearer ${await tokens.issueAccess(account.id)}`;

    const res = await built.app.inject({ method: 'GET', url: '/api/leaderboard', headers: { authorization } });
    expect(res.statusCode, res.body).toBe(200);
    const body = leaderboardResponse.parse(res.json());
    expect(body.ranking).toBe('DOMINION');
    expect(body.ladder[0]!.km).toBeUndefined();
  });
});
