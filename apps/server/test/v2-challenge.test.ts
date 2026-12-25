import type * as Sentry from '@sentry/node';
import { captureException } from '@sentry/node';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BATTLE_ENGINE, CHALLENGE, MEYDAN, battleResult, challengeFleet, challengeOf, challengeWindow, compareChallenge, fieldToWorld, formationPlaces, runBattle,
  type BattleCommand, type ChallengePick, type ChallengeScore,
} from '@astera/rules/siege2d';
import { accounts, planets, v2Bases, v2GemLedger, v2MockBattles } from '../src/db/schema.js';
import { deleteAccount } from '../src/services/accountDeletion.js';
import { battleViewSchema, replaySchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

vi.mock('@sentry/node', async (original) => ({ ...await original<typeof Sentry>(), captureException: vi.fn() }));

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE WEEKLY CHALLENGE ON THE SERVER (C2). Everyone attacks the week's base with a loaned fleet, three times at most; the
 * server fights each attack again (EN-21), ranks each commander's best one and pays the week once it is final.
 */
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const START = new Date(CHALLENGE.epochMs + HOUR);
const TURN = challengeWindow(1).endsAt;
const FINAL = TURN + 5 * MIN;
const SETUP = challengeOf(1);
/** Fleets the rules' own tests know: this one takes the first week's base whole from the south. */
const WIN: ChallengePick = { SHIELD: 3, HUNTER: 15 };
const NEXT: ChallengePick = { GUARDIAN: 3, HUNTER: 15 };
const fleetOf = (pick: ChallengePick, week = 1) => {
  const made = challengeFleet(challengeOf(week), pick);
  if (!made.ok) throw new Error(made.code);
  return made.fleet;
};
const planOf = (pick: ChallengePick, week = 1) => ({ side: 'S' as const, places: formationPlaces(fleetOf(pick, week), 'STANDARD', 'ATTACK') });
/** The same battle fought here, from the setup and the pick alone. */
const fight = (pick: ChallengePick, commands: BattleCommand[] = []) =>
  battleResult(runBattle({ ...SETUP, fleet: fleetOf(pick) }, [{ tick: 0, ...planOf(pick) }, ...commands], null));
/** The middle of the south field, where a capsule takes hold while the fleets fight there. */
const FIELD = fieldToWorld('S', MEYDAN.width / 2, MEYDAN.depth / 2);
const CENTRE = SETUP.layout.find((i) => i.kind === 'BUILDING' && i.type === 'COMMAND_CENTER')!.id;

const line = z.object({ rank: z.number(), playerId: z.string(), name: z.string(), stars: z.number(), percent: z.number(), ticks: z.number(), skinId: z.string().nullable(), battleId: z.string().optional() }).strict();
const viewSchema = z.object({
  week: z.number(), startsAt: z.string(), endsAt: z.string(), setup: z.unknown(),
  attacks: z.object({ used: z.number(), max: z.number() }).strict(),
  open: z.string().nullable(),
  mine: z.object({ stars: z.number(), percent: z.number(), ticks: z.number(), rank: z.number(), skinId: z.string().nullable(), planetId: z.string() }).strict().nullable(),
  top: z.array(line),
  champions: z.array(z.object({ rank: z.number(), playerId: z.string(), name: z.string() }).strict()),
  rewards: z.array(z.object({ week: z.number(), rank: z.number(), stars: z.number(), gems: z.number() }).strict()),
}).strict();

describe('the weekly challenge', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let me: Commander;

  /** A commander with a base, past the first lessons. */
  const player = async (name: string) => {
    const who = await t.commander(name);
    expect((await who.call('GET', '/api/v2/base')).statusCode).toBe(200);
    await t.setHome(who, { doc: (doc) => ({ ...doc, tutorial: { ...doc.tutorial, skipped: true } }) });
    return who;
  };
  beforeEach(async () => {
    vi.mocked(captureException).mockClear();
    t = await v2App(START);
    me = await player('Pilot');
  });
  afterEach(async () => { await t.close(); });

  const at = (ms: number) => { t.clock.set(new Date(ms)); };
  const look = async (who: Commander) => {
    const r = await who.call('GET', '/api/v2/challenge');
    expect(r.statusCode, r.body).toBe(200);
    return viewSchema.parse(r.json());
  };
  const start = (who: Commander, over: object = {}) => who.call('POST', '/api/v2/challenge/start', { week: 1, pick: WIN, plan: planOf(WIN), ...over });
  const mock = (who: Commander, id: string, path: string, body?: object) => who.call('POST', `/api/v2/mock/${id}/${path}`, body);
  const replay = (who: Commander, id: string) => who.call('GET', `/api/v2/mock/${id}/replay`);
  const claim = (who: Commander, week = 1) => who.call('POST', '/api/v2/challenge/rewards', { week });
  /** An attack begun; its id. */
  const begin = async (who: Commander, over: object = {}) => {
    const r = await start(who, over);
    expect(r.statusCode, r.body).toBe(200);
    return r.json<{ id: string }>().id;
  };
  const rows = () => t.db.select().from(v2MockBattles).orderBy(asc(v2MockBattles.createdAt), asc(v2MockBattles.id));
  const stored = async (id: string) => (await t.db.select().from(v2MockBattles).where(eq(v2MockBattles.id, id)))[0]!;
  /** An attack of that score as the server stores one, for the tests of ranking and pay. */
  const fought = async (who: { id: string }, score: ChallengeScore, { week = 1, attempt = 1, when = t.clock.now() } = {}) => {
    const [row] = await t.db.insert(v2MockBattles).values({
      kind: 'CHALLENGE', accountId: who.id, week, attempt, status: 'DONE', engineVersion: BATTLE_ENGINE, seed: SETUP.seed, fleet: fleetOf(WIN), capsules: SETUP.capsules,
      snapshot: { layout: [...SETUP.layout], garrisons: SETUP.held.map((h) => ({ buildingId: h.buildingId, ships: [...h.ships] })), formation: SETUP.formation },
      commands: [{ tick: 0, ...planOf(WIN) }], committedAt: when, lastHeartbeatAt: when, ttlAt: when, resolvedAt: when, createdAt: when,
      ...score, result: { survivors: [], commandCenterDestroyed: score.stars > 0 },
    }).returning();
    return row!;
  };
  const score = (stars: number, percent: number, ticks: number): ChallengeScore => ({ stars, percent, ticks });

  it('shows the running week, its whole base and nothing done yet, and writes nothing', async () => {
    const r = await me.call('GET', '/api/v2/challenge');
    expect(r.statusCode, r.body).toBe(200);
    expect(viewSchema.parse(r.json())).toEqual({
      week: 1, startsAt: new Date(CHALLENGE.epochMs).toISOString(), endsAt: new Date(TURN).toISOString(), setup: JSON.parse(JSON.stringify(SETUP)) as unknown,
      attacks: { used: 0, max: 3 }, open: null, mine: null, top: [], champions: [], rewards: [],
    });
    expect(r.body).not.toMatch(/bot/i);
    expect(await rows()).toEqual([]);
    expect((await t.app.inject({ method: 'GET', url: '/api/v2/challenge' })).statusCode).toBe(401);
  });

  describe('an attack', () => {
    it('is spent the moment it starts, and opens the whole base in a raid\'s shape', async () => {
      const r = await start(me);
      expect(r.statusCode, r.body).toBe(200);
      const answer = r.json<{ id: string; seed: number; base: unknown }>();
      expect(answer).toMatchObject({ kind: 'CHALLENGE', role: 'ATTACKER', status: 'ACTIVE', week: 1, result: null, capsules: SETUP.capsules });
      const base = battleViewSchema.shape.base.parse(answer.base);
      expect(answer.seed).toBe(SETUP.seed);
      expect(base.layout).toEqual(SETUP.layout);
      expect(base.garrisons).toEqual(SETUP.held);
      expect(base.loot.total).toEqual({ ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 });
      expect(await look(me)).toMatchObject({ attacks: { used: 1, max: 3 }, open: answer.id, mine: null, top: [] });
      const [row, ...more] = await rows();
      expect(more).toEqual([]);
      expect(row).toMatchObject({ kind: 'CHALLENGE', accountId: me.id, hostAccountId: null, week: 1, attempt: 1, status: 'ACTIVE', engineVersion: BATTLE_ENGINE,
        seed: SETUP.seed, fleet: fleetOf(WIN), capsules: SETUP.capsules, commands: [{ tick: 0, ...planOf(WIN) }], committedAt: t.clock.now(), createdAt: t.clock.now(), stars: null, result: null });

      t.later(10 * SEC);
      expect((await mock(me, answer.id, 'finish', { commands: [] })).statusCode).toBe(200);
      expect(await look(me)).toMatchObject({ attacks: { used: 1, max: 3 }, open: null });
    });

    it('is settled by the server\'s own fight: a client that claims another result changes nothing', async () => {
      const id = await begin(me);
      t.later(10 * SEC);
      const r = await mock(me, id, 'finish', { commands: [], stars: 0, percent: 1, ticks: 1, result: { stars: 0, percent: 1, commandCenterDestroyed: false }, status: 'DROPPED' });
      expect(r.statusCode, r.body).toBe(200);
      const real = fight(WIN);
      expect(real.stars, 'this fleet takes the base whole').toBe(3);
      const told = { stars: real.stars, percent: real.percent, ticks: real.ticks };
      expect(await stored(id)).toMatchObject({ status: 'DONE', ...told, resolvedAt: t.clock.now(), result: { commandCenterDestroyed: real.commandCenterDestroyed } });
      expect(r.json()).toMatchObject({ id, status: 'DONE', result: told });
      const view = await look(me);
      expect(view.mine).toEqual({ ...told, rank: 1, skinId: null, planetId: expect.any(String) as string });
      expect(view.top).toMatchObject([{ rank: 1, name: 'Pilot', ...told, battleId: id }]);
    });

    it('counts the orders and capsules sent on the way', async () => {
      const id = await begin(me);
      const drop = { tick: 60, capsule: 'RAGE' as const, ...FIELD };
      const order = { tick: 90, ships: [0, 1, 2], building: CENTRE };
      t.later(4 * SEC);
      const sent = await mock(me, id, 'checkpoint', { commands: [drop, order] });
      expect(sent.statusCode, sent.body).toBe(200);
      t.later(4 * SEC);
      const r = await mock(me, id, 'finish', { commands: [] });
      expect(r.statusCode, r.body).toBe(200);
      const real = fight(WIN, [drop, order]);
      expect(real.ticks, 'they make it another battle').not.toBe(fight(WIN).ticks);
      expect(await stored(id)).toMatchObject({ status: 'DONE', stars: real.stars, percent: real.percent, ticks: real.ticks, result: { capsulesUsed: { RAGE: 1 } }, commands: [{ tick: 0, ...planOf(WIN) }, drop, order] });
    });

    it('carries the setup\'s own capsules: none can be asked for, none used beyond them', async () => {
      expect((await start(me, { capsules: { PLASMA: 50 } })).statusCode).toBe(400);
      const id = await begin(me);
      expect((await stored(id)).capsules).toEqual(SETUP.capsules);
      t.later(4 * SEC);
      expect((await mock(me, id, 'checkpoint', { commands: [{ tick: 60, capsule: 'PLASMA', ...FIELD }] })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'NO_CAPSULE_LEFT' } });
    });

    it('a bad pick or plan spends nothing', async () => {
      const plan = planOf(WIN);
      for (const [pick, code] of [[{}, 'EMPTY'], [{ SWARM: 1 }, 'NOT_OFFERED'], [{ SHIELD: 1.5 }, 'BAD_COUNT'], [{ SHIELD: -1 }, 'BAD_COUNT'], [{ SHIELD: 60 }, 'NO_ROOM']] as const) {
        const r = await start(me, { pick });
        expect([r.statusCode, r.json<{ error: string }>().error], code).toEqual([409, code]);
      }
      for (const bad of [{ ...plan, places: plan.places.slice(1) }, { ...plan, places: plan.places.map(() => plan.places[0]!) }]) {
        const r = await start(me, { plan: bad });
        expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'BAD_COMMANDS', params: { index: 0, code: 'BAD_PLAN' } })]);
      }
      expect((await start(me, { plan: { ...plan, side: 'Q' } })).statusCode).toBe(400);
      expect(await rows()).toEqual([]);
      expect((await look(me)).attacks.used).toBe(0);
    });

    it('a pick names counts only: no level, no part, no fleet of one\'s own', async () => {
      for (const over of [{ pick: { ...WIN, level: 9 } }, { pick: { SHIELD: { count: 3, level: 9 } } }, { pick: { ...WIN, modules: ['POWER_CORE'] } },
        { fleet: [{ ship: 'SHIELD', level: 9, hpLost: 0 }] }, { seed: 7 }, { attempt: 3 }]) {
        expect((await start(me, over)).statusCode, JSON.stringify(over)).toBe(400);
      }
      expect(await rows()).toEqual([]);
    });

    it('waits for the end of the tutorial', async () => {
      const fresh = await t.commander('Newcomer');
      await fresh.call('GET', '/api/v2/base');
      const r = await start(fresh);
      expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'TUTORIAL' })]);
      expect(await rows()).toEqual([]);
      await t.setHome(fresh, { doc: (doc) => ({ ...doc, tutorial: { ...doc.tutorial, skipped: true } }) });
      expect((await start(fresh)).statusCode).toBe(200);
    });

    it('a page on an older battle engine must update before it starts or comes back', async () => {
      const page = (url: string, headers: Record<string, string>, payload: object) =>
        t.app.inject({ method: 'POST', url, headers: { ...me.headers, 'x-astera-web': 'a'.repeat(40), ...headers }, payload });
      const body = { week: 1, pick: WIN, plan: planOf(WIN) };
      for (const old of [{}, { 'x-astera-engine': 'v4.2' }] as Record<string, string>[]) {
        const r = await page('/api/v2/challenge/start', old, body);
        expect([r.statusCode, r.json<unknown>()]).toEqual([426, expect.objectContaining({ error: 'UPDATE_REQUIRED' })]);
      }
      expect(await rows()).toEqual([]);
      const r = await page('/api/v2/challenge/start', { 'x-astera-engine': BATTLE_ENGINE }, body);
      expect(r.statusCode, r.body).toBe(200);
      expect((await page(`/api/v2/mock/${r.json<{ id: string }>().id}/resume`, {}, {})).statusCode).toBe(426);
    });
  });

  describe('three a week', () => {
    it('two sent at once make one battle and one refusal, one attack spent', async () => {
      const both = await Promise.all([start(me), start(me)]);
      const [ok, refused] = both.sort((a, b) => a.statusCode - b.statusCode);
      expect([ok.statusCode, refused.statusCode]).toEqual([200, 409]);
      expect(refused.json()).toMatchObject({ error: 'BATTLE_OPEN', params: { id: ok.json<{ id: string }>().id } });
      expect(await rows()).toHaveLength(1);
      expect((await look(me)).attacks.used).toBe(1);
    });

    /** One battle runs at a time, so four starts can only spend three attacks with each battle ended in between. */
    it('four starts sent at once, again and again, make exactly three rows', async () => {
      for (const attempt of [1, 2, 3]) {
        const four = await Promise.all([1, 2, 3, 4].map(() => start(me)));
        expect(four.map((r) => r.statusCode).sort(), `attack ${String(attempt)}`).toEqual([200, 409, 409, 409]);
        const { id } = four.find((r) => r.statusCode === 200)!.json<{ id: string }>();
        expect((await stored(id)).attempt).toBe(attempt);
        t.later(5 * SEC);
        expect((await mock(me, id, 'finish', { commands: [] })).statusCode).toBe(200);
      }
      const four = await Promise.all([1, 2, 3, 4].map(() => start(me)));
      expect(four.map((r) => r.json<{ error: string }>().error)).toEqual(Array.from({ length: 4 }, () => 'NO_ATTACKS'));
      expect((await rows()).map((r) => r.attempt)).toEqual([1, 2, 3]);
      expect((await look(me)).attacks).toEqual({ used: 3, max: 3 });
    });

    it('the database itself refuses a fourth attack, a number used twice, a second open battle and a mixed-up row', async () => {
      const row = await fought(me, score(1, 50, 900));
      await expect(fought(me, score(1, 50, 900), { attempt: 4 })).rejects.toThrow();
      await expect(fought(me, score(1, 50, 900))).rejects.toThrow();
      const other = await player('Other');
      const { id: _id, stars: _s, percent: _p, ticks: _t, result: _r, resolvedAt: _at, ...open } = row;
      await t.db.insert(v2MockBattles).values({ ...open, attempt: 2, status: 'ACTIVE' });
      await expect(t.db.insert(v2MockBattles).values({ ...open, attempt: 3, status: 'ACTIVE' })).rejects.toThrow();
      for (const wrong of [{ hostAccountId: other.id }, { week: null }, { attempt: null }, { kind: 'FRIENDLY' as const }, { status: 'DONE' as const }]) {
        await expect(t.db.insert(v2MockBattles).values({ ...open, accountId: other.id, status: 'ACTIVE', ...wrong }), JSON.stringify(wrong)).rejects.toThrow();
      }
      await t.db.insert(v2MockBattles).values({ ...open, accountId: other.id, status: 'ACTIVE' });
    });
  });

  describe('the clock and the cheats', () => {
    it('takes no command from the future, none out of order, none for a ship that is not there', async () => {
      const id = await begin(me);
      t.later(4 * SEC);
      const refusal = async (command: object) => (await mock(me, id, 'checkpoint', { commands: [command] })).json<unknown>();
      expect(await refusal({ tick: 900, ships: [0], building: CENTRE })).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'FUTURE' } });
      expect(await refusal({ tick: 100, ships: [99], building: CENTRE })).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_ORDER' } });
      expect((await mock(me, id, 'checkpoint', { commands: [{ tick: 100, ships: [0], building: CENTRE }] })).statusCode).toBe(200);
      expect(await refusal({ tick: 50, ships: [0], building: CENTRE })).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'OUT_OF_ORDER' } });
      expect((await stored(id)).commands).toHaveLength(2);
    });

    it('takes none older than the last word heard, less the slack of a slow line', async () => {
      const id = await begin(me);
      t.later(14 * SEC);
      expect((await mock(me, id, 'checkpoint', { commands: [] })).statusCode).toBe(200);
      const late = { commands: [{ tick: 200, ships: [0], building: CENTRE }] };
      for (const path of ['checkpoint', 'finish']) {
        expect((await mock(me, id, path, late)).json(), path).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'LATE' } });
      }
      expect((await mock(me, id, 'checkpoint', { commands: [{ tick: 280, ships: [0], building: CENTRE }] })).statusCode).toBe(200);
    });

    it('ends no battle ahead of the clock or before its last command', async () => {
      const id = await begin(me);
      t.later(5 * SEC);
      expect((await mock(me, id, 'finish', { commands: [], endTick: 5000 })).json()).toMatchObject({ error: 'BAD_END' });
      expect((await mock(me, id, 'finish', { commands: [{ tick: 120, ships: [0], building: CENTRE }], endTick: 60 })).json()).toMatchObject({ error: 'BAD_END' });
      expect(await stored(id)).toMatchObject({ status: 'ACTIVE', commands: [{ tick: 0 }] });
      expect((await mock(me, id, 'finish', { commands: [], endTick: 120 })).json()).toMatchObject({ result: { ticks: 120 } });
    });

    it('someone else\'s battle does not exist, a finished one is over', async () => {
      const other = await player('Other');
      const id = await begin(me);
      t.later(5 * SEC);
      for (const [path, body] of [['start', { plan: planOf(WIN) }], ['checkpoint', { commands: [] }], ['finish', { commands: [] }], ['resume', {}]] as const) {
        expect((await mock(other, id, path, body)).statusCode, path).toBe(404);
      }
      expect((await stored(id)).status).toBe('ACTIVE');
      expect((await mock(me, id, 'finish', { commands: [] })).statusCode).toBe(200);
      const done = await stored(id);
      for (const [path, body] of [['checkpoint', { commands: [] }], ['finish', { commands: [], endTick: 1 }], ['resume', {}]] as const) {
        expect((await mock(me, id, path, body)).json(), path).toMatchObject({ error: 'NOT_ACTIVE' });
      }
      expect((await mock(me, id, 'start', { plan: planOf(WIN) })).json()).toMatchObject({ error: 'NOT_SCOUTING' });
      expect(await stored(id)).toEqual(done);
      expect((await mock(me, 'nonsense', 'finish', { commands: [] })).statusCode).toBe(400);
    });

    it('two racing finishes settle once', async () => {
      const id = await begin(me);
      t.later(10 * SEC);
      const both = await Promise.all([mock(me, id, 'finish', { commands: [] }), mock(me, id, 'finish', { commands: [] })]);
      expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    });
  });

  describe('a commander who goes quiet', () => {
    it('is settled 30 s after the last word by the worker; a finish after that is too late', async () => {
      const id = await begin(me);
      t.later(29 * SEC);
      await t.tick();
      expect((await stored(id)).status).toBe('ACTIVE');
      t.later(1 * SEC);
      expect((await mock(me, id, 'finish', { commands: [] })).json(), 'before the sweep too').toMatchObject({ error: 'NOT_ACTIVE' });
      await t.tick();
      const real = fight(WIN);
      expect(await stored(id)).toMatchObject({ status: 'DONE', stars: real.stars, percent: real.percent, ticks: real.ticks });
      expect((await mock(me, id, 'finish', { commands: [] })).json()).toMatchObject({ error: 'NOT_ACTIVE' });
      expect((await look(me)).attacks.used).toBe(1);
    });

    it('is settled by a read as well', async () => {
      const id = await begin(me);
      t.later(30 * SEC);
      expect(await look(me)).toMatchObject({ open: null, mine: { stars: fight(WIN).stars, rank: 1 } });
      expect((await stored(id)).status).toBe('DONE');
    });

    it('comes back to the battle where it stands: every order so far, and a word heard', async () => {
      const id = await begin(me);
      const order = { tick: 90, ships: [0, 1], building: CENTRE };
      t.later(5 * SEC);
      await mock(me, id, 'checkpoint', { commands: [order] });
      t.later(20 * SEC);
      const back = await mock(me, id, 'resume');
      expect(back.statusCode, back.body).toBe(200);
      expect(back.json()).toMatchObject({ id, status: 'ACTIVE', seed: SETUP.seed, battleMs: 25 * SEC, commands: [{ tick: 0, ...planOf(WIN) }, order], base: { formation: SETUP.formation } });
      t.later(20 * SEC);
      await t.tick();
      expect((await stored(id)).status, '20 s after coming back').toBe('ACTIVE');
    });

    it('has 225 s in all, however often they are heard', async () => {
      const id = await begin(me);
      for (let s = 25; s <= 200; s += 25) {
        t.later(25 * SEC);
        expect((await mock(me, id, 'checkpoint', { commands: [] })).statusCode, `${String(s)} s`).toBe(200);
      }
      t.later(24 * SEC);
      expect((await mock(me, id, 'checkpoint', { commands: [] })).statusCode).toBe(200);
      t.later(1 * SEC);
      expect((await mock(me, id, 'checkpoint', { commands: [] })).json()).toMatchObject({ error: 'NOT_ACTIVE' });
      await t.tick();
      expect((await stored(id)).status).toBe('DONE');
    });
  });

  it('an attack the server cannot settle is given back a minute after its end, and holds nobody else up', async () => {
    const other = await player('Other');
    const id = await begin(me);
    await t.db.update(v2MockBattles).set({ commands: [] }).where(eq(v2MockBattles.id, id));
    t.later(1 * SEC);
    const behind = await begin(other);
    t.later(31 * SEC);
    expect(await look(me)).toMatchObject({ open: id, attacks: { used: 1 } });
    expect((await start(me)).json()).toMatchObject({ error: 'BATTLE_OPEN', params: { id } });
    await t.tick();
    expect((await stored(id)).status, 'first in line and still open').toBe('ACTIVE');
    expect((await stored(behind)).status).toBe('DONE');
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), { extra: { mockBattleId: id } });

    t.later(60 * SEC);
    expect(await look(me)).toMatchObject({ open: null, attacks: { used: 0 }, mine: null });
    expect(await stored(id)).toMatchObject({ status: 'DROPPED', stars: null, result: null });
    expect((await stored(await begin(me))).attempt).toBe(1);
  });

  describe('the turn of the week', () => {
    it('an attack begun at 05:59:59 UTC on Monday is the old week\'s; from 06:00:00 the old page is refused', async () => {
      at(TURN - 1 * SEC);
      expect(new Date(TURN).toISOString()).toMatch(/T06:00:00\.000Z$/);
      const id = await begin(me);
      at(TURN);
      const late = await player('Late');
      const old = await start(late);
      expect([old.statusCode, old.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'WEEK_OVER' })]);
      expect((await start(late, { week: 3 })).json()).toMatchObject({ error: 'WEEK_OVER' });
      expect(await rows()).toHaveLength(1);
      expect(await look(me)).toMatchObject({ week: 2, attacks: { used: 0, max: 3 }, open: id, top: [], champions: [] });
      const next = { week: 2, pick: NEXT, plan: planOf(NEXT, 2) };
      expect((await start(me, next)).json(), 'the old battle still runs').toMatchObject({ error: 'BATTLE_OPEN', params: { id } });
      t.later(10 * SEC);
      expect((await mock(me, id, 'finish', { commands: [] })).statusCode).toBe(200);
      expect(await stored(id)).toMatchObject({ week: 1, attempt: 1, status: 'DONE' });
      expect(await stored(await begin(me, next))).toMatchObject({ week: 2, attempt: 1, seed: challengeOf(2).seed });
    });

    it('is final five minutes after its end and not before: rewards, champions', async () => {
      await fought(me, score(2, 80, 3000));
      at(FINAL - 1);
      expect((await claim(me)).json()).toMatchObject({ error: 'NOT_FINAL' });
      expect(await look(me)).toMatchObject({ champions: [], rewards: [] });
      at(FINAL);
      expect(await look(me)).toMatchObject({ champions: [{ rank: 1, name: 'Pilot' }], rewards: [{ week: 1, rank: 1, stars: 2, gems: 60 }] });
      const r = await claim(me);
      expect([r.statusCode, r.json<unknown>()]).toEqual([200, { applied: true, gems: 60 }]);
      expect((await claim(me, 2)).json(), 'the running week').toMatchObject({ error: 'NOT_FINAL' });
    });

    it('wears no mark for a week without a star, as it pays nothing', async () => {
      await fought(me, score(1, 55, 3000));
      await fought(await player('Starless'), score(0, 40, 3000));
      at(FINAL);
      expect((await look(me)).champions.map((c) => c.name)).toEqual(['Pilot']);
    });

    it('lists a week that has been, and none that has not', async () => {
      await fought(me, score(2, 80, 3000));
      const top = (week: number | string) => me.call('GET', `/api/v2/challenge/${String(week)}/top`);
      expect([(await top(1)).statusCode, (await top(2)).statusCode]).toEqual([404, 404]);
      at(TURN);
      const r = await top(1);
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ week: 1, top: [{ rank: 1, name: 'Pilot', stars: 2, percent: 80, ticks: 3000 }], mine: { rank: 1, stars: 2, percent: 80, ticks: 3000 } });
      expect((await (await player('Late')).call('GET', '/api/v2/challenge/1/top')).json(), 'one who never attacked').toMatchObject({ mine: null });
      expect((await top(2)).statusCode).toBe(404);
      expect([(await top(0)).statusCode, (await top('x')).statusCode]).toEqual([400, 400]);
    });
  });

  describe('the ranking', () => {
    it('takes each commander\'s best attack and orders them as `compareChallenge` does, then by the earlier end, then by id', async () => {
      const T0 = START.getTime();
      /** Each commander's attacks: the score, and the minute it ended. */
      const SCORES: Readonly<Record<string, readonly (readonly [ChallengeScore, number])[]>> = {
        Ada: [[score(1, 99, 100), 1], [score(2, 60, 5000), 2]],
        Bora: [[score(2, 60, 5000), 3], [score(2, 60, 4999), 9], [score(0, 0, 5400), 10]],
        Cem: [[score(2, 61, 5300), 5]],
        Deniz: [[score(2, 60, 5000), 1], [score(2, 60, 5000), 4]],
        Ece: [[score(0, 49, 20), 1]],
        Firat: [[score(2, 60, 5000), 2]],
        Gul: [[score(3, 100, 5400), 8], [score(3, 100, 5399), 7]],
      };
      const best: { name: string; score: ChallengeScore; at: number; id: string }[] = [];
      const order = (a: typeof best[number], b: typeof best[number]) => compareChallenge(a.score, b.score) || a.at - b.at || (a.id < b.id ? -1 : 1);
      for (const [name, attacks] of Object.entries(SCORES)) {
        const who = await player(name);
        const done: typeof best = [];
        for (const [i, [s, minute]] of attacks.entries()) {
          const when = T0 + minute * MIN;
          done.push({ name, score: s, at: when, id: (await fought(who, s, { attempt: i + 1, when: new Date(when) })).id });
        }
        best.push(done.sort(order)[0]!);
      }
      const expected = best.sort(order).map((b, i) => ({ rank: i + 1, name: b.name, ...b.score }));
      expect(expected.map((e) => e.name).filter((n) => n !== 'Ada' && n !== 'Firat')).toEqual(['Gul', 'Cem', 'Bora', 'Deniz', 'Ece']);
      at(T0 + 20 * MIN);
      const { top, mine } = await look(me);
      expect(top.map(({ rank, name, stars, percent, ticks }) => ({ rank, name, stars, percent, ticks }))).toEqual(expected);
      expect(mine, 'who has not attacked has no rank').toBeNull();
      expect(top.every((l) => l.battleId === undefined), 'a stranger\'s attack stays theirs this week').toBe(true);
    });

    it('lists the first fifty and still tells the others their own rank', async () => {
      for (let i = 0; i < 51; i++) await fought(await player(`Ace${String(i)}`), score(3, 100, 1000 + i));
      await fought(me, score(1, 50, 5000));
      const { top, mine } = await look(me);
      expect(top.map((l) => l.rank)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
      expect(mine).toMatchObject({ stars: 1, percent: 50, ticks: 5000, rank: 52 });
    }, 60_000);

    it('shows each commander\'s planet look, and where nobody\'s planet is but one\'s own', async () => {
      const homeOf = async (who: Commander) => (await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, who.id)))[0]!.planetId;
      const [plain, gone] = [await player('Plain'), await player('Gone')];
      const looks = [[me, 'planet-lava'], [plain, null], [gone, 'a-look-no-longer-sold']] as const;
      for (const [i, [who, equippedSkinId]] of looks.entries()) {
        await t.db.update(planets).set({ equippedSkinId }).where(eq(planets.id, await homeOf(who)));
        await fought(who, score(3, 100, 1000 + i));
      }
      const { top, mine } = await look(me);
      expect(top.map((l) => [l.name, l.skinId])).toEqual([['Pilot', 'planet-lava'], ['Plain', null], ['Gone', null]]);
      expect(mine).toMatchObject({ skinId: 'planet-lava', planetId: await homeOf(me) });
      expect(JSON.stringify(top), 'a list is no way to find a planet').not.toContain(await homeOf(plain));
    });

    it('leaves the operators out, as the trophy ladder does', async () => {
      await t.close();
      t = await v2App(START, { ADMIN_USERNAMES: 'operator' });
      const [operator, pilot] = [await player('Operator'), await player('Pilot')];
      await t.db.update(accounts).set({ username: 'operator' }).where(eq(accounts.id, operator.id));
      await fought(operator, score(3, 100, 100));
      await fought(pilot, score(1, 50, 5000));
      expect((await look(pilot)).top.map((l) => [l.rank, l.name])).toEqual([[1, 'Pilot']]);
      expect((await look(operator)).mine).toBeNull();
      at(FINAL);
      expect((await claim(operator)).json()).toMatchObject({ error: 'NO_REWARD' });
      expect((await claim(pilot)).json()).toEqual({ applied: true, gems: 60 });
    });
  });

  describe('the reward', () => {
    const ledger = () => t.db.select().from(v2GemLedger).where(eq(v2GemLedger.reason, 'CHALLENGE')).orderBy(asc(v2GemLedger.id));

    it('pays ranks 1, 2, 3 and 4 what the rules say, and nothing below a star', async () => {
      const [second, third, fourth, none, absent] = [await player('Second'), await player('Third'), await player('Fourth'), await player('None'), await player('Absent')];
      await fought(me, score(3, 100, 1000));
      await fought(second, score(3, 100, 2000));
      await fought(third, score(2, 90, 1000));
      await fought(fourth, score(1, 50, 1000));
      await fought(none, score(0, 49, 1000));
      at(FINAL + HOUR);
      for (const [who, rank, gems] of [[me, 1, 60], [second, 2, 40], [third, 3, 30], [fourth, 4, 10]] as const) {
        const before = (await t.view(who)).doc.econ.gems;
        expect((await look(who)).rewards).toMatchObject([{ week: 1, rank, gems }]);
        expect((await claim(who)).json(), `rank ${String(rank)}`).toEqual({ applied: true, gems });
        expect((await t.view(who)).doc.econ.gems - before).toBe(gems);
        expect((await look(who)).rewards).toEqual([]);
      }
      for (const who of [none, absent]) {
        expect((await look(who)).rewards).toEqual([]);
        const r = await claim(who);
        expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'NO_REWARD' })]);
      }
      expect((await ledger()).map(({ accountId, delta, ref }) => ({ accountId, delta, ref }))).toEqual(
        ([[me, 60], [second, 40], [third, 30], [fourth, 10]] as const).map(([who, delta]) => ({ accountId: who.id, delta, ref: `1:${who.id}` })));
      expect((await look(me)).champions.map((c) => c.name)).toEqual(['Pilot', 'Second', 'Third']);
    });

    it('two claims at once pay once, and a third later pays nothing', async () => {
      await fought(me, score(3, 100, 1000));
      at(FINAL);
      const before = (await t.view(me)).doc.econ.gems;
      const both = await Promise.all([claim(me), claim(me)]);
      expect(both.map((r) => r.statusCode)).toEqual([200, 200]);
      expect(both.map((r) => r.json<{ applied: boolean }>().applied).sort()).toEqual([false, true]);
      expect((await claim(me)).json()).toEqual({ applied: false });
      expect((await t.view(me)).doc.econ.gems - before).toBe(60);
      expect(await ledger()).toHaveLength(1);
    });

    it('settles what is still open of the week before it pays: no place moves afterwards', async () => {
      const slow = await player('Slow');
      await fought(me, score(2, 90, 1000));
      at(TURN - 1 * SEC);
      const id = await begin(slow);
      at(FINAL);
      expect((await claim(me)).json()).toEqual({ applied: true, gems: 40 });
      expect(await stored(id)).toMatchObject({ status: 'DONE', stars: 3 });
      expect((await claim(slow)).json()).toEqual({ applied: true, gems: 60 });
    });

    it('waits for eight finished weeks', async () => {
      for (const week of [1, 2, 9]) await fought(me, score(1, 50, 1000), { week, when: new Date(challengeWindow(week).startsAt + HOUR) });
      at(challengeWindow(10).startsAt + HOUR);
      expect((await look(me)).rewards.map((r) => r.week)).toEqual([9, 2]);
      expect((await claim(me, 1)).json()).toMatchObject({ error: 'NO_REWARD' });
      expect((await claim(me, 2)).json()).toEqual({ applied: true, gems: 60 });
      expect((await look(me)).rewards.map((r) => r.week)).toEqual([9]);
    });
  });

  describe('a replay', () => {
    it('is its commander\'s alone until the week is final, then everyone\'s', async () => {
      const stranger = await player('Stranger');
      const id = await begin(me);
      const live = await replay(me, id);
      expect(live.statusCode, live.body).toBe(200);
      expect(replaySchema.parse(live.json())).toMatchObject({ replayable: true, status: 'ACTIVE', result: null });
      t.later(10 * SEC);
      await mock(me, id, 'finish', { commands: [] });
      expect((await look(me)).top[0]!.battleId).toBe(id);
      expect((await look(stranger)).top[0]!.battleId).toBeUndefined();
      expect((await replay(stranger, id)).statusCode).toBe(404);
      at(FINAL - 1);
      expect((await replay(stranger, id)).statusCode).toBe(404);
      const list = async () => (await stranger.call('GET', '/api/v2/challenge/1/top')).json<{ top: { battleId?: string }[] }>().top;
      expect((await list())[0]!.battleId).toBeUndefined();
      at(FINAL);
      expect((await list())[0]!.battleId).toBe(id);
      const r = await replay(stranger, id);
      expect(r.statusCode, r.body).toBe(200);
      const seen = replaySchema.parse(r.json());
      const again = battleResult(runBattle({ layout: seen.layout!, seed: seen.seed!, fleet: seen.fleet!, held: seen.garrisons!, formation: seen.formation, silenced: seen.silenced }, seen.commands!, null));
      expect(seen.result).toMatchObject({ stars: again.stars, percent: again.percent, ticks: again.ticks });
    });

    it('of an attack never settled stays closed to strangers', async () => {
      const stranger = await player('Stranger');
      const id = await begin(me);
      await t.db.update(v2MockBattles).set({ status: 'DROPPED', resolvedAt: t.clock.now() }).where(eq(v2MockBattles.id, id));
      at(FINAL);
      expect((await replay(stranger, id)).statusCode).toBe(404);
      expect((await replay(me, id)).statusCode).toBe(200);
      expect((await replay(me, '00000000-0000-4000-8000-000000000000')).statusCode).toBe(404);
    });

    it('from another engine tells its score only', async () => {
      const { id } = await fought(me, score(2, 80, 3000));
      await t.db.update(v2MockBattles).set({ engineVersion: 'v0' }).where(eq(v2MockBattles.id, id));
      const r = await replay(me, id);
      expect(r.json()).toMatchObject({ replayable: false, engineVersion: 'v0', result: { stars: 2, percent: 80, ticks: 3000 } });
      expect(r.json()).not.toHaveProperty('seed');
      expect(r.json()).not.toHaveProperty('commands');
    });
  });

  it('leaves the commander\'s own base as it was', async () => {
    const base = async () => { const { seenAt: _seen, ...row } = await t.row(me); return row; };
    const ledger = () => t.db.select().from(v2GemLedger).orderBy(asc(v2GemLedger.id));
    const before = { base: await base(), ledger: await ledger() };
    const id = await begin(me);
    t.later(10 * SEC);
    await mock(me, id, 'finish', { commands: [] });
    await look(me);
    expect({ base: await base(), ledger: await ledger() }).toEqual(before);
  });

  it('goes with a deleted account, and with time: rows older than 90 days are forgotten', async () => {
    const leaver = await player('Leaver');
    await fought(leaver, score(3, 100, 1000));
    await fought(me, score(1, 50, 1000));
    await deleteAccount(t.db, t.clock, 'Leaver');
    expect((await rows()).map((r) => r.accountId)).toEqual([me.id]);
    expect((await look(me)).mine).toMatchObject({ rank: 1 });

    const young = await fought(me, score(1, 50, 1000), { attempt: 2, when: new Date(START.getTime() + 2 * DAY) });
    at(START.getTime() + 90 * DAY);
    await t.tick();
    expect(await rows()).toHaveLength(2);
    t.later(1 * SEC);
    await t.tick();
    expect((await rows()).map((r) => r.id)).toEqual([young.id]);
    expect(await t.db.select().from(v2Bases).where(eq(v2Bases.accountId, me.id))).toHaveLength(1);
  });
});
