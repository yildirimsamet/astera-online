import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dailyReward, storageCapacity, type BaseDoc } from '@astera/rules/base2d';
import { dailyQuestClaimSchema, dailyQuestsSchema } from '../../web/src/api/schemas.js';
import { buildApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { dailyQuestClaims, honorQuestTotals, miningRuns, missions, planets, v2Bases, v2GemLedger, v2Raids, type V2RaidResult } from '../src/db/schema.js';
import { TEST_DATABASE_URL, testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THREE SMALL JOBS A DAY (owner 2026-12-26, docs/v2-buyume/faz-08-gunluk-isler.md): one raid, two mining flights, one probe.
 * Counted from the rows the game keeps anyway, between two UTC midnights; the claim alone is written, once.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const NOON = new Date('2026-12-26T12:00:00.000Z');
const MIDNIGHT = new Date('2026-12-27T00:00:00.000Z');
const FOUGHT: V2RaidResult = { stars: 1, percent: 60, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } };
const grown = (doc: BaseDoc): BaseDoc => ({ ...doc, econ: { ...doc.econ, buildings: [
  ...doc.econ.buildings.filter((b) => b.type !== 'MINING_DOCK' && b.type !== 'LAUNCH_PAD').map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 3 } : b)),
  { id: 'md', type: 'MINING_DOCK' as const, level: 2 }, { id: 'pad', type: 'LAUNCH_PAD' as const, level: 2 }] } });

type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
let t: App;
let me: Commander;
let them: Commander;

beforeEach(async () => {
  t = await v2App(NOON);
  [me, them] = [await t.commander('Ada'), await t.commander('Kerem')];
  for (const who of [me, them]) { await who.call('GET', '/api/v2/base'); await t.setHome(who, { doc: grown }); }
});
afterEach(async () => { await t.close(); });

const homeOf = async (who: Commander) => {
  const [home] = await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId));
  if (!home?.controllerPlayerId) throw new Error('no world');
  return { ...home, player: home.controllerPlayerId };
};
const ago = (ms: number) => new Date(t.clock.now().getTime() - ms);
const flight = async (kind: 'probe' | 'attack', at: Date, more: Partial<typeof missions.$inferInsert> = {}, by = me) => {
  const [from, to] = [await homeOf(by), await homeOf(by === me ? them : me)];
  const [row] = await t.db.insert(missions).values({ fuelPaid: 0, seasonId: from.seasonId, kind, status: 'resolved', ownerPlayerId: from.player, originPlanetId: from.id, targetPlanetId: to.id,
    fleet: kind === 'probe' ? {} : { SWARM: 1 }, distance: 1, departAt: at, arriveAt: at, ...more }).returning();
  return row!;
};
const raid = async (more: Partial<typeof v2Raids.$inferInsert> = {}, by = me) => {
  const at = more.resolvedAt ?? ago(HOUR);
  const mission = await flight('attack', ago(2 * HOUR), {}, by);
  await t.db.insert(v2Raids).values({ missionId: mission.id, attackerAccountId: by.id, defenderAccountId: (by === me ? them : me).id, status: 'RESOLVED', seed: 7, fleet: [], arrivesAt: at, orbitExpiresAt: at, resolvedAt: at, result: FOUGHT, ...more });
};
const mined = async (more: Partial<typeof miningRuns.$inferInsert> = {}, by = me) => {
  const home = await homeOf(by);
  await t.db.insert(miningRuns).values({ seasonId: home.seasonId, planetId: home.id, ownerPlayerId: home.player, asteroidIndex: 1, craft: 1, holdEach: 700, interceptX: 0, interceptY: 0, interceptZ: 0,
    status: 'returning', departAt: ago(2 * HOUR), arriveAt: ago(HOUR), minedAlloy: 5, ...more });
};
const probed = (more: Partial<typeof missions.$inferInsert> = {}, by = me) => flight('probe', more.departAt ?? ago(HOUR), more, by);
const daily = async (who = me) => {
  const res = await who.call('GET', '/api/daily-quests');
  expect(res.statusCode, res.body).toBe(200);
  return dailyQuestsSchema.parse(res.json());
};
const count = async (id: string, who = me) => (await daily(who)).quests.find((q) => q.id === id)?.progress;
const claim = (id: string, who = me) => who.call('POST', '/api/daily-quests/claim', { id });
const store = async (who = me) => { const { alloy, crystal, deuterium } = await homeOf(who); return { alloy, crystal, deuterium }; };
const claims = () => t.db.select().from(dailyQuestClaims);

