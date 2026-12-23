import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { accountTraces, accounts, adminActions, cosmeticEntitlements, referrals, v2Bases, v2GemLedger } from '../src/db/schema.js';
import { deleteAccount } from '../src/services/accountDeletion.js';
import { banAccount } from '../src/services/accountBan.js';
import { mailboxOf, sweepAccountTraces } from '../src/services/v2/referrals.js';
import { testDb, testEnv } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const START = new Date('2026-12-02T10:00:00.000Z');
const ON = {
  REFERRALS_ENABLED: 'true', ACCOUNT_EMAIL_ENABLED: 'true',
  AUTH_CODE_HMAC_SECRET: 'test-hmac-secret-that-is-at-least-32-characters', MAIL_OUTBOX_ENCRYPTION_KEY: 'ab'.repeat(32),
};

interface Friend { id: string; name: string | null; mail: boolean; level: number; state: string; tier: number | null }
interface View { code: string | null; taken: number; claimable: number; canAccept: boolean; friends: Friend[]; invite: Friend | null }

type App = Awaited<ReturnType<typeof v2App>>;
let t: App;
let next: number;

/** A person with a phone and an address of their own, unless a test shares them. */
async function person(name: string, over: { ip?: string; seal?: string; bornAgo?: number } = {}) {
  next += 1;
  // Nobody signs up in the same second as somebody else.
  t.later(1000);
  const me = await t.commander(name);
  const ip = over.ip ?? `203.0.113.${String(next)}`;
  const seal = over.seal ?? randomUUID();
  await t.db.update(accounts).set({ createdAt: new Date(t.clock.now().getTime() - (over.bornAgo ?? 1000)) }).where(eq(accounts.id, me.id));
  const call = (method: 'GET' | 'POST', url: string, payload?: object) =>
    t.app.inject({ method, url, headers: { ...me.headers, 'x-astera-seal': seal }, remoteAddress: ip, ...(payload ? { payload } : {}) });
  expect((await call('GET', '/api/v2/base')).statusCode).toBe(200);
  // The game asks for its invites every time it is opened, whoever plays it.
  const look = () => call('GET', '/api/v2/referrals');
  await look();
  return {
    id: me.id, headers: me.headers, call,
    look, view: async (): Promise<View> => (await look()).json<View>(),
    open: async (): Promise<string> => {
      const res = await call('POST', '/api/v2/referrals/code');
      expect(res.statusCode, res.body).toBe(200);
      return res.json<View>().code!;
    },
    accept: (code: string) => call('POST', '/api/v2/referrals/accept', { code, seal }),
    claim: (id: string) => call('POST', '/api/v2/referrals/claim', { id }),
    mail: async (email = `${name.toLowerCase()}@example.com`) => {
      await t.db.update(accounts).set({ email, emailVerifiedAt: t.clock.now() }).where(eq(accounts.id, me.id));
    },
    level: async (km = 3) => { await t.db.update(v2Bases).set({ km }).where(eq(v2Bases.accountId, me.id)); },
    gems: async () => (await t.view(me)).doc.econ.gems,
  };
}
type Person = Awaited<ReturnType<typeof person>>;

const inviter = (name = 'Inviter', over: Parameters<typeof person>[1] = {}) => person(name, { bornAgo: 30 * DAY, ...over });

/** A friend who took the code and did both steps. */
async function doneFriend(code: string, name: string, over: Parameters<typeof person>[1] = {}, email?: string): Promise<Person> {
  const friend = await person(name, over);
  const res = await friend.accept(code);
  expect(res.statusCode, res.body).toBe(200);
  await friend.mail(email);
  await friend.level();
  return friend;
}
const rowOf = async (friend: { id: string }) => (await t.db.select().from(referrals).where(eq(referrals.friendId, friend.id)))[0]!;

