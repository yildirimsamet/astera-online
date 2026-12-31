import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ORBIT_MS,
  commanderPromotionCost,
  xpForNextCommanderLevel,
  type ArmyShip,
  type BaseDoc,
} from '@astera/rules/base2d';
import { battleResult, formationPlaces, isHeroAbilityCommand, runBattle, sampleKm5Base, sampleKm5Garrisons, type BattleCommand } from '@astera/rules/siege2d';
import { baseViewSchema, replaySchema, scoutViewSchema } from '../../web/src/api/v2Schemas.js';
import { missions, planets, v2Bases, v2Raids } from '../src/db/schema.js';
import { loadTrafficEscorts, visibleParkedShips } from '../src/services/commanderSight.js';
import { SILENCE_MS } from '../src/services/v2/battleClock.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

function kmBaseDoc(km: number, base: BaseDoc): BaseDoc {
  const items = sampleKm5Base().map((i) => (i.type === 'COMMAND_CENTER' ? { ...i, level: km } : i));
  const held = sampleKm5Garrisons();
  return {
    ...base,
    econ: {
      ...base.econ,
      buildings: [
        ...items.filter((i) => i.kind !== 'OBSTACLE').map((i) => ({ id: i.id, type: i.type, level: i.level })),
        { id: 'lp', type: 'LAUNCH_PAD' as const, level: 2 },
        { id: 'runway', type: 'COMMAND_PAD' as const, level: 1 },
      ],
    },
    placed: { ...Object.fromEntries(items.map((i) => [i.id, { x: i.x, y: i.y }])), lp: { x: 3, y: 11 }, runway: { x: 3, y: 17 } },
    obstacles: [],
    army: held.find((g) => g.buildingId === 'fh1')!.ships,
    clanHangar: held.find((g) => g.buildingId === 'ch')!.ships,
  };
}

const RAID_ARMY: ArmyShip[] = [
  ...Array.from({ length: 4 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })),
  ...Array.from({ length: 8 }, () => ({ ship: 'SNIPER' as const, level: 2, hpLost: 0 })),
  ...Array.from({ length: 3 }, () => ({ ship: 'BOMBER' as const, level: 2, hpLost: 0 })),
];

