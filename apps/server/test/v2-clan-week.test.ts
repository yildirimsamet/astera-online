import { and, eq, isNull } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clanStepNeeds, clanStepReward, type BaseDoc } from '@astera/rules/base2d';
import { challengeWeek, challengeWindow } from '@astera/rules/siege2d';
import { clanBadgeSchema } from '../../web/src/api/schemas.js';
import { clanWeekSchema, clanWeekTakenSchema } from '../../web/src/api/v2Schemas.js';
import { clanMemberships, clans, miningRuns, missions, planets, v2Bases, v2ClanWeekClaims, v2ClanWeeks, v2GemLedger, v2Raids, type V2RaidResult } from '../src/db/schema.js';
import { TEST_DATABASE_URL, testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

/**
 * THE CLAN'S WEEK (owner 2026-12-26, docs/v2-buyume/faz-13-klan-haftasi.md): the members' raids, flights and probes fill one
 * pool from Monday 09:00 in Türkiye; each step it fills pays everybody who did something, a full week raises the clan a level.
 */
type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const WEEK = challengeWeek(Date.UTC(2026, 11, 28, 6));
const { startsAt: MONDAY, endsAt: NEXT } = challengeWindow(WEEK);
const NOW = MONDAY + DAY + 6 * HOUR; // Tuesday noon, UTC.
const FOUGHT: V2RaidResult = { stars: 1, percent: 60, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } };

const listener = postgres(TEST_DATABASE_URL, { max: 1 });
let heard: { playerId?: string; kind: string }[] = [];
await listener.listen('astera_events', (payload) => { heard.push(JSON.parse(payload) as (typeof heard)[number]); });
let t: App;
let seasonId: string, clanId: string;
const player = new Map<string, string>();
beforeEach(async () => { t = await v2App(new Date(NOW)); player.clear(); clanId = ''; });
afterEach(async () => { await t.close(); });
afterAll(async () => { await listener.end(); await (await testDb()).close(); });

const home = async (who: Commander) => (await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!;
const grown = (doc: BaseDoc): BaseDoc => ({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'LAUNCH_PAD'), { id: 'pad', type: 'LAUNCH_PAD' as const, level: 2 }] } });
const seat = async (name: string, at = MONDAY - DAY, more: Partial<typeof clanMemberships.$inferInsert> = {}, into = clanId) => {
  const taken = (await t.db.select({ slot: clanMemberships.slot }).from(clanMemberships).where(and(eq(clanMemberships.clanId, into), isNull(clanMemberships.leftAt)))).map((m) => m.slot);
  const slot = [0, 1, 2, 3, 4].find((k) => !taken.includes(k))!;
  await t.db.insert(clanMemberships).values({ seasonId, clanId: into, playerId: player.get(name)!, slot, role: taken.length === 0 ? 'LEADER' : 'MEMBER', joinedAt: new Date(at), matureAt: new Date(at), aidPolicyChangedAt: new Date(at), ...more });
};
const found = async (tag: string, at = MONDAY - 10 * DAY) => (await t.db.insert(clans).values({ seasonId, name: `Clan ${tag}`, nameKey: `clan ${tag.toLowerCase()}`, tag, createdAt: new Date(at) }).returning())[0]!.id;
/** A commander on a base whose rocket has a level 2 pad, in the clan since before the week unless said. */
const commander = async (name: string, joined: number | null = MONDAY - DAY): Promise<Commander> => {
  const who = await t.commander(name);
  await who.call('GET', '/api/v2/base');
  await t.setHome(who, { doc: grown });
  const planet = await home(who);
  player.set(name, planet.controllerPlayerId!);
  seasonId = planet.seasonId;
  if (clanId === '') clanId = await found('MAT');
  if (joined !== null) await seat(name, joined);
  return who;
};
const leave = (name: string, at = t.clock.now().getTime()) => t.db.update(clanMemberships).set({ leftAt: new Date(at) }).where(and(eq(clanMemberships.playerId, player.get(name)!), isNull(clanMemberships.leftAt)));

