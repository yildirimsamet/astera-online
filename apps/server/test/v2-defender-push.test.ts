import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formationPlaces } from '@astera/rules/siege2d';
import { opensRevenge, type ArmyShip, type BaseDoc } from '@astera/rules/base2d';
import { deferredPushes, missions, paidAlerts, planets, v2Bases, v2Raids } from '../src/db/schema.js';
import { registerPushDevice, setPushTransport, type PushMessage } from '../src/services/notificationCenter.js';
import { raidedMessage, raidedNightMessage } from '../src/services/v2/defenderPush.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

const MIN = 60_000;
const launched = z.object({ missionId: z.string(), arriveAt: z.string() }).passthrough();
const raids = z.array(z.object({ id: z.string() }).passthrough());
const ARMY: ArmyShip[] = Array.from({ length: 12 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 }));
const LOCALES = ['tr', 'en', 'de', 'es', 'fr', 'ja'] as const;

const withRadar = (level: number) => (doc: BaseDoc): BaseDoc => ({ ...doc,
  econ: { ...doc.econ, buildings: [...doc.econ.buildings.filter((b) => b.type !== 'RADAR_STATION')
    .map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 7 } : b), { id: 'rs', type: 'RADAR_STATION', level }] },
  placed: { ...doc.placed, rs: { x: 30, y: 4 } } });

/**
 * THE DEFENDER'S PUSHES (owner 2026-12-24). With a Radar Station: once when it picks the fleet up. With or without one: once
 * when the battle is over. Never for a fleet that only stands in orbit. Quiet from 23:00 to 08:00 on the phone's own clock:
 * the radar's word is dropped and the night's battles become one message at 08:00.
 */
describe('the words', () => {
  it('names the raider and what was lost, and says so when nothing was', () => {
    expect(raidedMessage('tr', { raider: 'Vega', alloy: 1200, crystal: 800, deuterium: 0 }, 'm', 'p')).toMatchObject({
      kind: 'raided', title: 'Vega üssüne saldırdı', body: 'Kaybın: 1.200 alaşım, 800 kristal.',
    });
    expect(raidedMessage('tr', { raider: 'Vega', alloy: 0, crystal: 0, deuterium: 0 }, 'm', 'p').body).toBe('Kaynak kaybın yok.');
  });

  it('counts the night and adds its losses up', () => {
    expect(raidedNightMessage('tr', { count: 3, alloy: 5000, crystal: 0, deuterium: 40 }, 'm', 'p')).toMatchObject({
      title: 'Gece üssüne 3 saldırı oldu', body: 'Toplam kaybın: 5.000 alaşım, 40 döteryum.',
    });
  });

  it('says that a revenge is open, for twelve hours at once and as a standing right in the morning (owner 2026-12-26)', () => {
    const loss = { alloy: 0, crystal: 0, deuterium: 0 };
    expect(raidedMessage('tr', { raider: 'Vega', ...loss, revenge: 'NOW' }, 'm', 'p').body).toBe('Kaynak kaybın yok. 12 saat içinde rövanş alabilirsin.');
    expect(raidedMessage('tr', { raider: 'Vega', ...loss, revenge: 'STANDS' }, 'm', 'p').body).toBe('Kaynak kaybın yok. Rövanş hakkın duruyor.');
    expect(raidedNightMessage('tr', { count: 2, ...loss, revenge: 'STANDS' }, 'm', 'p').body).toBe('Kaynak kaybın yok. Rövanş hakkın duruyor.');
    for (const revenge of ['NOW', 'STANDS'] as const) {
      const words = LOCALES.map((locale) => raidedMessage(locale, { raider: 'Vega', ...loss, revenge }, 'm', 'p').body.replace(raidedMessage(locale, { raider: 'Vega', ...loss }, 'm', 'p').body, '').trim());
      expect(new Set(words).size, words.join(' | ')).toBe(LOCALES.length);
      for (const said of words) expect(said).not.toMatch(/^$|[{}]|undefined/);
    }
  });

  it('is written in every language, with no placeholder left in it', () => {
    for (const locale of LOCALES) {
      for (const m of [raidedMessage(locale, { raider: 'Vega', alloy: 1, crystal: 2, deuterium: 3 }, 'm', 'p'), raidedNightMessage(locale, { count: 2, alloy: 1, crystal: 2, deuterium: 3 }, 'm', 'p')]) {
        expect(`${m.title} ${m.body}`, locale).not.toMatch(/[{}]|undefined|NaN/);
      }
    }
  });
});

