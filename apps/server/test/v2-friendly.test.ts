import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmyShip, BaseDoc } from '@astera/rules/base2d';
import { BATTLE_ENGINE, MEYDAN, battleResult, challengeFleet, challengeOf, fieldToWorld, formationPlaces, runBattle, sampleKm5Base, sampleKm5Garrisons } from '@astera/rules/siege2d';
import {
  accountRewards, accounts, clanMemberships, clans, cosmeticEntitlements, deferredPushes, missions, notifications, planets, rewardGrants, v2Bases, v2GemLedger, v2MockBattles, v2Raids,
} from '../src/db/schema.js';
import { deleteAccount } from '../src/services/accountDeletion.js';
import { battleViewSchema, replaySchema, scoutViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * THE FRIENDLY BATTLE ON THE SERVER (C2). A copy of a clan mate's base against a healthy copy of the commander's whole home
 * fleet: any time, no permission, nothing at stake on either side. It shows the base's traps, so its attacker may not raid
 * that base for a day.
 */
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** Ships at home, some of them wounded. */
const ARMY: ArmyShip[] = [
  ...Array.from({ length: 4 }, (_, i) => ({ ship: 'SHIELD' as const, level: 1, hpLost: i * 5 })),
  ...Array.from({ length: 6 }, (_, i) => ({ ship: 'SNIPER' as const, level: 1, hpLost: i })),
];
/** A fleet that takes the sample base whole. */
const STRONG: ArmyShip[] = [
  ...Array.from({ length: 8 }, () => ({ ship: 'SHIELD' as const, level: 3, hpLost: 0 })), ...Array.from({ length: 16 }, () => ({ ship: 'SNIPER' as const, level: 3, hpLost: 0 })),
];
/** Ships whatever order they are kept in. */
const sorted = <T extends ArmyShip>(ships: readonly T[]): T[] => [...ships].sort((a, b) => a.ship.localeCompare(b.ship) || a.hpLost - b.hpLost);
/** What a sniper wears in `km5Doc`. */
const PART = [{ id: 'FRACTURE_AMP', level: 2 }];

/** The sample KM 5 base with a hidden gun, a workshop and a launch pad, its parts worn, a clan hangar with ships in. */
function km5Doc(base: BaseDoc): BaseDoc {
  const items = sampleKm5Base();
  const more = [
    { id: 'arc', type: 'ARC_PYLON' as const, level: 1, x: 20, y: 7 }, { id: 'mw', type: 'MODULE_WORKSHOP' as const, level: 1, x: 18, y: 9 },
    { id: 'pad', type: 'LAUNCH_PAD' as const, level: 1, x: 7, y: 7 },
  ];
  const buildings = [...items.filter((i) => i.kind !== 'OBSTACLE'), ...more].map((i) => ({ id: i.id, type: i.type, level: i.level })) as BaseDoc['econ']['buildings'];
  return {
    ...base,
    econ: { ...base.econ, buildings },
    placed: Object.fromEntries([...items, ...more].map((i) => [i.id, { x: i.x, y: i.y }])),
    obstacles: [],
    clanHangar: sampleKm5Garrisons().find((g) => g.buildingId === 'ch')!.ships.map((s) => ({ ship: s.ship, level: s.level, hpLost: s.hpLost })),
    modules: { FRACTURE_AMP: 2 }, loadouts: { SNIPER: ['FRACTURE_AMP'] },
    capsules: { RAGE: 2, MEND: 1 },
  };
}

const logSchema = z.array(z.object({
  id: z.string(), role: z.enum(['ATTACKER', 'DEFENDER']), opponent: z.string(), playerId: z.string(), stars: z.number(), percent: z.number(), ticks: z.number(), at: z.string(),
}).strict());

describe('the friendly battle', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let stranger: Commander;

  const planetOf = async (who: Commander) => (await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId)))[0]!;
  const playerOf = async (who: Commander) => (await planetOf(who)).controllerPlayerId!;
  const join = async (members: readonly Commander[], name = 'Mates') => {
    const homes = await Promise.all(members.map(planetOf));
    const at = t.clock.now();
    const [clan] = await t.db.insert(clans).values({ seasonId: homes[0]!.seasonId, name, nameKey: name.toLowerCase(), tag: name.slice(0, 3).toUpperCase(), createdAt: at }).returning();
    await t.db.insert(clanMemberships).values(homes.map((home, slot) => ({ seasonId: home.seasonId, clanId: clan!.id, playerId: home.controllerPlayerId!, slot,
      role: slot === 0 ? 'LEADER' as const : 'MEMBER' as const, joinedAt: at, matureAt: at, aidPolicyChangedAt: at })));
  };
  const leave = async (who: Commander) => {
    await t.db.update(clanMemberships).set({ leftAt: t.clock.now() }).where(and(eq(clanMemberships.playerId, await playerOf(who)), isNull(clanMemberships.leftAt)));
  };

  beforeEach(async () => {
    t = await v2App();
    [atk, def, stranger] = [await t.commander('Raider'), await t.commander('Keeper'), await t.commander('Stranger')];
    for (const [i, who] of [atk, def, stranger].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { doc: km5Doc, army: ARMY, resources: { ALLOY: 150_000, CRYSTAL: 150_000, DEUTERIUM: 100 } });
    }
    await join([atk, def]);
  });
  afterEach(async () => { await t.close(); });

  const open = async (who: Commander, target: Commander, capsules?: object) => who.call('POST', '/api/v2/friendly', { playerId: await playerOf(target), ...(capsules ? { capsules } : {}) });
  const mock = (who: Commander, id: string, path: string, body?: object) => who.call('POST', `/api/v2/mock/${id}/${path}`, body);
  const replay = (who: Commander, id: string) => who.call('GET', `/api/v2/mock/${id}/replay`);
  const log = async (who: Commander) => logSchema.parse((await who.call('GET', '/api/v2/friendly/log')).json());
  const rows = () => t.db.select().from(v2MockBattles).orderBy(asc(v2MockBattles.createdAt), asc(v2MockBattles.id));
  const stored = async (id: string) => (await t.db.select().from(v2MockBattles).where(eq(v2MockBattles.id, id)))[0]!;
  const planOf = async (id: string) => ({ side: 'S' as const, places: formationPlaces((await stored(id)).fleet, 'STANDARD', 'ATTACK') });
  const scout = async (who = atk, target = def) => {
    const r = await open(who, target);
    expect(r.statusCode, r.body).toBe(200);
    return r.json<{ id: string }>().id;
  };
  const start = async (who: Commander, id: string) => mock(who, id, 'start', { plan: await planOf(id) });
  /** A friendly battle begun; its id. */
  const begin = async (who = atk, target = def) => {
    const id = await scout(who, target);
    const r = await start(who, id);
    expect(r.statusCode, r.body).toBe(200);
    return id;
  };
  const finish = async (who: Commander, id: string) => {
    const r = await mock(who, id, 'finish', { commands: [] });
    expect(r.statusCode, r.body).toBe(200);
    return r;
  };
  /** The server's battle again, from what it stored. */
  const refight = async (id: string) => {
    const { snapshot: s, seed, fleet, commands } = await stored(id);
    return battleResult(runBattle({ layout: s.layout, seed, fleet, held: s.garrisons, formation: s.formation ?? 'STANDARD', silenced: false, ...(s.boosts ? { boosts: s.boosts } : {}) }, commands, null));
  };
  const launch = async (who: Commander, target: Commander) => who.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(target)).planetId, fleet: { SNIPER: 1 } });

  describe('opening one', () => {
    it('shows the base as a scout sees it: no trap, no hidden gun, no part, nothing to take, never silenced', async () => {
      await t.db.update(planets).set({ empUntil: new Date(t.clock.now().getTime() + HOUR) }).where(eq(planets.id, (await t.row(def)).planetId));
      const r = await open(atk, def);
      expect(r.statusCode, r.body).toBe(200);
      const answer = r.json<{ id: string; base: unknown }>();
      expect(answer).toMatchObject({ kind: 'FRIENDLY', role: 'ATTACKER', status: 'SCOUTING', opponent: 'Keeper', result: null, base: { silenced: false, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } });
      const base = scoutViewSchema.shape.base.parse(answer.base)!;
      expect(base.layout.find((i) => i.id === 'cc')).toMatchObject({ type: 'COMMAND_CENTER', level: 5 });
      expect(base.layout.some((i) => i.kind === 'TRAP')).toBe(false);
      expect(base.layout.some((i) => i.type === 'ARC_PYLON')).toBe(false);
      expect(JSON.stringify(answer.base)).not.toMatch(/modules|garrison/);
      expect(answer).not.toHaveProperty('seed');
      expect(r.body).not.toMatch(/bot/i);

      const row = await stored(answer.id);
      const held = row.snapshot.garrisons.flatMap((g) => g.ships);
      expect(held.length).toBeGreaterThan(ARMY.length);
      expect(base.defence).toEqual({ fleet: held.map(({ ship, level, hpLost }) => ({ ship, level, hpLost })), formation: 'STANDARD' });
      // What the row keeps is the whole of it.
      expect(row.snapshot.layout.filter((i) => i.kind === 'TRAP').length).toBeGreaterThan(0);
      expect(row.snapshot.layout.some((i) => i.id === 'arc')).toBe(true);
      expect(held.some((s) => s.ship === 'SNIPER' && JSON.stringify(s.modules) === JSON.stringify(PART))).toBe(true);
      expect(row.snapshot).not.toHaveProperty('loot');
      expect(row).toMatchObject({ kind: 'FRIENDLY', accountId: atk.id, hostAccountId: def.id, week: null, attempt: null, status: 'SCOUTING', engineVersion: BATTLE_ENGINE, scoutedAt: t.clock.now(), createdAt: t.clock.now(), committedAt: null, commands: [] });
    });

    it('sends every ship at home, healed, with its parts, and only a copy of the capsules asked for', async () => {
      const r = await open(atk, def, { RAGE: 1 });
      expect(r.statusCode, r.body).toBe(200);
      const row = await stored(r.json<{ id: string }>().id);
      expect(sorted(row.fleet)).toEqual(sorted(ARMY).map(({ ship, level }) => ({ ship, level, hpLost: 0, ...(ship === 'SNIPER' ? { modules: PART } : {}) })));
      expect(row.capsules).toEqual({ RAGE: 1, FIELD_MEND: 1 });
      const { doc } = await t.view(atk);
      expect(doc.capsules).toEqual({ RAGE: 2, MEND: 1 });
      expect(sorted(doc.army)).toEqual(sorted(ARMY));
      expect((await stored(await scout())).capsules, 'a raid\'s free one comes along anyway').toEqual({ FIELD_MEND: 1 });
    });

    it('takes a clan mate only: no stranger, not oneself, nobody who does not exist, no mate who left', async () => {
      const refused = async (playerId: string) => {
        const r = await atk.call('POST', '/api/v2/friendly', { playerId });
        expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'NOT_CLANMATE' })]);
      };
      await refused(await playerOf(stranger));
      await refused(await playerOf(atk));
      await refused(randomUUID());
      const keeper = await playerOf(def);
      await leave(def);
      await refused(keeper);
      expect((await atk.call('POST', '/api/v2/friendly', { playerId: 'nobody' })).statusCode).toBe(400);
      expect(await rows()).toEqual([]);
    });

    it('needs a ship at home, and capsules the base holds, by the raid\'s own rules', async () => {
      for (const [capsules, code] of [[{ RAGE: 3 }, 'NOT_ENOUGH_CAPSULES'], [{ PLASMA: 1 }, 'NOT_ENOUGH_CAPSULES'], [{ FIELD_MEND: 1 }, 'BAD_CAPSULES']] as const) {
        const r = await open(atk, def, capsules);
        expect([r.statusCode, r.json<{ error: string }>().error]).toEqual([400, code]);
      }
      expect((await open(atk, def, { RAGE: -1 })).statusCode).toBe(400);
      expect((await open(atk, def, { NUKE: 1 })).statusCode).toBe(400);
      await t.setHome(atk, { army: [] });
      const r = await open(atk, def);
      expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'NO_SHIPS' })]);
      expect(await rows()).toEqual([]);
    });

    it('ten an hour, then it says when the next one opens', async () => {
      const first = t.clock.now().getTime();
      for (let i = 0; i < 10; i++) {
        await scout();
        t.later(MIN);
      }
      const until = new Date(first + HOUR).toISOString();
      const r = await open(atk, def);
      expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'FRIENDLY_LIMIT', params: { until } })]);
      expect(await rows()).toHaveLength(10);
      expect((await open(def, atk)).statusCode, 'each commander has their own ten').toBe(200);
      t.clock.set(new Date(first + HOUR - 1));
      expect((await open(atk, def)).json()).toMatchObject({ error: 'FRIENDLY_LIMIT' });
      t.clock.set(new Date(first + HOUR));
      expect((await open(atk, def)).statusCode).toBe(200);
    });
  });

  describe('one battle at a time', () => {
    it('an unfought scout gives way to the next one, a running battle does not', async () => {
      const first = await scout();
      const second = await scout();
      expect([(await stored(first)).status, (await stored(second)).status]).toEqual(['DROPPED', 'SCOUTING']);
      expect((await start(atk, first)).json()).toMatchObject({ error: 'NOT_SCOUTING' });
      expect((await start(atk, second)).statusCode).toBe(200);
      const r = await open(atk, def);
      expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'BATTLE_OPEN', params: { id: second } })]);
      expect((await atk.call('GET', '/api/v2/challenge')).json()).toMatchObject({ open: second });
      t.later(5 * SEC);
      await finish(atk, second);
      expect((await open(atk, def)).statusCode).toBe(200);
    });

    it('two opened at once leave one open', async () => {
      const both = await Promise.all([open(atk, def), open(atk, def)]);
      expect(both.map((r) => r.statusCode)).toEqual([200, 200]);
      expect((await rows()).map((r) => r.status).sort()).toEqual(['DROPPED', 'SCOUTING']);
    });

    it('the challenge\'s attacks keep to the same rule', async () => {
      const setup = challengeOf(1);
      const made = challengeFleet(setup, { SHIELD: 3 });
      if (!made.ok) throw new Error(made.code);
      const attack = () => atk.call('POST', '/api/v2/challenge/start', { week: 1, pick: { SHIELD: 3 }, plan: { side: 'S', places: formationPlaces(made.fleet, 'STANDARD', 'ATTACK') } });
      const id = await begin();
      expect((await attack()).json()).toMatchObject({ error: 'BATTLE_OPEN', params: { id } });
      t.later(5 * SEC);
      await finish(atk, id);
      const looked = await scout();
      const r = await attack();
      expect(r.statusCode, r.body).toBe(200);
      expect((await stored(looked)).status).toBe('DROPPED');
      expect((await open(atk, def)).json()).toMatchObject({ error: 'BATTLE_OPEN', params: { id: r.json<{ id: string }>().id } });
    });
  });

  describe('fighting it', () => {
    it('a bad plan is refused; a good one opens the traps, the hidden gun and the parts', async () => {
      const id = await scout();
      const plan = await planOf(id);
      expect((await mock(atk, id, 'start', { plan: { ...plan, places: plan.places.slice(1) } })).json()).toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_PLAN', index: 0 } });
      expect((await mock(atk, id, 'start', {})).statusCode).toBe(400);
      for (const who of [def, stranger]) expect((await mock(who, id, 'start', { plan })).statusCode).toBe(404);
      expect((await stored(id)).status).toBe('SCOUTING');
      t.later(20 * SEC);
      const r = await mock(atk, id, 'start', { plan });
      expect(r.statusCode, r.body).toBe(200);
      const answer = r.json<{ seed: number; base: unknown }>();
      const base = battleViewSchema.shape.base.parse(answer.base);
      const row = await stored(id);
      expect(answer).toMatchObject({ id, kind: 'FRIENDLY', status: 'ACTIVE', opponent: 'Keeper', seed: row.seed });
      expect(base.layout).toEqual(row.snapshot.layout);
      expect(base.garrisons).toEqual(row.snapshot.garrisons);
      expect(row).toMatchObject({ status: 'ACTIVE', committedAt: t.clock.now(), commands: [{ tick: 0, ...plan }] });
      expect((await mock(atk, id, 'start', { plan })).json()).toMatchObject({ error: 'NOT_SCOUTING' });
    });

    it('two starts at once begin one battle', async () => {
      const id = await scout();
      const both = await Promise.all([start(atk, id), start(atk, id)]);
      expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    });

    it('the scout lasts as long as a raid\'s, then it is over', async () => {
      const id = await scout();
      t.later(164 * SEC);
      await t.tick();
      expect((await stored(id)).status).toBe('SCOUTING');
      t.later(1 * SEC);
      expect((await start(atk, id)).json()).toMatchObject({ error: 'NOT_SCOUTING' });
      await t.tick();
      expect(await stored(id)).toMatchObject({ status: 'DROPPED', stars: null, committedAt: null });
    });

    it('is settled by the server\'s own fight on the copy: neither the client\'s word nor a change at the host\'s base counts', async () => {
      await t.setHome(atk, { doc: (doc) => ({ ...doc, research: { SHIELD: 3, SNIPER: 3 } }), army: STRONG });
      const id = await begin();
      const collected = await def.call('POST', '/api/v2/base/collect', { id: 'r1' });
      expect(collected.json(), 'the host\'s base is not locked').not.toMatchObject({ error: 'UNDER_ATTACK' });
      await t.setHome(def, { army: [] });
      t.later(10 * SEC);
      const r = await mock(atk, id, 'finish', { commands: [], stars: 0, percent: 1, result: { stars: 0 } });
      expect(r.statusCode, r.body).toBe(200);
      const real = await refight(id);
      expect(real.stars).toBeGreaterThan(0);
      expect((await stored(id)).snapshot.garrisons.flatMap((g) => g.ships).length).toBeGreaterThan(ARMY.length);
      const told = { stars: real.stars, percent: real.percent, ticks: real.ticks };
      expect(await stored(id)).toMatchObject({ status: 'DONE', ...told, result: { commandCenterDestroyed: real.commandCenterDestroyed } });
      expect(r.json()).toMatchObject({ status: 'DONE', result: told });
    });

    it('a page that dropped comes back to the scout and to the battle', async () => {
      const opened = await open(atk, def);
      const { id, base } = opened.json<{ id: string; base: unknown }>();
      t.later(40 * SEC);
      expect((await mock(atk, id, 'resume')).json()).toMatchObject({ status: 'SCOUTING', scoutMs: 40 * SEC, base });
      expect((await mock(def, id, 'resume')).statusCode).toBe(404);
      const fought = (await start(atk, id)).json<{ base: unknown; seed: number }>();
      t.later(12 * SEC);
      expect((await mock(atk, id, 'resume')).json()).toMatchObject({ status: 'ACTIVE', battleMs: 12 * SEC, seed: fought.seed, base: fought.base, commands: [{ tick: 0 }] });
      await finish(atk, id);
      expect((await mock(atk, id, 'resume')).json()).toMatchObject({ error: 'NOT_ACTIVE' });
    });

    it('is settled 30 s after the attacker\'s last word, by the host\'s read of the log too', async () => {
      const id = await begin();
      t.later(29 * SEC);
      expect(await log(def)).toEqual([]);
      t.later(1 * SEC);
      expect(await log(def)).toMatchObject([{ id, role: 'DEFENDER', opponent: 'Raider' }]);
      expect((await mock(atk, id, 'finish', { commands: [] })).json()).toMatchObject({ error: 'NOT_ACTIVE' });
    });

    it('a page on an older battle engine must update before it opens, starts or comes back', async () => {
      const page = (url: string, payload: object) => t.app.inject({ method: 'POST', url, headers: { ...atk.headers, 'x-astera-web': 'a'.repeat(40), 'x-astera-engine': 'v4.2' }, payload });
      expect((await page('/api/v2/friendly', { playerId: await playerOf(def) })).statusCode).toBe(426);
      expect(await rows()).toEqual([]);
      const id = await scout();
      expect((await page(`/api/v2/mock/${id}/start`, { plan: await planOf(id) })).statusCode).toBe(426);
      expect((await page(`/api/v2/mock/${id}/resume`, {})).statusCode).toBe(426);
      // And a replay it asks for is only summed up: it would show another battle.
      expect((await mock(atk, id, 'start', { plan: await planOf(id) })).statusCode).toBe(200);
      const seen = async (engine: string) => (await t.app.inject({ method: 'GET', url: `/api/v2/mock/${id}/replay`, headers: { ...atk.headers, 'x-astera-web': 'a'.repeat(40), 'x-astera-engine': engine } })).json<object>();
      expect(await seen('v4.2')).toMatchObject({ replayable: false });
      expect(await seen('v4.2')).not.toHaveProperty('commands');
      expect(await seen(BATTLE_ENGINE)).toMatchObject({ replayable: true });
    });
  });

  it('changes nothing on either side: bases, worlds, resources, capsules, trophies, shields, flights, raids, messages, rewards', async () => {
    await t.db.update(v2Bases).set({ trophies: 300, shieldUntil: new Date(t.clock.now().getTime() + DAY) }).where(eq(v2Bases.accountId, atk.id));
    /** All a raid would touch, as the database holds it (`seenAt` only stamps a visit). */
    const world = async () => JSON.stringify({
      bases: (await t.db.select().from(v2Bases).orderBy(asc(v2Bases.accountId))).map(({ seenAt: _seen, ...row }) => row),
      worlds: await t.db.select().from(planets).orderBy(asc(planets.id)),
      flights: await t.db.select().from(missions).orderBy(asc(missions.id)),
      raids: await t.db.select().from(v2Raids).orderBy(asc(v2Raids.id)),
      gems: await t.db.select().from(v2GemLedger).orderBy(asc(v2GemLedger.id)),
      messages: [await t.db.select().from(notifications).orderBy(asc(notifications.id)), await t.db.select().from(deferredPushes).orderBy(asc(deferredPushes.id))],
      rewards: [await t.db.select().from(rewardGrants).orderBy(asc(rewardGrants.playerId), asc(rewardGrants.rewardId)),
        await t.db.select().from(accountRewards).orderBy(asc(accountRewards.accountId), asc(accountRewards.rewardId))],
    });
    const before = await world();
    const opened = await open(atk, def, { RAGE: 2 });
    expect(opened.statusCode, opened.body).toBe(200);
    const { id } = opened.json<{ id: string }>();
    expect(await world(), 'after the scout').toBe(before);
    expect((await start(atk, id)).statusCode).toBe(200);
    expect(await world(), 'while it runs').toBe(before);
    t.later(4 * SEC);
    expect((await mock(atk, id, 'checkpoint', { commands: [{ tick: 60, capsule: 'RAGE', ...fieldToWorld('S', MEYDAN.width / 2, MEYDAN.depth / 2) }, { tick: 90, ships: [0, 1], building: 'as1' }] })).statusCode).toBe(200);
    const done = await finish(atk, id);
    expect(done.json()).toMatchObject({ result: { capsulesUsed: { RAGE: 1 } } });
    for (const who of [atk, def]) {
      expect(await log(who)).toHaveLength(1);
      expect((await replay(who, id)).statusCode).toBe(200);
      expect((await who.call('GET', '/api/v2/raids')).json()).toEqual([]);
      expect((await who.call('GET', '/api/v2/raids/log')).json()).toEqual([]);
    }
    expect(await world(), 'after it is settled').toBe(before);
  });

  describe('the log and the replay', () => {
    it('tells both commanders the last twenty, the newest first, and nobody else', async () => {
      const id = await begin();
      expect(await log(atk), 'not while it runs').toEqual([]);
      t.later(10 * SEC);
      await finish(atk, id);
      const row = await stored(id);
      const told = { id, stars: row.stars, percent: row.percent, ticks: row.ticks, at: row.resolvedAt!.toISOString() };
      expect(await log(atk)).toEqual([{ ...told, role: 'ATTACKER', opponent: 'Keeper', playerId: await playerOf(def) }]);
      expect(await log(def)).toEqual([{ ...told, role: 'DEFENDER', opponent: 'Raider', playerId: await playerOf(atk) }]);
      expect(await log(stranger)).toEqual([]);

      const later = (i: number) => new Date(row.resolvedAt!.getTime() + i * MIN);
      for (let i = 1; i <= 20; i++) await t.db.insert(v2MockBattles).values({ ...row, id: randomUUID(), createdAt: later(i), resolvedAt: later(i) });
      const back = randomUUID();
      await t.db.insert(v2MockBattles).values({ ...row, id: back, accountId: def.id, hostAccountId: atk.id, createdAt: later(21), resolvedAt: later(21) });
      const list = await log(atk);
      expect(list).toHaveLength(20);
      expect(list[0]).toMatchObject({ id: back, role: 'DEFENDER', opponent: 'Keeper' });
      expect(list.map((e) => e.at)).toEqual(Array.from({ length: 20 }, (_, i) => later(21 - i).toISOString()));
    });

    it('is open to both commanders from the start on, never to a stranger', async () => {
      const id = await scout();
      for (const who of [atk, def, stranger]) expect((await replay(who, id)).statusCode, 'the traps are still hidden').toBe(404);
      await start(atk, id);
      const live = await replay(def, id);
      expect(live.statusCode, live.body).toBe(200);
      expect(replaySchema.parse(live.json())).toMatchObject({ replayable: true, status: 'ACTIVE', result: null, targetName: 'Keeper', commands: [{ tick: 0 }] });
      t.later(10 * SEC);
      await finish(atk, id);
      const [a, b] = [await replay(atk, id), await replay(def, id)];
      expect(a.json()).toEqual(b.json());
      const seen = replaySchema.parse(a.json());
      const again = battleResult(runBattle({ layout: seen.layout!, seed: seen.seed!, fleet: seen.fleet!, held: seen.garrisons!, formation: seen.formation, silenced: seen.silenced, ...(seen.boosts ? { boosts: seen.boosts } : {}) }, seen.commands!, null));
      expect(seen.result).toMatchObject({ stars: again.stars, percent: again.percent, ticks: again.ticks });
      t.later(60 * DAY);
      expect((await replay(stranger, id)).statusCode, 'no week ends for a friendly battle').toBe(404);
      await t.db.update(v2MockBattles).set({ engineVersion: 'v0' }).where(eq(v2MockBattles.id, id));
      const old = (await replay(def, id)).json<unknown>();
      expect(old).toMatchObject({ replayable: false, targetName: 'Keeper' });
      expect(old).not.toHaveProperty('seed');
    });

    it('shows each side\'s ships as their own commander dresses them', async () => {
      for (const who of [atk, def]) {
        await t.db.insert(cosmeticEntitlements).values({ accountId: who.id, cosmeticId: 'ship-red-dragon', source: 'MANUAL', orderRef: `dragon-${who.id}` });
      }
      await t.db.update(accounts).set({ cosmeticEquipment: { SHIP: { SNIPER: 'ship-red-dragon' } } }).where(eq(accounts.id, atk.id));
      expect((await open(atk, def)).json()).toMatchObject({ skins: { ATTACK: { SNIPER: 'ship-red-dragon' }, DEFENSE: {} } });
      await t.db.update(accounts).set({ cosmeticEquipment: { SHIP: {} } }).where(eq(accounts.id, atk.id));
      await t.db.update(accounts).set({ cosmeticEquipment: { SHIP: { SNIPER: 'ship-red-dragon' } } }).where(eq(accounts.id, def.id));
      const id = await begin();
      expect((await replay(def, id)).json()).toMatchObject({ skins: { ATTACK: {}, DEFENSE: { SNIPER: 'ship-red-dragon' } } });
    });
  });

  describe('the open door: a base seen from inside is not raided for a day', () => {
    it('refuses the attacker\'s raid until 24 h after the start, and lets it go then', async () => {
      const id = await begin();
      const until = new Date(t.clock.now().getTime() + DAY);
      t.later(10 * SEC);
      await finish(atk, id);
      expect((await launch(atk, def)).json(), 'still mates').toMatchObject({ error: 'TARGET_CLANMATE' });
      await leave(def);
      const r = await launch(atk, def);
      expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'TARGET_FRIENDLY', params: { until: until.toISOString() } })]);
      t.clock.set(new Date(until.getTime() - 1));
      expect((await launch(atk, def)).json()).toMatchObject({ error: 'TARGET_FRIENDLY' });
      t.clock.set(until);
      const gone = await launch(atk, def);
      expect(gone.statusCode, gone.body).toBe(200);
    });

    it('binds one way: the host may raid the attacker, and the attacker anyone else', async () => {
      await begin();
      await leave(def);
      const back = await launch(def, atk);
      expect(back.statusCode, back.body).toBe(200);
      const elsewhere = await launch(atk, stranger);
      expect(elsewhere.statusCode, elsewhere.body).toBe(200);
    });

    it('a scout that never started opens no trap and closes no raid', async () => {
      await scout();
      await leave(def);
      const r = await launch(atk, def);
      expect(r.statusCode, r.body).toBe(200);
    });

    it('holds for a fleet already over the base', async () => {
      await leave(def);
      await leave(atk);
      const flown = await launch(atk, def);
      expect(flown.statusCode, flown.body).toBe(200);
      t.clock.set(new Date(flown.json<{ arriveAt: string }>().arriveAt));
      await t.tick();
      const [raid] = await t.db.select().from(v2Raids);
      expect(raid!.status).toBe('ORBIT_READY');
      await join([atk, def], 'Again');
      await begin();
      const until = new Date(t.clock.now().getTime() + DAY).toISOString();
      await leave(def);
      const r = await atk.call('POST', `/api/v2/raids/${raid!.id}/scout`);
      expect([r.statusCode, r.json<unknown>()]).toEqual([409, expect.objectContaining({ error: 'TARGET_FRIENDLY', params: { until } })]);
      expect((await t.row(def)).underAttackRaidId).toBeNull();
      expect((await atk.call('POST', `/api/v2/raids/${raid!.id}/abort`)).json()).toMatchObject({ status: 'TURNED' });
    });
  });

  it('goes with either account when it is deleted', async () => {
    const [mine, theirs] = [await begin(), await begin(def, atk)];
    t.later(10 * SEC);
    await finish(atk, mine);
    await finish(def, theirs);
    expect(await log(atk)).toHaveLength(2);
    await leave(def);
    await deleteAccount(t.db, t.clock, 'Keeper');
    expect(await rows()).toEqual([]);
    expect(await log(atk)).toEqual([]);
  });
});
