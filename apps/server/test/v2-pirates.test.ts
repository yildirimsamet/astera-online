import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MULTI_WORLD } from '@astera/rules';
import {
  ORBIT_MS, PIRATE_GAP_MS, PIRATE_STAY_MS, PIRATE_STRENGTHS, cargoHold, commanderBattleXp, maxCommanderLevel, pirateFleet, pirateLoot, pirateRoll, quickRaidsLeft,
  type ArmyShip, type BaseDoc,
} from '@astera/rules/base2d';
import { missions, planets, scheduledEvents, shards, v2PirateFleets, v2Raids } from '../src/db/schema.js';
import { openPirates, pirateKm } from '../src/services/v2/pirates.js';
import { quickRaidsOf } from '../src/services/v2/raidRules.js';
import { RAID_AUTO_FOUGHT_KIND, autoFoughtMessage, raidOrbitMessage } from '../src/services/v2/raidPush.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/** The roaming pirate fleets (owner 2026-12-26, docs/v2-buyume/faz-10-korsan-filosu.md §6 "Sunucu"). */
const MIN = 60_000, HOUR = 60 * MIN;
const amounts = z.object({ ALLOY: z.number(), CRYSTAL: z.number(), DEUTERIUM: z.number() });
const ship = z.object({ ship: z.string(), level: z.number(), hpLost: z.number() });
const pirateSchema = z.object({
  id: z.string(), name: z.string(), position: z.object({ x: z.number(), y: z.number(), z: z.number() }), km: z.number(), ships: z.array(ship), formation: z.string(), leavesAt: z.string(),
});
const galaxySchema = z.object({ planets: z.array(z.object({ id: z.string(), kind: z.string().optional() }).passthrough()), pirates: z.array(pirateSchema) });
const raidSchema = z.object({
  id: z.string(), role: z.string(), status: z.string(), planetId: z.string(), neutral: z.boolean().optional(), pirate: z.literal(true).optional(), busy: z.boolean(), aborted: z.string().nullable(),
  result: z.object({ commanderSurvived: z.boolean().optional(), commanderXp: z.number().optional(), won: z.boolean().optional(), stars: z.number().optional(), trophies: z.number().optional(), loot: amounts.optional(), homeAt: z.string().optional(), survivors: z.array(ship).optional() }).nullable(),
}).passthrough();
const scoutSchema = raidSchema.extend({ base: z.object({ layout: z.array(z.unknown()), loot: amounts, fieldOnly: z.literal(true), defence: z.object({ fleet: z.array(ship), formation: z.string() }) }) });
const battleSchema = raidSchema.extend({ base: z.object({ layout: z.array(z.unknown()), fieldOnly: z.literal(true), garrisons: z.array(z.object({ buildingId: z.string(), ships: z.array(ship) })) }) });

const many = (kind: ArmyShip['ship'], n: number, level = 4): ArmyShip[] => Array.from({ length: n }, () => ({ ship: kind, level, hpLost: 0 }));
const STRONG = [...many('SHIELD', 12), ...many('BOMBER', 16), ...many('SNIPER', 16)];
const ALL = { SHIELD: 12, BOMBER: 16, SNIPER: 16 };
const withKm = (km: number) => (doc: BaseDoc): BaseDoc => ({
  ...doc, research: { SHIELD: 4, BOMBER: 4, SNIPER: 4, SWARM: 4 },
  econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)) },
});