describe('invite a friend (owner 2026-12-23)', () => {
  beforeEach(async () => { next = 0; t = await v2App(START, ON); });
  afterEach(async () => { await t.close(); });

  describe('the way it is meant to go', () => {
    it('pays both sides once the friend has a verified email and Command Center 3, whichever came first', async () => {
      const me = await inviter();
      const code = await me.open();
      expect(code).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
      expect(await me.open()).toBe(code);

      const friend = await person('Friend');
      expect((await friend.view()).canAccept).toBe(true);
      expect((await friend.accept(code.toLowerCase())).statusCode).toBe(200);
      expect((await me.view()).friends).toMatchObject([{ name: 'Friend', mail: false, level: 1, state: 'STEPS', tier: null }]);

      await friend.level(2);
      await friend.mail();
      expect(await friend.view()).toMatchObject({ canAccept: false, claimable: 0, invite: { name: 'Inviter', mail: true, level: 2, state: 'STEPS' } });
      const early = await friend.claim((await friend.view()).invite!.id);
      expect(early.statusCode).toBe(409);
      expect(early.json()).toMatchObject({ error: 'INVITE_NOT_READY' });

      await friend.level(5);
      const mine = await me.view();
      expect(mine).toMatchObject({ taken: 0, claimable: 1, friends: [{ mail: true, level: 3, state: 'READY' }] });
      const [before, friendBefore] = [await me.gems(), await friend.gems()];
      const paid = await me.claim(mine.friends[0]!.id);
      expect(paid.statusCode, paid.body).toBe(200);
      expect(paid.json()).toMatchObject({ granted: { gems: 100 }, referrals: { taken: 1, claimable: 0, friends: [{ state: 'CLAIMED', tier: 1 }] } });
      expect(await me.gems()).toBe(before + 100);

      const own = await friend.claim((await friend.view()).invite!.id);
      expect(own.json()).toMatchObject({ granted: { gems: 100 }, referrals: { claimable: 0, invite: { state: 'CLAIMED' } } });
      expect(await friend.gems()).toBe(friendBefore + 100);
      expect((await t.db.select().from(v2GemLedger).where(inArray(v2GemLedger.reason, ['REFERRAL', 'REFERRAL_FRIEND']))).map((l) => [l.accountId, l.delta, l.reason]))
        .toEqual([[me.id, 100, 'REFERRAL'], [friend.id, 100, 'REFERRAL_FRIEND']]);
    });

    it('pays 100, 150 and 250 with the ring on the third, and nothing for a fourth friend, who still gets the 100', async () => {
      const me = await inviter();
      const code = await me.open();
      const before = await me.gems();
      for (const [i, name] of ['Ada', 'Bora', 'Cem'].entries()) {
        await doneFriend(code, name);
        const ready = (await me.view()).friends.find((f) => f.state === 'READY')!;
        const res = await me.claim(ready.id);
        expect(res.json()).toMatchObject({ granted: { gems: [100, 150, 250][i], ...(i === 2 ? { cosmeticId: 'ring-envoy' } : {}) } });
      }
      expect(await me.gems()).toBe(before + 500);
      expect((await t.db.select().from(cosmeticEntitlements).where(eq(cosmeticEntitlements.accountId, me.id))).map((r) => [r.cosmeticId, r.source]))
        .toEqual([['ring-envoy', 'REFERRAL']]);
      const [worn] = await t.db.select({ equipment: accounts.cosmeticEquipment }).from(accounts).where(eq(accounts.id, me.id));
      expect(worn?.equipment.RING).toBe('ring-envoy');

      const fourth = await doneFriend(code, 'Deniz');
      const view = await me.view();
      expect(view).toMatchObject({ taken: 3, claimable: 0 });
      const row = view.friends.find((f) => f.name === 'Deniz')!;
      expect(row.state).toBe('FULL');
      expect((await me.claim(row.id)).json()).toMatchObject({ error: 'INVITE_FULL' });
      expect((await fourth.claim((await fourth.view()).invite!.id)).statusCode).toBe(200);
    });

    it('leaves a ring the commander already wears where it is', async () => {
      const me = await inviter();
      const code = await me.open();
      await t.db.insert(cosmeticEntitlements).values({ accountId: me.id, cosmeticId: 'ring-helios', source: 'TEST', orderRef: 'x' });
      await t.db.update(accounts).set({ cosmeticEquipment: { RING: 'ring-helios' } }).where(eq(accounts.id, me.id));
      for (const name of ['Ada', 'Bora', 'Cem']) {
        await doneFriend(code, name);
        await me.claim((await me.view()).friends.find((f) => f.state === 'READY')!.id);
      }
      const [worn] = await t.db.select({ equipment: accounts.cosmeticEquipment }).from(accounts).where(eq(accounts.id, me.id));
      expect(worn?.equipment.RING).toBe('ring-helios');
    });

    it('tells a visitor who invited them, and nothing for a code nobody has', async () => {
      const me = await inviter();
      const code = await me.open();
      const from = (value: string) => t.app.inject({ url: `/api/v2/referrals/from/${value}` });
      expect((await from(code.toLowerCase())).json()).toEqual({ name: 'Inviter' });
      expect((await from('22222222')).statusCode).toBe(404);
      expect((await from('nonsense')).statusCode).toBe(404);
      await banAccount(t.db, { accountId: me.id, reason: 'test', at: new Date() });
      expect((await from(code)).statusCode).toBe(404);
    });
  });

  describe('who can take a code', () => {
    it('refuses the own code, a second code, an old account and an inviter younger than the friend, all in the same words', async () => {
      const me = await inviter();
      const code = await me.open();
      const other = await inviter('Other', { bornAgo: 20 * DAY });
      const otherCode = await other.open();

      const friend = await person('Friend');
      expect((await friend.accept(code)).statusCode).toBe(200);
      const friendCode = await friend.open();
      const old = await person('Old', { bornAgo: 48 * HOUR + 1000 });
      // Older than the friend, yet itself new: the friend cannot turn round and be its inviter.
      const elder = await person('Elder', { bornAgo: 47 * HOUR });

      const refusals = [await me.accept(code), await friend.accept(otherCode), await old.accept(code), await elder.accept(friendCode)];
      expect(refusals.map((r) => r.statusCode)).toEqual([409, 409, 409, 409]);
      expect(new Set(refusals.map((r) => r.body)).size).toBe(1);
      expect(refusals[0]!.json()).toMatchObject({ error: 'INVITE_REFUSED' });
      expect((await old.view()).canAccept).toBe(false);
      expect((await rowOf(friend)).inviterId).toBe(me.id);
      expect(await t.db.select().from(referrals)).toHaveLength(1);
    });

    it('answers the same code sent twice as done, so a phone that lost the first answer can ask again', async () => {
      const me = await inviter();
      const code = await me.open();
      const friend = await person('Friend');
      const both = await Promise.all([friend.accept(code), friend.accept(code)]);
      expect(both.map((r) => r.statusCode)).toEqual([200, 200]);
      expect((await friend.accept(code)).statusCode).toBe(200);
      expect(await t.db.select().from(referrals)).toHaveLength(1);
    });

    it('reads only what it knows', async () => {
      const me = await inviter();
      const code = await me.open();
      const friend = await person('Friend');
      expect((await friend.accept('ABC')).statusCode).toBe(404);
      expect((await friend.accept('22222222')).json()).toMatchObject({ error: 'INVITE_CODE_UNKNOWN' });
      expect((await friend.call('POST', '/api/v2/referrals/accept', { code, seal: 'x' })).statusCode).toBe(400);
      expect((await friend.call('POST', '/api/v2/referrals/accept', { code, seal: randomUUID(), gems: 900 })).statusCode).toBe(400);
      expect((await friend.claim(randomUUID())).statusCode).toBe(404);
      expect((await t.app.inject({ url: '/api/v2/referrals' })).statusCode).toBe(401);
      for (const seal of [undefined, 'x']) expect((await t.app.inject({ url: '/api/v2/referrals', headers: { ...friend.headers, ...(seal ? { 'x-astera-seal': seal } : {}) } })).statusCode).toBe(400);
    });

    it('pays nobody for somebody else\'s invite', async () => {
      const me = await inviter();
      const friend = await doneFriend(await me.open(), 'Friend');
      const stranger = await person('Stranger');
      expect((await stranger.claim((await rowOf(friend)).id)).statusCode).toBe(404);
    });
  });

  describe('abuse', () => {
    const refused = async (me: Person, friend: Person, verdict: string) => {
      const view = await me.view();
      expect(view).toMatchObject({ claimable: 0, friends: [{ state: 'REFUSED' }] });
      expect(await friend.view()).toMatchObject({ claimable: 0, invite: { state: 'REFUSED' } });
      const id = view.friends[0]!.id;
      expect((await me.claim(id)).json()).toMatchObject({ error: 'INVITE_NOT_READY' });
      expect((await friend.claim(id)).json()).toMatchObject({ error: 'INVITE_NOT_READY' });
      expect((await rowOf(friend)).verdict).toBe(verdict);
    };

    it('counts no friend made on the inviter\'s own device', async () => {
      const seal = randomUUID();
      const me = await inviter('Inviter', { seal });
      await refused(me, await doneFriend(await me.open(), 'Friend', { seal }), 'DEVICE');
    });

    it('counts no friend made on the device of another friend', async () => {
      const seal = randomUUID();
      const me = await inviter();
      const code = await me.open();
      await doneFriend(code, 'Ada', { seal });
      expect((await me.view()).friends).toMatchObject([{ state: 'READY' }]);
      const second = await doneFriend(code, 'Bora', { seal });
      expect((await me.view()).friends.find((f) => f.name === 'Bora')).toMatchObject({ state: 'REFUSED' });
      expect((await rowOf(second)).verdict).toBe('DEVICE');
    });

    it('counts no friend made on the device of an older commander who never touched an invite', async () => {
      const seal = randomUUID();
      const me = await inviter();
      const code = await me.open();
      await person('Main', { seal, bornAgo: 20 * DAY });
      await refused(me, await doneFriend(code, 'Second', { seal }), 'DEVICE');
    });

    it('holds a friend on the network of an older commander who never touched an invite', async () => {
      const me = await inviter();
      const code = await me.open();
      await person('Main', { ip: '198.51.100.30', bornAgo: 20 * DAY });
      await doneFriend(code, 'Second', { ip: '198.51.100.30' });
      expect((await me.view()).friends).toMatchObject([{ state: 'REVIEW' }]);
    });

    it.each([
      ['a dotted copy of the inviter\'s', 'inviter@gmail.com', 'in.vi.ter@gmail.com', 'MAILBOX'],
      ['a tagged copy of the inviter\'s', 'inviter@gmail.com', 'inviter+2@googlemail.com', 'MAILBOX'],
      ['a tagged copy elsewhere', 'inviter@outlook.com', 'inviter+x@outlook.com', 'MAILBOX'],
      ['a throwaway address', 'inviter@gmail.com', 'someone@mailinator.com', 'DISPOSABLE_MAIL'],
      ['a throwaway subdomain', 'inviter@gmail.com', 'someone@box.mailinator.com', 'DISPOSABLE_MAIL'],
    ])('counts no friend with %s', async (_name, own, theirs, verdict) => {
      const me = await inviter();
      await me.mail(own);
      await refused(me, await doneFriend(await me.open(), 'Friend', {}, theirs), verdict);
    });

    it('counts one mailbox once in the whole game, a deleted account\'s included', async () => {
      const me = await inviter();
      const code = await me.open();
      const first = await doneFriend(code, 'Ada', {}, 'ada@gmail.com');
      expect((await me.view()).friends).toMatchObject([{ state: 'READY' }]);
      await deleteAccount(t.db, t.clock, 'Ada');
      expect(await t.db.select().from(accountTraces).where(eq(accountTraces.accountId, first.id))).toEqual([]);
      const again = await doneFriend(code, 'Bora', {}, 'ada+1@gmail.com');
      await me.view();
      expect(await rowOf(again)).toMatchObject({ state: 'REFUSED', verdict: 'MAILBOX' });
      // The friend who left still counts for the one who brought them.
      expect((await me.view()).friends.find((f) => f.name === null)).toMatchObject({ state: 'READY' });
    });

    it('counts no banned friend', async () => {
      const me = await inviter();
      const friend = await doneFriend(await me.open(), 'Friend');
      await banAccount(t.db, { accountId: friend.id, reason: 'test', at: new Date() });
      expect((await me.view()).friends).toMatchObject([{ state: 'REFUSED' }]);
      expect((await rowOf(friend)).verdict).toBe('BANNED');
      expect(await t.db.select().from(adminActions)).toHaveLength(1);
    });

    it.each([
      ['the inviter\'s address', '198.51.100.7', '198.51.100.7'],
      ['the inviter\'s IPv6 network', '2001:db8:1:2::1', '2001:db8:1:2:aaaa::9'],
    ])('holds a friend on %s until they have played on three different days', async (_name, mine, theirs) => {
      const me = await inviter('Inviter', { ip: mine });
      const friend = await doneFriend(await me.open(), 'Friend', { ip: theirs });
      expect((await me.view()).friends).toMatchObject([{ state: 'REVIEW' }]);
      expect((await friend.view()).invite).toMatchObject({ state: 'REVIEW' });
      expect((await friend.claim((await friend.view()).invite!.id)).json()).toMatchObject({ error: 'INVITE_NOT_READY' });

      // Ten visits in one day are one day.
      for (let i = 0; i < 10; i++) { t.later(HOUR + 1000); await friend.call('GET', '/api/v2/base'); }
      expect((await rowOf(friend)).playDays).toBe(1);
      t.later(DAY);
      await friend.call('GET', '/api/v2/base');
      expect((await me.view()).friends).toMatchObject([{ state: 'REVIEW' }]);
      t.later(3 * DAY);
      await friend.call('GET', '/api/v2/base');
      expect((await rowOf(friend)).playDays).toBe(3);
      expect((await me.view()).friends).toMatchObject([{ state: 'READY' }]);
      expect((await me.claim((await me.view()).friends[0]!.id)).statusCode).toBe(200);
    });

    it('holds a friend who shares an address with another friend, and one seen at the inviter\'s later', async () => {
      const me = await inviter();
      const code = await me.open();
      await doneFriend(code, 'Ada', { ip: '198.51.100.20' });
      expect((await me.view()).friends).toMatchObject([{ state: 'READY' }]);
      await doneFriend(code, 'Bora', { ip: '198.51.100.20' });
      expect((await me.view()).friends.find((f) => f.name === 'Bora')).toMatchObject({ state: 'REVIEW' });

      const cem = await person('Cem');
      await cem.accept(code);
      t.later(2 * HOUR);
      await t.app.inject({ url: '/api/v2/referrals', headers: { ...cem.headers, 'x-astera-seal': randomUUID() }, remoteAddress: '203.0.113.1' });
      await cem.mail();
      await cem.level();
      expect((await me.view()).friends.find((f) => f.name === 'Cem')).toMatchObject({ state: 'REVIEW' });
    });

    it('never says why: no answer names a check, and a held or refused invite looks like any other', async () => {
      const seal = randomUUID();
      const me = await inviter('Inviter', { seal, ip: '198.51.100.7' });
      const code = await me.open();
      const bodies = [
        (await me.look()).body,
        (await (await person('Early', { seal })).accept(code)).body,
      ];
      const friend = await doneFriend(code, 'Friend', { seal });
      const held = await doneFriend(code, 'Held', { ip: '198.51.100.7' });
      for (const who of [me, friend, held]) bodies.push((await who.look()).body);
      bodies.push((await friend.claim((await rowOf(friend)).id)).body, (await held.claim((await rowOf(held)).id)).body);
      expect(bodies.at(-1)).toBe(bodies.at(-2));
      for (const body of bodies) expect(body).not.toMatch(/\bip\b|device|mailbox|dispos|verdict|playDays|trace|seal|banned|address/i);
      const keys = (await me.view()).friends.map((f) => Object.keys(f).sort().join());
      expect(new Set(keys)).toEqual(new Set(['id,level,mail,name,state,tier']));
    });

    it('keeps no raw address or device value of anyone', async () => {
      const seal = randomUUID();
      const me = await inviter('Inviter', { ip: '198.51.100.7', seal });
      const outsider = await person('Outsider');
      const rows = await t.db.select().from(accountTraces);
      expect(new Set(rows.map((r) => `${r.accountId} ${r.kind}`)))
        .toEqual(new Set([me, outsider].flatMap(({ id }) => [`${id} ip`, `${id} device`])));
      for (const row of rows) expect(row.key).toMatch(/^[a-f0-9]{64}$/);
      expect(JSON.stringify(rows)).not.toContain(seal);
    });

    it('writes a trace again once a day at most, however often the game asks', async () => {
      const me = await person('Often');
      const seen = async () => (await t.db.select().from(accountTraces).where(eq(accountTraces.accountId, me.id))).map((r) => r.seenAt.getTime());
      const first = await seen();
      t.later(23 * HOUR);
      await me.look();
      expect(await seen()).toEqual(first);
      t.later(2 * HOUR);
      await me.look();
      const now = t.clock.now().getTime();
      expect(await seen()).toEqual([now, now]);
    });

    it('forgets a trace after 90 days without a visit', async () => {
      const me = await inviter();
      await me.open();
      t.later(89 * DAY);
      await sweepAccountTraces(t.db, t.clock);
      expect((await t.db.select().from(accountTraces)).length).toBe(2);
      t.later(2 * DAY);
      await sweepAccountTraces(t.db, t.clock);
      expect(await t.db.select().from(accountTraces)).toEqual([]);
    });
  });

  describe('two things at once, and things that break', () => {
    it('pays one press of ten', async () => {
      const me = await inviter();
      const friend = await doneFriend(await me.open(), 'Friend');
      const id = (await rowOf(friend)).id;
      const before = await me.gems();
      const answers = await Promise.all(Array.from({ length: 10 }, () => me.claim(id)));
      expect(answers.map((r) => r.statusCode).sort()).toEqual([200, ...Array<number>(9).fill(409)]);
      expect(await me.gems()).toBe(before + 100);
    });

    it('pays two friends claimed at once as the first and the second', async () => {
      const me = await inviter();
      const code = await me.open();
      const ids = [await rowOf(await doneFriend(code, 'Ada')), await rowOf(await doneFriend(code, 'Bora'))].map((r) => r.id);
      const before = await me.gems();
      const answers = await Promise.all(ids.map((id) => me.claim(id)));
      expect(answers.map((r) => r.json<{ granted: { gems: number } }>().granted.gems).sort((a, b) => a - b)).toEqual([100, 150]);
      expect(await me.gems()).toBe(before + 250);
    });

    it('counts the first of two friends with one mailbox, judged at once', async () => {
      const [me, other] = [await inviter(), await inviter('Other')];
      const [ada, bora] = [await doneFriend(await me.open(), 'Ada', {}, 'one@gmail.com'), await doneFriend(await other.open(), 'Bora', {}, 'o.ne@gmail.com')];
      await Promise.all([other.view(), me.view()]);
      expect([(await rowOf(ada)).state, (await rowOf(bora)).state]).toEqual(['READY', 'REFUSED']);
    });

    it('writes neither gems nor ring when the ring cannot be written', async () => {
      const me = await inviter();
      const code = await me.open();
      for (const name of ['Ada', 'Bora', 'Cem']) await doneFriend(code, name);
      const ids = (await me.view()).friends.map((f) => f.id);
      await me.claim(ids[0]!);
      await me.claim(ids[1]!);
      const before = await me.gems();
      await t.db.execute(sql`alter table cosmetic_entitlements add constraint test_no_ring check (cosmetic_id <> 'ring-envoy')`);
      try {
        expect((await me.claim(ids[2]!)).statusCode).toBe(500);
      } finally {
        await t.db.execute(sql`alter table cosmetic_entitlements drop constraint test_no_ring`);
      }
      expect(await me.gems()).toBe(before);
      expect(await me.view()).toMatchObject({ taken: 2, claimable: 1 });
      expect((await me.claim(ids[2]!)).json()).toMatchObject({ granted: { gems: 250, cosmeticId: 'ring-envoy' } });
    });

    it('pays under attack, as a paid pack does', async () => {
      const me = await inviter();
      const friend = await doneFriend(await me.open(), 'Friend');
      await t.db.update(v2Bases).set({ underAttackRaidId: randomUUID() }).where(eq(v2Bases.accountId, me.id));
      expect((await me.claim((await rowOf(friend)).id)).statusCode).toBe(200);
    });

    it('keeps the friend\'s reward when the inviter has left the game', async () => {
      const me = await inviter();
      const friend = await doneFriend(await me.open(), 'Friend');
      await t.db.update(referrals).set({ inviterId: null }).where(eq(referrals.friendId, friend.id));
      expect((await friend.view()).invite).toMatchObject({ name: null, state: 'READY' });
      expect((await friend.claim((await rowOf(friend)).id)).statusCode).toBe(200);
    });
  });
});

