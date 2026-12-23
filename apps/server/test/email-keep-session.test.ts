import { randomBytes } from 'node:crypto';
import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { pino } from 'pino';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp, type BuiltApp } from '../src/app.js';
import { FixedClock } from '../src/clock.js';
import type { MailMessage } from '../src/services/mail.js';
import { testDb, testEnv, truncateAll } from './helpers.js';

const password = 'correct-horse-battery';
let built: BuiltApp;
let clock: FixedClock;
const sent: MailMessage[] = [];

/** One signed-in device: a browser holds a cookie, the app a session of its own. */
interface Device { token: string; cookie?: string; sessionId?: string; refreshToken?: string }

beforeEach(async () => {
  const { db } = await testDb();
  await truncateAll(db);
  sent.length = 0;
  clock = new FixedClock(new Date());
  built = buildApp({
    db, clock, logger: pino({ level: 'silent' }),
    env: testEnv({
      ACCOUNT_EMAIL_ENABLED: 'true', PASSWORD_RECOVERY_ENABLED: 'true', MAIL_DELIVERY_ENABLED: 'true', NATIVE_AUTH_ENABLED: 'true',
      AUTH_CODE_HMAC_SECRET: 'test-hmac-secret-that-is-at-least-32-characters', MAIL_OUTBOX_ENCRYPTION_KEY: 'ab'.repeat(32),
    }),
    mailer: { send: (message) => { sent.push(message); return Promise.resolve(`mail-${String(sent.length)}`); } },
  });
  await built.app.ready();
  await built.app.inject({ method: 'POST', url: '/api/auth/register', payload: { communityPolicyVersion: COMMUNITY_POLICY_VERSION, username: 'Vantage', password } });
});
afterEach(async () => { await built.close(); });
afterAll(async () => { await (await testDb()).close(); });

const cookieOf = (header: unknown): string => String(header).split(';')[0]!;
async function browser(identifier = 'Vantage'): Promise<Device> {
  const res = await built.app.inject({ method: 'POST', url: '/api/auth/login', payload: { identifier, password } });
  expect(res.statusCode, res.body).toBe(200);
  return { token: res.json<{ accessToken: string }>().accessToken, cookie: cookieOf(res.headers['set-cookie']) };
}
async function phone(): Promise<Device> {
  const res = await built.app.inject({ method: 'POST', url: '/api/native/auth/login', payload: { username: 'Vantage', password } });
  const body = res.json<{ accessToken: string; nativeSessionId: string; refreshToken: string }>();
  return { token: body.accessToken, sessionId: body.nativeSessionId, refreshToken: body.refreshToken };
}
const refresh = (device: Device) => device.sessionId
  ? built.app.inject({ method: 'POST', url: '/api/native/auth/refresh', payload: { sessionId: device.sessionId, refreshToken: device.refreshToken, nextRefreshToken: randomBytes(32).toString('base64url') } })
  : built.app.inject({ method: 'POST', url: '/api/auth/refresh', headers: { cookie: device.cookie! } });
const post = (device: Device, url: string, payload: object) =>
  built.app.inject({ method: 'POST', url, payload, headers: { authorization: `Bearer ${device.token}` } });
const code = async (): Promise<string> => {
  for (let i = 0; i < 8; i++) await built.mail.tick();
  return /\b\d{6}\b/.exec(sent.at(-1)!.text)![0];
};
async function verify(device: Device, extra: object = { keepSession: true }) {
  const asked = await post(device, '/api/auth/email/request', { email: 'pilot@example.com', currentPassword: password, locale: 'tr' });
  expect(asked.statusCode, asked.body).toBe(202);
  return post(device, '/api/auth/email/verify', { challengeId: asked.json<{ challengeId: string }>().challengeId, code: await code(), ...extra });
}

describe('the first email keeps the device it was verified on signed in (owner 2026-12-23)', () => {
  it('in the browser, and closes every other device', async () => {
    const [here, otherBrowser, otherPhone] = [await browser(), await browser(), await phone()];
    const res = await verify(here);
    expect(res.json()).toEqual({ ok: true, reauthenticate: false });
    const kept = { token: here.token, cookie: cookieOf(res.headers['set-cookie']) };
    expect(kept.cookie).toMatch(/^bs_refresh=.{20,}/);

    const next = await refresh(kept);
    expect(next.statusCode).toBe(200);
    expect(next.json<{ loginEmail?: string }>().loginEmail).toBe('pilot@example.com');
    const me = await built.app.inject({ url: '/api/auth/me', headers: { authorization: `Bearer ${next.json<{ accessToken: string }>().accessToken}` } });
    expect(me.statusCode).toBe(200);
    expect([(await refresh(otherBrowser)).statusCode, (await refresh(otherPhone)).statusCode, (await refresh(here)).statusCode]).toEqual([401, 401, 401]);
  });

  it('in the app, and closes every other device', async () => {
    const [here, otherBrowser, otherPhone] = [await phone(), await browser(), await phone()];
    const res = await verify(here);
    expect(res.json()).toEqual({ ok: true, reauthenticate: false });
    expect(res.headers['set-cookie']).toBeUndefined();
    const next = await refresh(here);
    expect(next.statusCode).toBe(200);
    const me = await built.app.inject({ url: '/api/auth/me', headers: { authorization: `Bearer ${next.json<{ accessToken: string }>().accessToken}` } });
    expect(me.statusCode).toBe(200);
    expect([(await refresh(otherBrowser)).statusCode, (await refresh(otherPhone)).statusCode]).toEqual([401, 401]);
  });

  it('only when the client asks: an older one is signed out as before', async () => {
    const [here, app] = [await browser(), await phone()];
    const res = await verify(here, {});
    expect(res.json()).toEqual({ ok: true, reauthenticate: true });
    expect([(await refresh(here)).statusCode, (await refresh(app)).statusCode]).toEqual([401, 401]);
  });

  it('never for a changed address or a new password, which still close every device', async () => {
    const first = await verify(await browser());
    expect(first.statusCode).toBe(200);
    const here = await browser('pilot@example.com');
    // A second code waits for the first one's cooldown.
    clock.set(new Date(clock.now().getTime() + 120_000));
    const asked = await post(here, '/api/auth/email/change/request', { newEmail: 'new@example.com', currentPassword: password, locale: 'tr' });
    const old = { challengeId: asked.json<{ challengeId: string }>().challengeId, code: await code() };
    expect((await post(here, '/api/auth/email/change/confirm-old', { ...old, keepSession: true })).statusCode).toBe(400);
    const moved = await post(here, '/api/auth/email/change/confirm-old', old);
    expect(moved.json()).toMatchObject({ purpose: 'change_new' });
    const fresh = { challengeId: moved.json<{ challengeId: string }>().challengeId, code: await code() };
    expect((await post(here, '/api/auth/email/change/confirm-new', { ...fresh, keepSession: true })).statusCode).toBe(400);
    expect((await post(here, '/api/auth/email/change/confirm-new', fresh)).json()).toEqual({ ok: true, reauthenticate: true });
    expect((await refresh(here)).statusCode).toBe(401);
  });

  it('tells a client that it can ask', async () => {
    const here = await browser();
    const status = await built.app.inject({ url: '/api/auth/security', headers: { authorization: `Bearer ${here.token}` } });
    expect(status.json()).toMatchObject({ canKeepSession: true });
  });
});