/** The rows a raid, a dug rock and a probe leave. */
const flight = async (who: Commander, kind: 'probe' | 'attack', at: number, more: Partial<typeof missions.$inferInsert> = {}) => {
  const from = await home(who);
  return (await t.db.insert(missions).values({ fuelPaid: 0, seasonId, kind, status: 'resolved', ownerPlayerId: from.controllerPlayerId!, originPlanetId: from.id, targetPlanetId: from.id,
    fleet: kind === 'probe' ? {} : { SWARM: 1 }, distance: 1, departAt: new Date(at), arriveAt: new Date(at), ...more }).returning())[0]!;
};
const raids = async (who: Commander, n: number, at = NOW - HOUR, more: Partial<typeof v2Raids.$inferInsert> = {}) => {
  for (let i = 0; i < n; i++) {
    const when = new Date(at), mission = await flight(who, 'attack', at - HOUR);
    await t.db.insert(v2Raids).values({ missionId: mission.id, attackerAccountId: who.id, defenderAccountId: null, status: 'RESOLVED', seed: 7, fleet: [], arrivesAt: when, orbitExpiresAt: when, resolvedAt: when, result: FOUGHT, ...more });
  }
};
const mined = async (who: Commander, at = NOW - HOUR, more: Partial<typeof miningRuns.$inferInsert> = {}) => {
  const from = await home(who);
  await t.db.insert(miningRuns).values({ seasonId, planetId: from.id, ownerPlayerId: from.controllerPlayerId, asteroidIndex: 1, craft: 1, holdEach: 700, interceptX: 0, interceptY: 0, interceptZ: 0,
    status: 'returning', departAt: new Date(at - HOUR), arriveAt: new Date(at), minedAlloy: 5, ...more });
};
/** Six neutral raids a day (the day's most: 6 × 2 = 12) until these points stand. */
const fill = async (who: Commander, points: number, from = MONDAY + HOUR) => { for (let left = points, day = 0; left > 0; left -= 12, day++) await raids(who, Math.min(6, Math.ceil(left / 2)), from + day * DAY); };

const read = async (who: Commander) => { const res = await who.call('GET', '/api/v2/clan/week'); expect(res.statusCode, res.body).toBe(200); return clanWeekSchema.parse(res.json()); };
const here = async (who: Commander) => { const view = await read(who); if (!view.here) throw new Error('no clan week'); return view.here; };
const take = (who: Commander, step: number, week = WEEK) => who.call('POST', '/api/v2/clan/week/claim', { week, step });
/** Leaving and disbanding ask for a key of their own, so that a repeated press is one press. */
const say = (who: Commander, what: 'leave' | 'disband') => t.app.inject({ method: 'POST', url: `/api/clan/${what}`, headers: { ...who.headers, 'idempotency-key': `clan-${what}-1` }, payload: {} });
const badge = async (who: Commander) => clanBadgeSchema.parse((await who.call('GET', '/api/clan/badge')).json());
const level = async (id = clanId) => (await t.db.select({ level: clans.level }).from(clans).where(eq(clans.id, id)))[0]?.level ?? null;
const resources = async (who: Commander) => { const { econ } = (await t.view(who)).doc; return { ...econ.resources, gems: econ.gems }; };
const paid = async (who: Commander, step: number) => clanStepReward(step, (await t.view(who)).doc.econ);