describe('guessing codes', () => {
  it('runs into the strict limit', async () => {
    next = 0;
    t = await v2App(START, { ...ON, RATE_LIMIT_AUTH_MAX: '3' });
    try {
      const me = await person('Guesser');
      const looks = [];
      for (let i = 0; i < 4; i++) looks.push((await me.call('GET', '/api/v2/referrals/from/22222222')).statusCode);
      expect(looks).toEqual([404, 404, 404, 429]);
      const tries = [];
      for (let i = 0; i < 4; i++) tries.push((await me.accept('22222222')).statusCode);
      expect(tries).toEqual([404, 404, 404, 429]);
    } finally { await t.close(); }
  });
});

describe('one mailbox, however it is written', () => {
  it.each([
    ['Pilot@Example.com', 'pilot@example.com'],
    ['pi.lot+game@gmail.com', 'pilot@gmail.com'],
    ['pi.lot@googlemail.com', 'pilot@gmail.com'],
    ['pi.lot+x@outlook.com', 'pi.lot@outlook.com'],
    ['+odd@example.com', '+odd@example.com'],
  ])('%s is %s', (typed, mailbox) => { expect(mailboxOf(typed)).toBe(mailbox); });
});

describe('the switch', () => {
  it('off: every door is closed, and what was earned waits', async () => {
    next = 0;
    t = await v2App(START, { ...ON, REFERRALS_ENABLED: 'false' });
    const me = await person('Inviter');
    for (const [method, url] of [['GET', '/api/v2/referrals'], ['POST', '/api/v2/referrals/code'], ['POST', '/api/v2/referrals/accept'], ['POST', '/api/v2/referrals/claim'], ['GET', '/api/v2/referrals/from/22222222']] as const) {
      expect((await me.call(method, url, method === 'POST' ? {} : undefined)).statusCode, url).toBe(404);
    }
    expect((await t.app.inject({ url: '/api/auth/capabilities' })).json()).toMatchObject({ referrals: false });
    await t.close();
    t = await v2App(START, ON);
    expect((await t.app.inject({ url: '/api/auth/capabilities' })).json()).toMatchObject({ referrals: true });
    await t.close();
  });

  it('cannot be on without account email, or in the v1 game', () => {
    expect(() => testEnv({ ...ON, ASTERA_ENGINE_MODE: 'v1' })).toThrow(/REFERRALS_ENABLED/);
    expect(() => testEnv({ REFERRALS_ENABLED: 'true', ASTERA_ENGINE_MODE: 'v2' })).toThrow(/REFERRALS_ENABLED/);
  });
});
