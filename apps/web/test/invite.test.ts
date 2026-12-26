import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REFERRAL } from '@astera/rules';
import { ApiError } from '../src/api/client.js';
import { arrivalSearch, captureInvite, filmLink, forgetInvite, inviteLink, inviteSeal, keepInvite, pendingInvite, redeemInvite } from '../src/lib/invite.js';
import { referralsSchema } from '../src/api/referralSchemas.js';

const CODE = 'KH7PQ2XM';
const DAY = 86_400_000;
const at = (path: string) => { window.history.replaceState(null, '', path); };
const view = { code: null, taken: 0, claimable: 0, canAccept: false, friends: [], invite: null };

beforeEach(() => { localStorage.clear(); at('/'); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('an invite link (owner 2026-12-23)', () => {
  it('keeps where the visitor came from: a link in a shared battle says so', () => {
    at('/i/ABCD2345?utm_source=newsletter');
    captureInvite();
    expect(arrivalSearch()).toBe('?utm_source=newsletter');
    const film = new URL(filmLink('ABCD2345'));
    at(film.pathname + film.search);
    captureInvite();
    expect(arrivalSearch()).toBe('?utm_source=battle_film');
    expect(pendingInvite()).toBe('ABCD2345');
    expect(window.location.search).toBe('');
  });

  it('keeps the code and leaves the address clean', () => {
    at(`/i/${CODE}?utm_source=whatsapp#x`);
    captureInvite();
    expect(pendingInvite()).toBe(CODE);
    expect(window.location.pathname + window.location.search + window.location.hash).toBe('/');
  });

  it('reads a code in small letters', () => {
    at(`/i/${CODE.toLowerCase()}/`);
    captureInvite();
    expect(pendingInvite()).toBe(CODE);
  });

  it('drops a broken code but still opens the game, and never loses an earlier good one to it', () => {
    keepInvite(CODE);
    for (const broken of ['/i/nope', '/i/%E0%A4%A', '/i/']) {
      at(broken);
      captureInvite();
      expect(window.location.pathname, broken).toBe('/');
      expect(pendingInvite(), broken).toBe(CODE);
    }
  });

  it('leaves every other address alone', () => {
    at('/profile?tab=1');
    captureInvite();
    expect(window.location.pathname + window.location.search).toBe('/profile?tab=1');
    expect(pendingInvite()).toBeNull();
  });

  it('is forgotten after 30 days', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 1) });
    keepInvite(CODE);
    vi.setSystemTime(Date.UTC(2026, 11, 1) + 30 * DAY);
    expect(pendingInvite()).toBe(CODE);
    vi.setSystemTime(Date.UTC(2026, 11, 1) + 30 * DAY + 1);
    expect(pendingInvite()).toBeNull();
  });

  it('reads damaged storage as nothing', () => {
    for (const bad of ['x', '{}', '{"code":"<script>","at":1}', `{"code":"${CODE}"}`]) {
      localStorage.setItem('astera:invite', bad);
      expect(pendingInvite(), bad).toBeNull();
    }
  });

  it('is the public address in the app too', () => {
    expect(inviteLink(CODE)).toBe(`https://asteraonline.space/i/${CODE}`);
  });
});

describe('the value this device made for itself', () => {
  it('is made once and stays', () => {
    const first = inviteSeal();
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(inviteSeal()).toBe(first);
    forgetInvite();
    expect(inviteSeal()).toBe(first);
  });

  it('works where storage is refused, for as long as the page lives', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const first = inviteSeal();
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(inviteSeal()).toBe(first);
    expect(pendingInvite()).toBeNull();
    expect(() => { keepInvite(CODE); forgetInvite(); }).not.toThrow();
  });
});

describe('taking the kept code to the server', () => {
  const api = (answer: () => Promise<typeof view>) => ({ acceptInvite: vi.fn(answer) });

  it('asks nothing without one', async () => {
    const quiet = api(() => Promise.resolve(view));
    expect(await redeemInvite(quiet)).toBeNull();
    expect(quiet.acceptInvite).not.toHaveBeenCalled();
  });

  it('sends it once, and lets it go when it is taken', async () => {
    keepInvite(CODE);
    const good = api(() => Promise.resolve(view));
    const both = await Promise.all([redeemInvite(good), redeemInvite(good)]);
    expect(both).toEqual([view, view]);
    expect(good.acceptInvite).toHaveBeenCalledTimes(1);
    expect(good.acceptInvite).toHaveBeenCalledWith(CODE, inviteSeal());
    expect(pendingInvite()).toBeNull();
  });

  it.each([[409, 'INVITE_REFUSED', 'refused'], [404, 'INVITE_CODE_UNKNOWN', 'refused'], [400, 'BAD_REQUEST', null]])('lets it go on a final no (%s)', async (status, code, answer) => {
    keepInvite(CODE);
    expect(await redeemInvite(api(() => Promise.reject(new ApiError(code, 'no', status))))).toBe(answer);
    expect(pendingInvite()).toBeNull();
  });

  it.each([
    ['no network', new TypeError('Failed to fetch')], ['a busy server', new ApiError('RATE_LIMITED', 'later', 429)],
    ['a broken server', new ApiError('INTERNAL', 'x', 500)], ['a lost session', new ApiError('UNAUTHENTICATED', 'x', 401)],
    ['a server with invites closed', new ApiError('NOT_FOUND', 'Not found', 404)],
  ])('keeps it for the next visit after %s', async (_name, error) => {
    keepInvite(CODE);
    expect(await redeemInvite(api(() => Promise.reject(error)))).toBeNull();
    expect(pendingInvite()).toBe(CODE);
  });
});

describe('the answer on the wire', () => {
  it('is read with every state the server sends', () => {
    for (const state of ['STEPS', 'REVIEW', 'READY', 'CLAIMED', 'FULL', 'REFUSED']) {
      const line = { id: '11111111-1111-4111-8111-111111111111', name: null, mail: true, level: REFERRAL.friendLevel, state, tier: null };
      expect(referralsSchema.parse({ ...view, friends: [line], invite: line }).friends[0]?.state).toBe(state);
    }
  });
});
