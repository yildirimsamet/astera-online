import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ArmyShip } from '@astera/rules/base2d';
import { planets, scheduledEvents } from '../src/db/schema.js';
import { registerPushDevice, setPushTransport, type PushMessage } from '../src/services/notificationCenter.js';
import { scheduleRaidApproachPush, sendRaidApproachPush } from '../src/services/v2/raidPush.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const MIN = 60_000;
const launched = z.object({ missionId: z.string(), arriveAt: z.string() }).passthrough();
const SWARM2: ArmyShip[] = [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }];

describe('raid approach push (1 minute before orbit)', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let sent: { tokens: string[]; message: PushMessage }[];

  beforeEach(async () => {
    t = await v2App(new Date('2026-12-02T12:00:00.000Z'));
    sent = [];
    setPushTransport({
      send: (tokens, message) => {
        sent.push({ tokens, message });
        return Promise.resolve({ invalid: [], accepted: tokens.length });
      },
    });
    [atk, def] = [await t.commander('Raider'), await t.commander('Keeper')];
    for (const [i, who] of [atk, def].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 1000, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
      await t.setHome(who, { army: SWARM2, resources: { DEUTERIUM: 100 } });
    }
    await registerPushDevice(t.db, atk.id, 'atk-phone', 'android', 'tr', t.clock, 0);
  });

  afterEach(async () => {
    setPushTransport(null);
    await t.close();
  });

  const fly = async () => {
    const res = await atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: (await t.row(def)).planetId,
      fleet: { SWARM: 2 },
    });
    expect(res.statusCode, res.body).toBe(200);
    return launched.parse(res.json());
  };

  it('schedules once per raid and pushes 1 minute before arrival with the target name', async () => {
    const defPlanetId = (await t.row(def)).planetId;
    await t.db.update(planets).set({ name: 'Vega' }).where(eq(planets.id, defPlanetId));
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);

    // Scheduling a second time with the same missionId is a no-op (dedupeKey).
    const rowsBefore = await t.db.select().from(scheduledEvents)
      .where(and(eq(scheduledEvents.refId, f.missionId), eq(scheduledEvents.kind, 'base_due')));
    expect(rowsBefore).toHaveLength(1);
    expect(rowsBefore[0]!.resolveAt.getTime()).toBe(arriveMs - MIN);
    await t.db.transaction(async (tx) => {
      await scheduleRaidApproachPush(tx, {
        seasonId: rowsBefore[0]!.seasonId,
        missionId: f.missionId,
        departAt: t.clock.now(),
        arriveAt: new Date(arriveMs),
      });
    });
    const rowsAfter = await t.db.select().from(scheduledEvents)
      .where(and(eq(scheduledEvents.refId, f.missionId), eq(scheduledEvents.kind, 'base_due')));
    expect(rowsAfter).toHaveLength(1);

    // Before T-1m: nothing sent.
    t.clock.set(new Date(arriveMs - MIN - 10_000));
    await t.tick();
    expect(sent).toHaveLength(0);

    // At T-1m: pushed once to the attacker's phone.
    t.clock.set(new Date(arriveMs - MIN));
    await t.tick();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.tokens).toEqual(['atk-phone']);
    expect(sent[0]!.message.body).toBe('Filon 1 dakika sonra Vega yörüngesinde. Savaş emri seni bekliyor.');
    expect(sent[0]!.message.data.category).toBe('fleet');

    // A second worker pass does not push again.
    await t.tick();
    expect(sent).toHaveLength(1);
  });

  it('cancels the scheduled push on recall and sends nothing', async () => {
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);
    t.later(30_000);
    const recalled = await atk.call('POST', `/api/fleet/${f.missionId}/recall`);
    expect(recalled.statusCode, recalled.body).toBe(200);

    const remaining = await t.db.select().from(scheduledEvents)
      .where(and(eq(scheduledEvents.refId, f.missionId), eq(scheduledEvents.kind, 'base_due')));
    expect(remaining).toHaveLength(0);

    t.clock.set(new Date(arriveMs - MIN));
    await t.tick();
    expect(sent).toHaveLength(0);
  });

  it('skips scheduling when the flight is shorter than 2 minutes', async () => {
    const defPlanetId = (await t.row(def)).planetId;
    // Place defender right beside attacker so flight is under 2 minutes.
    await t.db.update(planets).set({ x: 1, y: 0, z: 0 }).where(eq(planets.id, defPlanetId));
    const started = t.clock.now().getTime();
    const f = await fly();
    expect(Date.parse(f.arriveAt) - started).toBeLessThan(2 * MIN);

    const rows = await t.db.select().from(scheduledEvents)
      .where(and(eq(scheduledEvents.refId, f.missionId), eq(scheduledEvents.kind, 'base_due')));
    expect(rows).toHaveLength(0);
  });

  it('does not push if the fleet is already in orbit', async () => {
    const f = await fly();
    t.clock.set(new Date(f.arriveAt));
    await t.tick();
    sent.length = 0;
    const pushed = await sendRaidApproachPush(t.db, t.clock, f.missionId);
    expect(pushed).toBe(false);
    expect(sent).toHaveLength(0);
  });
});