describe('the week as it stands', () => {
  it('counts every member’s raids, flights and probes since Monday 09:00 in Türkiye, the busiest first', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem');
    await raids(kerem, 2);
    await mined(kerem);
    await mined(mira);
    await flight(mira, 'probe', NOW - HOUR);
    await raids(mira, 1, MONDAY - 1);
    const view = await here(mira);
    expect(view).toMatchObject({ week: WEEK, startsAt: MONDAY, endsAt: NEXT, target: 48, points: 7, level: 1, today: 2, raisedAt: null });
    expect(view.crew).toEqual([{ name: 'Kerem', points: 5, me: false, left: false }, { name: 'Mira', points: 2, me: true, left: false }]);
    expect(view.steps.map((s) => [s.need, s.state])).toEqual([[12, 'OPEN'], [24, 'OPEN'], [36, 'OPEN'], [48, 'OPEN']]);
    expect(view.steps[3]).toMatchObject(await paid(mira, 3));
    expect(view.steps[3]!.gems).toBe(5);
  });
  it('pays double (+4) for a real-player victory (≥1★) and +2 for a 0★ or neutral raid, while both count for daily RAID (2.2d)', async () => {
    const mira = await commander('Mira'), foe = await commander('Foe', null);
    await raids(mira, 1, NOW - HOUR, { defenderAccountId: foe.id, result: { ...FOUGHT, stars: 1 } }); // +4
    await raids(mira, 1, NOW - HOUR, { defenderAccountId: foe.id, result: { ...FOUGHT, stars: 0 } }); // +2
    await raids(mira, 1, NOW - HOUR, { defenderAccountId: null, result: { ...FOUGHT, stars: 3 } });   // +2
    expect(await here(mira)).toMatchObject({ points: 8, today: 8 });
    const jobs = (await mira.call('GET', '/api/daily-quests')).json<{ quests: { id: string; progress: number }[] }>();
    expect(jobs.quests.find((q) => q.id === 'RAID')?.progress).toBe(1);
  });
  it('counts what the day’s jobs count, and nothing else', async () => {
    const mira = await commander('Mira');
    await raids(mira, 1, NOW - HOUR, { result: { ...FOUGHT, quit: true } });
    await raids(mira, 1, NOW - HOUR, { status: 'TURNED', result: { aborted: 'RECALLED' } });
    await mined(mira, NOW - HOUR, { minedAlloy: 0 });
    await mined(mira, NOW - HOUR, { recalledAt: new Date(NOW - HOUR) });
    await flight(mira, 'probe', NOW - HOUR, { status: 'cancelled' });
    expect((await here(mira)).points).toBe(0);
    // A battle over a pirate fleet: won by the field, with no star.
    await raids(mira, 1, NOW - HOUR, { result: { won: true, loot: FOUGHT.loot } });
    await raids(mira, 1, NOW - HOUR, { auto: true, result: { ...FOUGHT, stars: 0 } });
    expect((await here(mira)).points).toBe(4);
    const jobs = (await mira.call('GET', '/api/daily-quests')).json<{ quests: { id: string; progress: number }[] }>();
    expect(jobs.quests.map((q) => q.progress)).toEqual([1, 0, 0]);
  });
  it('one commander’s day is worth twelve at most', async () => {
    const mira = await commander('Mira');
    await raids(mira, 8);
    expect(await here(mira)).toMatchObject({ points: 12, today: 12 });
    await raids(mira, 1, MONDAY + HOUR);
    expect(await here(mira)).toMatchObject({ points: 14, today: 12 });
  });
  it('asks for 24 a member of the first moment; who comes later adds work, not target', async () => {
    const mira = await commander('Mira');
    await commander('Kerem');
    await commander('Selin');
    const late = await commander('Deniz', NOW - 2 * HOUR);
    expect((await here(mira)).target).toBe(72);
    await raids(late, 1, NOW - 3 * HOUR);
    await raids(late, 2, NOW - HOUR);
    const view = await here(mira);
    expect(view).toMatchObject({ target: 72, points: 4 });
    expect(view.crew.map((m) => m.name)).toEqual(['Deniz', 'Mira', 'Kerem', 'Selin']);
  });
  it('keeps the work of one who left, up to the leaving, and says they are gone', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem');
    await raids(kerem, 2, NOW - 2 * HOUR);
    await leave('Kerem', NOW - HOUR);
    await raids(kerem, 1, NOW - MIN);
    const view = await here(mira);
    expect(view).toMatchObject({ points: 4, target: 48 });
    expect(view.crew).toEqual([{ name: 'Kerem', points: 4, me: false, left: true }, { name: 'Mira', points: 0, me: true, left: false }]);
    await t.db.delete(v2Raids);
    expect((await here(mira)).crew.map((m) => m.name), 'gone without a trace of work').toEqual(['Mira']);
  });
  it('a clan founded in the week is asked for the days that are left', async () => {
    clanId = 'later';
    const mira = await commander('Mira', null);
    clanId = await found('NEW', NOW - HOUR);
    await seat('Mira', NOW - HOUR);
    // Tuesday noon: six days begun or whole of seven.
    expect((await here(mira)).target).toBe(41);
  });
  it('a commander without a clan has no week, and is refused no word', async () => {
    const out = await commander('Out', null);
    expect(await read(out)).toEqual({ here: null, owed: [] });
    expect((await badge(out)).week).toBe(0);
  });
});

