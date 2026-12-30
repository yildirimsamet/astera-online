import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ORBIT_MS, type ArmyShip } from '@astera/rules/base2d';
import { planets, scheduledEvents, v2Bases } from '../src/db/schema.js';
import { registerPushDevice, setPushTransport, type PushMessage } from '../src/services/notificationCenter.js';
import {
  RAID_APPROACH_PAYLOAD_KIND, RAID_ORBIT_LAST_KIND, RAID_ORBIT_READY_KIND, raidApproachMessage, raidOrbitMessage, scheduleRaidOrbitPushes, sendRaidApproachPush, sendRaidOrbitPush,
} from '../src/services/v2/raidPush.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const SEC = 1000;
const MIN = 60 * SEC;
const launched = z.object({ missionId: z.string(), arriveAt: z.string() }).passthrough();
const raidRow = z.object({ id: z.string() }).passthrough();
const SWARM2: ArmyShip[] = [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }];

/**
 * THE TWO ORBIT PUSHES (owner 2026-12-05 night, #3): "your fleet is ready for battle" the moment it is over the target, and
 * again in the last minute of its wait. Both are read against the raid at the moment they are due, only for the attacker.
 */
describe('an abandoned base in a push', () => {
  it('is named in the reader\'s language, never "Neutral T1-07" (owner 2026-12-22, D11-1)', () => {
    expect(raidOrbitMessage(RAID_ORBIT_READY_KIND, 'tr', 'Neutral T1-07', 'm', 'p').body).toBe('Terk edilmiş üs 19 yörüngesinde. Saldırı emrini bekliyor.');
    for (const locale of ['tr', 'en', 'de', 'es', 'fr', 'ja'] as const) {
      for (const m of [raidOrbitMessage(RAID_ORBIT_LAST_KIND, locale, 'Neutral T2-01', 'm', 'p'), raidApproachMessage(locale, 'Neutral T2-01', 'm', 'p')]) {
        expect(m.body, locale).not.toContain('Neutral');
        expect(m.body, locale).toContain('2');
      }
      expect(raidOrbitMessage(RAID_ORBIT_LAST_KIND, locale, 'Kestrel-4', 'm', 'p').body).toContain('Kestrel-4');
    }
  });
});

