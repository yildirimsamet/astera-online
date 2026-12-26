import { randomUUID } from 'node:crypto';
import { BATTLE_SHARE } from '@astera/rules';
import { CHALLENGE } from '@astera/rules/siege2d';
import { and, eq, sql } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { missions, notifications, pushDevices, v2BattleShares, v2GemLedger, v2Raids, type V2RaidSnapshot } from '../src/db/schema.js';
import { setPushTransport, type PushMessage } from '../src/services/notificationCenter.js';
import { sweepBattleShares } from '../src/services/v2/battleShare.js';
import { V2_ENGINE_VERSION } from '../src/services/v2/siege.js';
import { EventWorker } from '../src/worker/loop.js';
import { testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
/** A Tuesday, a day and a half into a challenge week. */
const START = new Date(CHALLENGE.epochMs + 28 * HOUR);
const ON = {
  BATTLE_SHARE_ENABLED: 'true', REFERRALS_ENABLED: 'true', ACCOUNT_EMAIL_ENABLED: 'true',
  AUTH_CODE_HMAC_SECRET: 'test-hmac-secret-that-is-at-least-32-characters', MAIL_OUTBOX_ENCRYPTION_KEY: 'ab'.repeat(32),
};

interface View {
  gems: number; resetsAt: string; open: boolean; lost: boolean;
  waiting: { url: string; dueAt: string } | null; unseen: { id: string; gems: number } | null;
  battle: { raidId: string; stars: number; percent: number } | null;
}

/** X, as far as the server sees it: the public embed answer of each post, and where its short links lead. */
const x = {
  posts: new Map<string, { author: string; html: string }>(),
  links: new Map<string, string>(),
  down: false,
  /** Takes the question and never answers it. */
  hangs: false,
  asked: 0,
};
const answer = (status: number, body = '', headers: Record<string, string> = {}): Response => new Response(status === 301 ? null : body, { status, headers });
const fakeX = (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === 't.co') {
    const to = x.links.get(url.href);
    return Promise.resolve(to === undefined ? answer(404) : answer(301, '', { location: to }));
  }
  if (url.hostname !== 'publish.x.com') throw new Error(`unexpected request to ${url.href}`);
  x.asked += 1;
  if (x.hangs) return new Promise((_, fail) => { init?.signal?.addEventListener('abort', () => { fail(new Error('aborted')); }); });
  if (x.down) return Promise.resolve(answer(503));
  const id = /status\/(\d+)/u.exec(url.searchParams.get('url') ?? '')?.[1] ?? '';
  const post = x.posts.get(id);
  if (!post) return Promise.resolve(answer(404, '<!DOCTYPE html>'));
  return Promise.resolve(answer(200, JSON.stringify({ url: `https://x.com/${post.author}/status/${id}`, author_name: 'Somebody', author_url: `https://x.com/${post.author}`, html: post.html }), { 'content-type': 'application/json' }));
};

type App = Awaited<ReturnType<typeof v2App>>;
let t: App;
let made: number;

/** X's id for a post written at `at`. */
const idAt = (at: Date): string => (((BigInt(at.getTime()) - 1_288_834_974_657n) << 22n) + BigInt(++made)).toString();
function post(code: string | null, over: { author?: string; ago?: number; named?: boolean; link?: string } = {}): string {
  const id = idAt(new Date(t.clock.now().getTime() - (over.ago ?? MINUTE)));
  const short = `https://t.co/L${id.slice(-8)}`;
  const to = over.link ?? (code === null ? null : `https://asteraonline.space/i/${code}`);
  if (to !== null) x.links.set(short, to);
  const named = over.named === false ? '' : '<a href="https://x.com/JoinAstera?ref_src=twsrc%5Etfw">@JoinAstera</a>';
  x.posts.set(id, { author: over.author ?? `pilot${id.slice(-5)}`, html: `<blockquote class="twitter-tweet"><p lang="tr" dir="ltr">Zafer! ${to === null ? '' : `<a href="${short}">${short}</a>`} ${named} <a href="https://t.co/M${id.slice(-8)}">pic.twitter.com/M${id.slice(-8)}</a></p>&mdash; Somebody</blockquote>` });
  return `https://x.com/i/status/${id}`;
}

