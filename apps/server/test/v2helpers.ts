import { pino } from 'pino';
import { buildApp } from '../src/app.js';
import { TokenService } from '../src/auth/tokens.js';
import { FixedClock } from '../src/clock.js';
import { makeAccount, testDb, testEnv, truncateAll } from './helpers.js';

/** A v2 server on an emptied test database, a fixed clock, and accounts to call it as. */
export async function v2App(start = new Date('2026-12-02T00:00:00.000Z')) {
  const { db } = await testDb();
  await truncateAll(db);
  const clock = new FixedClock(start);
  const built = buildApp({ db, clock, env: testEnv({ ASTERA_ENGINE_MODE: 'v2' }), logger: pino({ level: 'silent' }) });
  await built.app.ready();
  const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
  const commander = async (name: string) => {
    const account = await makeAccount(db, name);
    const authorization = `Bearer ${await tokens.issueAccess(account.id)}`;
    const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
      built.app.inject({ method, url, headers: { authorization }, ...(payload ? { payload } : {}) });
    return { id: account.id, call };
  };
  const later = (ms: number) => { clock.set(new Date(clock.now().getTime() + ms)); };
  return { db, clock, app: built.app, close: built.close, commander, later };
}