describe('v2 Commander Ship server integration (Faz 1.3)', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  type Commander = Awaited<ReturnType<Awaited<ReturnType<typeof v2App>>['commander']>>;
  let atk: Commander;
  let def: Commander;

  beforeEach(async () => {
    t = await v2App();
    atk = await t.commander('CmdrRaider');
    def = await t.commander('CmdrKeeper');
    await atk.call('GET', '/api/v2/base');
    await def.call('GET', '/api/v2/base');
  });
  afterEach(async () => { await t.close(); });

  it('selects a hull once the runway stands and promotes instantly with XP + Alloy + Deuterium', async () => {
    // No runway yet
    const locked = await atk.call('POST', '/api/v2/commander/select', { hull: 'AKINCI' });
    expect(locked.statusCode).toBe(409);
    expect(locked.json()).toMatchObject({ error: 'NO_COMMAND_PAD' });

    // KM 4 with the runway: any hull
    await t.setHome(atk, {
      doc: (doc) => kmBaseDoc(4, doc),
      resources: { ALLOY: 50_000, CRYSTAL: 20_000, DEUTERIUM: 5_000 },
    });
    const sel4 = await atk.call('POST', '/api/v2/commander/select', { hull: 'AKINCI' });
    expect(sel4.statusCode, sel4.body).toBe(200);
    const v4 = baseViewSchema.parse(sel4.json());
    expect(v4.doc.commander).toEqual({ hull: 'AKINCI', level: 1, xp: 0 });

    // Upgrade to KM 6 with enough XP for level 2 -> promote, the overflow XP kept
    const needXp = xpForNextCommanderLevel(1);
    const cost2 = commanderPromotionCost(2);
    await t.setHome(atk, {
      doc: (doc) => ({ ...kmBaseDoc(6, doc), commander: { hull: 'AKINCI', level: 1, xp: needXp + 45 } }),
      resources: { ALLOY: cost2.ALLOY + 500, CRYSTAL: cost2.CRYSTAL + 500, DEUTERIUM: cost2.DEUTERIUM + 100 },
    });
    const promoted = await atk.call('POST', '/api/v2/commander/promote');
    expect(promoted.statusCode, promoted.body).toBe(200);
    const vp = baseViewSchema.parse(promoted.json());
    expect(vp.doc.commander).toEqual({ hull: 'AKINCI', level: 2, xp: 45 });
    expect(vp.doc.econ.resources.ALLOY).toBe(500);
    expect(vp.doc.econ.resources.CRYSTAL).toBe(500);
    expect(vp.doc.econ.resources.DEUTERIUM).toBe(100);

    // B6: chosen once and for good
    const again = await atk.call('POST', '/api/v2/commander/select', { hull: 'KILAVUZ' });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: 'COMMANDER_CHOSEN' });
  });

  it('launches with Commander (0 extra fuel), derives commanderAway dynamically, shows on galaxy map, blocks mid-scout hull swap, validates HERO_ABILITY, and grants XP', async () => {
    await t.setHome(def, {
      doc: (doc) => ({ ...kmBaseDoc(5, doc), commander: { hull: 'HISAR', level: 3, xp: 0 } }),
      resources: { ALLOY: 150_000, CRYSTAL: 150_000 },
    });
    await t.setHome(atk, {
      doc: (doc) => ({
        ...kmBaseDoc(5, doc),
        research: { SHIELD: 2, SNIPER: 2, BOMBER: 2 },
        commander: { hull: 'AKINCI', level: 3, xp: 0 },
      }),
      army: RAID_ARMY,
      resources: { DEUTERIUM: 500 },
    });
    const atkRow = await t.row(atk);
    const defRow = await t.row(def);
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, atkRow.planetId));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, defRow.planetId));

    // Parked Commander visible on galaxy map before launch (both public sight AND owner /api/commander-ship)
    const parkedBefore = await visibleParkedShips(t.db, [atkRow.planetId, defRow.planetId], t.clock.now());
    expect(parkedBefore.get(atkRow.planetId)).toMatchObject({ level: 3, docked: false });
    expect(parkedBefore.get(defRow.planetId)).toMatchObject({ level: 3, docked: false });
    const ownBefore = (await atk.call('GET', '/api/commander-ship')).json<{ ship: { class: string; level: number; status: string } | null }>();
    expect(ownBefore.ship).toMatchObject({ class: 'akinci', level: 3, status: 'ready' });

    const launched = await atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: defRow.planetId,
      fleet: { SHIELD: 4, SNIPER: 8, BOMBER: 3 },
      includeCommander: true,
    });
    expect(launched.statusCode, launched.body).toBe(200);
    const launchData = launched.json<{ missionId: string; arriveAt: string }>();

    // Own /api/commander-ship marks away ('admiral'), and own /api/session/pending carries `admiral` for Galaxy + countdown strip
    const ownAway = (await atk.call('GET', '/api/commander-ship')).json<{ ship: { status: string } | null }>();
    expect(ownAway.ship?.status).toBe('admiral');
    const ownPending = (await atk.call('GET', '/api/session/pending')).json<{ pending: { id?: string; admiral?: { ship: string; level: number } }[] }>();
    expect(ownPending.pending.find((p) => p.id === launchData.missionId)?.admiral).toEqual({ ship: 'akinci', level: 3 });

    // Dynamic commanderAway is true while in flight & blocks hull swap
    const awayView = baseViewSchema.parse((await atk.call('GET', '/api/v2/base')).json());
    expect(awayView.doc.commanderAway).toBe(true);
    const swapWhileAway = await atk.call('POST', '/api/v2/commander/select', { hull: 'HISAR' });
    expect(swapWhileAway.statusCode).toBe(409);
    expect(swapWhileAway.json()).toMatchObject({ error: 'COMMANDER_CHOSEN' });
    const promoteWhileAway = await atk.call('POST', '/api/v2/commander/promote');
    expect(promoteWhileAway.json()).toMatchObject({ error: 'COMMANDER_AWAY' });

    // Galaxy traffic carries the escorting Commander, and parked map hides it
    const [atkPlanet] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, atkRow.planetId));
    const escorts = await loadTrafficEscorts(t.db, atkPlanet!.seasonId);
    expect(escorts.get(launchData.missionId)).toMatchObject({ level: 3 });
    const parkedDuring = await visibleParkedShips(t.db, [atkRow.planetId], t.clock.now());
    expect(parkedDuring.has(atkRow.planetId)).toBe(false);

    // Arrive in orbit and scout
    t.clock.set(new Date(launchData.arriveAt));
    await t.tick();
    const raids = (await atk.call('GET', '/api/v2/raids')).json<{ id: string }[]>();
    const raidId = raids[0]!.id;

    const scout = await atk.call('POST', `/api/v2/raids/${raidId}/scout`);
    expect(scout.statusCode, scout.body).toBe(200);

    // Defender cannot hot-swap Commander hull while under scout/attack lock
    const defSwap = await def.call('POST', '/api/v2/commander/select', { hull: 'AKINCI' });
    expect(defSwap.statusCode).toBe(409);

    // Commit and send a valid HeroAbilityCommand at tick 210 (7s)
    const [raidRow] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    expect(raidRow?.commander).toEqual({ hull: 'AKINCI', level: 3 });
    expect(raidRow?.snapshot?.attackerCommander).toEqual({ hull: 'AKINCI', level: 3 });
    expect(raidRow?.snapshot?.defenderCommander).toEqual({ hull: 'HISAR', level: 3 });

    const plan = { side: 'S' as const, places: formationPlaces(raidRow!.fleet, 'STANDARD', 'ATTACK') };
    const committed = await atk.call('POST', `/api/v2/raids/${raidId}/commit`, { plan });
    expect(committed.statusCode, committed.body).toBe(200);

    // Reject too-early hero cast (tick 60 < 180)
    t.later(10_000);
    const badHero = await atk.call('POST', `/api/v2/raids/${raidId}/checkpoint`, { commands: [{ tick: 60, hero: true }] });
    expect(badHero.statusCode).toBe(409);

    // Accept valid hero cast at tick 210 and finish battle
    const okHero = await atk.call('POST', `/api/v2/raids/${raidId}/checkpoint`, { commands: [{ tick: 210, hero: true }] });
    expect(okHero.statusCode, okHero.body).toBe(200);

    t.later(10_000);
    const finished = await atk.call('POST', `/api/v2/raids/${raidId}/finish`, { commands: [] });
    expect(finished.statusCode, finished.body).toBe(200);
    const res = finished.json<{ result: { percent: number; commanderSurvived?: boolean; commanderXp?: number } }>();
    expect(typeof res.result.commanderSurvived).toBe('boolean');
    expect(typeof res.result.commanderXp).toBe('number');
    if (res.result.percent >= 20) {
      expect(res.result.commanderXp!).toBeGreaterThan(0);
      const afterXp = baseViewSchema.parse((await atk.call('GET', '/api/v2/base')).json());
      expect(afterXp.doc.commander?.xp).toBe(res.result.commanderXp);
    }

    // Replay returns commanders cleanly
    const replay = (await atk.call('GET', `/api/v2/raids/${raidId}/replay`)).json<{
      attackerCommander?: { hull: string; level: number };
      defenderCommander?: { hull: string; level: number };
    }>();
    expect(replay.attackerCommander).toEqual({ hull: 'AKINCI', level: 3 });
    expect(replay.defenderCommander).toEqual({ hull: 'HISAR', level: 3 });
  });

  it('creates a lone Commander return flight on total fleet wipe (K1) and releases commanderAway on landing', async () => {
    await t.setHome(def, {
      doc: (doc) => ({ ...kmBaseDoc(5, doc), commander: { hull: 'HISAR', level: 5, xp: 0 } }),
      resources: { ALLOY: 100_000, CRYSTAL: 100_000 },
    });
    // Send a single level-1 Swarm with Commander so attacker gets wiped in Meydan with 0 loot and 0 survivors
    await t.setHome(atk, {
      doc: (doc) => ({ ...kmBaseDoc(4, doc), commander: { hull: 'AKINCI', level: 1, xp: 0 } }),
      army: [{ ship: 'SWARM', level: 1, hpLost: 0 }],
      resources: { DEUTERIUM: 500 },
    });
    const atkRow = await t.row(atk);
    const defRow = await t.row(def);
    await t.db.update(planets).set({ x: 0, y: 0, z: 0 }).where(eq(planets.id, atkRow.planetId));
    await t.db.update(planets).set({ x: 900, y: 0, z: 0 }).where(eq(planets.id, defRow.planetId));

    const launched = await atk.call('POST', '/api/fleet/launch', {
      targetPlanetId: defRow.planetId,
      fleet: { SWARM: 1 },
      includeCommander: true,
    });
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();

    const raidId = (await atk.call('GET', '/api/v2/raids')).json<{ id: string }[]>()[0]!.id;
    await atk.call('POST', `/api/v2/raids/${raidId}/scout`);
    const [raidRow] = await t.db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
    await atk.call('POST', `/api/v2/raids/${raidId}/commit`, {
      plan: { side: 'S', places: formationPlaces(raidRow!.fleet, 'STANDARD', 'ATTACK') },
    });
    t.later(10_000);
    const fin = await atk.call('POST', `/api/v2/raids/${raidId}/finish`, { commands: [] });
    expect(fin.statusCode, fin.body).toBe(200);
    expect(fin.json<{ result: { survivors: unknown[]; percent: number; commanderXp?: number } }>().result).toMatchObject({
      survivors: [],
      percent: 0,
      commanderXp: 0,
    });

    // Even with 0 survivors, 0 loot, 0 capsules, a return mission exists carrying the Commander!
    const [ret] = await t.db.select().from(missions).where(and(eq(missions.kind, 'return'), eq(missions.status, 'in_flight')));
    expect(ret).toBeDefined();
    const fell = !fin.json<{ result: { commanderSurvived: boolean } }>().result.commanderSurvived;
    expect(ret?.commander).toEqual({ hull: 'AKINCI', level: 1, ...(fell ? { hurt: true } : {}) });
    expect(baseViewSchema.parse((await atk.call('GET', '/api/v2/base')).json()).doc.commanderAway).toBe(true);
    // Player's own pending countdown strip + Galaxy flight list AND public traffic escorts both carry the lone returning Commander!
    const retPending = (await atk.call('GET', '/api/session/pending')).json<{ pending: { id?: string; leg?: string; admiral?: { ship: string; level: number } }[] }>();
    expect(retPending.pending.find((p) => p.id === ret!.id)).toMatchObject({ leg: 'return', admiral: { ship: 'akinci', level: 1 } });
    const [atkPlanet] = await t.db.select({ seasonId: planets.seasonId }).from(planets).where(eq(planets.id, atkRow.planetId));
    const retEscorts = await loadTrafficEscorts(t.db, atkPlanet!.seasonId);
    expect(retEscorts.get(ret!.id)).toMatchObject({ ship: 'akinci', level: 1 });

    // Once the lone Commander return flight lands, commanderAway becomes falsy and Commander can be swapped again!
    t.clock.set(ret!.arriveAt);
    await t.tick();
    const backHome = baseViewSchema.parse((await atk.call('GET', '/api/v2/base')).json());
    expect(backHome.doc.commanderAway).toBeUndefined();
  });

  const withShip = (hull: 'AKINCI' | 'HISAR' | 'KILAVUZ', km = 6, level = 3) => (doc: BaseDoc): BaseDoc =>
    ({ ...kmBaseDoc(km, doc), research: { SHIELD: 2, SNIPER: 2, BOMBER: 2, SWARM: 2 }, commander: { hull, level, xp: 0 } });
  const noRunway = (doc: BaseDoc): BaseDoc => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => b.type !== 'COMMAND_PAD') } });
  const RAID = { SHIELD: 4, SNIPER: 8, BOMBER: 3 };
  const launchRaid = async (extra: object = {}, fleet: object = RAID) =>
    atk.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(def)).planetId, fleet, ...extra });
  const flight = async () => (await t.db.select().from(missions).where(eq(missions.status, 'in_flight')))[0];
  const raidNow = async () => (await t.db.select().from(v2Raids))[0]!;
  /** Launched, and in orbit over the target. */
  const inOrbit = async () => {
    const launched = await launchRaid();
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    return (await raidNow()).id;
  };
  const committed = async () => {
    const id = await inOrbit();
    expect((await atk.call('POST', `/api/v2/raids/${id}/scout`)).statusCode).toBe(200);
    expect((await atk.call('POST', `/api/v2/raids/${id}/commit`, { plan: await t.plan(id) })).statusCode).toBe(200);
    return id;
  };
  /** The battle as anyone watches it again, from what the replay hands out. */
  const watched = async (id: string) => {
    const r = replaySchema.parse((await atk.call('GET', `/api/v2/raids/${id}/replay`)).json());
    if (!r.layout || r.seed === undefined || !r.fleet || !r.commands) throw new Error('no replay');
    return battleResult(runBattle({ layout: r.layout, seed: r.seed, fleet: r.fleet, held: r.garrisons ?? [], formation: r.formation, silenced: r.silenced,
      ...(r.boosts ? { boosts: r.boosts } : {}), ...(r.attackerCommander ? { attackerCommander: r.attackerCommander } : {}), ...(r.defenderCommander ? { defenderCommander: r.defenderCommander } : {}) }, r.commands, null));
  };

  it('B1: without a runway no ship is chosen, flies, defends or is seen', async () => {
    await t.setHome(atk, { doc: (d) => noRunway({ ...withShip('AKINCI')(d) }), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    await t.setHome(def, { doc: (d) => noRunway(withShip('HISAR')(d)) });
    expect((await atk.call('POST', '/api/v2/commander/select', { hull: 'AKINCI' })).json()).toMatchObject({ error: 'NO_COMMAND_PAD' });
    const ids = [(await t.row(atk)).planetId, (await t.row(def)).planetId];
    expect((await visibleParkedShips(t.db, ids, t.clock.now())).size).toBe(0);
    expect((await atk.call('GET', '/api/commander-ship')).json()).toMatchObject({ ship: null });
    expect((await launchRaid({ includeCommander: true })).json()).toMatchObject({ error: 'COMMANDER_LOCKED' });
    const id = await inOrbit();
    expect((await raidNow()).commander).toBeNull();
    const scout = await atk.call('POST', `/api/v2/raids/${id}/scout`);
    expect(scoutViewSchema.parse(scout.json()).base?.defence).not.toHaveProperty('commander');
  });

  it('B9: the scout shows the ship on the runway, its hull and level, and none while it is out', async () => {
    await t.setHome(def, { doc: withShip('HISAR', 6, 4), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    await t.setHome(atk, { doc: withShip('AKINCI'), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const id = await inOrbit();
    expect(scoutViewSchema.parse((await atk.call('POST', `/api/v2/raids/${id}/scout`)).json()).base?.defence?.commander).toEqual({ hull: 'HISAR', level: 4 });
  });
  it('B9: a ship out on a raid is not in the scout of its base', async () => {
    await t.setHome(def, { doc: withShip('HISAR', 6, 4), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    await t.setHome(atk, { doc: withShip('AKINCI'), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const away = await def.call('POST', '/api/fleet/launch', { targetPlanetId: (await t.row(atk)).planetId, fleet: { SHIELD: 1 } });
    expect(away.statusCode, away.body).toBe(200);
    await t.db.update(missions).set({ arriveAt: new Date(t.clock.now().getTime() + 86_400_000) }).where(eq(missions.id, away.json<{ missionId: string }>().missionId));
    await t.setHome(def, { doc: (d) => d });
    await t.db.update(v2Bases).set({ shieldUntil: null });
    const launched = await launchRaid();
    expect(launched.statusCode, launched.body).toBe(200);
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const [raid] = await t.db.select().from(v2Raids).where(eq(v2Raids.attackerAccountId, atk.id));
    const scout = await atk.call('POST', `/api/v2/raids/${raid!.id}/scout`);
    expect(scout.statusCode, scout.body).toBe(200);
    expect(scoutViewSchema.parse(scout.json()).base?.defence).not.toHaveProperty('commander');
  });

  it('B6: two choices at once leave one ship; a choice and a launch at once never send a ship that was not chosen', async () => {
    const chooser = (d: BaseDoc): BaseDoc => { const { commander: _none, ...doc } = withShip('AKINCI')(d); return doc; };
    await t.setHome(def, { doc: withShip('HISAR') });
    await t.setHome(atk, { doc: chooser, army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const pair = await Promise.all((['AKINCI', 'KILAVUZ'] as const).map((hull) => atk.call('POST', '/api/v2/commander/select', { hull })));
    expect(pair.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect((await t.row(atk)).doc.commander?.hull).toBe(pair[0]!.statusCode === 200 ? 'AKINCI' : 'KILAVUZ');

    await t.setHome(atk, { doc: chooser, army: RAID_ARMY });
    const [chosen, sent] = await Promise.all([atk.call('POST', '/api/v2/commander/select', { hull: 'HISAR' }), launchRaid()]);
    expect([chosen.statusCode, sent.statusCode], sent.body).toEqual([200, 200]);
    const carried = (await flight())!.commander;
    if (carried) expect(carried).toEqual({ hull: 'HISAR', level: 1 });
    expect((await t.view(atk)).doc.commanderAway ?? false).toBe(carried !== null);
  });

  it('moving the runway while the ship is out changes nothing about the ship; a recalled fleet brings it home whole', async () => {
    await t.setHome(def, { doc: withShip('HISAR') });
    await t.setHome(atk, { doc: withShip('AKINCI'), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const id = await inOrbit();
    const moved = await atk.call('POST', '/api/v2/base/move', { id: 'runway', x: 33, y: 31 });
    expect(moved.statusCode, moved.body).toBe(200);
    expect((await atk.call('POST', `/api/v2/raids/${id}/abort`)).statusCode).toBe(200);
    const home = (await flight())!;
    expect([home.kind, home.commander]).toEqual(['return', { hull: 'AKINCI', level: 3 }]);
    t.clock.set(home.arriveAt);
    await t.tick();
    expect((await t.view(atk)).doc).toMatchObject({ commander: { hull: 'AKINCI', level: 3 } });
    expect((await t.view(atk)).doc.commanderAway).toBeUndefined();
  });

  it.each([['HISAR', 'HISAR'], ['HISAR', 'AKINCI'], ['AKINCI', 'KILAVUZ'], ['KILAVUZ', 'HISAR']] as const)('B4: the line lost, the ship fights on by itself from there; the stored battle is what a replay plays (%s at %s)', async (mine, theirs) => {
    await t.setHome(def, { doc: withShip(theirs, 6, 5), army: Array.from({ length: 10 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })) });
    await t.setHome(atk, { doc: withShip(mine, 6, 5), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const id = await committed();
    t.later(8_000);
    expect((await atk.call('POST', `/api/v2/raids/${id}/checkpoint`, { commands: [] })).statusCode).toBe(200);
    t.later(SILENCE_MS);
    await t.tick();
    const raid = await raidNow();
    expect(raid.status).toBe('RESOLVED');
    const casts = raid.commands.filter(isHeroAbilityCommand);
    expect(casts.length).toBeGreaterThan(0);
    for (const c of casts) expect(c.tick).toBeGreaterThanOrEqual(239);
    const again = await watched(id);
    expect([again.stars, again.percent, again.ticks, again.attackerCommanderSurvived]).toEqual([raid.result?.stars, raid.result?.percent, raid.result?.ticks, raid.result?.commanderSurvived]);
  });

  it('B4: a fleet that attacks alone is joined with what its ship has done so far, and ends as both saw it', async () => {
    await t.setHome(def, { doc: withShip('HISAR', 6, 5), army: Array.from({ length: 10 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })) });
    await t.setHome(atk, { doc: withShip('HISAR', 6, 5), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const id = await inOrbit();
    t.later(ORBIT_MS);
    await t.tick();
    expect(await raidNow()).toMatchObject({ status: 'ACTIVE', auto: true });
    t.later(30_000);
    const joined = await atk.call('POST', `/api/v2/raids/${id}/resume`);
    expect(joined.statusCode, joined.body).toBe(200);
    const sofar = joined.json<{ commands: BattleCommand[] }>().commands.filter(isHeroAbilityCommand);
    expect(sofar.length).toBeGreaterThan(0);
    expect(sofar.every((c) => c.tick < 900)).toBe(true);
    t.later(20_000);
    expect((await atk.call('POST', `/api/v2/raids/${id}/finish`, { commands: [] })).statusCode).toBe(200);
    const raid = await raidNow();
    expect(raid.commands.filter(isHeroAbilityCommand)).toEqual(sofar);
    const again = await watched(id);
    expect([again.stars, again.percent, again.ticks]).toEqual([raid.result?.stars, raid.result?.percent, raid.result?.ticks]);
  });

  /** Owner 2026-12-31: only what stands on the field fights. */
  it('ships and a Commander Ship kept back from the battle fly home whole: no loss, no damage, no XP', async () => {
    await t.setHome(def, { doc: withShip('HISAR', 6, 7), army: Array.from({ length: 20 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })) });
    await t.setHome(atk, { doc: withShip('AKINCI', 6, 1), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const id = await inOrbit();
    await atk.call('POST', `/api/v2/raids/${id}/scout`);
    const { side, places } = await t.plan(id);
    const send = (plan: object) => atk.call('POST', `/api/v2/raids/${id}/commit`, { plan: { side, ...plan } });
    expect((await send({ places: places.map(() => null), commanderPlace: null })).json(), 'nobody on the field').toMatchObject({ error: 'BAD_COMMANDS', params: { code: 'BAD_PLAN' } });
    const kept = await send({ places: places.map((p, k) => (k === 0 ? p : null)), commanderPlace: null });
    expect(kept.statusCode, kept.body).toBe(200);
    t.later(10_000);
    const done = await atk.call('POST', `/api/v2/raids/${id}/finish`, { commands: [] });
    expect(done.statusCode, done.body).toBe(200);
    const raid = await raidNow();
    expect(raid.fleet).toHaveLength(15);
    expect(raid.result?.survivors).toEqual(raid.fleet.slice(1));
    expect(raid.result).not.toHaveProperty('commanderSurvived');
    expect(raid.result).not.toHaveProperty('commanderXp');
    const home = (await flight())!;
    expect(home).toMatchObject({ kind: 'return', commander: { hull: 'AKINCI', level: 1 } });
    expect(home.commander).not.toHaveProperty('hurt');
    expect((await t.row(atk)).doc.commander?.xp).toBe(0);
    const again = await watched(id);
    expect([again.stars, again.percent, again.ticks]).toEqual([raid.result?.stars, raid.result?.percent, raid.result?.ticks]);
  });

  it('B8: a ship that fell flies home damaged, for its commander and for the galaxy, and lands whole', async () => {
    await t.setHome(def, { doc: withShip('HISAR', 6, 7), army: Array.from({ length: 20 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })) });
    await t.setHome(atk, { doc: withShip('AKINCI', 6, 1), army: [{ ship: 'SWARM', level: 1, hpLost: 0 }], resources: { DEUTERIUM: 5000 } });
    const launched = await launchRaid({}, { SWARM: 1 });
    t.clock.set(new Date(launched.json<{ arriveAt: string }>().arriveAt));
    await t.tick();
    const id = (await raidNow()).id;
    await atk.call('POST', `/api/v2/raids/${id}/scout`);
    await atk.call('POST', `/api/v2/raids/${id}/commit`, { plan: await t.plan(id) });
    t.later(10_000);
    const done = await atk.call('POST', `/api/v2/raids/${id}/finish`, { commands: [] });
    expect(done.json<{ result: object }>().result).toMatchObject({ commanderSurvived: false, survivors: [] });
    const home = (await flight())!;
    expect(home).toMatchObject({ kind: 'return', commander: { hull: 'AKINCI', level: 1, hurt: true } });
    expect((await t.view(atk)).doc).toMatchObject({ commanderAway: true, commanderHurt: true });
    expect((await loadTrafficEscorts(t.db, home.seasonId)).get(home.id)).toEqual({ ship: 'akinci', level: 1, hurt: true });
    const pending = (await atk.call('GET', '/api/session/pending')).json<{ pending: { id: string; admiral?: object }[] }>().pending;
    expect(pending.find((p) => p.id === home.id)?.admiral).toEqual({ ship: 'akinci', level: 1, hurt: true });
    t.clock.set(home.arriveAt);
    await t.tick();
    const doc = (await t.view(atk)).doc;
    expect([doc.commanderAway, doc.commanderHurt, doc.commander?.hull]).toEqual([undefined, undefined, 'AKINCI']);
    expect((await visibleParkedShips(t.db, [(await t.row(atk)).planetId], t.clock.now())).size).toBe(1);
    const again = await launchRaid({}, { SWARM: 1 });
    expect(again.statusCode === 200 || again.json<{ error: string }>().error !== 'COMMANDER_LOCKED').toBe(true);
  });

  it('B10: a place off the ground, on another ship or for a ship that is not there is refused; orders and focus take the ship as -1', async () => {
    await t.setHome(def, { doc: withShip('HISAR', 6, 5), army: Array.from({ length: 10 }, () => ({ ship: 'SHIELD' as const, level: 2, hpLost: 0 })) });
    await t.setHome(atk, { doc: withShip('AKINCI'), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const id = await inOrbit();
    expect((await atk.call('POST', `/api/v2/raids/${id}/scout`)).statusCode).toBe(200);
    const plan = await t.plan(id), commit = (commanderPlace: unknown) => atk.call('POST', `/api/v2/raids/${id}/commit`, { plan: { ...plan, commanderPlace } });
    for (const place of [{ x: 1e9, y: 0 }, { x: 0, y: -500 }, plan.places[0]]) expect((await commit(place)).json()).toMatchObject({ error: 'BAD_COMMANDS' });
    for (const place of [{ x: '3', y: 0 }, { x: null, y: 0 }, 'here', { x: 1 }]) expect((await commit(place)).statusCode).toBe(400);
    expect((await raidNow()).status).toBe('SCOUTING');
    expect((await atk.call('POST', `/api/v2/raids/${id}/commit`, { plan })).statusCode).toBe(200);
    t.later(3_000);
    const send = (command: object) => atk.call('POST', `/api/v2/raids/${id}/checkpoint`, { commands: [command] });
    expect((await send({ tick: 30, ships: [-1], foes: [-1] })).statusCode).toBe(200);
    expect((await send({ tick: 31, ships: [-2], foes: [0] })).statusCode).toBe(400);
    expect((await send({ tick: 31, ships: [-1, -1], building: 'cc' })).json()).toMatchObject({ error: 'BAD_COMMANDS' });
  });

  it('B10: no order reaches a Commander Ship that is not in the fleet', async () => {
    await t.setHome(def, { doc: withShip('HISAR') });
    await t.setHome(atk, { doc: (d) => noRunway(withShip('AKINCI')(d)), army: RAID_ARMY, resources: { DEUTERIUM: 5000 } });
    const id = await inOrbit();
    expect((await atk.call('POST', `/api/v2/raids/${id}/scout`)).statusCode).toBe(200);
    const plan = await t.plan(id);
    expect((await atk.call('POST', `/api/v2/raids/${id}/commit`, { plan: { ...plan, commanderPlace: { x: 0, y: 0 } } })).json()).toMatchObject({ error: 'BAD_COMMANDS' });
    expect((await atk.call('POST', `/api/v2/raids/${id}/commit`, { plan })).statusCode).toBe(200);
    t.later(8_000);
    for (const command of [{ tick: 30, ships: [-1], foes: [0] }, { tick: 200, hero: true }])
      expect((await atk.call('POST', `/api/v2/raids/${id}/checkpoint`, { commands: [command] })).json()).toMatchObject({ error: 'BAD_COMMANDS' });
  });
});
