import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cargoHold, type BaseDoc } from '@astera/rules/base2d';
import { LESSON_IDS, formationPlaces, lessonSetup, type LessonId } from '@astera/rules/siege2d';
import { LEARNER, begin } from '../../../packages/rules/test/lessonPlays.js';
import { dailyQuestsSchema } from '../../web/src/api/schemas.js';
import { buildApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { v2Bases, v2GemLedger, v2LessonPasses, v2MockBattles, v2Raids } from '../src/db/schema.js';
import { deleteAccount } from '../src/services/accountDeletion.js';
import { lessonClaimSchema, lessonsSchema } from '../../web/src/api/v2Schemas.js';
import { TEST_DATABASE_URL, testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE TEACHING BATTLES ON THE SERVER (v2 growth phase 11). The phone fights one and says how; the server fights it again
 * from its own setup before a pass counts (EN-21), and pays each lesson once an account.
 */
type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
let t: App;
let me: Commander;

const past = (doc: BaseDoc): BaseDoc => ({ ...doc, tutorial: { ...doc.tutorial, skipped: true } });
beforeEach(async () => {
  t = await v2App();
  me = await t.commander('Pilot');
  expect((await me.call('GET', '/api/v2/base')).statusCode).toBe(200);
  await t.setHome(me, { doc: past });
});
afterEach(async () => { await t.close(); });

const planOf = (id: LessonId, side: 'S' | 'E' = 'S') => ({ side, places: formationPlaces(lessonSetup(id).fleet, 'STANDARD', 'ATTACK') });
/** The learner's own line-up, which wins this lesson. */
const won = (id: LessonId) => { const { battle } = begin(id, LEARNER[id], 0); return { plan: { side: battle.side, places: LEARNER[id].places?.(battle.fleet) ?? planOf(id).places }, commands: [] }; };
const lost = (id: LessonId) => ({ plan: planOf(id), commands: [] });
const pass = (id: string, body: object, who = me) => who.call('POST', `/api/v2/lessons/${id}/pass`, body);
const claim = (id: string, who = me) => who.call('POST', `/api/v2/lessons/${id}/claim`);
const look = async (who = me) => { const r = await who.call('GET', '/api/v2/lessons'); expect(r.statusCode, r.body).toBe(200); return lessonsSchema.parse(r.json()); };
const states = async (who = me) => (await look(who)).lessons.map((l) => l.state);
const rows = () => t.db.select().from(v2LessonPasses);
const passed = async (...ids: LessonId[]) => { await t.db.insert(v2LessonPasses).values(ids.map((lesson) => ({ accountId: me.id, lesson, passedAt: t.clock.now() }))); };
const refused = (r: { statusCode: number; body: string; json: () => unknown }, status: number, code: string) => {
  expect(r.statusCode, r.body).toBe(status);
  expect(r.json()).toMatchObject({ error: code });
};

describe('the list', () => {
  it('opens the first, tells what each pays from the rocket as it stands, and writes nothing', async () => {
    await t.setHome(me, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'LAUNCH_PAD' ? { ...b, level: 3 } : b)) } }) });
    const { lessons } = await look();
    const hold = cargoHold(3);
    expect(lessons.map((l) => l.id)).toEqual(LESSON_IDS);
    expect(lessons.map((l) => l.state)).toEqual(['open', 'locked', 'locked', 'locked', 'locked', 'locked']);
    expect(lessons.map((l) => l.reward)).toEqual([2, 2, 3, 3, 5, 5].map((gems) => ({ alloy: Math.floor(hold.ALLOY * 0.15), crystal: Math.floor(hold.CRYSTAL * 0.15), gems })));
    expect(await rows()).toEqual([]);
    expect((await t.app.inject({ method: 'GET', url: '/api/v2/lessons' })).statusCode).toBe(401);
  });
});