describe('a step', () => {
  it('once full pays each member who did something, once, into the base as it stands', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem'), idle = await commander('Idle');
    await fill(kerem, clanStepNeeds(72)[0]! - 1);
    await mined(mira);
    expect((await here(mira)).steps.map((s) => s.state)).toEqual(['READY', 'OPEN', 'OPEN', 'OPEN']);
    expect((await here(idle)).steps[0]!.state).toBe('IDLE');
    expect([(await badge(mira)).week, (await badge(kerem)).week, (await badge(idle)).week]).toEqual([1, 1, 0]);
    const before = await resources(mira), due = await paid(mira, 0);
    const res = await take(mira, 0);
    expect(res.statusCode, res.body).toBe(200);
    expect(clanWeekTakenSchema.parse(res.json()).granted).toEqual(due);
    expect(await resources(mira)).toEqual({ ...before, ALLOY: before.ALLOY + due.alloy, CRYSTAL: before.CRYSTAL + due.crystal });
    expect((await here(mira)).steps[0]!.state).toBe('TAKEN');
    expect((await badge(mira)).week).toBe(0);
    expect((await take(mira, 0)).json()).toMatchObject({ error: 'CLAN_STEP_TAKEN' });
    expect((await take(idle, 0)).json()).toMatchObject({ error: 'CLAN_STEP_IDLE' });
    expect((await take(mira, 1)).json()).toMatchObject({ error: 'CLAN_STEP_OPEN' });
    await flight(idle, 'probe', NOW - MIN);
    expect((await take(idle, 0)).statusCode).toBe(200);
  });
  it('goes over a full store, as every reward', async () => {
    const mira = await commander('Mira');
    await fill(mira, 12);
    await t.setHome(mira, { resources: { ALLOY: 9_000_000, CRYSTAL: 9_000_000 } });
    const before = await resources(mira), due = await paid(mira, 0);
    expect((await take(mira, 0)).statusCode).toBe(200);
    expect((await resources(mira)).ALLOY).toBe(before.ALLOY + due.alloy);
  });
  it('the last one brings five gems, written once in the ledger', async () => {
    const mira = await commander('Mira');
    await fill(mira, 48);
    t.clock.set(new Date(MONDAY + 5 * DAY));
    const before = await resources(mira), due = await paid(mira, 3);
    expect((await take(mira, 3)).statusCode).toBe(200);
    expect((await resources(mira)).gems).toBe(before.gems + 5);
    expect(await t.db.select({ delta: v2GemLedger.delta, ref: v2GemLedger.ref }).from(v2GemLedger).where(eq(v2GemLedger.reason, 'CLAN_WEEK'))).toEqual([{ delta: 5, ref: `${String(WEEK)}:${mira.id}` }]);
    expect(await t.db.select().from(v2ClanWeekClaims)).toMatchObject([{ accountId: mira.id, week: WEEK, step: 3, ...due }]);
  });
  it('is paid by the level the rocket has at the taking, not at the filling', async () => {
    const mira = await commander('Mira');
    await fill(mira, 12);
    await here(mira);
    await t.setHome(mira, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'LAUNCH_PAD' ? { ...b, level: 4 } : b)) } }) });
    expect(clanWeekTakenSchema.parse((await take(mira, 0)).json()).granted).toEqual(await paid(mira, 0));
  });
  it('stays filled when what filled it is taken back', async () => {
    const mira = await commander('Mira');
    await fill(mira, 12);
    expect((await here(mira)).steps[0]!.state).toBe('READY');
    await t.db.update(v2Raids).set({ status: 'TURNED' }).where(eq(v2Raids.seed, 7));
    await mined(mira);
    expect(await here(mira)).toMatchObject({ points: 1, steps: [{ state: 'READY' }, { state: 'OPEN' }, { state: 'OPEN' }, { state: 'OPEN' }] });
  });
  it('is not paid while the base is attacked', async () => {
    const mira = await commander('Mira');
    await fill(mira, 12);
    await raids(mira, 1);
    const [any] = await t.db.select({ id: v2Raids.id }).from(v2Raids).limit(1);
    await t.db.update(v2Bases).set({ underAttackRaidId: any!.id }).where(eq(v2Bases.accountId, mira.id));
    expect((await take(mira, 0)).json()).toMatchObject({ error: 'UNDER_ATTACK' });
    expect(await t.db.select().from(v2ClanWeekClaims)).toEqual([]);
  });
  it.each([[-1], [4], [1.5], ['0']])('nothing but one of the four is taken: %s', async (step) => {
    const mira = await commander('Mira');
    expect((await mira.call('POST', '/api/v2/clan/week/claim', { week: WEEK, step })).statusCode).toBe(400);
  });
});