describe('raid orbit pushes', () => {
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
      // These two pushes are the ones of a fleet that waits for its order; auto attack has its own (`v2-auto-attack.test.ts`).
      await t.setHome(who, { doc: (doc) => ({ ...doc, autoAttack: false }), army: SWARM2, resources: { DEUTERIUM: 100 } });
    }
    await registerPushDevice(t.db, atk.id, 'atk-phone', 'android', 'tr', t.clock, 0);
    await registerPushDevice(t.db, def.id, 'def-phone', 'android', 'tr', t.clock, 0);
    await t.db.update(planets).set({ name: 'Vega' }).where(eq(planets.id, (await t.row(def)).planetId));
  });

  afterEach(async () => {
    setPushTransport(null);
    await t.close();
  });

  const fly = async () => {
    const res = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SWARM: 2 } });
    expect(res.statusCode, res.body).toBe(200);
    return launched.parse(res.json());
  };
  const due = (missionId: string) => t.db.select().from(scheduledEvents)
    .where(and(eq(scheduledEvents.refId, missionId), eq(scheduledEvents.kind, 'base_due')));
  const at = async (ms: number) => { t.clock.set(new Date(ms)); await t.tick(); };
  const myRaid = async () => {
    const [first] = z.array(raidRow).parse((await atk.call('GET', '/api/v2/raids')).json());
    if (!first) throw new Error('no raid');
    return first;
  };

  it('schedules both pushes at launch: ready 2 s after arrival, last 60 s before the orbit ends, and no approach push', async () => {
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);
    const rows = await due(f.missionId);
    const byTime = [...rows].sort((a, b) => a.resolveAt.getTime() - b.resolveAt.getTime());
    expect(byTime.map((r) => [r.payload, r.resolveAt.getTime()])).toEqual([
      [{ kind: RAID_ORBIT_READY_KIND }, arriveMs + 2 * SEC],
      [{ kind: RAID_ORBIT_LAST_KIND }, arriveMs + ORBIT_MS - MIN],
    ]);
    expect(rows.some((r) => (r.payload as { kind: string }).kind === RAID_APPROACH_PAYLOAD_KIND)).toBe(false);
  });

  it('schedules both for a 90-second flight too: the orbit lasts ten minutes whatever the flight', async () => {
    await t.db.update(planets).set({ x: 1, y: 0, z: 0 }).where(eq(planets.id, (await t.row(def)).planetId));
    const started = t.clock.now().getTime();
    const f = await fly();
    expect(Date.parse(f.arriveAt) - started).toBeLessThan(2 * MIN);
    expect(await due(f.missionId)).toHaveLength(2);
  });

  it('scheduling again for the same mission changes nothing (one event per kind)', async () => {
    const f = await fly();
    const [first] = await due(f.missionId);
    await t.db.transaction(async (tx) => {
      await scheduleRaidOrbitPushes(tx, { seasonId: first!.seasonId, missionId: f.missionId, arriveAt: new Date(f.arriveAt) });
    });
    expect(await due(f.missionId)).toHaveLength(2);
  });

  it('says "ready" to the attacker once the fleet is over the target, with the target\'s name, and never to the defender', async () => {
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);
    await at(arriveMs + SEC);
    expect(sent).toHaveLength(0);
    await at(arriveMs + 2 * SEC);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.tokens).toEqual(['atk-phone']);
    expect(sent[0]!.message.title).toBe('Filon savaşa hazır');
    expect(sent[0]!.message.body).toBe('Vega yörüngesinde. Saldırı emrini bekliyor.');
    expect(sent[0]!.message.data).toMatchObject({ kind: 'raid_over', category: 'fleet', refId: f.missionId });
    await t.tick();
    expect(sent).toHaveLength(1);
  });

  it('says "last minute" 60 s before the fleet goes home, once, with its own words', async () => {
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);
    await at(arriveMs + 2 * SEC);
    sent.length = 0;
    await at(arriveMs + ORBIT_MS - MIN - SEC);
    expect(sent).toHaveLength(0);
    await at(arriveMs + ORBIT_MS - MIN);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.tokens).toEqual(['atk-phone']);
    expect(sent[0]!.message.title).toBe('Son 1 dakika');
    expect(sent[0]!.message.body).toBe('Vega yörüngesindeki filon 1 dakika sonra eve dönüyor.');
    await t.tick();
    expect(sent).toHaveLength(1);
  });

  it('sends nothing when the fleet is recalled in the air: both events are cancelled', async () => {
    const f = await fly();
    t.later(30 * SEC);
    expect((await atk.call('POST', `/api/fleet/${f.missionId}/recall`)).statusCode).toBe(200);
    expect(await due(f.missionId)).toHaveLength(0);
    await at(Date.parse(f.arriveAt) + ORBIT_MS);
    expect(sent).toHaveLength(0);
  });

  it('sends nothing when the base was shielded and the fleet turned home on arrival (no waiting raid)', async () => {
    const f = await fly();
    await t.db.update(v2Bases).set({ shieldUntil: new Date(Date.parse(f.arriveAt) + 60 * MIN) }).where(eq(v2Bases.accountId, def.id));
    await at(Date.parse(f.arriveAt) + 2 * SEC);
    await at(Date.parse(f.arriveAt) + ORBIT_MS - MIN);
    expect(sent).toHaveLength(0);
  });

  it('sends no "last minute" once the commander has turned the fleet home or started the battle', async () => {
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);
    await at(arriveMs + 2 * SEC);
    expect((await atk.call('POST', `/api/v2/raids/${(await myRaid()).id}/abort`)).statusCode).toBe(200);
    sent.length = 0;
    await at(arriveMs + ORBIT_MS - MIN);
    expect(sent).toHaveLength(0);
  });

  it('sends no "last minute" while the fleet is scouting or fighting (the raid is no longer waiting)', async () => {
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);
    await at(arriveMs + 2 * SEC);
    expect((await atk.call('POST', `/api/v2/raids/${(await myRaid()).id}/scout`)).statusCode).toBe(200);
    sent.length = 0;
    await at(arriveMs + ORBIT_MS - MIN);
    expect(sent).toHaveLength(0);
  });

  it('sends "last minute" only inside the last 75 s of the wait, so an orbit that was lengthened stays quiet', async () => {
    const f = await fly();
    const arriveMs = Date.parse(f.arriveAt);
    await at(arriveMs + 2 * SEC);
    sent.length = 0;
    t.clock.set(new Date(arriveMs + 60 * SEC));
    expect(await sendRaidOrbitPush(t.db, t.clock, RAID_ORBIT_LAST_KIND, f.missionId)).toBe(false);
    t.clock.set(new Date(arriveMs + ORBIT_MS - 76 * SEC));
    expect(await sendRaidOrbitPush(t.db, t.clock, RAID_ORBIT_LAST_KIND, f.missionId)).toBe(false);
    t.clock.set(new Date(arriveMs + ORBIT_MS - 74 * SEC));
    expect(await sendRaidOrbitPush(t.db, t.clock, RAID_ORBIT_LAST_KIND, f.missionId)).toBe(true);
    t.clock.set(new Date(arriveMs + ORBIT_MS + SEC));
    expect(await sendRaidOrbitPush(t.db, t.clock, RAID_ORBIT_LAST_KIND, f.missionId)).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it('rings at night too: the player sent this fleet minutes ago and it waits ten minutes (owner 2026-12-24)', async () => {
    await registerPushDevice(t.db, atk.id, 'atk-phone', 'android', 'tr', t.clock, 12 * 60);
    const f = await fly();
    await at(Date.parse(f.arriveAt) + 2 * SEC);
    expect(sent.map((s) => s.message.title)).toEqual(['Filon savaşa hazır']);
  });

  it('sends nothing for a mission that has no waiting raid, or that does not exist', async () => {
    expect(await sendRaidOrbitPush(t.db, t.clock, RAID_ORBIT_READY_KIND, '00000000-0000-4000-8000-000000000000')).toBe(false);
    const f = await fly();
    expect(await sendRaidOrbitPush(t.db, t.clock, RAID_ORBIT_READY_KIND, f.missionId)).toBe(false);
    expect(sent).toHaveLength(0);
  });

  it('still answers an approach event queued before this shipped, with its old words, and not once the fleet is over the target', async () => {
    const f = await fly();
    const row = (await due(f.missionId))[0]!;
    await t.db.transaction(async (tx) => {
      await tx.insert(scheduledEvents).values({
        seasonId: row.seasonId, kind: 'base_due', refId: f.missionId, dedupeKey: `${RAID_APPROACH_PAYLOAD_KIND}:${f.missionId}`,
        payload: { kind: RAID_APPROACH_PAYLOAD_KIND }, resolveAt: new Date(Date.parse(f.arriveAt) - MIN),
      });
    });
    await at(Date.parse(f.arriveAt) - MIN);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.body).toBe('Filon 1 dakika sonra Vega yörüngesinde. Savaş emri seni bekliyor.');
    await at(Date.parse(f.arriveAt) + SEC);
    sent.length = 0;
    expect(await sendRaidApproachPush(t.db, t.clock, f.missionId)).toBe(false);
    expect(sent).toHaveLength(0);
  });
});