describe('a pass', () => {
  it('counts once the server has won the battle itself, and opens the next', async () => {
    const r = await pass('TWO_BATTERIES', won('TWO_BATTERIES'));
    expect(r.statusCode, r.body).toBe(200);
    const told = lessonsSchema.parse(r.json());
    expect(told.lessons.map((l) => l.state)).toEqual(['passed', 'open', 'locked', 'locked', 'locked', 'locked']);
    expect(await rows()).toMatchObject([{ accountId: me.id, lesson: 'TWO_BATTERIES', passedAt: t.clock.now(), claimedAt: null }]);
  });

  it('is refused where the server\'s battle is lost, whatever the client says of it', async () => {
    refused(await pass('TWO_BATTERIES', { ...lost('TWO_BATTERIES'), stars: 3, percent: 100 }), 400, 'BAD_REQUEST');
    refused(await pass('TWO_BATTERIES', lost('TWO_BATTERIES')), 409, 'LESSON_LOST');
    // A won battle ended before its first star is no win.
    refused(await pass('TWO_BATTERIES', { ...won('TWO_BATTERIES'), endTick: 30 }), 409, 'LESSON_LOST');
    expect(await rows()).toEqual([]);
  });

  it('takes no fleet, capsule or place the lesson does not lend', async () => {
    const { plan } = won('TWO_BATTERIES');
    refused(await pass('TWO_BATTERIES', { plan: { ...plan, places: [...plan.places, { x: 3, y: 50 }] }, commands: [] }), 409, 'BAD_COMMANDS');
    refused(await pass('TWO_BATTERIES', { plan, commands: [{ tick: 300, capsule: 'PLASMA', x: 21, y: 21 }] }), 409, 'BAD_COMMANDS');
    refused(await pass('TWO_BATTERIES', { plan, commands: [{ tick: 300, ships: [0], building: 'cc' }], endTick: 200 }), 409, 'BAD_END');
    refused(await pass('NO_SUCH', won('TWO_BATTERIES')), 404, 'NOT_FOUND');
  });

  it('keeps the order: the second is shut before the first is won', async () => {
    refused(await pass('HAIL', won('HAIL')), 409, 'LESSON_LOCKED');
    await passed('TWO_BATTERIES');
    expect((await pass('HAIL', won('HAIL'))).statusCode).toBe(200);
    expect(await states()).toEqual(['passed', 'passed', 'open', 'locked', 'locked', 'locked']);
  });

  it('waits for the first lessons of the base, and for a page of this engine', async () => {
    const fresh = await t.commander('Fresh');
    await fresh.call('GET', '/api/v2/base');
    refused(await pass('TWO_BATTERIES', won('TWO_BATTERIES'), fresh), 409, 'TUTORIAL');
    const old = await t.app.inject({ method: 'POST', url: '/api/v2/lessons/TWO_BATTERIES/pass', headers: { ...me.headers, 'x-astera-web': 'abc', 'x-astera-engine': 'v0' }, payload: won('TWO_BATTERIES') });
    refused(old, 426, 'UPDATE_REQUIRED');
  });

  it('won already, is not fought again: the list comes back whatever is sent', async () => {
    await passed('TWO_BATTERIES');
    const r = await pass('TWO_BATTERIES', lost('TWO_BATTERIES'));
    expect(r.statusCode, r.body).toBe(200);
    expect(lessonsSchema.parse(r.json()).lessons.map((l) => l.state)).toEqual(['passed', 'open', 'locked', 'locked', 'locked', 'locked']);
  });

  it('may be told of six times a minute', async () => {
    const all = [];
    for (let k = 0; k < 7; k++) all.push((await pass('TWO_BATTERIES', lost('TWO_BATTERIES'))).statusCode);
    expect(all).toEqual([409, 409, 409, 409, 409, 409, 429]);
  });

  it('sent twice, or won again, is still one pass and leaves its reward as it stands', async () => {
    const both = await Promise.all([pass('TWO_BATTERIES', won('TWO_BATTERIES')), pass('TWO_BATTERIES', won('TWO_BATTERIES'))]);
    expect(both.map((r) => r.statusCode)).toEqual([200, 200]);
    expect((await claim('TWO_BATTERIES')).statusCode).toBe(200);
    expect((await pass('TWO_BATTERIES', won('TWO_BATTERIES'))).statusCode).toBe(200);
    expect(await states()).toEqual(['claimed', 'open', 'locked', 'locked', 'locked', 'locked']);
    expect(await rows()).toHaveLength(1);
  });
});