describe('leaving and changing', () => {
  it('who left takes what was full at the leaving, not what the others filled after', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem');
    await fill(kerem, 12);
    await leave('Kerem', MONDAY + 90 * MIN);
    await fill(mira, 12, NOW - 30 * MIN);
    await raids(mira, 6, MONDAY + 2 * HOUR);
    expect((await here(mira)).steps.map((s) => s.state)).toEqual(['READY', 'READY', 'READY', 'OPEN']);
    expect((await read(kerem)).owed.map((o) => [o.week, o.step, o.clan])).toEqual([[WEEK, 0, 'MAT']]);
    expect((await badge(kerem)).week).toBe(1);
    expect((await take(kerem, 1)).json()).toMatchObject({ error: 'CLAN_STEP_OPEN' });
    expect((await take(kerem, 0)).statusCode).toBe(200);
    expect(await read(kerem)).toEqual({ here: null, owed: [] });
  });
  it('two clans in one week pay the same step once', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem');
    await fill(mira, 12);
    await mined(kerem, MONDAY + 2 * HOUR);
    const other = await found('OTH');
    await commander('Selin', null);
    await seat('Selin', MONDAY - DAY, {}, other);
    await leave('Mira', NOW - 5 * HOUR);
    await leave('Kerem', NOW - 5 * HOUR);
    await seat('Mira', NOW - 4 * HOUR, {}, other);
    await raids(mira, 6, NOW - HOUR);
    const view = await read(mira);
    // Ready in both: the clan of today tells it, so it is not told twice.
    expect(view.here?.steps[0]!.state).toBe('READY');
    expect(view.owed).toEqual([]);
    expect((await badge(mira)).week).toBe(1);
    expect((await take(mira, 0)).statusCode).toBe(200);
    expect((await take(mira, 0)).json()).toMatchObject({ error: 'CLAN_STEP_TAKEN' });
    expect((await badge(mira)).week).toBe(0);
  });
  it('of a clan that was disbanded the week’s full steps can still be taken', async () => {
    const mira = await commander('Mira');
    await fill(mira, 12);
    const kerem = await commander('Kerem');
    await raids(kerem, 1);
    expect((await say(mira, 'disband')).statusCode).toBeLessThan(300);
    // The leader and the member alike: no clan, no week, no help to give, and what the week had already earned.
    for (const who of [mira, kerem]) {
      expect((await who.call('GET', '/api/clan/me')).json()).toMatchObject({ state: 'OUTSIDE' });
      expect(await read(who)).toMatchObject({ here: null, owed: [{ week: WEEK, step: 0, clan: 'MAT' }] });
      expect((await badge(who)).week).toBe(1);
      expect((await who.call('GET', '/api/v2/clan/help')).statusCode).toBeLessThan(500);
      expect((await who.call('POST', '/api/v2/clan/help')).statusCode).toBeLessThan(500);
      expect((await take(who, 0)).statusCode).toBe(200);
      expect((await take(who, 0)).json()).toMatchObject({ error: 'CLAN_STEP_TAKEN' });
      expect((await read(who)).owed).toEqual([]);
    }
  });
});