describe('roaming pirate fleets', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<typeof t.commander>>;
  let me: Commander, rival: Commander;

  beforeEach(async () => {
    t = await v2App();
    [me, rival] = [await t.commander('Raider'), await t.commander('Rival')];
    for (const who of [me, rival]) {
      await who.call('GET', '/api/v2/base');
      await t.setHome(who, { doc: withKm(3), army: STRONG, resources: { ALLOY: 10_000, CRYSTAL: 10_000, DEUTERIUM: 10_000 } });
    }
  });
  afterEach(async () => { await t.close(); });

  const open = async () => { await openPirates(t.db, t.clock, true); await t.tick(); };
  const fleets = () => t.db.select().from(v2PirateFleets).orderBy(v2PirateFleets.number);
  const galaxy = async (who = me) => galaxySchema.parse((await who.call('GET', '/api/galaxy')).json());
  const small = async () => {
    const row = (await fleets()).find((f) => f.strength === 'SMALL' && f.status === 'HERE');
    if (!row?.planetId || !row.leavesAt) throw new Error('no small fleet stands');
    return { ...row, planetId: row.planetId, leavesAt: row.leavesAt };
  };
  const launch = (who: Commander, targetPlanetId: string, fleet: Record<string, number>) => who.call('POST', '/api/fleet/launch', { targetPlanetId, fleet });
  const raidsOf = async (who: Commander) => z.array(raidSchema).parse((await who.call('GET', '/api/v2/raids')).json());
  /** Launched and waiting before the pirates. */
  const before = async (who: Commander, planetId: string, fleet: Record<string, number> = ALL) => {
    const launched = await launch(who, planetId, fleet);
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const [raid] = await raidsOf(who);
    return raid!;
  };
  const fight = async (who: Commander, raidId: string) => {
    expect((await who.call('POST', `/api/v2/raids/${raidId}/scout`)).statusCode).toBe(200);
    const committed = await who.call('POST', `/api/v2/raids/${raidId}/commit`, { plan: await t.plan(raidId) });
    expect(committed.statusCode, committed.body).toBe(200);
    t.later(10_000);
    const done = await who.call('POST', `/api/v2/raids/${raidId}/finish`, { commands: [] });
    expect(done.statusCode, done.body).toBe(200);
    return raidSchema.parse(done.json());
  };

  it('stand nowhere before the operator opens them; opening is dry unless told, and safe to repeat', async () => {
    await t.tick();
    expect((await galaxy()).pirates).toEqual([]);
    expect((await openPirates(t.db, t.clock, false))[0]?.opened).toEqual([...PIRATE_STRENGTHS]);
    expect(await fleets()).toEqual([]);
    expect((await openPirates(t.db, t.clock, true))[0]?.opened).toHaveLength(3);
    expect((await openPirates(t.db, t.clock, true))[0]?.opened).toEqual([]);
    await t.tick();
    expect((await openPirates(t.db, t.clock, false))[0]?.opened).toEqual([]);
    expect((await fleets()).map((f) => [f.strength, f.status])).toEqual(PIRATE_STRENGTHS.map((s) => [s, 'HERE']));
  });

  it('are seen whole by everybody, apart from the worlds: an installed client meets no kind it cannot read', async () => {
    const neutrals = (await galaxy()).planets.filter((p) => p.kind === 'NEUTRAL').length;
    await open();
    const mine = await galaxy(), theirs = await galaxy(rival);
    expect(mine.pirates).toEqual(theirs.pirates);
    expect(mine.planets.every((p) => p.kind === undefined || ['CAPITAL', 'COLONY', 'NEUTRAL'].includes(p.kind))).toBe(true);
    expect(mine.planets.filter((p) => p.kind === 'NEUTRAL')).toHaveLength(neutrals);
    const ids = new Set(mine.planets.map((p) => p.id));
    const rows = await fleets();
    for (const [i, seen] of mine.pirates.entries()) {
      const row = rows[i]!;
      expect(ids.has(seen.id)).toBe(false);
      expect(seen.ships).toEqual(pirateFleet(pirateKm(row), row.seed));
      expect(seen.km).toBe(pirateRoll(row.strength, row.seed).km);
      const stay = Date.parse(seen.leavesAt) - t.clock.now().getTime();
      expect(stay).toBeGreaterThanOrEqual(PIRATE_STAY_MS.min);
      expect(stay).toBeLessThanOrEqual(PIRATE_STAY_MS.max);
    }
    // They stand on free addresses, never on the commanders' own.
    const worlds = await t.db.select({ slot: planets.slotIndex, kind: planets.kind }).from(planets);
    expect(new Set(worlds.map((w) => w.slot)).size).toBe(worlds.length);
    expect(worlds.filter((w) => w.kind === 'PIRATE').every((w) => w.slot >= MULTI_WORLD.capitalSlots)).toBe(true);
  });

  it('leave when their time is over, give their address back, and the next of that strength comes an hour or more later, elsewhere', async () => {
    await open();
    const first = await small();
    t.clock.set(new Date(first.leavesAt.getTime() - 1000));
    await t.tick();
    expect((await small()).id).toBe(first.id);
    t.clock.set(first.leavesAt);
    await t.tick();
    const rows = (await fleets()).filter((f) => f.strength === 'SMALL');
    expect(rows.map((f) => f.status)).toEqual(['GONE', 'COMING']);
    const gap = rows[1]!.opensAt.getTime() - first.leavesAt.getTime();
    expect(gap).toBeGreaterThanOrEqual(PIRATE_GAP_MS.min);
    expect(gap).toBeLessThanOrEqual(PIRATE_GAP_MS.max);
    const [world] = await t.db.select().from(planets).where(eq(planets.id, first.planetId));
    expect(world).toMatchObject({ kind: 'PIRATE', slotIndex: -first.number });
    expect((await galaxy()).pirates.some((p) => p.id === first.planetId)).toBe(false);
    t.clock.set(rows[1]!.opensAt);
    await t.tick();
    const next = await small();
    expect(next.id).toBe(rows[1]!.id);
    expect(next.planetId).not.toBe(first.planetId);
  });

  it('nothing piles up while the server is down: three at most, each for its whole stay from the day it is back', async () => {
    await open();
    t.later(5 * 24 * HOUR);
    await t.tick();
    expect((await fleets()).filter((f) => f.status === 'HERE')).toEqual([]);
    t.later(4 * HOUR);
    await t.tick();
    await t.tick();
    const standing = (await fleets()).filter((f) => f.status === 'HERE');
    expect(standing).toHaveLength(3);
    for (const f of standing) expect(f.leavesAt!.getTime()).toBe(t.clock.now().getTime() + pirateRoll(f.strength, f.seed).stayMs);
    expect(await fleets()).toHaveLength(6);
  });

  it('beating them gives the Commander Ship what a destroyed base of their level gives, losing nothing; it flies home with the fleet', async () => {
    const ship = { hull: 'AKINCI' as const, level: 1, xp: 0 };
    await t.setHome(me, { doc: (d) => { const at4 = withKm(4)(d); return { ...at4, commander: ship, econ: { ...at4.econ, buildings: [...at4.econ.buildings, { id: 'runway', type: 'COMMAND_PAD', level: 1 }] } }; } });
    await open();
    const target = await small();
    const done = await fight(me, (await before(me, target.planetId)).id);
    expect(done.result).toMatchObject({ won: true, commanderSurvived: true });
    const xp = commanderBattleXp({ mode: 'PIRATE', attackerKm: 4, defenderKm: pirateKm(target), destructionPct: 100, stars: 1, commanderSurvived: true });
    expect(xp).toBeGreaterThan(0);
    expect(done.result).toMatchObject({ commanderXp: xp });
    expect((await t.view(me)).doc).toMatchObject({ commander: { ...ship, xp }, commanderAway: true });
  });

  it('a ship as high as its Command Center allows learns nothing, and its battle says so (phase 14, B2)', async () => {
    const top = { hull: 'AKINCI' as const, level: maxCommanderLevel(4), xp: 0 };
    await t.setHome(me, { doc: (d) => { const at4 = withKm(4)(d); return { ...at4, commander: top, econ: { ...at4.econ, buildings: [...at4.econ.buildings, { id: 'runway', type: 'COMMAND_PAD', level: 1 }] } }; } });
    await open();
    const done = await fight(me, (await before(me, (await small()).planetId)).id);
    expect(done.result).toMatchObject({ won: true, commanderXp: 0 });
    expect((await t.view(me)).doc.commander).toEqual(top);
  });

  it('a won battle is the field alone: the hold is taken, no star and no trophy, the fleet is gone and its record stays', async () => {
    await open();
    const target = await small(), km = pirateKm(target);
    const trophies = (await t.row(me)).trophies;
    const raid = await before(me, target.planetId);
    expect(raid).toMatchObject({ status: 'ORBIT_READY', neutral: true, pirate: true, busy: false, planetId: target.planetId });
    const scout = scoutSchema.parse((await me.call('POST', `/api/v2/raids/${raid.id}/scout`)).json());
    expect(scout.base).toMatchObject({ layout: [], loot: pirateLoot(km, 3).total, defence: { fleet: target.ships } });
    const battle = battleSchema.parse((await me.call('POST', `/api/v2/raids/${raid.id}/commit`, { plan: await t.plan(raid.id) })).json());
    expect(battle.base.layout).toEqual([]);
    expect(battle.base.garrisons).toHaveLength(1);
    t.later(10_000);
    const done = raidSchema.parse((await me.call('POST', `/api/v2/raids/${raid.id}/finish`, { commands: [] })).json());
    expect(done.status).toBe('RESOLVED');
    expect(done.result).toMatchObject({ won: true });
    expect(done.result).not.toHaveProperty('stars');
    expect(done.result).not.toHaveProperty('trophies');
    const hold = cargoHold(1), offer = pirateLoot(km, 3).total;
    expect(done.result!.loot).toEqual({ ALLOY: Math.min(hold.ALLOY, offer.ALLOY), CRYSTAL: Math.min(hold.CRYSTAL, offer.CRYSTAL), DEUTERIUM: Math.min(hold.DEUTERIUM, offer.DEUTERIUM) });
    expect((await t.row(me)).trophies).toBe(trophies);
    expect((await fleets()).filter((f) => f.strength === 'SMALL').map((f) => f.status)).toEqual(['BEATEN', 'COMING']);
    expect((await galaxy()).pirates).toHaveLength(2);

    const log = z.array(raidSchema).parse((await me.call('GET', '/api/v2/raids/log')).json());
    expect(log[0]).toMatchObject({ id: raid.id, neutral: true, pirate: true });
    const replay = (await me.call('GET', `/api/v2/raids/${raid.id}/replay`)).json<Record<string, unknown>>();
    expect(replay).toMatchObject({ replayable: true, pirate: true, fieldOnly: true, layout: [] });
    // It is a raid of the day, and none of the three quick first raids.
    expect(await quickRaidsOf(t.db, { accountId: me.id, km: 1 })).toBe(quickRaidsLeft(0, 1));
    const jobs = (await me.call('GET', '/api/daily-quests')).json<{ quests: { id: string; progress: number }[] }>();
    expect(jobs.quests.find((j) => j.id === 'RAID')?.progress).toBe(1);

    // The loot lands at home as any raid's.
    await t.setHome(me, { resources: { ALLOY: 0 } });
    const was = (await t.view(me)).doc.econ.resources.ALLOY;
    t.clock.set(new Date(done.result!.homeAt!));
    await t.tick();
    expect((await t.view(me)).doc.econ.resources.ALLOY).toBeGreaterThan(was);
  });

  it('a lost battle costs the pirates what it killed, for the next commander too; the hold stays as full, the rest are whole again', async () => {
    await open();
    const target = await small();
    await t.db.update(v2PirateFleets).set({ ships: [...many('GUARDIAN', 6, 6), ...many('SNIPER', 12, 6), ...many('SWARM', 12, 1)] }).where(eq(v2PirateFleets.id, target.id));
    const raid = await before(me, target.planetId, { SHIELD: 6, BOMBER: 8, SNIPER: 8 });
    const done = await fight(me, raid.id);
    expect(done.result).toMatchObject({ won: false, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } });
    const left = await small();
    expect(left.ships.length).toBeGreaterThan(0);
    expect(left.ships.length).toBeLessThan(30);
    expect(left.ships.every((s) => s.hpLost === 0)).toBe(true);
    const seen = (await galaxy(rival)).pirates.find((p) => p.id === target.planetId);
    expect(seen?.ships).toEqual(left.ships);
    const next = await before(rival, target.planetId);
    const scout = scoutSchema.parse((await rival.call('POST', `/api/v2/raids/${next.id}/scout`)).json());
    expect(scout.base.defence.fleet).toEqual(left.ships);
    expect(scout.base.loot).toEqual(pirateLoot(pirateKm(target), 3).total);
  });

  it('with nobody left on either side the raider has lost, the pirates are gone and nothing is taken', async () => {
    await open();
    const target = await small();
    await t.db.update(v2PirateFleets).set({ ships: many('SWARM', 1, 1), seed: target.seed - (target.seed % 4) }).where(eq(v2PirateFleets.id, target.id));
    await t.setHome(me, { doc: (doc) => ({ ...doc, research: {} }), army: many('SWARM', 1, 1) });
    const raid = await before(me, target.planetId, { SWARM: 1 });
    const done = await fight(me, raid.id);
    expect(done.result).toMatchObject({ won: false, survivors: [], loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } });
    expect((await fleets()).find((f) => f.id === target.id)?.status).toBe('BEATEN');
  });

  it('one attacker at a time: of two launches at once one leaves', async () => {
    await open();
    const { planetId } = await small();
    const both = await Promise.all([launch(me, planetId, ALL), launch(rival, planetId, ALL)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.statusCode === 409)!.json()).toMatchObject({ error: 'TARGET_UNDER_ATTACK' });
  });

  it('a flight that would arrive after they leave is refused, nothing spent; the reason carries the hour', async () => {
    await open();
    const { id, planetId } = await small();
    const leavesAt = new Date(t.clock.now().getTime() + MIN);
    await t.db.update(v2PirateFleets).set({ leavesAt }).where(eq(v2PirateFleets.id, id));
    const was = (await t.view(me)).doc.econ.resources.DEUTERIUM;
    const refused = await launch(me, planetId, ALL);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toMatchObject({ error: 'PIRATES_LEAVE_FIRST', params: { until: leavesAt.toISOString() } });
    expect((await t.view(me)).doc.econ.resources.DEUTERIUM).toBe(was);
    t.clock.set(leavesAt);
    await t.tick();
    expect((await launch(me, planetId, ALL)).json()).toMatchObject({ error: 'PIRATES_GONE' });
  });

  it('their hour comes while a fleet waits before them: they stay until it is over, and nobody else may leave for them', async () => {
    await open();
    const target = await small();
    const raid = await before(me, target.planetId, { SNIPER: 1 });
    const leavesAt = new Date(t.clock.now().getTime() + 1000);
    await t.db.update(v2PirateFleets).set({ leavesAt }).where(eq(v2PirateFleets.id, target.id));
    t.later(2 * MIN);
    await t.tick();
    expect((await small()).id).toBe(target.id);
    expect((await fight(me, raid.id)).result).toMatchObject({ won: false });
    expect((await launch(rival, target.planetId, ALL)).json()).toMatchObject({ error: 'PIRATES_LEAVE_FIRST' });
    await t.tick();
    expect((await fleets()).find((f) => f.id === target.id)?.status).toBe('GONE');
  });

  it('a flight that grew longer after its launch turns home as they leave, whole', async () => {
    await open();
    const target = await small();
    expect((await launch(me, target.planetId, ALL)).statusCode).toBe(200);
    await t.db.update(missions).set({ arriveAt: new Date(target.leavesAt.getTime() + HOUR) }).where(eq(missions.targetPlanetId, target.planetId));
    t.clock.set(target.leavesAt);
    await t.tick();
    expect((await fleets()).find((f) => f.id === target.id)?.status).toBe('GONE');
    const [flight] = await t.db.select().from(missions).where(and(eq(missions.targetPlanetId, target.planetId), eq(missions.kind, 'attack')));
    expect(flight!.recalledAt?.getTime()).toBe(target.leavesAt.getTime());
  });

  it('a fleet nobody commands attacks on its own; its push names pirates, a win and no star', async () => {
    await open();
    const target = await small();
    const raid = await before(me, target.planetId);
    t.later(ORBIT_MS);
    await t.tick();
    const [begun] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raid.id));
    expect(begun).toMatchObject({ status: 'ACTIVE', auto: true, snapshot: { fieldOnly: true } });
    t.clock.set(begun!.ttlAt!);
    await t.tick();
    const [over] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raid.id));
    expect(over).toMatchObject({ status: 'RESOLVED', result: { won: true } });
    const pushes = await t.db.select().from(scheduledEvents).where(eq(scheduledEvents.dedupeKey, `${RAID_AUTO_FOUGHT_KIND}:${raid.missionId as string}`));
    expect(pushes).toHaveLength(1);
    expect((await fleets()).find((f) => f.id === target.id)?.status).toBe('BEATEN');
  });

  it('called home from before them, the fleet comes back whole and the pirates stand as they were', async () => {
    await open();
    const target = await small();
    const raid = await before(me, target.planetId);
    const back = raidSchema.parse((await me.call('POST', `/api/v2/raids/${raid.id}/abort`)).json());
    expect(back).toMatchObject({ status: 'TURNED', aborted: 'RECALLED', pirate: true });
    expect((await small()).ships).toEqual(target.ships);
  });

  it('nothing but a fleet is sent at them', async () => {
    await open();
    const { planetId } = await small();
    expect((await me.call('POST', '/api/intel/probe', { targetPlanetId: planetId })).statusCode).toBe(409);
  });

  it('a flight at them is a point in the sky to everybody else; which world is under attack is told apart, as over any base', async () => {
    await open();
    const { planetId } = await small();
    const launched = (await launch(me, planetId, ALL)).json<{ arriveAt: string }>();
    t.clock.set(new Date((t.clock.now().getTime() + Date.parse(launched.arriveAt)) / 2));
    const seen = await rival.call('GET', '/api/galaxy/traffic');
    expect(seen.statusCode).toBe(200);
    const { contacts, underAttack } = seen.json<{ contacts: unknown[]; underAttack: string[] }>();
    expect(contacts.length).toBeGreaterThan(0);
    expect(JSON.stringify(contacts)).not.toContain(planetId);
    expect(underAttack).toContain(planetId);
  });

  it('a new galaxy has them too once they are open', async () => {
    await open();
    await t.db.update(shards).set({ playerCap: 2 });
    const third = await t.commander('Third');
    await third.call('GET', '/api/v2/base');
    const seasonsWith = new Set((await fleets()).map((f) => f.seasonId));
    expect(seasonsWith.size).toBe(2);
    await t.tick();
    expect((await t.db.select().from(v2PirateFleets).where(inArray(v2PirateFleets.status, ['HERE'])))).toHaveLength(6);
  });
});