describe('the reward', () => {
  const gems = async () => (await t.row(me)).doc.econ.gems;
  it('is paid once: metals over the stores, gems in the ledger', async () => {
    await passed('TWO_BATTERIES');
    const before = (await t.view(me)).doc.econ, [first] = (await look()).lessons;
    const r = await claim('TWO_BATTERIES');
    expect(r.statusCode, r.body).toBe(200);
    expect(lessonClaimSchema.parse(r.json()).granted).toEqual(first!.reward);
    const after = (await t.view(me)).doc.econ;
    expect(after.resources.ALLOY - before.resources.ALLOY).toBeCloseTo(first!.reward.alloy, 3);
    expect(after.resources.CRYSTAL - before.resources.CRYSTAL).toBeCloseTo(first!.reward.crystal, 3);
    expect(after.resources.DEUTERIUM).toBeCloseTo(before.resources.DEUTERIUM, 3);
    expect(after.gems - before.gems).toBe(2);
    expect(await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.reason, 'LESSON'))).toMatchObject([{ accountId: me.id, delta: 2, ref: `TWO_BATTERIES:${me.id}` }]);
    refused(await claim('TWO_BATTERIES'), 409, 'LESSON_TAKEN');
    expect(await gems()).toBe(after.gems);
  });

  it('is paid with full stores too, as a daily job is', async () => {
    await passed('TWO_BATTERIES');
    await t.setHome(me, { resources: { ALLOY: 5_000_000, CRYSTAL: 5_000_000 } });
    const { granted } = lessonClaimSchema.parse((await claim('TWO_BATTERIES')).json());
    expect((await t.view(me)).doc.econ.resources.ALLOY).toBeCloseTo(5_000_000 + granted.alloy, 0);
  });

  it('is not there before the pass, nor for a lesson nobody knows, nor under attack', async () => {
    refused(await claim('TWO_BATTERIES'), 409, 'LESSON_OPEN');
    refused(await claim('NO_SUCH'), 404, 'NOT_FOUND');
    await passed('TWO_BATTERIES');
    await t.db.update(v2Bases).set({ underAttackRaidId: '00000000-0000-4000-8000-000000000001' }).where(eq(v2Bases.accountId, me.id));
    refused(await claim('TWO_BATTERIES'), 409, 'UNDER_ATTACK');
    expect(await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.reason, 'LESSON'))).toEqual([]);
  });

  it('is one from two devices at once, on two servers', async () => {
    await passed('TWO_BATTERIES');
    const before = await gems();
    const second = createDb(TEST_DATABASE_URL, { max: 4 });
    const other = buildApp({ db: second.db, clock: t.clock, env: testEnv({ ASTERA_ENGINE_MODE: 'v2' }), logger: pino({ level: 'silent' }) });
    await other.app.ready();
    try {
      const there = () => other.app.inject({ method: 'POST', url: '/api/v2/lessons/TWO_BATTERIES/claim', headers: me.headers });
      const all = await Promise.all([claim('TWO_BATTERIES'), there(), claim('TWO_BATTERIES'), there()]);
      expect(all.map((r) => r.statusCode).sort()).toEqual([200, 409, 409, 409]);
      expect(await gems()).toBe(before + 2);
    } finally { await other.close(); await second.close(); }
  });

  it('is each account\'s own, and goes with it', async () => {
    const them = await t.commander('Other');
    await them.call('GET', '/api/v2/base');
    await t.setHome(them, { doc: past });
    await passed('TWO_BATTERIES');
    expect((await states(them))[0]).toBe('open');
    refused(await claim('TWO_BATTERIES', them), 409, 'LESSON_OPEN');
    await deleteAccount(t.db, t.clock, 'Pilot');
    expect(await rows()).toEqual([]);
  });
});

describe('what a lesson leaves alone', () => {
  it('the fleet, the trophies, the raids, the day\'s jobs and the weekly challenge', async () => {
    const week = async () => (await me.call('GET', '/api/v2/challenge')).json<object>();
    const jobs = async () => dailyQuestsSchema.parse((await me.call('GET', '/api/daily-quests')).json()).quests.map((q) => q.progress);
    const [doc, row, before] = [(await t.row(me)).doc, await t.row(me), await week()];
    await pass('TWO_BATTERIES', won('TWO_BATTERIES'));
    await pass('HAIL', lost('HAIL'));
    const now = await t.row(me);
    expect(now.doc).toEqual(doc);
    expect(now.trophies).toBe(row.trophies);
    expect(await week()).toEqual(before);
    expect(await jobs()).toEqual([0, 0, 0]);
    expect(await t.db.select().from(v2Raids)).toEqual([]);
    expect(await t.db.select().from(v2MockBattles)).toEqual([]);
  });
});
