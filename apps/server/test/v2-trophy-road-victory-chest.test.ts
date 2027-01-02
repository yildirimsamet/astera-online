import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TROPHY_ROAD_STOPS, victoryChestAdGems } from '@astera/rules/base2d';
import {
  cosmeticEntitlements,
  missions,
  planets,
  players,
  v2Bases,
  v2GemLedger,
  v2Raids,
  v2VictoryChestClaims,
} from '../src/db/schema.js';
import { AD_HANDLERS } from '../src/services/ads/adPlacements.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const DAY_MS = 86_400_000;

describe('Phase 1 (2.2a + 2.2b): Trophy Road & Daily PvP Victory Chest', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;
  let foe: Commander;

  beforeEach(async () => {
    t = await v2App(new Date(Date.UTC(2027, 0, 5, 10, 0, 0)));
    me = await t.commander('Valkyr');
    foe = await t.commander('Rival');
    expect((await me.call('GET', '/api/v2/base')).statusCode).toBe(200);
    expect((await foe.call('GET', '/api/v2/base')).statusCode).toBe(200);
  });
  afterEach(async () => { await t.close(); });

  const insertRaid = async (opts: {
    attacker: Commander;
    defenderAccountId: string | null;
    stars: number;
    quit?: boolean;
    at?: Date;
  }) => {
    const row = await t.row(opts.attacker);
    const [player] = await t.db.select({ id: players.id, seasonId: players.seasonId })
      .from(players).where(eq(players.accountId, opts.attacker.id));
    const when = opts.at ?? t.clock.now();
    const [m] = await t.db.insert(missions).values({
      seasonId: player!.seasonId, ownerPlayerId: player!.id, originPlanetId: row.planetId, targetPlanetId: row.planetId,
      kind: 'attack', status: 'resolved', distance: 100, fuelPaid: 0, departAt: when, arriveAt: when, fleet: {},
    }).returning({ id: missions.id });
    await t.db.insert(v2Raids).values({
      missionId: m!.id,
      attackerAccountId: opts.attacker.id,
      defenderAccountId: opts.defenderAccountId,
      status: 'RESOLVED',
      seed: 42,
      fleet: [],
      arrivesAt: when,
      orbitExpiresAt: when,
      resolvedAt: when,
      result: {
        stars: opts.stars,
        percent: opts.stars > 0 ? 60 : 12,
        loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 },
        ...(opts.quit ? { quit: true } : {}),
      },
    });
  };

  it('unlocks Trophy Road stops permanently via peakTrophies, grants 425 gems + capsules + 4 exclusive cosmetics, and prevents double-claim', async () => {
    // Player climbed to 3,000 peak trophies, then dropped to 1,200 live trophies -> all 10 stops stay claimable!
    await t.db.update(v2Bases)
      .set({ trophies: 1_200, peakTrophies: 3_000 })
      .where(eq(v2Bases.accountId, me.id));

    const startGems = (await t.view(me)).doc.econ.gems;
    const viewRes = await me.call('GET', '/api/v2/trophy-road');
    expect(viewRes.statusCode, viewRes.body).toBe(200);
    const view = viewRes.json<{ trophies: number; peakTrophies: number; rank: { id: string }; claimable: number; stops: { trophies: number; state: string }[] }>();
    expect(view.trophies).toBe(1_200);
    expect(view.peakTrophies).toBe(3_000);
    expect(view.rank.id).toBe('FLEET_COMMANDER');
    expect(view.claimable).toBe(10);

    // Concurrent double-claim on stop 500 succeeds exactly once
    const [r1, r2] = await Promise.all([
      me.call('POST', '/api/v2/trophy-road/claim', { stop: 500 }),
      me.call('POST', '/api/v2/trophy-road/claim', { stop: 500 }),
    ]);
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 409]);

    // Refused while under attack
    await t.db.update(v2Bases).set({ underAttackRaidId: randomUUID() }).where(eq(v2Bases.accountId, me.id));
    expect((await me.call('POST', '/api/v2/trophy-road/claim', { stop: 50 })).statusCode).toBe(409);
    await t.db.update(v2Bases).set({ underAttackRaidId: null }).where(eq(v2Bases.accountId, me.id));

    // Claim the remaining 9 stops
    for (const stop of TROPHY_ROAD_STOPS) {
      if (stop.trophies === 500) continue;
      const res = await me.call('POST', '/api/v2/trophy-road/claim', { stop: stop.trophies });
      expect(res.statusCode, `stop ${String(stop.trophies)}: ${res.body}`).toBe(200);
    }

    const after = await t.view(me);
    expect(after.doc.econ.gems).toBe(startGems + 425);
    expect(after.doc.capsules).toMatchObject({ RAGE: 1, MEND: 1 });

    const skins = await t.db.select({ id: cosmeticEntitlements.cosmeticId }).from(cosmeticEntitlements)
      .where(eq(cosmeticEntitlements.accountId, me.id));
    expect(skins.map((s) => s.id).sort()).toEqual(['engine-nova', 'flag-apex', 'planet-zenith', 'ring-admiral']);

    // Planet zenith auto-equipped on the empty world!
    const [home] = await t.db.select({ skinId: planets.equippedSkinId }).from(planets)
      .where(eq(planets.id, (await t.row(me)).planetId));
    expect(home?.skinId).toBe('planet-zenith');

    const ledger = await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.reason, 'TROPHY_ROAD'));
    expect(ledger).toHaveLength(10);
  });

  it('refuses locked or unknown Trophy Road stops cleanly', async () => {
    await t.db.update(v2Bases).set({ trophies: 40, peakTrophies: 40 }).where(eq(v2Bases.accountId, me.id));
    const locked = await me.call('POST', '/api/v2/trophy-road/claim', { stop: 50 });
    expect(locked.statusCode).toBe(400);
    expect(locked.json()).toMatchObject({ error: 'TROPHY_STOP_LOCKED' });

    const unknown = await me.call('POST', '/api/v2/trophy-road/claim', { stop: 777 });
    expect(unknown.statusCode).toBe(404);
    expect(unknown.json()).toMatchObject({ error: 'NO_SUCH_TROPHY_STOP' });
  });

  it('counts only real-player PvP stars (+1 for 0★ defense), guarantees Jackpot at 25th chest pity, resets next UTC day, and pays 1/day ad bonus', async () => {
    await t.db.update(v2Bases).set({ trophies: 1_000, peakTrophies: 1_000, victoryChestPity: 24 }).where(eq(v2Bases.accountId, me.id));

    // Neutral raid (3★) and early-quit real raid must NOT count
    await insertRaid({ attacker: me, defenderAccountId: null, stars: 3 });
    await insertRaid({ attacker: me, defenderAccountId: foe.id, stars: 0, quit: true });
    await insertRaid({ attacker: foe, defenderAccountId: me.id, stars: 0, quit: true });

    let view = (await me.call('GET', '/api/v2/victory-chest')).json<{ day: string; stars: number; state: string; preview: { gems: number; adGems: number }; adClaimed: boolean }>();
    expect(view.stars).toBe(0);
    expect(view.state).toBe('locked');
    expect(view.preview.gems).toBe(10);
    expect(view.preview.adGems).toBe(5);

    // Ad precondition refuses before chest is opened
    const preBefore = await t.db.transaction((tx) => AD_HANDLERS['v2.victory_chest'].precondition(tx, { accountId: me.id, playerId: null }, { day: view.day }, t.clock.now()));
    expect(preBefore).toBe('VICTORY_CHEST_LOCKED');

    // 2★ real-player raid + 1★ successful home defense (foe got 0★) = 3★!
    await insertRaid({ attacker: me, defenderAccountId: foe.id, stars: 2 });
    await insertRaid({ attacker: foe, defenderAccountId: me.id, stars: 0 });

    view = (await me.call('GET', '/api/v2/victory-chest')).json();
    expect(view.stars).toBe(3);
    expect(view.state).toBe('claimable');

    // Concurrent claim: pays once; pity=24 guarantees JACKPOT (3x guaranteed gems = 30 gems) and resets pity to 0!
    const beforeGems = (await t.view(me)).doc.econ.gems;
    const [c1, c2] = await Promise.all([
      me.call('POST', '/api/v2/victory-chest/claim', {}),
      me.call('POST', '/api/v2/victory-chest/claim', {}),
    ]);
    expect([c1.statusCode, c2.statusCode].sort()).toEqual([200, 409]);
    const ok = (c1.statusCode === 200 ? c1 : c2).json<{
      granted: { surprise: { kind: string }; total: { gems: number }; adGems: number };
      chest: { state: string; pity: number; adClaimed: boolean };
    }>();
    expect(ok.granted.surprise.kind).toBe('JACKPOT');
    expect(ok.granted.total.gems).toBe(30);
    expect(ok.chest.state).toBe('claimed');
    expect(ok.chest.pity).toBe(0);
    expect((await t.view(me)).doc.econ.gems).toBe(beforeGems + 30);

    // Rewarded ad bonus now passes precondition and pays rank adGems (+5) once
    const preAfter = await t.db.transaction((tx) => AD_HANDLERS['v2.victory_chest'].precondition(tx, { accountId: me.id, playerId: null }, { day: view.day }, t.clock.now()));
    expect(preAfter).toBeNull();

    const grantedAd = await t.db.transaction((tx) =>
      AD_HANDLERS['v2.victory_chest'].grant(tx, { accountId: me.id, playerId: null, watchId: 'watch-vc-1' }, { day: view.day }, t.clock.now()),
    );
    expect(grantedAd).toEqual({ kind: 'granted', outcome: { kind: 'gems', gems: victoryChestAdGems(1_000) } });
    expect((await t.view(me)).doc.econ.gems).toBe(beforeGems + 30 + 5);

    // Concurrent or duplicate grant on the same UTC day must void instead of double-paying
    const duplicateAd = await t.db.transaction((tx) =>
      AD_HANDLERS['v2.victory_chest'].grant(tx, { accountId: me.id, playerId: null, watchId: 'watch-vc-2' }, { day: view.day }, t.clock.now()),
    );
    expect(duplicateAd).toEqual({ kind: 'void', reason: 'AD_ALREADY_CLAIMED' });
    expect((await t.view(me)).doc.econ.gems).toBe(beforeGems + 30 + 5);

    const preTwice = await t.db.transaction((tx) => AD_HANDLERS['v2.victory_chest'].precondition(tx, { accountId: me.id, playerId: null }, { day: view.day }, t.clock.now()));
    expect(preTwice).toBe('AD_ALREADY_CLAIMED');

    // Verify claim row recorded adClaimedAt
    const [claimRow] = await t.db.select().from(v2VictoryChestClaims).where(eq(v2VictoryChestClaims.accountId, me.id));
    expect(claimRow?.adClaimedAt).not.toBeNull();

    // Next UTC day resets cleanly with 0★ and no streak penalty
    t.later(DAY_MS);
    const tomorrow = (await me.call('GET', '/api/v2/victory-chest')).json<{ stars: number; state: string; adClaimed: boolean }>();
    expect(tomorrow.stars).toBe(0);
    expect(tomorrow.state).toBe('locked');
    expect(tomorrow.adClaimed).toBe(false);
  });
});
