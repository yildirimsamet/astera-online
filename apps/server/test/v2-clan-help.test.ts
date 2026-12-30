import { and, eq, isNull } from 'drizzle-orm';
import postgres from 'postgres';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HELP, buildSeconds, helpMs, type BaseBuilding, type BaseItemType } from '@astera/rules/base2d';
import { baseViewSchema, clanHelpAnswerSchema, clanHelpSchema } from '../../web/src/api/v2Schemas.js';
import { clanBadgeSchema } from '../../web/src/api/schemas.js';
import { clanMemberships, clans, planets, scheduledEvents, v2Bases, v2ClanHelps } from '../src/db/schema.js';
import { lockBases, settleBaseAt } from '../src/services/v2/base.js';
import { TEST_DATABASE_URL, testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

/**
 * CLAN HELP (owner 2026-12-26, v2 growth phase 12): a mate's long upgrade shows itself to the clan, and one press shortens
 * them all. Every touch is counted here, whatever the phone says.
 */
type App = Awaited<ReturnType<typeof v2App>>;
type Commander = Awaited<ReturnType<App['commander']>>;
const DAY = 86_400_000;
const START = new Date('2026-12-28T10:00:00.000Z');
/** Two upgrades of hours, and one of less than ten minutes. */
const LONG = { type: 'ALLOY_REFINERY', level: 11 } as const, LONGER = { type: 'SHIPYARD', level: 6 } as const, QUICK = { type: 'BASTION', level: 1 } as const;
const msOf = ({ type, level }: { type: BaseItemType; level: number }) => buildSeconds(type, level) * 1000;

const listener = postgres(TEST_DATABASE_URL, { max: 1 });
let heard: { playerId?: string; kind: string }[] = [];
await listener.listen('astera_events', (payload) => { heard.push(JSON.parse(payload) as (typeof heard)[number]); });
let t: App;
let clanId: string, seasonId: string;
const player = new Map<string, string>();
beforeEach(async () => { t = await v2App(START); player.clear(); clanId = ''; });
afterEach(async () => { await t.close(); });
afterAll(async () => { await listener.end(); await (await testDb()).close(); });

const going = (id: string, { type, level }: { type: BaseItemType; level: number }, leftMs = msOf({ type, level })): BaseBuilding =>
  ({ id, type, level: level - 1, upgradeEndsAt: t.clock.now().getTime() + leftMs });
const raise = (who: Commander, ...buildings: BaseBuilding[]) => t.setHome(who, { doc: (doc) => ({ ...doc, econ: { ...doc.econ,
  buildings: [...doc.econ.buildings.filter((b) => !buildings.some((x) => x.id === b.id)), ...buildings] } }) });
/** A commander on a base, in the clan at the next free seat unless said. */
const commander = async (name: string, inClan = true, matureAt = START): Promise<Commander> => {
  const who = await t.commander(name);
  await who.call('GET', '/api/v2/base');
  const [home] = await t.db.select().from(planets).where(eq(planets.id, (await t.row(who)).planetId));
  player.set(name, home!.controllerPlayerId!);
  seasonId = home!.seasonId;
  if (inClan) await join(name, matureAt);
  return who;
};
const join = async (name: string, matureAt = START) => {
  if (clanId === '') clanId = (await t.db.insert(clans).values({ seasonId, name: 'Mates', nameKey: 'mates', tag: 'MAT', createdAt: START }).returning())[0]!.id;
  const taken = (await t.db.select({ slot: clanMemberships.slot }).from(clanMemberships).where(and(eq(clanMemberships.clanId, clanId), isNull(clanMemberships.leftAt)))).map((m) => m.slot);
  const slot = [0, 1, 2, 3, 4].find((k) => !taken.includes(k))!;
  await t.db.insert(clanMemberships).values({ seasonId, clanId, playerId: player.get(name)!, slot, role: taken.length === 0 ? 'LEADER' : 'MEMBER', joinedAt: START, matureAt, aidPolicyChangedAt: START });
};
const leave = (name: string) => t.db.update(clanMemberships).set({ leftAt: t.clock.now() }).where(eq(clanMemberships.playerId, player.get(name)!));
const list = async (who: Commander) => { const res = await who.call('GET', '/api/v2/clan/help'); expect(res.statusCode, res.body).toBe(200); return clanHelpSchema.parse(res.json()); };
const help = async (who: Commander) => { const res = await who.call('POST', '/api/v2/clan/help'); expect(res.statusCode, res.body).toBe(200); return clanHelpAnswerSchema.parse(res.json()); };
const endOf = async (who: Commander, id: string) => (await t.row(who)).doc.econ.buildings.find((b) => b.id === id)?.upgradeEndsAt;
const levelOf = async (who: Commander, id: string) => (await t.row(who)).doc.econ.buildings.find((b) => b.id === id)?.level;
const due = async (who: Commander) => (await t.db.select().from(scheduledEvents).where(and(eq(scheduledEvents.refId, (await t.row(who)).planetId), eq(scheduledEvents.kind, 'base_due'), eq(scheduledEvents.status, 'pending'))))
  .map((e) => e.resolveAt.getTime());
const rows = () => t.db.select().from(v2ClanHelps);

describe('what the clan sees', () => {
  it('is each mate\'s long upgrade, the one that ends first in front, with a name, a building, a level, an end and what a touch takes off it, and nothing more', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem'), selin = await commander('Selin'), stranger = await commander('Stranger', false);
    await raise(me, going('own', LONG));
    await raise(kerem, going('a', LONGER), going('b', QUICK));
    await raise(selin, going('c', LONG));
    await raise(stranger, going('d', LONG));
    const now = t.clock.now().getTime();
    const res = await me.call('GET', '/api/v2/clan/help');
    expect(res.json()).toEqual({ left: 10, max: 10, resetsAt: Date.UTC(2026, 11, 29), opensAt: null, rows: [
      { name: 'Selin', building: LONG.type, level: LONG.level, endsAt: now + msOf(LONG), cutMs: helpMs(msOf(LONG)) },
      { name: 'Kerem', building: LONGER.type, level: LONGER.level, endsAt: now + msOf(LONGER), cutMs: helpMs(msOf(LONGER)) }] });
    expect(clanBadgeSchema.parse((await me.call('GET', '/api/clan/badge')).json()).help).toBe(2);
    t.later(msOf(LONG));
    expect((await list(me)).rows.map((r) => r.name), 'one that is done is gone, written or not').toEqual(['Kerem']);
  });
  it('is nothing of a member still settling in, who neither helps nor is helped until then', async () => {
    const me = await commander('Mira'), mature = new Date(START.getTime() + 60_000);
    const fresh = await commander('Fresh', true, mature);
    await raise(me, going('a', LONG));
    await raise(fresh, going('b', LONG));
    expect((await list(me)).rows).toEqual([]);
    expect(await list(fresh)).toMatchObject({ opensAt: mature.getTime(), rows: [] });
    expect((await fresh.call('POST', '/api/v2/clan/help')).json()).toMatchObject({ error: 'CLAN_ADAPTING' });
    expect((await help(me)).helped).toBe(0);
    t.later(60_000);
    expect((await help(fresh)).helped).toBe(1);
    expect((await help(me)).helped).toBe(1);
  });
  it('is refused to a commander without a clan', async () => {
    const out = await commander('Out', false);
    for (const method of ['GET', 'POST'] as const) expect((await out.call(method, '/api/v2/clan/help')).statusCode).toBe(403);
  });
});

