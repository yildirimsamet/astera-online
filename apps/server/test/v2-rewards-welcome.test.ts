import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { V2_WELCOME_WEEK } from '@astera/rules';
import { cosmeticEntitlements, miningRuns, missions, players, rewardGrants, v2Bases, v2GemLedger, v2Raids } from '../src/db/schema.js';
import { grantReward } from '../src/services/rewards.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const HOUR_MS = 3_600_000;

describe('Faz 4: v2 welcome week & milestone rewards', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;

  beforeEach(async () => {
    t = await v2App();
    me = await t.commander('Pioneer');
    expect((await me.call('GET', '/api/v2/base')).statusCode).toBe(200);
  });
  afterEach(async () => { await t.close(); });

  it('opens 7-day Welcome Week for any v2 account without a starter vessel, credits gems & cosmetics atomically and overflows KM 1 storage', async () => {
    const startView = await t.view(me);
    const startAlloy = startView.doc.econ.resources.ALLOY;
    const startGems = startView.doc.econ.gems;

    // 1. Eligible immediately without any starter vessel
    const viewRes = await me.call('GET', '/api/welcome');
    expect(viewRes.statusCode, viewRes.body).toBe(200);
    expect(viewRes.json()).toMatchObject({
      welcome: {
        opened: 0,
        box: 1,
        preview: { alloy: 1_000, crystal: 1_000, deuterium: 0, gems: 5 },
      },
    });

    // 2. Concurrent open of Box 1 succeeds exactly once
    const [r1, r2] = await Promise.all([
      me.call('POST', '/api/welcome/open', {}),
      me.call('POST', '/api/welcome/open', {}),
    ]);
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 409]);
    const ok = r1.statusCode === 200 ? r1 : r2;
    expect(ok.json()).toMatchObject({
      granted: { alloy: 1_000, crystal: 1_000, deuterium: 0, gems: 5 },
      welcome: { opened: 1, box: 2 },
    });

    // Resources overflow KM 1 storage cap (750 + 1000 = 1750 > 1000 cap) and gems landed in ledger
    const after1 = await t.view(me);
    expect(after1.doc.econ.resources.ALLOY).toBe(startAlloy + 1_000);
    expect(after1.doc.econ.gems).toBe(startGems + 5);

    const ledger1 = await t.db.select().from(v2GemLedger).where(and(
      eq(v2GemLedger.accountId, me.id),
      eq(v2GemLedger.reason, 'WELCOME_BOX'),
    ));
    expect(ledger1).toHaveLength(1);
    expect(ledger1[0]).toMatchObject({ delta: 5, ref: `welcome:${me.id}:1` });

    // 3. Refused while base is under attack
    t.later(V2_WELCOME_WEEK.gapHours * HOUR_MS + 1000);
    await t.db.update(v2Bases).set({ underAttackRaidId: randomUUID() }).where(eq(v2Bases.accountId, me.id));
    const blocked = await me.call('POST', '/api/welcome/open', {});
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json()).toMatchObject({ error: 'UNDER_ATTACK' });
    await t.db.update(v2Bases).set({ underAttackRaidId: null }).where(eq(v2Bases.accountId, me.id));

    // 4. Open boxes 2..7 across 20h intervals -> 53 total gems + ring-helios + engine-titan
    for (let box = 2; box <= 7; box++) {
      if (box > 2) t.later(V2_WELCOME_WEEK.gapHours * HOUR_MS + 1000);
      const res = await me.call('POST', '/api/welcome/open', {});
      expect(res.statusCode, `box ${String(box)}: ${res.body}`).toBe(200);
    }
    const after7 = await t.view(me);
    expect(after7.doc.econ.gems).toBe(startGems + 53);

    const skins = await t.db.select({ id: cosmeticEntitlements.cosmeticId }).from(cosmeticEntitlements)
      .where(eq(cosmeticEntitlements.accountId, me.id));
    expect(skins.map((s) => s.id).sort()).toEqual(['engine-titan', 'ring-helios']);

    // 8th open refused with WELCOME_DONE
    t.later(V2_WELCOME_WEEK.gapHours * HOUR_MS + 1000);
    const done = await me.call('POST', '/api/welcome/open', {});
    expect(done.statusCode).toBe(409);
    expect(done.json()).toMatchObject({ error: 'WELCOME_DONE' });
  });

  it('serves 6 v2 milestone chains, counts v2 progress, credits gems atomically on claim & claim-all and blocks UNDER_ATTACK', async () => {
    const row = await t.row(me);
    const [player] = await t.db.select({ id: players.id, seasonId: players.seasonId })
      .from(players).where(eq(players.accountId, me.id));
    const now = t.clock.now();

    // 1. Only the 6 v2 chains are returned
    const initial = await me.call('GET', '/api/rewards');
    expect(initial.statusCode, initial.body).toBe(200);
    const initialJson = initial.json<{ chains: { id: string; tiers: { id: string; gems?: number }[] }[]; claimable: number }>();
    expect(initialJson.chains.map((c) => c.id)).toEqual(['SOCIAL', 'CORE', 'RAID', 'MINE', 'PROBE', 'TROPHIES']);
    expect(initialJson.claimable).toBe(0);

    // 2. Seed v2 progress across all 6 chains: KM 2, trophies 250, 1 won raid (+ 1 lost 0-star raid that must NOT count),
    //    1 arrived asteroid mine, 1 probe mission, and SOCIAL grant.
    await t.db.update(v2Bases).set({ km: 2, trophies: 250 }).where(eq(v2Bases.accountId, me.id));
    const [m1, m2] = await t.db.insert(missions).values([
      { seasonId: player!.seasonId, ownerPlayerId: player!.id, originPlanetId: row.planetId, targetPlanetId: row.planetId, kind: 'attack', status: 'resolved', distance: 100, fuelPaid: 0, departAt: now, arriveAt: now, fleet: {} },
      { seasonId: player!.seasonId, ownerPlayerId: player!.id, originPlanetId: row.planetId, targetPlanetId: row.planetId, kind: 'attack', status: 'resolved', distance: 100, fuelPaid: 0, departAt: now, arriveAt: now, fleet: {} },
    ]).returning({ id: missions.id });
    await t.db.insert(v2Raids).values([
      {
        missionId: m1!.id, attackerAccountId: me.id, defenderAccountId: null,
        status: 'RESOLVED' as const, seed: 1, fleet: [], arrivesAt: now, orbitExpiresAt: now, resolvedAt: now,
        result: { stars: 2, percent: 65, loot: { ALLOY: 100, CRYSTAL: 100, DEUTERIUM: 0 }, trophies: 12, defenderTrophies: 0, survivors: [] },
      },
      {
        missionId: m2!.id, attackerAccountId: me.id, defenderAccountId: null,
        status: 'RESOLVED' as const, seed: 2, fleet: [], arrivesAt: now, orbitExpiresAt: now, resolvedAt: now,
        result: { stars: 0, percent: 10, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, trophies: 0, defenderTrophies: 0, survivors: [] },
      },
    ]);
    await t.db.insert(miningRuns).values({
      seasonId: player!.seasonId, planetId: row.planetId, ownerPlayerId: player!.id,
      targetKind: 'asteroid', asteroidIndex: 1, status: 'returning',
      craft: 1, holdEach: 100, interceptX: 0, interceptY: 0, interceptZ: 0,
      departAt: now, arriveAt: now, homeAt: now,
    });
    await t.db.insert(missions).values({
      seasonId: player!.seasonId, ownerPlayerId: player!.id, originPlanetId: row.planetId, targetPlanetId: row.planetId,
      kind: 'probe', status: 'resolved', distance: 100, fuelPaid: 0, departAt: now, arriveAt: now, fleet: {},
    });
    await grantReward(t.db, 'Pioneer', 'SOCIAL:1');

    const ready = (await me.call('GET', '/api/rewards')).json<{
      chains: { id: string; progress: number; tiers: { id: string; state: string; gems?: number }[] }[];
      claimable: number;
    }>();
    expect(ready.claimable).toBe(6);
    expect(ready.chains.find((c) => c.id === 'RAID')?.progress).toBe(1); // 0-star raid excluded!
    expect(ready.chains.find((c) => c.id === 'CORE')?.progress).toBe(2);
    expect(ready.chains.find((c) => c.id === 'TROPHIES')?.progress).toBe(250);

    // 3. Rejects v1-only tier IDs
    const badTier = await me.call('POST', '/api/rewards/claim', { id: 'PIRATE:1' });
    expect(badTier.statusCode).toBe(404);

    // 4. Blocks claim while UNDER_ATTACK
    await t.db.update(v2Bases).set({ underAttackRaidId: randomUUID() }).where(eq(v2Bases.accountId, me.id));
    const underAtk = await me.call('POST', '/api/rewards/claim', { id: 'CORE:2' });
    expect(underAtk.statusCode).toBe(409);
    expect(underAtk.json()).toMatchObject({ error: 'UNDER_ATTACK' });
    await t.db.update(v2Bases).set({ underAttackRaidId: null }).where(eq(v2Bases.accountId, me.id));

    // 5. Concurrent single claim of CORE:2 succeeds once and credits 5 gems
    const before = await t.view(me);
    const [c1, c2] = await Promise.all([
      me.call('POST', '/api/rewards/claim', { id: 'CORE:2' }),
      me.call('POST', '/api/rewards/claim', { id: 'CORE:2' }),
    ]);
    expect([c1.statusCode, c2.statusCode].sort()).toEqual([200, 400]);
    const okClaim = c1.statusCode === 200 ? c1 : c2;
    expect(okClaim.json()).toMatchObject({
      granted: { alloy: 150, crystal: 150, deuterium: 0, gems: 5 },
    });
    const afterOne = await t.view(me);
    expect(afterOne.doc.econ.gems).toBe(before.doc.econ.gems + 5);
    expect(afterOne.doc.econ.resources.ALLOY).toBe(before.doc.econ.resources.ALLOY + 150);

    // 6. Claim-all takes remaining 5 ready tiers (SOCIAL 15 + RAID 5 + MINE 3 + PROBE 5 + TROPHIES 5 = 33 gems)
    const allRes = await me.call('POST', '/api/rewards/claim-all', {});
    expect(allRes.statusCode, allRes.body).toBe(200);
    expect(allRes.json()).toMatchObject({
      count: 5,
      granted: { alloy: 13_600, crystal: 13_600, deuterium: 0, gems: 33 },
    });
    const afterAll = await t.view(me);
    expect(afterAll.doc.econ.gems).toBe(before.doc.econ.gems + 38);

    // Verify 6 separate MILESTONE_REWARD ledger entries
    const ledger = await t.db.select().from(v2GemLedger).where(and(
      eq(v2GemLedger.accountId, me.id),
      eq(v2GemLedger.reason, 'MILESTONE_REWARD'),
    ));
    expect(ledger).toHaveLength(6);
    expect(ledger.reduce((sum, r) => sum + r.delta, 0)).toBe(38);
  });

  it('leaves a reward taken at its old amount as it was, and pays gems alone for a probe', async () => {
    const row = await t.row(me);
    const now = t.clock.now();
    const [player] = await t.db.select({ id: players.id, seasonId: players.seasonId })
      .from(players).where(eq(players.accountId, me.id));
    await t.db.update(v2Bases).set({ km: 2 }).where(eq(v2Bases.accountId, me.id));
    // Taken before the amounts were cut (owner 2026-12-22): 1,000 + 1,000 for KM 2.
    await t.db.insert(rewardGrants).values({ playerId: player!.id, rewardId: 'CORE:2', alloy: 1_000, crystal: 1_000, claimedAt: now });
    await t.db.insert(missions).values({
      seasonId: player!.seasonId, ownerPlayerId: player!.id, originPlanetId: row.planetId, targetPlanetId: row.planetId,
      kind: 'probe', status: 'resolved', distance: 100, fuelPaid: 0, departAt: now, arriveAt: now, fleet: {},
    });
    const before = await t.view(me);

    const again = await me.call('POST', '/api/rewards/claim', { id: 'CORE:2' });
    expect(again.json()).toMatchObject({ error: 'REWARD_TAKEN' });
    const probe = await me.call('POST', '/api/rewards/claim', { id: 'PROBE:1' });
    expect(probe.statusCode, probe.body).toBe(200);
    expect(probe.json()).toMatchObject({ granted: { alloy: 0, crystal: 0, deuterium: 0, gems: 5 } });

    const after = await t.view(me);
    expect(after.doc.econ.resources).toEqual(before.doc.econ.resources);
    expect(after.doc.econ.gems).toBe(before.doc.econ.gems + 5);
    const [kept] = await t.db.select().from(rewardGrants).where(and(eq(rewardGrants.playerId, player!.id), eq(rewardGrants.rewardId, 'CORE:2')));
    expect(kept).toMatchObject({ alloy: 1_000, crystal: 1_000 });
  });

  it('excludes recalled asteroid runs from MINE and enemy returning probes from PROBE', async () => {
    const now = t.clock.now();
    const row = await t.row(me);
    const enemy = await t.commander('ProbeVisitor');
    expect((await enemy.call('GET', '/api/v2/base')).statusCode).toBe(200);
    const enemyRow = await t.row(enemy);
    const [myPlayer] = await t.db.select().from(players).where(eq(players.accountId, me.id));
    const [enemyPlayer] = await t.db.select().from(players).where(eq(players.accountId, enemy.id));

    // Seed 5 recalled mining runs (recalledAt != null) — must NOT count for MINE!
    await t.db.insert(miningRuns).values(Array.from({ length: 5 }, (_, i) => ({
      seasonId: myPlayer!.seasonId, planetId: row.planetId, ownerPlayerId: myPlayer!.id,
      targetKind: 'asteroid' as const, asteroidIndex: i + 1, status: 'done' as const,
      craft: 1, holdEach: 100, interceptX: 0, interceptY: 0, interceptZ: 0,
      departAt: now, arriveAt: now, recalledAt: now, homeAt: now,
    })));
    // Seed enemy probe outbound + return leg (return leg has originPlanetId = me.planetId & parentMissionId != null)
    const [enemyOut] = await t.db.insert(missions).values({
      seasonId: myPlayer!.seasonId, ownerPlayerId: enemyPlayer!.id,
      originPlanetId: enemyRow.planetId, targetPlanetId: row.planetId,
      kind: 'probe', status: 'resolved', distance: 100, fuelPaid: 0, departAt: now, arriveAt: now, fleet: {},
    }).returning({ id: missions.id });
    await t.db.insert(missions).values({
      seasonId: myPlayer!.seasonId, ownerPlayerId: enemyPlayer!.id,
      originPlanetId: row.planetId, targetPlanetId: enemyRow.planetId,
      parentMissionId: enemyOut!.id,
      kind: 'probe', status: 'resolved', distance: 100, fuelPaid: 0, departAt: now, arriveAt: now, fleet: {},
    });

    const view = (await me.call('GET', '/api/rewards')).json<{ chains: { id: string; progress: number }[] }>();
    expect(view.chains.find((c) => c.id === 'MINE')?.progress).toBe(0);
    expect(view.chains.find((c) => c.id === 'PROBE')?.progress).toBe(0);
  });
});