describe('the day\'s view', () => {
  it('lists the three jobs, what each pays from the base as it stands, and when the day ends', async () => {
    const view = await daily();
    const { econ } = (await t.view(me)).doc;
    expect(view.day).toBe('2026-12-26');
    expect(view.resetsAt).toEqual(MIDNIGHT);
    expect(view.claimable).toBe(0);
    expect(view.quests).toEqual((['RAID', 'MINE', 'PROBE'] as const).map((id) => ({
      id, goal: id === 'MINE' ? 2 : 1, progress: 0, state: 'locked', ...dailyReward(id, econ), honor: 0 })));
    expect(view.quests.find((q) => q.id === 'MINE')).toMatchObject({ alloy: 1_350, crystal: 1_350, deuterium: 0 });
    expect(view.quests.find((q) => q.id === 'PROBE')).toMatchObject({ alloy: 0, crystal: 0, deuterium: 9 });
  });

  it('is empty for an account with no base yet, and seats nobody', async () => {
    const fresh = await t.commander('Fresh');
    expect(await daily(fresh)).toMatchObject({ day: '2026-12-26', quests: [], claimable: 0 });
    expect(await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, fresh.id))).toEqual([]);
    expect((await claim('RAID', fresh)).statusCode).toBe(404);
  });
});

/** Which rows count, and which do not. */
describe('the raid', () => {
  it.each<[string, Partial<typeof v2Raids.$inferInsert>, number]>([
    ['a win', {}, 1],
    ['a defeat', { result: { ...FOUGHT, stars: 0, percent: 4 } }, 1],
    ['one the fleet fought alone', { auto: true }, 1],
    ['an early quit', { result: { ...FOUGHT, stars: 0, quit: true } }, 0],
    ['turned home unfought', { status: 'TURNED', result: { aborted: 'RECALLED' } }, 0],
    ['still over its target', { status: 'ORBIT_READY', resolvedAt: null, result: null, orbitExpiresAt: new Date(NOON.getTime() + HOUR) }, 0],
    ['yesterday\'s', { resolvedAt: new Date('2026-12-25T23:59:59.999Z') }, 0],
    ['the day\'s first instant', { resolvedAt: new Date('2026-12-26T00:00:00.000Z') }, 1],
  ])('%s', async (_name, row, n) => {
    await raid(row);
    expect(await count('RAID')).toBe(n);
    expect(await count('RAID', them), 'the defender did nothing').toBe(0);
  });

  it('a revenge counts too', async () => {
    const mission = await flight('attack', ago(2 * HOUR), { avengesRaidId: '00000000-0000-4000-8000-000000000001' });
    await t.db.insert(v2Raids).values({ missionId: mission.id, attackerAccountId: me.id, defenderAccountId: them.id, status: 'RESOLVED', seed: 7, fleet: [], arrivesAt: ago(HOUR), orbitExpiresAt: ago(HOUR), resolvedAt: ago(HOUR), result: FOUGHT });
    expect(await count('RAID')).toBe(1);
  });

  it('begun before midnight and over after it belongs to the day it ended', async () => {
    t.clock.set(new Date(MIDNIGHT.getTime() + HOUR));
    await raid({ arrivesAt: new Date(MIDNIGHT.getTime() - MIN), resolvedAt: new Date(MIDNIGHT.getTime() + MIN) });
    expect(await count('RAID')).toBe(1);
    t.clock.set(new Date(MIDNIGHT.getTime() - 1));
    expect(await count('RAID')).toBe(0);
  });
});

describe('the mining flights', () => {
  it.each<[string, Partial<typeof miningRuns.$inferInsert>, number]>([
    ['at the rock, on its way home', {}, 1],
    ['home again', { status: 'done' }, 1],
    ['only deuterium dug', { minedAlloy: 0, minedDeuterium: 2 }, 1],
    ['still on its way', { status: 'outbound', minedAlloy: 0 }, 0],
    ['recalled', { recalledAt: NOON, minedAlloy: 0 }, 0],
    ['its rock was gone', { minedAlloy: 0 }, 0],
    ['reached the rock yesterday', { arriveAt: new Date('2026-12-25T23:59:59.999Z') }, 0],
    ['left yesterday, reached it today', { departAt: new Date('2026-12-25T23:00:00.000Z'), arriveAt: new Date('2026-12-26T00:00:00.000Z') }, 1],
  ])('%s', async (_name, row, n) => {
    await mined(row);
    expect(await count('MINE')).toBe(n);
    expect(await count('MINE', them)).toBe(0);
  });

  it('two are asked for: one is half way, a third adds nothing', async () => {
    await mined();
    expect((await daily()).quests.find((q) => q.id === 'MINE')).toMatchObject({ progress: 1, goal: 2, state: 'locked' });
    await mined();
    await mined();
    const view = await daily();
    expect(view.quests.find((q) => q.id === 'MINE')).toMatchObject({ progress: 2, state: 'claimable' });
    expect(view.claimable).toBe(1);
  });
});