describe('the defender\'s pushes', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;
  let sent: { tokens: string[]; message: PushMessage }[];
  const heard = () => sent.filter((s) => s.tokens.includes('def-phone')).map((s) => s.message);

  const setUp = async (start: Date, offsetMinutes = 0) => {
    t = await v2App(start);
    [atk, def] = [await t.commander('Raider'), await t.commander('Keeper')];
    for (const [i, who] of [atk, def].entries()) {
      await who.call('GET', '/api/v2/base');
      await t.db.update(planets).set({ x: i * 900, y: 0, z: 0 }).where(eq(planets.id, (await t.row(who)).planetId));
    }
    await t.setHome(atk, { army: ARMY, resources: { DEUTERIUM: 1000 } });
    await t.setHome(def, { resources: { ALLOY: 400, CRYSTAL: 400 } });
    await registerPushDevice(t.db, def.id, 'def-phone', 'android', 'tr', t.clock, offsetMinutes);
  };

  beforeEach(() => {
    sent = [];
    setPushTransport({ send: (tokens, message) => { sent.push({ tokens, message }); return Promise.resolve({ invalid: [], accepted: tokens.length }); } });
  });
  afterEach(async () => { setPushTransport(null); await t.close(); });

  const fly = async () => {
    const res = await atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet: { SWARM: 4 } });
    expect(res.statusCode, res.body).toBe(200);
    return launched.parse(res.json());
  };
  const at = async (ms: number) => { t.clock.set(new Date(ms)); await t.tick(); };
  /** Every event due up to `until`, one worker pass a quarter of a minute. */
  const run = async (until: number) => { while (t.clock.now().getTime() < until) await at(Math.min(until, t.clock.now().getTime() + 15_000)); };
  const orbitOf = async (f: { arriveAt: string }) => {
    await run(Date.parse(f.arriveAt));
    return raids.parse((await atk.call('GET', '/api/v2/raids')).json())[0]!.id;
  };
  /** Scout, commit and finish: a battle fought to its end. */
  const fight = async (raidId: string) => {
    expect((await atk.call('POST', `/api/v2/raids/${raidId}/scout`)).statusCode).toBe(200);
    const [raid] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    const res = await atk.call('POST', `/api/v2/raids/${raidId}/commit`, { plan: { side: 'S', places: formationPlaces(raid!.fleet, 'STANDARD', 'ATTACK') } });
    expect(res.statusCode, res.body).toBe(200);
    // Nobody watches it to the end: the worker closes the battle, then sends what is due.
    t.later(30 * MIN);
    await t.tick();
    await t.tick();
    const [over] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    expect(over!.status).toBe('RESOLVED');
    return over!;
  };
  /** Ready for the next raid: no shield, the raider's fleet whole and home. */
  const again = async () => {
    await t.db.update(v2Bases).set({ shieldUntil: null, guardUntil: null });
    await t.db.update(missions).set({ status: 'resolved' });
    await t.setHome(atk, { army: ARMY, resources: { DEUTERIUM: 1000 } });
  };

  const NOON = new Date('2026-12-02T12:00:00.000Z');

  it('tells a base with a Radar Station once, when the radar has the fleet, for no charge', async () => {
    await setUp(NOON);
    await t.setHome(def, { doc: withRadar(3) });
    const f = await fly();
    await run(Date.parse(f.arriveAt) - 1000);
    expect(heard()).toHaveLength(1);
    expect(heard()[0]).toMatchObject({ kind: 'incoming_attack', title: 'Saldırı geliyor', data: { kind: 'incoming_attack', refId: f.missionId, planetId: (await t.row(def)).planetId } });
    expect(heard()[0]!.body).toMatch(/Varış: \d+ dk/);
    expect(await t.db.select().from(paidAlerts)).toHaveLength(0);
  });

  it('says nothing to a base without a radar while the fleet flies or stands in orbit', async () => {
    await setUp(NOON);
    const f = await fly();
    await orbitOf(f);
    await run(Date.parse(f.arriveAt) + 9 * MIN);
    expect(heard()).toHaveLength(0);
  });

  it('tells the defender once when the battle is over, radar or not, with the raider\'s name and the real loss', async () => {
    await setUp(NOON);
    const over = await fight(await orbitOf(await fly()));
    const loss = over.result!.defence!.lootLost;
    expect(heard()).toHaveLength(1);
    expect(heard()[0]).toMatchObject({ kind: 'raided', title: 'Raider üssüne saldırdı', data: { kind: 'raided', refId: over.missionId, planetId: (await t.row(def)).planetId } });
    expect(heard()[0]!.body).toBe(raidedMessage('tr', { raider: 'Raider', alloy: loss.ALLOY, crystal: loss.CRYSTAL, deuterium: loss.DEUTERIUM, revenge: 'NOW' }, 'm', 'p').body);
    await t.tick();
    expect(heard()).toHaveLength(1);
  });

  it('says nothing about a fleet that turned home without a fight', async () => {
    await setUp(NOON);
    await t.setHome(atk, { doc: (doc) => ({ ...doc, autoAttack: false }) });
    const f = await fly();
    await orbitOf(f);
    await run(Date.parse(f.arriveAt) + 11 * MIN);
    const [raid] = await t.db.select().from(v2Raids);
    expect(raid!.status).toBe('TURNED');
    expect(heard()).toHaveLength(0);
  });

  it('keeps the night quiet on the phone\'s own clock: no radar word, and one message at 08:00 for every battle', async () => {
    // 20:30 UTC is 23:30 in Istanbul (+180).
    await setUp(new Date('2026-12-02T20:30:00.000Z'), 180);
    await t.setHome(def, { doc: withRadar(3) });
    const first = await fight(await orbitOf(await fly()));
    await again();
    const second = await fight(await orbitOf(await fly()));
    expect(heard()).toHaveLength(0);
    expect(await t.db.select().from(deferredPushes)).toHaveLength(1);

    await at(Date.parse('2026-12-03T04:59:00.000Z'));
    expect(heard()).toHaveLength(0);
    await at(Date.parse('2026-12-03T05:00:00.000Z'));
    expect(heard()).toHaveLength(1);
    const sum = (r: 'ALLOY' | 'CRYSTAL' | 'DEUTERIUM') => first.result!.defence!.lootLost[r] + second.result!.defence!.lootLost[r];
    expect(opensRevenge(first.result), 'one of the two is enough').toBe(true);
    const want = raidedNightMessage('tr', { count: 2, alloy: sum('ALLOY'), crystal: sum('CRYSTAL'), deuterium: sum('DEUTERIUM'), revenge: 'STANDS' }, 'm', 'p');
    expect(heard()[0]).toMatchObject({ kind: 'raided', title: want.title, body: want.body });
    await t.tick();
    expect(heard()).toHaveLength(1);
  });

  it('one battle in the night is told in the morning in its own words', async () => {
    await setUp(new Date('2026-12-02T20:30:00.000Z'), 180);
    await fight(await orbitOf(await fly()));
    await at(Date.parse('2026-12-03T05:00:00.000Z'));
    expect(heard().map((m) => m.title)).toEqual(['Raider üssüne saldırdı']);
    expect(heard()[0]!.body).toMatch(/Rövanş hakkın duruyor\.$/);
  });

  it('the same UTC hour is daytime for a phone further west', async () => {
    await setUp(new Date('2026-12-02T20:30:00.000Z'), -300);
    await fight(await orbitOf(await fly()));
    expect(heard()).toHaveLength(1);
  });

  it('says that a revenge is open only when the raid harmed the base and was no revenge itself (owner 2026-12-26)', async () => {
    await setUp(NOON);
    const over = await fight(await orbitOf(await fly()));
    expect(opensRevenge(over.result)).toBe(true);
    expect(heard().map((m) => m.body)).toEqual([expect.stringMatching(/ 12 saat içinde rövanş alabilirsin\.$/)]);
    await again();
    const raidId = await orbitOf(await fly());
    await t.db.update(missions).set({ avengesRaidId: over.id }).where(eq(missions.status, 'in_flight'));
    await t.setHome(def, { resources: { ALLOY: 400, CRYSTAL: 400 } });
    expect(opensRevenge((await fight(raidId)).result)).toBe(true);
    expect(heard()).toHaveLength(2);
    expect(heard()[1]!.body).not.toMatch(/rövanş/i);
  });
});