it('the pushes name a pirate fleet in six languages, without an orbit, a star or a base', () => {
  const said = (['tr', 'en', 'de', 'fr', 'es', 'ja'] as const).flatMap((locale) => [
    raidOrbitMessage('raid_orbit_ready', locale, 'Pirates-7', 'm', 'p'), raidOrbitMessage('raid_orbit_ready', locale, 'Pirates-7', 'm', 'p', true), raidOrbitMessage('raid_orbit_last', locale, 'Pirates-7', 'm', 'p'),
    autoFoughtMessage(locale, { target: 'Pirates-7', stars: 0, won: true, loot: true }, 'm', 'p'), autoFoughtMessage(locale, { target: 'Pirates-7', stars: 0, won: false, loot: false }, 'm', 'p'),
  ].map(({ title, body }) => `${title} ${body}`));
  expect(new Set(said).size).toBe(30);
  for (const text of said) expect(text).not.toMatch(/Pirates-7|\{|[Oo]rbit|órbita|yörünge|軌道|yıldız|star|Stern|estrella|étoile|星|üs |base|Basis|基地/);
  expect(said[0]).toBe('Filon savaşa hazır Korsan filosunun karşısında, saldırı emrini bekliyor.');
  expect(said[3]).toBe('Filon savaştı ve kazandı Hedef: Korsan filosu. Ganimet yolda.');
});