/** A commander with an invite code and, unless told otherwise, a raid fought an hour ago. */
async function pilot(name: string, over: { raid?: boolean; seal?: string } = {}) {
  const me = await t.commander(name);
  const seal = over.seal ?? randomUUID();
  const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
    t.app.inject({ method, url, headers: { ...me.headers, 'x-astera-seal': seal }, ...(payload ? { payload } : {}) });
  expect((await call('GET', '/api/v2/base')).statusCode).toBe(200);
  await call('GET', '/api/v2/referrals');
  const code = (await call('POST', '/api/v2/referrals/code')).json<{ code: string }>().code;
  const row = await t.row(me);
  const [home] = await t.db.execute<{ player_id: string; season_id: string }>(sql`select player_id, season_id from planets where id = ${row.planetId}`);
  /** `met`: ships met the raid on the field. */
  const fought = async (ago: number, result: object = { stars: 2, percent: 60 }, met = false, engineVersion = V2_ENGINE_VERSION) => {
    const at = new Date(t.clock.now().getTime() - ago);
    const [mission] = await t.db.insert(missions).values({ seasonId: home!.season_id, kind: 'attack', ownerPlayerId: home!.player_id, originPlanetId: row.planetId,
      targetPlanetId: row.planetId, fleet: { SWARM: 1 }, distance: 1, fuelPaid: 0, departAt: at, arriveAt: at }).returning();
    const [raid] = await t.db.insert(v2Raids).values({ missionId: mission!.id, attackerAccountId: me.id, status: 'RESOLVED', seed: 1, arrivesAt: at, orbitExpiresAt: at, resolvedAt: at, committedAt: at, fleet: [], result, engineVersion,
      snapshot: { layout: [], loot: {} as V2RaidSnapshot['loot'], garrisons: met ? [{ buildingId: 'fh', ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }] }] : [] } }).returning();
    return raid!.id;
  };
  if (over.raid !== false) await fought(HOUR);
  return {
    id: me.id, code, fought, playerId: home!.player_id,
    view: async (): Promise<View> => (await call('GET', '/api/v2/battle-share')).json<View>(),
    send: (url: string) => call('POST', '/api/v2/battle-share', { url }),
    seen: (id: string) => call('POST', '/api/v2/battle-share/seen', { id }),
    gems: async () => (await t.view(me)).doc.econ.gems,
    news: () => t.db.select().from(notifications).where(and(eq(notifications.playerId, home!.player_id), eq(notifications.kind, 'battle_share'))),
  };
}
const refusal = (res: { statusCode: number; body: string }) => [res.statusCode, (JSON.parse(res.body) as { error: string }).error];
const sweep = () => sweepBattleShares(t.db, t.clock);

