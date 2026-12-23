import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import type { ArmyShip, BaseDoc, StoredResource } from '@astera/rules/base2d';
import { buildApp } from '../src/app.js';
import { TokenService } from '../src/auth/tokens.js';
import { FixedClock } from '../src/clock.js';
import { formationPlaces } from '@astera/rules/siege2d';
import { v2Bases, v2Raids } from '../src/db/schema.js';
import { lockBases, saveBase, settleRow } from '../src/services/v2/base.js';
import { EventWorker } from '../src/worker/loop.js';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { makeAccount, testDb, testEnv, truncateAll } from './helpers.js';

/** A v2 server on an emptied test database, a fixed clock, and accounts to call it as. */
export async function v2App(start = new Date('2026-12-02T00:00:00.000Z'), env: Record<string, string> = {}) {
  const { db } = await testDb();
  await truncateAll(db);
  const clock = new FixedClock(start);
  const built = buildApp({ db, clock, env: testEnv({ ASTERA_ENGINE_MODE: 'v2', ...env }), logger: pino({ level: 'silent' }) });
  await built.app.ready();
  const tokens = new TokenService('test-secret-that-is-long-enough', 15, 30);
  const commander = async (name: string) => {
    const account = await makeAccount(db, name);
    const authorization = `Bearer ${await tokens.issueAccess(account.id)}`;
    const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) =>
      built.app.inject({ method, url, headers: { authorization }, ...(payload ? { payload } : {}) });
    return { id: account.id, call, headers: { authorization } };
  };
  const later = (ms: number) => { clock.set(new Date(clock.now().getTime() + ms)); };
  const pastFirstDay = new Set<string>();
  /**
   * Put a commander's base in a given state, through the same door every order uses. The first time also ends the shield
   * a new base opens under (owner 2026-12-22): these commanders are past their first day.
   */
  const setHome = async (who: { id: string }, to: { doc?: (doc: BaseDoc) => BaseDoc; army?: ArmyShip[]; resources?: Partial<Record<StoredResource, number>> }) => {
    await db.transaction(async (tx) => {
      const [row] = await lockBases(tx, [who.id]);
      if (!row) throw new Error('no base yet');
      if (!pastFirstDay.has(who.id)) await tx.update(v2Bases).set({ shieldUntil: null }).where(eq(v2Bases.accountId, who.id));
      pastFirstDay.add(who.id);
      const settled = await settleRow(tx, row, clock.now());
      // Every test commander has built a Launch Pad (owner 2026-12-04, L10: no raid leaves without one); a test that
      // needs a base without one takes it away in `to.doc`.
      const doc = settled.econ.buildings.some((b) => b.type === 'LAUNCH_PAD') ? settled
        : { ...settled, econ: { ...settled.econ, buildings: [...settled.econ.buildings, { id: 'pad', type: 'LAUNCH_PAD' as const, level: 1 }] } };
      const next = to.doc?.(doc) ?? doc;
      await saveBase(tx, row, { ...next, army: to.army ?? next.army, econ: { ...next.econ, resources: { ...next.econ.resources, ...to.resources } } }, clock.now());
    });
  };
  type Commander = Awaited<ReturnType<typeof commander>>;
  const row = async (who: { id: string }) => {
    const [found] = await db.select().from(v2Bases).where(eq(v2Bases.accountId, who.id));
    if (!found) throw new Error('no base yet');
    return found;
  };
  const view = async (who: Commander) => baseViewSchema.parse((await who.call('GET', '/api/v2/base')).json());
  /** One worker pass: everything due now is done. */
  const tick = () => new EventWorker(db, clock, { pollMs: 1000, batch: 100, staleMinutes: 5, engineMode: 'v2' }, pino({ level: 'silent' })).tick();
  /** The meydan plan for a raid (owner 2026-12-06): the south side, its stored fleet in the standard formation. */
  const plan = async (raidId: string) => {
    const [raid] = await db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    if (!raid) throw new Error('no such raid');
    return { side: 'S' as const, places: formationPlaces(raid.fleet, 'STANDARD', 'ATTACK') };
  };
  return { db, clock, setHome, row, view, tick, app: built.app, close: built.close, commander, later, plan };
}
