import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clanMemberships, clans, players, v2Bases } from '../src/db/schema.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * Faz 3A: In v2 base galaxies, map podium crowns (#1/#2/#3) and every clan surface
 * (directory, public profile, own clan view, clan strength) must rank and score by
 * v2 trophies instead of stale v1 Dominion (which stays 0 in v2).
 */
describe('v2 trophy scoring consistency across galaxy podium and clans', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let a: Commander;
  let b: Commander;
  let c: Commander;
  let d: Commander;

  beforeEach(async () => {
    t = await v2App();
    [a, b, c, d] = [
      await t.commander('Alpha'),
      await t.commander('Bravo'),
      await t.commander('Charlie'),
      await t.commander('Delta'),
    ];
    for (const who of [a, b, c, d]) {
      expect((await who.call('GET', '/api/v2/base')).statusCode).toBe(200);
    }
  });
  afterEach(async () => { await t.close(); });

  it('assigns galaxy map podium crowns (#1/#2/#3) by v2 trophies and km, ignoring v1 Dominion', async () => {
    // Give Alpha highest v1 Dominion, but lowest v2 trophies; give Delta/Charlie/Bravo the top 3 v2 trophies.
    await t.db.update(players).set({ dominionTaken: 99_999 }).where(eq(players.accountId, a.id));
    await t.db.update(v2Bases).set({ trophies: 50, km: 2 }).where(eq(v2Bases.accountId, a.id));
    await t.db.update(v2Bases).set({ trophies: 420, km: 3 }).where(eq(v2Bases.accountId, b.id));
    await t.db.update(v2Bases).set({ trophies: 420, km: 5 }).where(eq(v2Bases.accountId, c.id));
    await t.db.update(v2Bases).set({ trophies: 880, km: 4 }).where(eq(v2Bases.accountId, d.id));

    const res = await a.call('GET', '/api/galaxy');
    expect(res.statusCode, res.body).toBe(200);
    const { planets } = res.json<{
      planets: { id: string; dominionRank?: 1 | 2 | 3 }[];
    }>();
    const rankOf = async (who: Commander) => {
      const id = (await t.row(who)).planetId;
      return planets.find((p) => p.id === id)?.dominionRank;
    };

    expect(await rankOf(d)).toBe(1);
    expect(await rankOf(c)).toBe(2); // tied on 420 trophies with Bravo, wins tie-break on KM 5 > KM 3
    expect(await rankOf(b)).toBe(3);
    expect(await rankOf(a)).toBeUndefined();
  });

  it('scores and sorts clan directory, public profile, own clan view and clan strength by v2 member trophies', async () => {
    const now = t.clock.now();
    const loadPlayer = async (who: { id: string }) => {
      const [row] = await t.db.select({ id: players.id, seasonId: players.seasonId })
        .from(players).where(eq(players.accountId, who.id));
      return row!;
    };
    const [pA, pB, pC] = await Promise.all([loadPlayer(a), loadPlayer(b), loadPlayer(c)]);
    const seasonId = pA.seasonId;

    // Clan 1 (Alpha): created first, high v1 dominion on clan row, low v2 trophies (100).
    // Clan 2 (Bravo + Charlie): created second, 0 v1 dominion, higher v2 trophies (350 + 250 = 600).
    await t.db.update(v2Bases).set({ trophies: 100 }).where(eq(v2Bases.accountId, a.id));
    await t.db.update(v2Bases).set({ trophies: 350 }).where(eq(v2Bases.accountId, b.id));
    await t.db.update(v2Bases).set({ trophies: 250 }).where(eq(v2Bases.accountId, c.id));

    const [clan1] = await t.db.insert(clans).values({
      seasonId, name: 'OldGuard', nameKey: 'oldguard', tag: 'OLD', description: 'v1', recruiting: true,
      dominionTaken: 50_000, createdAt: now,
    }).returning();
    const [clan2] = await t.db.insert(clans).values({
      seasonId, name: 'StarVanguard', nameKey: 'starvanguard', tag: 'STR', description: 'v2', recruiting: true,
      dominionTaken: 0, createdAt: new Date(now.getTime() + 1000),
    }).returning();

    await t.db.insert(clanMemberships).values([
      { clanId: clan1!.id, playerId: pA.id, seasonId, role: 'LEADER', slot: 1, joinedAt: now, matureAt: now, aidPolicyChangedAt: now },
      { clanId: clan2!.id, playerId: pB.id, seasonId, role: 'LEADER', slot: 1, joinedAt: now, matureAt: now, aidPolicyChangedAt: now },
      { clanId: clan2!.id, playerId: pC.id, seasonId, role: 'MEMBER', slot: 2, joinedAt: now, matureAt: now, aidPolicyChangedAt: now },
    ]);

    // 1. Public directory: StarVanguard (600) ranks above OldGuard (100).
    const dirRes = await d.call('GET', '/api/clans');
    expect(dirRes.statusCode, dirRes.body).toBe(200);
    const dir = dirRes.json<{ clans: { id: string; score: number }[] }>();
    expect(dir.clans.map((x) => ({ id: x.id, score: x.score }))).toEqual([
      { id: clan2!.id, score: 600 },
      { id: clan1!.id, score: 100 },
    ]);

    // 2. Public clan profile: clan score 600, members carry their v2 trophies (350, 250).
    const pubRes = await d.call('GET', `/api/clans/${clan2!.id}`);
    expect(pubRes.statusCode, pubRes.body).toBe(200);
    const pub = pubRes.json<{ score: number; members: { playerId: string; dominion: number }[] }>();
    expect(pub.score).toBe(600);
    expect(pub.members.map((m) => ({ playerId: m.playerId, dominion: m.dominion }))).toEqual([
      { playerId: pB.id, dominion: 350 },
      { playerId: pC.id, dominion: 250 },
    ]);

    // 3. Own clan view (/api/clan/me): score is 600, not 0.
    const meRes = await b.call('GET', '/api/clan/me');
    expect(meRes.statusCode, meRes.body).toBe(200);
    expect(meRes.json<{ clan: { score: number } }>().clan.score).toBe(600);

    // 4. Clan strength (/api/clan/strength): totals & members report v2 trophies.
    const strRes = await b.call('GET', '/api/clan/strength');
    expect(strRes.statusCode, strRes.body).toBe(200);
    const str = strRes.json<{
      totals: { clanDominion: number; memberDominion: number };
      members: { playerId: string; dominion: number }[];
    }>();
    expect(str.totals.clanDominion).toBe(600);
    expect(str.totals.memberDominion).toBe(600);
    expect(str.members.map((m) => ({ playerId: m.playerId, dominion: m.dominion }))).toEqual([
      { playerId: pB.id, dominion: 350 },
      { playerId: pC.id, dominion: 250 },
    ]);
  });

  it('founds a v2 clan at KM 3 (not KM 7), blocks UNDER_ATTACK, creates level null, and debits v2_bases', async () => {
    const postCreate = (key: string) => t.app.inject({
      method: 'POST', url: '/api/clan/create',
      headers: { ...a.headers, 'idempotency-key': key },
      payload: { name: 'Vanguard Three', tag: 'VG3', description: 'v2', recruiting: true },
    });
    // At KM 1: creationState reports requiredCoreLevel = 3 (v2 KM 3), founding fails with CLAN_CORE_REQUIRED.
    const homeBefore = (await a.call('GET', '/api/clan/me')).json<{ creation: { coreLevel: number; requiredCoreLevel: number } }>();
    expect(homeBefore.creation.requiredCoreLevel).toBe(3);

    const tooLow = await postCreate('clan-low-0001');
    expect(tooLow.statusCode, tooLow.body).toBe(409);
    expect(tooLow.json()).toMatchObject({ error: 'CLAN_CORE_REQUIRED' });

    // Upgrade to KM 3 with 3,000 Alloy / 2,000 Crystal
    await t.setHome(a, {
      doc: (doc) => ({
        ...doc,
        econ: {
          ...doc.econ,
          buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 3 } : b)),
          resources: { ALLOY: 3_000, CRYSTAL: 2_000, DEUTERIUM: 50 },
        },
      }),
    });

    // Blocked while UNDER_ATTACK
    await t.db.update(v2Bases).set({ underAttackRaidId: '00000000-0000-4000-8000-000000000099' }).where(eq(v2Bases.accountId, a.id));
    const blocked = await postCreate('clan-atk-0002');
    expect(blocked.statusCode, blocked.body).toBe(409);
    expect(blocked.json()).toMatchObject({ error: 'UNDER_ATTACK' });
    await t.db.update(v2Bases).set({ underAttackRaidId: null }).where(eq(v2Bases.accountId, a.id));

    // Succeeds at KM 3, creates clan with level = null (no v1 war level), debits 2,000 A / 1,000 C from v2_bases
    const ok = await postCreate('clan-ok-0003');
    expect(ok.statusCode, ok.body).toBe(200);
    const createdClanId = ok.json<{ clanId: string }>().clanId;
    const [clanRow] = await t.db.select({ level: clans.level }).from(clans).where(eq(clans.id, createdClanId));
    expect(clanRow?.level).toBeNull();
    const baseAfter = await t.view(a);
    expect(baseAfter.doc.econ.resources.ALLOY).toBe(1_000);
    expect(baseAfter.doc.econ.resources.CRYSTAL).toBe(1_000);
  });
});