describe('the probe', () => {
  it.each<[string, Partial<typeof missions.$inferInsert>, number]>([
    ['on its way', { status: 'in_flight' }, 1],
    ['back with its report', {}, 1],
    ['cancelled by the game', { status: 'cancelled' }, 0],
    ['sent yesterday', { departAt: new Date('2026-12-25T23:59:59.999Z') }, 0],
    ['sent as the day began', { departAt: new Date('2026-12-26T00:00:00.000Z') }, 1],
  ])('%s', async (_name, row, n) => {
    await probed(row);
    expect(await count('PROBE')).toBe(n);
    expect(await count('PROBE', them)).toBe(0);
  });
  it('a raid\'s flight is no probe', async () => {
    await flight('attack', ago(HOUR));
    expect(await count('PROBE')).toBe(0);
  });
});

describe('the claim', () => {
  it('pays the reward into the store, once, and answers with the day and the world', async () => {
    await mined(); await mined();
    const before = await store();
    const promised = (await daily()).quests.find((q) => q.id === 'MINE');
    const res = await claim('MINE');
    expect(res.statusCode, res.body).toBe(200);
    const body = dailyQuestClaimSchema.parse(res.json());
    expect(body.granted).toEqual({ alloy: 1_350, crystal: 1_350, deuterium: 0, honor: 0 });
    expect(promised).toMatchObject({ alloy: 1_350, crystal: 1_350 });
    expect(body.quests).toEqual(await daily());
    expect(body.quests.quests.find((q) => q.id === 'MINE')?.state).toBe('claimed');
    const after = await store();
    expect(after.alloy - before.alloy).toBeCloseTo(1_350, 0);
    expect(after.crystal - before.crystal).toBeCloseTo(1_350, 0);
    expect(body.planet.planet.id).toBe((await homeOf(me)).id);
    // The answer was lost and the phone asks again: nothing more is paid.
    const again = await claim('MINE');
    expect([again.statusCode, again.json()]).toEqual([400, expect.objectContaining({ error: 'DAILY_QUEST_TAKEN' })]);
    expect(await store()).toEqual(after);
    expect(await claims()).toEqual([expect.objectContaining({ day: '2026-12-26', questId: 'MINE', alloy: 1_350, crystal: 1_350, deuterium: 0, honorMicros: 0 })]);
  });

  it('the probe pays deuterium; no job pays Honor or gems', async () => {
    await probed(); await raid(); await mined(); await mined();
    const [{ deuterium }, gems] = [await store(), (await t.view(me)).doc.econ.gems];
    for (const id of ['RAID', 'MINE', 'PROBE']) expect((await claim(id)).statusCode, id).toBe(200);
    expect((await store()).deuterium - deuterium).toBeCloseTo(9, 0);
    expect((await t.view(me)).doc.econ.gems).toBe(gems);
    expect(await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.accountId, me.id))).toEqual([]);
    expect(await t.db.select().from(honorQuestTotals)).toEqual([]);
    expect((await claims()).map((c) => [c.questId, c.deuterium]).sort()).toEqual([['MINE', 0], ['PROBE', 9], ['RAID', 0]]);
    const view = await daily();
    expect([view.claimable, view.quests.map((q) => q.state)]).toEqual([0, ['claimed', 'claimed', 'claimed']]);
  });

  it('is worked out from the base as it is at the claim', async () => {
    await probed();
    await t.setHome(me, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'LAUNCH_PAD' ? { ...b, level: 4 } : b)) } }) });
    expect(dailyQuestClaimSchema.parse((await claim('PROBE')).json()).granted.deuterium).toBe(30);
  });

  it('a full store still takes the reward', async () => {
    const cap = storageCapacity((await t.view(me)).doc.econ);
    await t.setHome(me, { resources: { ALLOY: cap.ALLOY, CRYSTAL: cap.CRYSTAL } });
    await mined(); await mined();
    expect((await claim('MINE')).statusCode).toBe(200);
    expect((await store()).alloy).toBeCloseTo(cap.ALLOY + 1_350, 0);
  });

  it('refuses a job not done, one it does not know and the old game\'s, and writes nothing', async () => {
    await mined();
    const locked = await claim('MINE');
    expect([locked.statusCode, locked.json()]).toEqual([400, expect.objectContaining({ error: 'DAILY_QUEST_LOCKED', params: { goal: 2, progress: 1 } })]);
    for (const id of ['NOPE', 'PROBES', 'ASTEROID', 'constructor']) expect((await claim(id)).json(), id).toMatchObject({ error: 'NO_SUCH_DAILY_QUEST' });
    expect(await claims()).toEqual([]);
  });

  it('waits while the base is being attacked', async () => {
    await probed();
    await t.db.update(v2Bases).set({ underAttackRaidId: '00000000-0000-4000-8000-000000000001' }).where(eq(v2Bases.accountId, me.id));
    const res = await claim('PROBE');
    expect([res.statusCode, res.json()]).toEqual([409, expect.objectContaining({ error: 'UNDER_ATTACK' })]);
    expect(await claims()).toEqual([]);
  });

  it('many at the same time, over two APIs with pools of their own: one is paid', async () => {
    const other = createDb(TEST_DATABASE_URL, { max: 5 });
    const second = buildApp({ db: other.db, clock: t.clock, env: testEnv({ ASTERA_ENGINE_MODE: 'v2' }), logger: pino({ level: 'silent' }) });
    await second.app.ready();
    try {
      await mined(); await mined();
      const before = await store();
      const there = () => second.app.inject({ method: 'POST', url: '/api/daily-quests/claim', headers: me.headers, payload: { id: 'MINE' } });
      const answers = await Promise.all([claim('MINE'), there(), claim('MINE'), there(), claim('MINE'), there()]);
      expect(answers.map((r) => r.statusCode).sort()).toEqual([200, 400, 400, 400, 400, 400]);
      expect(answers.filter((r) => r.statusCode === 400).every((r) => r.json<{ error: string }>().error === 'DAILY_QUEST_TAKEN')).toBe(true);
      expect((await store()).alloy - before.alloy).toBeCloseTo(1_350, 0);
      expect(await claims()).toHaveLength(1);
    } finally { await second.close(); await other.close(); }
  });
});