describe('one press', () => {
  it('shortens every mate\'s upgrade by 3 %, moves the worker\'s moment with it, and the building is done right then', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem'), selin = await commander('Selin');
    await raise(kerem, going('a', LONG));
    await raise(selin, going('c', LONGER));
    const now = t.clock.now().getTime(), end = now + msOf(LONG) - helpMs(msOf(LONG));
    const answer = await help(me);
    expect(answer).toMatchObject({ helped: 2, left: 8, rows: [] });
    expect(await endOf(kerem, 'a')).toBe(end);
    expect(await endOf(selin, 'c')).toBe(now + msOf(LONGER) - helpMs(msOf(LONGER)));
    expect(await due(kerem)).toEqual([end]);
    expect(Object.keys((await t.row(kerem)).doc.econ.buildings.find((b) => b.id === 'a')!).sort(), 'a server one release behind reads the same record').toEqual(['id', 'level', 'type', 'upgradeEndsAt']);
    t.later(end - now - 1);
    await t.tick();
    expect(await levelOf(kerem, 'a')).toBe(LONG.level - 1);
    t.later(1);
    await t.tick();
    expect((await t.row(kerem)).doc.econ.buildings.find((b) => b.id === 'a')).toMatchObject({ level: LONG.level });
    expect(await endOf(kerem, 'a')).toBeUndefined();
  });
  /** Design audit 2026-12-30: the screen stamps this figure on the row, so it is the very one the upgrade loses. */
  it('takes off what the list said: less where faster building is researched, and never more than was left', async () => {
    const me = await commander('Mira'), plain = await commander('Kerem'), quick = await commander('Selin'), ending = await commander('Ada');
    await raise(plain, going('a', LONG));
    const quicker = buildSeconds(LONG.type, LONG.level, { BUILD_DRONES: 4 }) * 1000;
    await t.setHome(quick, { doc: (doc) => ({ ...doc, tree: { BUILD_DRONES: 4 } }) });
    await raise(quick, going('b', LONG, quicker));
    await raise(ending, going('c', LONG, 20_000));
    const listed = (await list(me)).rows;
    expect(listed.map((r) => [r.name, r.cutMs])).toEqual([['Ada', 20_000], ['Selin', helpMs(quicker)], ['Kerem', helpMs(msOf(LONG))]]);
    expect(helpMs(quicker)).toBeLessThan(helpMs(msOf(LONG)));
    const now = t.clock.now().getTime(), answer = await help(me);
    expect(answer.touched).toEqual(listed);
    expect(await endOf(plain, 'a')).toBe(now + msOf(LONG) - helpMs(msOf(LONG)));
    expect(await endOf(quick, 'b')).toBe(now + quicker - helpMs(quicker));
    expect(await levelOf(ending, 'c')).toBe(LONG.level);
    expect((await rows()).map((r) => r.reducedMs).sort((a, b) => a - b)).toEqual(listed.map((r) => r.cutMs).sort((a, b) => a! - b!));
    expect((await help(me)).touched).toEqual([]);
  });
  it('tells what it did take off where seconds passed since the list was read', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem');
    await raise(kerem, going('a', LONG, 50_000));
    expect((await list(me)).rows[0]!.cutMs).toBe(50_000);
    t.later(15_000);
    expect((await help(me)).touched).toMatchObject([{ name: 'Kerem', cutMs: 35_000 }]);
  });
  it('touches an upgrade once: a second press costs nothing, the next level is a new one', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem');
    await raise(kerem, going('a', LONG));
    await help(me);
    const end = await endOf(kerem, 'a');
    expect(await help(me)).toMatchObject({ helped: 0, left: 9 });
    expect(await endOf(kerem, 'a')).toBe(end);
    await raise(kerem, going('a', { ...LONG, level: LONG.level + 1 }));
    expect(await help(me)).toMatchObject({ helped: 1, left: 8 });
  });
  it('has ten touches a UTC day, spent on what ends first', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem'), selin = await commander('Selin');
    await raise(kerem, ...Array.from({ length: 6 }, (_, k) => going(`k${String(k)}`, LONGER, DAY + msOf(LONGER) - k * 60_000)));
    await raise(selin, ...Array.from({ length: 6 }, (_, k) => going(`s${String(k)}`, LONGER, 2 * DAY - k * 60_000)));
    expect((await list(me)).rows).toHaveLength(12);
    const answer = await help(me);
    expect(answer).toMatchObject({ helped: 10, left: 0 });
    expect(answer.rows).toHaveLength(2);
    const touched = (await rows()).map((r) => r.building);
    expect(touched).toHaveLength(10);
    const badge = clanBadgeSchema.parse((await me.call('GET', '/api/clan/badge')).json());
    expect(badge.help, 'nothing the commander can do').toBe(0);
    expect(await help(me)).toMatchObject({ helped: 0, left: 0 });
    t.clock.set(new Date(Date.UTC(2026, 11, 28, 23, 59, 59, 999)));
    expect((await help(me)).helped).toBe(0);
    t.later(1);
    expect(await help(me)).toMatchObject({ helped: 2, left: 8, resetsAt: Date.UTC(2026, 11, 30) });
  });
  it('costs nothing where it shortened nothing: done, or four helpers reached, a leaver among them', async () => {
    const kerem = await commander('Kerem');
    const mates = [await commander('One'), await commander('Two'), await commander('Three'), await commander('Four')];
    await raise(kerem, going('a', LONG));
    for (const mate of mates) { t.later(1_000); expect((await help(mate)).helped).toBe(1); }
    const end = await endOf(kerem, 'a');
    expect(end).toBe(START.getTime() + msOf(LONG) - HELP.helpers * helpMs(msOf(LONG)));
    await leave('One');
    const five = await commander('Five');
    expect(await help(five)).toMatchObject({ helped: 0, left: 10, rows: [] });
    expect(await endOf(kerem, 'a')).toBe(end);
    const own = baseViewSchema.parse((await kerem.call('GET', '/api/v2/base')).json());
    expect(own.helps, 'who left has still helped').toEqual([{ building: 'a', level: LONG.level, names: ['One', 'Two', 'Three', 'Four'], ms: 4 * helpMs(msOf(LONG)) }]);
    await raise(kerem, going('b', LONG, 1));
    t.later(1);
    expect(await help(five)).toMatchObject({ helped: 0, left: 10 });
  });
  it('in an upgrade\'s last moments finishes it, and its card says no more', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem');
    await raise(kerem, going('a', LONG, 1_000));
    expect((await help(me)).helped).toBe(1);
    expect(await levelOf(kerem, 'a')).toBe(LONG.level);
    expect((await rows())[0]!.reducedMs).toBe(1_000);
    const own = baseViewSchema.parse((await kerem.call('GET', '/api/v2/base')).json());
    expect(own.helps, 'finished: nothing runs').toEqual([]);
    expect(own.helpNews, 'but the news still tells of it').toMatchObject([{ name: 'Mira', building: 'a', ms: 1_000 }]);
  });
  it('tells its owner every help of late, on a finished level too, each with its hour (owner 2026-12-29)', async () => {
    const me = await commander('Mira'), selin = await commander('Selin'), kerem = await commander('Kerem');
    await raise(kerem, going('a', LONG, 1_000), going('b', LONG));
    await help(me);
    const first = t.clock.now().getTime();
    t.later(5_000);
    await help(selin);
    await raise(kerem, going('a', { ...LONG, level: LONG.level + 1 }), going('b', LONG));
    const own = baseViewSchema.parse((await kerem.call('GET', '/api/v2/base')).json());
    expect(own.helps?.some((h) => h.building === 'a'), 'the card is on the next level').toBe(false);
    expect(own.helpNews).toHaveLength(3);
    expect(own.helpNews).toEqual(expect.arrayContaining([
      { name: 'Mira', building: 'a', ms: 1_000, at: first },
      { name: 'Mira', building: 'b', ms: helpMs(msOf(LONG)), at: first },
      { name: 'Selin', building: 'b', ms: helpMs(msOf(LONG)), at: first + 5_000 },
    ]));
    expect(own.helpNews?.at(-1)?.name).toBe('Selin');
    t.later(8 * DAY);
    expect((await kerem.call('GET', '/api/v2/base')).json()).toMatchObject({ helpNews: [] });
  });
  it('works for a base under attack', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem');
    await raise(kerem, going('a', LONG));
    await t.db.update(v2Bases).set({ underAttackRaidId: '00000000-0000-4000-8000-000000000001' }).where(eq(v2Bases.accountId, kerem.id));
    expect((await help(me)).helped).toBe(1);
    expect((await t.row(kerem)).underAttackRaidId).not.toBeNull();
  });
  it('shows no mate\'s base who helped them', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem');
    await raise(kerem, going('a', LONG));
    await help(me);
    expect((await me.call('GET', `/api/v2/clan-base/${(await t.row(kerem)).planetId}`)).json()).not.toHaveProperty('helps');
    expect((await me.call('GET', `/api/v2/clan-base/${(await t.row(kerem)).planetId}`)).json()).not.toHaveProperty('helpNews');
    expect((await me.call('GET', '/api/v2/base')).json()).toMatchObject({ helps: [] });
  });
});