describe('the week turns', () => {
  it('begins empty, and last week’s reward is taken for one week more', async () => {
    const mira = await commander('Mira');
    await fill(mira, 24);
    t.clock.set(new Date(NEXT - 1));
    expect(await here(mira)).toMatchObject({ week: WEEK, points: 24 });
    t.clock.set(new Date(NEXT));
    const view = await read(mira);
    expect(view.here).toMatchObject({ week: WEEK + 1, points: 0, startsAt: NEXT, target: 48 });
    expect(view.owed.map((o) => [o.week, o.step])).toEqual([[WEEK, 0], [WEEK, 1]]);
    expect((await badge(mira)).week).toBe(2);
    expect((await take(mira, 1)).statusCode).toBe(200);
    t.clock.set(new Date(NEXT + 7 * DAY - 1));
    expect((await read(mira)).owed.map((o) => o.step)).toEqual([0]);
    t.clock.set(new Date(NEXT + 7 * DAY));
    expect((await read(mira)).owed).toEqual([]);
    expect((await take(mira, 0)).json()).toMatchObject({ error: 'CLAN_WEEK_OVER' });
    expect((await take(mira, 0, WEEK + 2)).statusCode).toBe(409);
  });
  it('work counts in the week it ended in, whenever the server wrote it', async () => {
    const mira = await commander('Mira');
    await here(mira);
    await raids(mira, 6, NEXT - 1);
    await raids(mira, 1, NEXT);
    t.clock.set(new Date(NEXT + HOUR));
    const view = await read(mira);
    expect(view.here?.points).toBe(2);
    expect(view.owed.map((o) => o.step)).toEqual([0]);
  });
  it('a week nobody of the clan looked at is not opened afterwards', async () => {
    const mira = await commander('Mira');
    await fill(mira, 48);
    t.clock.set(new Date(NEXT + HOUR));
    expect((await read(mira)).owed).toEqual([]);
    expect(await level()).toBeNull();
  });
  it('the target of a week is the one it was opened with', async () => {
    const mira = await commander('Mira');
    await here(mira);
    await t.db.update(v2ClanWeeks).set({ target: 60 }).where(eq(v2ClanWeeks.clanId, clanId));
    expect((await here(mira)).target).toBe(60);
  });
});

describe('the level', () => {
  it('rises by one for a full week, once, and everybody hears it', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem');
    await fill(mira, 24);
    await fill(kerem, 24);
    t.clock.set(new Date(MONDAY + 3 * DAY));
    heard = [];
    expect(await here(mira)).toMatchObject({ level: 2, raisedAt: MONDAY + 3 * DAY });
    expect(await level()).toBe(2);
    await expect.poll(() => heard.filter((e) => e.playerId === player.get('Kerem') && e.kind === 'private:clan-help').length).toBeGreaterThan(0);
    t.later(HOUR);
    expect(await here(kerem)).toMatchObject({ level: 2, raisedAt: MONDAY + 3 * DAY });
    expect(await level()).toBe(2);
  });
  it('rises on the badge’s read alone: nobody has to open the clan’s page for it', async () => {
    const mira = await commander('Mira');
    await fill(mira, 48);
    t.clock.set(new Date(MONDAY + 5 * DAY));
    expect((await badge(mira)).week).toBe(4);
    expect(await level()).toBe(2);
  });
  it('stops at ten', async () => {
    const mira = await commander('Mira');
    await t.db.update(clans).set({ level: 10 }).where(eq(clans.id, clanId));
    await fill(mira, 48);
    t.clock.set(new Date(MONDAY + 5 * DAY));
    expect(await here(mira)).toMatchObject({ level: 10, raisedAt: null, steps: [{}, {}, {}, { state: 'READY' }] });
    expect(await level()).toBe(10);
  });
  it('is no news to one who came after it', async () => {
    const mira = await commander('Mira');
    await fill(mira, 48);
    t.clock.set(new Date(MONDAY + 5 * DAY));
    await here(mira);
    const late = await commander('Late', MONDAY + 5 * DAY + HOUR);
    t.clock.set(new Date(MONDAY + 5 * DAY + 2 * HOUR));
    expect(await here(late)).toMatchObject({ level: 2, raisedAt: null });
  });
  it('gives the crew one more help at every second level', async () => {
    const mira = await commander('Mira');
    for (const [at, helps] of [[null, 10], [1, 10], [2, 11], [7, 13], [10, 15]] as const) {
      await t.db.update(clans).set({ level: at }).where(eq(clans.id, clanId));
      expect((await mira.call('GET', '/api/v2/clan/help')).json(), String(at)).toMatchObject({ left: helps, max: helps });
    }
  });
});