describe('a shared battle pays a day later (owner 2026-12-25)', () => {
  let pushed: PushMessage[];
  beforeEach(async () => {
    made = 0; pushed = [];
    x.posts.clear(); x.links.clear(); x.down = false; x.hangs = false; x.asked = 0;
    x.posts.set('20', { author: 'jack', html: '<blockquote></blockquote>' });
    vi.stubGlobal('fetch', vi.fn(fakeX));
    setPushTransport({ send: (tokens, message) => { pushed.push(message); return Promise.resolve({ invalid: [], accepted: tokens.length }); } });
    t = await v2App(START, ON);
  });
  afterEach(async () => { vi.unstubAllGlobals(); setPushTransport(null); await t.app.close(); });

  it('is open at first, and says when the week turns', async () => {
    const a = await pilot('Alpha');
    expect(await a.view()).toEqual({
      gems: BATTLE_SHARE.gems, resetsAt: new Date(CHALLENGE.epochMs + 7 * DAY).toISOString(), open: true, lost: false, waiting: null, unseen: null, battle: null,
    });
  });

  it('names the last won battle that can still be filmed: fleets met, this engine, the last three days', async () => {
    const a = await pilot('Alpha', { raid: false });
    await a.fought(4 * DAY, { stars: 3, percent: 100 }, true);
    await a.fought(HOUR, { stars: 1, percent: 40 }, true, 'v1.old');
    await a.fought(HOUR, { stars: 1, percent: 41 }, false);
    await a.fought(HOUR, { stars: 0, percent: 12 }, true);
    expect((await a.view()).battle).toBeNull();
    await a.fought(2 * DAY, { stars: 3, percent: 90 }, true);
    const last = await a.fought(DAY, { stars: 2, percent: 61 }, true);
    expect((await a.view()).battle).toEqual({ raidId: last, stars: 2, percent: 61 });
  });

  it('waits a day from when the post was written, then pays once, with a push and a line in the news', async () => {
    const a = await pilot('Alpha');
    await t.db.insert(pushDevices).values({ token: 'phone-a', accountId: a.id, platform: 'android', locale: 'tr', createdAt: t.clock.now(), lastSeenAt: t.clock.now() });
    const before = await a.gems();
    const written = t.clock.now().getTime() - 2 * HOUR;
    await a.fought(3 * HOUR);
    const url = post(a.code, { ago: 2 * HOUR });
    const res = await a.send(`${url}?s=20`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<View>()).toMatchObject({ open: false, lost: false, unseen: null });
    const waiting = res.json<View>().waiting!;
    expect(waiting.url).toBe(url);
    expect(Math.abs(new Date(waiting.dueAt).getTime() - (written + DAY))).toBeLessThan(1000);

    t.later(21 * HOUR);
    await sweep();
    expect(await a.gems()).toBe(before);
    t.later(HOUR + MINUTE);
    await sweep();
    expect(await a.gems()).toBe(before + 50);
    expect(await t.db.select().from(v2GemLedger).where(eq(v2GemLedger.reason, 'BATTLE_SHARE'))).toMatchObject([{ accountId: a.id, delta: 50 }]);
    expect(pushed).toMatchObject([{ kind: 'battle_share', title: expect.any(String) as string }]);
    expect(pushed[0]!.body).toContain('50');
    expect(await a.news()).toMatchObject([{ payload: { paid: true, gems: 50 } }]);

    t.later(HOUR);
    await sweep();
    expect(await a.gems()).toBe(before + 50);
    expect(pushed).toHaveLength(1);
  });

  it('shows the paid gems once', async () => {
    const a = await pilot('Alpha');
    await a.send(post(a.code));
    t.later(DAY);
    await sweep();
    const { unseen, waiting, open } = await a.view();
    expect({ gems: unseen?.gems, waiting, open }).toEqual({ gems: 50, waiting: null, open: false });
    const other = await pilot('Bravo');
    expect((await other.seen(unseen!.id)).statusCode).toBe(200);
    expect((await a.view()).unseen).not.toBeNull();
    expect((await a.seen(unseen!.id)).json<View>().unseen).toBeNull();
  });

  it('pays once a week: the next week is open again, also while the last post still waits', async () => {
    const a = await pilot('Alpha');
    t.later(CHALLENGE.weekMs - 28 * HOUR - HOUR);
    await a.fought(MINUTE * 5);
    expect((await a.send(post(a.code))).statusCode).toBe(200);
    expect(refusal(await a.send(post(a.code)))).toEqual([409, 'SHARE_WEEK_DONE']);
    t.later(2 * HOUR);
    expect(await a.view()).toMatchObject({ open: true, waiting: { url: expect.any(String) as string } });
    await a.fought(MINUTE * 5);
    expect((await a.send(post(a.code))).statusCode).toBe(200);
    const before = await a.gems();
    t.later(DAY);
    await sweep();
    expect(await a.gems()).toBe(before + 100);
  });

  it('a deleted post pays nothing after a second look, and its week is open again', async () => {
    const a = await pilot('Alpha');
    const before = await a.gems();
    const url = post(a.code);
    await a.send(url);
    x.posts.delete(/(\d+)$/u.exec(url)![1]!);
    t.later(DAY);
    await sweep();
    expect((await a.view()).waiting).not.toBeNull();
    t.later(31 * MINUTE);
    await sweep();
    expect(await a.view()).toMatchObject({ open: true, lost: true, waiting: null, unseen: null });
    expect(await a.gems()).toBe(before);
    expect(await a.news()).toMatchObject([{ payload: { paid: false, gems: 50 } }]);
    await a.fought(MINUTE * 5);
    expect((await a.send(post(a.code))).json<View>()).toMatchObject({ open: false, lost: false });
  });

  it.each([['silent', () => { x.down = true; }], ['answering 404 to everything', () => { x.posts.clear(); }]])('pays on time while X is %s: that is not the commander\'s doing', async (_, breaks) => {
    const a = await pilot('Alpha');
    const before = await a.gems();
    await a.send(post(a.code));
    breaks();
    t.later(DAY);
    await sweep();
    expect(await a.gems()).toBe(before + 50);
    expect(await a.news()).toMatchObject([{ payload: { paid: true, gems: 50 } }]);
  });

  it('pays the same post after all when it was only out of sight: it is handed in again and its day is long over', async () => {
    const a = await pilot('Alpha'), b = await pilot('Bravo');
    const before = await a.gems();
    const url = post(a.code), id = /(\d+)$/u.exec(url)![1]!, kept = x.posts.get(id)!;
    await a.send(url);
    x.posts.delete(id);
    t.later(DAY);
    await sweep();
    t.later(31 * MINUTE);
    await sweep();
    expect((await a.view()).lost).toBe(true);
    x.posts.set(id, kept);
    expect(refusal(await b.send(url))).toEqual([409, 'SHARE_REFUSED']);
    expect((await a.send(url)).json<View>()).toMatchObject({ open: false, lost: false, waiting: { url } });
    await sweep();
    expect(await a.gems()).toBe(before + 50);
    expect(refusal(await a.send(url))).toEqual([409, 'SHARE_WEEK_DONE']);
  });

  it.each<[string, (code: string) => string]>([
    ['whose words were rewritten round our name', () => post(null)],
    ['with the invite alone', (code) => post(code, { named: false })],
    ['whose short link leads nowhere just now', (code) => { const url = post(code, { named: false }); x.links.clear(); return url; }],
    ['that is six days old', (code) => post(code, { ago: 6 * DAY })],
  ])('takes a post %s', async (_, make) => {
    const a = await pilot('Alpha', { raid: false });
    await a.fought(6 * DAY + HOUR);
    await a.fought(HOUR);
    const res = await a.send(make(a.code));
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json<View>().waiting).not.toBeNull();
  });

  it('takes a post while X does not answer, for any number of commanders, and pays it a day later', async () => {
    const a = await pilot('Alpha'), b = await pilot('Bravo');
    const before = await a.gems();
    const mine = post(a.code), theirs = post(b.code);
    x.down = true;
    expect((await a.send(mine)).json<View>().waiting).toMatchObject({ url: mine });
    expect((await b.send(theirs)).json<View>().waiting).toMatchObject({ url: theirs });
    x.down = false;
    t.later(DAY);
    await sweep();
    expect(await a.gems()).toBe(before + 50);
  });

  it('a post lost over the turn of the week can still be handed in again', async () => {
    const a = await pilot('Alpha');
    t.later(CHALLENGE.weekMs - 28 * HOUR - HOUR);
    await a.fought(MINUTE * 5);
    const url = post(a.code), id = /(\d+)$/u.exec(url)![1]!, kept = x.posts.get(id)!;
    await a.send(url);
    x.posts.delete(id);
    t.later(DAY);
    await sweep();
    t.later(31 * MINUTE);
    await sweep();
    expect(await a.view()).toMatchObject({ open: true, lost: true, waiting: null });
    x.posts.set(id, kept);
    expect((await a.send(url)).statusCode).toBe(200);
    expect((await a.view()).lost).toBe(false);
  });

  it('a lost post is forgotten once it is too old to be handed in', async () => {
    const a = await pilot('Alpha');
    await a.send(post(a.code));
    await t.db.update(v2BattleShares).set({ state: 'GONE', settledAt: t.clock.now() });
    t.later(6 * DAY);
    expect((await a.view()).lost).toBe(true);
    t.later(2 * DAY);
    expect((await a.view()).lost).toBe(false);
  });

  it('a worker that closes while X hangs leaves at once, and the post is paid by the next one', async () => {
    const a = await pilot('Alpha');
    const before = await a.gems();
    await a.send(post(a.code));
    t.later(DAY);
    x.hangs = true;
    const asked = x.asked, closing = new AbortController();
    const run = sweepBattleShares(t.db, t.clock, closing.signal);
    await vi.waitFor(() => { expect(x.asked).toBe(asked + 1); });
    closing.abort();
    await run;
    expect(await a.gems()).toBe(before);
    x.hangs = false;
    t.later(16 * MINUTE);
    await sweep();
    expect(await a.gems()).toBe(before + 50);
  });

  it('the server shuts down without waiting for X', async () => {
    const a = await pilot('Alpha');
    await a.send(post(a.code));
    t.later(DAY);
    x.hangs = true;
    const asked = x.asked;
    const worker = new EventWorker(t.db, t.clock, { pollMs: 1000, batch: 100, staleMinutes: 5, engineMode: 'v2' }, pino({ level: 'silent' }));
    await worker.tick();
    await vi.waitFor(() => { expect(x.asked).toBe(asked + 1); });
    const from = performance.now();
    await worker.stop();
    expect(performance.now() - from).toBeLessThan(2_000);
  });

  it('two workers looking at once pay once', async () => {
    const a = await pilot('Alpha');
    const before = await a.gems();
    await a.send(post(a.code));
    t.later(DAY);
    await Promise.all([sweep(), sweep(), sweep()]);
    expect(await a.gems()).toBe(before + 50);
  });

  it('is swept by the worker itself', async () => {
    const a = await pilot('Alpha');
    const before = await a.gems();
    await a.send(post(a.code));
    t.later(DAY);
    await t.tick();
    await vi.waitFor(async () => { expect(await a.gems()).toBe(before + 50); });
  });

  describe('a post is refused', () => {
    it.each<[string, number, string, (code: string) => string]>([
      ['that is no post', 400, 'SHARE_LINK_INVALID', () => 'https://x.com/JoinAstera'],
      ['that does not exist', 404, 'SHARE_POST_NOT_FOUND', () => `https://x.com/i/status/${idAt(t.clock.now())}`],
      ['that is another commander\'s, by its invite', 409, 'SHARE_NO_LINK', () => post('ZZZZZZZZ')],
      ['that has nothing to do with the game', 409, 'SHARE_NO_LINK', () => post(null, { named: false })],
      ['whose link only looks like ours', 409, 'SHARE_NO_LINK', (code) => post(code, { named: false, link: `https://evil.example/i/${code}` })],
      ['written before the battle', 409, 'SHARE_OLD', (code) => post(code, { ago: 5 * HOUR })],
    ])('%s', async (_, status, code, make) => {
      const a = await pilot('Alpha');
      expect(refusal(await a.send(make(a.code)))).toEqual([status, code]);
      expect(await a.view()).toMatchObject({ open: true, waiting: null });
    });

    it('older than a week', async () => {
      const a = await pilot('Alpha', { raid: false });
      await a.fought(9 * DAY);
      expect(refusal(await a.send(post(a.code, { ago: 8 * DAY })))).toEqual([409, 'SHARE_OLD']);
    });

    it('when its commander fought nothing, or only a raid that was called off', async () => {
      const a = await pilot('Alpha', { raid: false });
      expect(refusal(await a.send(post(a.code)))).toEqual([409, 'SHARE_OLD']);
      await a.fought(HOUR, { aborted: 'RECALLED' });
      expect(refusal(await a.send(post(a.code)))).toEqual([409, 'SHARE_OLD']);
    });

    it('that X could never have written, also while it does not answer', async () => {
      const a = await pilot('Alpha');
      x.down = true;
      expect(refusal(await a.send('https://x.com/i/status/12345'))).toEqual([409, 'SHARE_OLD']);
    });

    it('when the same X account already brought another commander their gems this week', async () => {
      const a = await pilot('Alpha'), b = await pilot('Bravo');
      expect((await a.send(post(a.code, { author: 'OneMan' }))).statusCode).toBe(200);
      expect(refusal(await b.send(post(b.code, { author: 'oneman' })))).toEqual([409, 'SHARE_REFUSED']);
    });

    it('when another account on the same device already shared this week', async () => {
      const seal = randomUUID();
      const a = await pilot('Alpha', { seal }), b = await pilot('Bravo', { seal });
      expect((await a.send(post(a.code))).statusCode).toBe(200);
      expect(refusal(await b.send(post(b.code)))).toEqual([409, 'SHARE_REFUSED']);
    });

    it('a second time, once it paid', async () => {
      const a = await pilot('Alpha');
      const url = post(a.code);
      await a.send(url);
      t.later(DAY);
      await sweep();
      t.later(5 * DAY);
      await a.fought(6 * DAY + HOUR);
      expect((await a.view()).open).toBe(true);
      expect(refusal(await a.send(url))).toEqual([409, 'SHARE_REFUSED']);
    });

    it('sent twice at once: one is taken', async () => {
      const a = await pilot('Alpha');
      const [one, two] = [post(a.code), post(a.code)];
      const codes = (await Promise.all([a.send(one), a.send(two)])).map((r) => r.statusCode).sort();
      expect(codes).toEqual([200, 409]);
      expect(await t.db.select().from(v2BattleShares)).toHaveLength(1);
    });
  });

  it('a commander who left the game takes the wait along', async () => {
    const a = await pilot('Alpha');
    await a.send(post(a.code));
    await t.db.execute(sql`delete from accounts where id = ${a.id}`).catch(() => undefined);
    t.later(DAY);
    await expect(sweep()).resolves.toBeUndefined();
  });
});

describe('where sharing is closed', () => {
  afterEach(async () => { await t.app.close(); });
  it('has no such address, and says so among the server\'s capabilities', async () => {
    t = await v2App(START, { ...ON, BATTLE_SHARE_ENABLED: 'false' });
    const me = await t.commander('Alpha');
    expect((await me.call('GET', '/api/v2/battle-share')).statusCode).toBe(404);
    expect((await t.app.inject('/api/auth/capabilities')).json()).toMatchObject({ battleShare: false });
  });
  it('cannot be opened without invites: the link in the post is the invite', () => {
    expect(() => testEnv({ ASTERA_ENGINE_MODE: 'v2', ...ON, REFERRALS_ENABLED: 'false' })).toThrow(/BATTLE_SHARE_ENABLED/u);
  });
});