describe('who hears of it', () => {
  it('the clan when a long upgrade begins and ends, the helped commander when it is shortened; no event names anything', async () => {
    const kinds = async () => { await new Promise((r) => { setTimeout(r, 120); }); const out = heard; heard = []; return out; };
    const me = await commander('Mira'), kerem = await commander('Kerem');
    await commander('Out', false);
    const mira = player.get('Mira'), owner = player.get('Kerem');
    await kinds();
    await raise(kerem, going('q', QUICK));
    expect((await kinds()).filter((e) => e.kind === 'private:clan-help')).toEqual([]);
    await raise(kerem, going('a', LONG));
    const told = (await kinds()).filter((e) => e.kind === 'private:clan-help');
    expect(told).toEqual([{ playerId: mira, kind: 'private:clan-help' }]);
    await help(me);
    const after = await kinds();
    expect(after).toContainEqual({ playerId: owner, kind: 'build_complete' });
    expect(after).toContainEqual({ playerId: mira, kind: 'private:clan-help' });
    t.later(DAY);
    await settleBaseAt(t.db, (await t.row(kerem)).planetId, t.clock);
    expect(await kinds()).toContainEqual({ playerId: mira, kind: 'private:clan-help' });
  });
});

describe('at the same moment', () => {
  it('two helpers both count, and neither touch is lost', async () => {
    const kerem = await commander('Kerem'), one = await commander('One'), two = await commander('Two');
    await raise(kerem, going('a', LONG));
    const start = await endOf(kerem, 'a');
    expect((await Promise.all([help(one), help(two)])).map((a) => a.helped)).toEqual([1, 1]);
    expect(await endOf(kerem, 'a')).toBe(start! - 2 * helpMs(msOf(LONG)));
    expect(await due(kerem)).toEqual([start! - 2 * helpMs(msOf(LONG))]);
  });
  it('one helper on two phones touches once and pays once', async () => {
    const kerem = await commander('Kerem'), one = await commander('One');
    await raise(kerem, going('a', LONG));
    const answers = await Promise.all([help(one), help(one), help(one)]);
    expect(answers.map((a) => a.helped).sort()).toEqual([0, 0, 1]);
    expect((await list(one)).left).toBe(9);
    expect(await rows()).toHaveLength(1);
  });
  it('one helper on two phones never has more than the day\'s ten, though an upgrade that ends sooner begins between the presses', async () => {
    const one = await commander('One'), two = await commander('Two'), late = await commander('Late'), me = await commander('Mira');
    for (const mate of [one, two]) await raise(mate, ...Array.from({ length: 5 }, (_, k) => going(`k${String(k)}`, LONG)));
    const presses: Promise<{ helped: number }>[] = [];
    const pause = () => new Promise((r) => { setTimeout(r, 400); });
    // The first press waits for a mate's base with its ten chosen; the second would choose the new one.
    await t.db.transaction(async (tx) => {
      await lockBases(tx, [one.id]);
      presses.push(help(me));
      await pause();
      await raise(late, going('new', LONG, 3_600_000));
      presses.push(help(me));
      await pause();
    });
    expect((await Promise.all(presses)).map((a) => a.helped)).toEqual([10, 0]);
    expect(await rows()).toHaveLength(10);
  });
  it('a helper and the owner who finishes it with gems: it rises one level, is paid once, and a touch counts only if it came first', async () => {
    const kerem = await commander('Kerem'), one = await commander('One');
    for (let k = 0; k < 6; k += 1) {
      const id = `b${String(k)}`;
      await t.setHome(kerem, { doc: (doc) => ({ ...doc, econ: { ...doc.econ, gems: 5_000, buildings: [...doc.econ.buildings, going(id, LONG)] } }) });
      const before = (await rows()).length;
      const [answer, done] = await Promise.all([help(one), kerem.call('POST', '/api/v2/base/finish', { id })]);
      expect(done.statusCode, done.body).toBe(200);
      expect(await levelOf(kerem, id)).toBe(LONG.level);
      expect(await endOf(kerem, id)).toBeUndefined();
      expect((await rows()).length - before).toBe(answer.helped);
    }
  });
  it('mates who help each other at once never wait on each other', async () => {
    const mates = [await commander('One'), await commander('Two'), await commander('Three'), await commander('Four'), await commander('Five')];
    for (const mate of mates) await raise(mate, going('a', LONG));
    expect((await Promise.all(mates.map(help))).map((a) => a.helped)).toEqual([4, 4, 4, 4, 4]);
    for (const mate of mates) expect(await endOf(mate, 'a')).toBe(START.getTime() + msOf(LONG) - 4 * helpMs(msOf(LONG)));
  });
  it('a helper whose own base is held helps all the same', async () => {
    const me = await commander('Mira'), kerem = await commander('Kerem');
    await raise(kerem, going('a', LONG));
    await t.db.transaction(async (tx) => {
      await lockBases(tx, [me.id]);
      expect(await Promise.race([help(me).then((a) => a.helped), new Promise((r) => { setTimeout(r, 3_000, 'waited'); })])).toBe(1);
    });
  });
});