describe('at the same moment', () => {
  const all = async <T>(asks: (() => Promise<T>)[]): Promise<T[]> => Promise.all(asks.map((ask) => ask()));
  it('ten reads of a week just filled raise the clan once', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem');
    await fill(mira, 24);
    await fill(kerem, 24);
    t.clock.set(new Date(MONDAY + 3 * DAY));
    const views = await all(Array.from({ length: 10 }, (_, i) => () => (i % 2 ? here(mira) : here(kerem))));
    expect(new Set(views.map((v) => v.level))).toEqual(new Set([2]));
    expect(await level()).toBe(2);
    expect(await t.db.select().from(v2ClanWeeks)).toMatchObject([{ week: WEEK, steps: 4, level: 2 }]);
  });
  it('one commander on two phones is paid once a step', async () => {
    const mira = await commander('Mira');
    await fill(mira, 48);
    t.clock.set(new Date(MONDAY + 5 * DAY));
    const before = await resources(mira), due = await paid(mira, 3);
    const codes = (await all(Array.from({ length: 6 }, () => () => take(mira, 3)))).map((r) => r.statusCode).sort();
    expect(codes).toEqual([200, 409, 409, 409, 409, 409]);
    expect(await resources(mira)).toMatchObject({ ALLOY: before.ALLOY + due.alloy, gems: before.gems + 5 });
  });
  it('a member who leaves while being paid is paid, once, and the leaving goes through', async () => {
    const mira = await commander('Mira'), kerem = await commander('Kerem');
    await fill(mira, 12);
    await mined(kerem, MONDAY + 2 * HOUR);
    const [gone, ...answers] = await all([() => say(kerem, 'leave'), () => take(kerem, 0), () => take(kerem, 0), () => here(mira).then(() => null)]);
    expect(gone!.statusCode, gone!.body).toBeLessThan(300);
    expect(answers.slice(0, 2).map((r) => r!.statusCode).sort()).toEqual([200, 409]);
    expect(await t.db.select().from(v2ClanWeekClaims)).toHaveLength(1);
  });
  it('a clan disbanded in the second its week is read and paid: nothing hangs and nothing is lost', async () => {
    const mira = await commander('Mira');
    await fill(mira, 48);
    t.clock.set(new Date(MONDAY + 5 * DAY));
    const [over, , first, second] = await all([() => say(mira, 'disband'), () => mira.call('GET', '/api/v2/clan/week'), () => take(mira, 0), () => take(mira, 3)]);
    expect([over!.statusCode < 300, first!.statusCode, second!.statusCode]).toEqual([true, 200, 200]);
    for (const step of [1, 2]) expect((await take(mira, step)).statusCode).toBe(200);
  });
  it('reads while the week turns answer one week or the other, whole', async () => {
    const mira = await commander('Mira');
    await fill(mira, 12);
    await here(mira);
    t.clock.set(new Date(NEXT - 1));
    const asked = Array.from({ length: 8 }, () => read(mira));
    t.clock.set(new Date(NEXT));
    asked.push(...Array.from({ length: 8 }, () => read(mira)));
    for (const view of await Promise.all(asked)) {
      if (view.here!.week === WEEK) expect(view).toMatchObject({ here: { points: 12 }, owed: [] });
      else expect(view).toMatchObject({ here: { week: WEEK + 1, points: 0 }, owed: [{ week: WEEK, step: 0 }] });
    }
  });
});