describe('the day turns', () => {
  it('starts all three again, and what was not taken is gone', async () => {
    await mined({ arriveAt: ago(HOUR) }); await mined(); await probed();
    expect((await claim('PROBE')).statusCode).toBe(200);
    t.clock.set(new Date(MIDNIGHT.getTime() - 1));
    expect(await count('MINE')).toBe(2);
    t.clock.set(MIDNIGHT);
    const view = await daily();
    expect(view).toMatchObject({ day: '2026-12-27', claimable: 0 });
    expect(view.resetsAt).toEqual(new Date('2026-12-28T00:00:00.000Z'));
    expect(view.quests.map((q) => [q.progress, q.state])).toEqual([[0, 'locked'], [0, 'locked'], [0, 'locked']]);
    expect((await claim('MINE')).json()).toMatchObject({ error: 'DAILY_QUEST_LOCKED' });
    // The next day's own act is paid again.
    await probed({ departAt: MIDNIGHT });
    expect((await claim('PROBE')).statusCode).toBe(200);
    expect((await claims()).map((c) => c.day).sort()).toEqual(['2026-12-26', '2026-12-27']);
  });
});

/** The page as it was read before v2 had these jobs: a phone one release behind keeps parsing the answer. */
it('a client one release behind still reads the day', async () => {
  const before = z.object({ day: z.string(), resetsAt: z.coerce.date(), claimable: z.number().int().nonnegative(), quests: z.array(z.object({
    id: z.string(), goal: z.number().int().positive(), progress: z.number().int().nonnegative(), state: z.enum(['locked', 'claimable', 'claimed']),
    alloy: z.number(), crystal: z.number(), honor: z.number().int().nonnegative() })) });
  expect(before.parse((await me.call('GET', '/api/daily-quests')).json()).quests).toHaveLength(3);
});

it('a claim row written by an API one release behind, which knows no deuterium, still stands', async () => {
  const { player } = await homeOf(me);
  await t.db.insert(dailyQuestClaims).values({ playerId: player, day: '2026-12-26', questId: 'PROBE', honorMicros: 0, claimedAt: NOON });
  expect((await claims())[0]?.deuterium).toBe(0);
  expect((await daily()).quests.find((q) => q.id === 'PROBE')?.state).toBe('claimed');
});