describe('a game act is heard by the clan', () => {
  it('a probe that leaves tells the mates’ screens to read again', async () => {
    const mira = await commander('Mira');
    await commander('Kerem');
    await t.setHome(mira, { resources: { ALLOY: 50_000, CRYSTAL: 50_000 } });
    heard = [];
    const other = await commander('Stranger', null);
    const res = await mira.call('POST', '/api/intel/probe', { targetPlanetId: (await home(other)).id });
    expect(res.statusCode, res.body).toBeLessThan(300);
    await expect.poll(() => heard.filter((e) => e.playerId === player.get('Kerem') && e.kind === 'private:clan-help').length).toBeGreaterThan(0);
  });
});

describe('the old ladder', () => {
  it('a level 10 clan of a base galaxy gets its tag’s colour and the helps, and nothing of the old perks', async () => {
    const mira = await commander('Mira');
    await commander('Kerem');
    await t.db.update(clans).set({ level: 10 }).where(eq(clans.id, clanId));
    const { clanLevelOf, clanLevelColumn, clanRefineryColumns, clanRefineryShare } = await import('../src/services/clanPerks.js');
    expect(await clanLevelOf(t.db, clanId), 'corridor, long watch and alarm ask here').toBeNull();
    const mine = player.get('Mira')!;
    const [row] = await t.db.select({ level: clanLevelColumn(mine), ...clanRefineryColumns(mine, t.clock.now()) }).from(planets).limit(1);
    expect(row).toMatchObject({ level: null, clanLevel: null });
    expect(clanRefineryShare(row)).toBe(0);
    for (const [method, url] of [['POST', '/api/clan/level/upgrade'], ['POST', '/api/clan/treasury/donate'], ['POST', '/api/clan/aid/launch'], ['POST', '/api/clan/support'], ['POST', '/api/clan/war/start']] as const) {
      expect((await mira.call(method, url, {})).statusCode, url).toBe(404);
    }
    const war = (await mira.call('GET', '/api/clan/war')).json<{ available: boolean; level: number | null }>();
    expect(war).toMatchObject({ available: false, level: null });
    const galaxy = (await mira.call('GET', '/api/galaxy')).json<{ planets: { clan?: { tag: string; tier: string | null } }[] }>();
    expect(galaxy.planets.find((p) => p.clan)?.clan).toMatchObject({ tag: 'MAT', tier: 'GOLD' });
  });
  it('its members’ production does not move by a grain when the level rises from one to ten', async () => {
    const mira = await commander('Mira'), target = (await home(await commander('Stranger', null))).id;
    const earned = async (at: number) => {
      await t.db.update(clans).set({ level: at }).where(eq(clans.id, clanId));
      await t.setHome(mira, { resources: { ALLOY: 50_000, CRYSTAL: 50_000 } });
      // A launch settles the world through the old economy's door, where the old ladder's share was frozen on it.
      expect((await mira.call('POST', '/api/intel/probe', { targetPlanetId: target })).statusCode).toBeLessThan(300);
      const from = (await t.view(mira)).doc.econ;
      t.later(HOUR);
      const to = (await t.view(mira)).doc.econ;
      return [to.resources.ALLOY - from.resources.ALLOY, (await home(mira)).clanBonus, JSON.stringify(to.buildings) === JSON.stringify(from.buildings)];
    };
    expect(await earned(10)).toEqual(await earned(1));
    expect((await home(mira)).clanBonus).toBe(0);
  });
});
