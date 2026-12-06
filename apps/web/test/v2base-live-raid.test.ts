import { describe, expect, it } from 'vitest';
import {
  BASE_SIDES, MEYDAN, battleResult, fieldToWorld, formationPlaces, inDeployZone, runBattle, sampleKm5Base, sampleKm5Garrisons, sampleShips,
  type FleetShip,
} from '@astera/rules/siege2d';
import { battleViewSchema, scoutViewSchema } from '../src/api/v2Schemas.js';
import {
  advanceLive, beginBattle, capsuleTrayOf, chooseFormation, chooseShips, chooseSide, confirmSide, scoutLeft, chooseType, commitPlan, commitRefused, drawnAt, endBattle,
  fleetTray, moveShip, orderAt, scoutSession, selectCapsule, takeOutbox, throwAt, type LiveRaid,
} from '../src/v2base/liveRaid.js';

/**
 * THE LIVE RAID ON THE PHONE (meydan plan 2026-12-06). Scouting the base the attacker picks a side and lines its
 * fleet up on that side's field (a formation, then any ship dragged); "attack" sends the plan, and the server's
 * answer (the seed, the whole base, the defender's formation) starts the battle the server will fight again.
 * In the siege ships or whole types are told to strike a building; capsules go on the field or the base.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 2), ...sampleShips('SNIPER', 1, 2), ...sampleShips('SHIELD', 1, 1)];
const layout = sampleKm5Base();
function scouted(fleet = FLEET): LiveRaid {
  return scoutSession({ raidId: 'r1', layout: layout.filter((i) => i.kind !== 'TRAP'), fleet, capsules: { RAGE: 1 } });
}
function battle(s: LiveRaid, held = sampleKm5Garrisons()): void {
  beginBattle(s, { seed: 11, layout, garrisons: held, formation: 'STANDARD' });
}
/** Run the live battle until `done` says so (or it ends). */
function until(s: LiveRaid, done: (s: LiveRaid) => boolean): void {
  for (let i = 0; i < 6000 && !done(s) && !s.battle?.finished; i++) advanceLive(s, 1000 / 30);
}

describe('v2 live raid: the plan', () => {
  it('starts on the south side in the standard formation, every ship in its strip', () => {
    const s = scouted();
    expect(s.phase).toBe('SCOUT');
    expect(s.side).toBe('S');
    expect(s.formation).toBe('STANDARD');
    expect(s.places).toEqual(formationPlaces(FLEET, 'STANDARD', 'ATTACK'));
  });
  it('two steps (owner 2026-12-06): the side first, then the line-up, where the side holds', () => {
    const s = scouted();
    expect(s.step).toBe('SIDE');
    chooseSide(s, 'N');
    confirmSide(s);
    expect(s.step).toBe('FORM');
    chooseSide(s, 'E');
    expect(s.side).toBe('N');
    chooseFormation(s, 'HOOK');
    expect(s.places).toEqual(formationPlaces(FLEET, 'HOOK', 'ATTACK'));
    commitPlan(s);
    commitRefused(s);
    expect(s.step).toBe('FORM');
  });
  it('each step has its time: 60 s to look and choose the side, then 30 s to line up; at zero the next step comes', () => {
    const s = scouted();
    expect(scoutLeft(s, 0)).toEqual({ seconds: 60, due: false });
    expect(scoutLeft(s, 59_400)).toEqual({ seconds: 1, due: false });
    expect(scoutLeft(s, 60_000)).toEqual({ seconds: 0, due: true });
    confirmSide(s, 12_000);
    expect(scoutLeft(s, 12_000)).toEqual({ seconds: 30, due: false });
    expect(scoutLeft(s, 42_000)).toEqual({ seconds: 0, due: true });
  });
  it('a formation lines the fleet up again; a side keeps the places', () => {
    const s = scouted();
    chooseFormation(s, 'FORTRESS');
    expect(s.places).toEqual(formationPlaces(FLEET, 'FORTRESS', 'ATTACK'));
    chooseSide(s, 'W');
    expect(s.side).toBe('W');
    expect(s.places).toEqual(formationPlaces(FLEET, 'FORTRESS', 'ATTACK'));
  });
  it('a ship dragged goes where it is put inside the strip, never onto another or out of it', () => {
    const s = scouted();
    const spot = { x: 3, y: MEYDAN.depth - 2 };
    expect(moveShip(s, 2, spot.x, spot.y)).toBe(true);
    expect(s.places[2]).toEqual(spot);
    const other = s.places[3]!;
    expect(moveShip(s, 2, other.x + 0.1, other.y)).toBe(false);
    expect(moveShip(s, 2, 20, 5)).toBe(false);
    expect(s.places[2]).toEqual(spot);
    for (const p of s.places) expect(inDeployZone('ATTACK', p.x, p.y)).toBe(true);
  });
  it('attack sends the plan once; a refusal brings the plan back to be changed', () => {
    const s = scouted();
    chooseSide(s, 'E');
    const plan = commitPlan(s);
    expect(plan).toEqual({ tick: 0, side: 'E', places: s.places });
    expect(s.phase).toBe('COMMITTING');
    expect(commitPlan(s)).toBeNull();
    commitRefused(s);
    expect(s.phase).toBe('SCOUT');
    expect(s.commands).toEqual([]);
  });
});

describe('v2 live raid: the battle', () => {
  it('fights once the server answers: the field, then the siege, as the server will fight it', () => {
    const s = scouted();
    commitPlan(s);
    const held = [{ buildingId: 'fh1', ships: sampleShips('SNIPER', 1, 1) }];
    battle(s, held);
    expect(s.phase).toBe('LIVE');
    until(s, (x) => x.battle!.phase === 'SIEGE');
    const order = orderAt(s, 'cc', [0, 1]);
    expect(order).toMatchObject({ ships: [0, 1], building: 'cc' });
    until(s, () => false);
    const end = endBattle(s);
    expect(end.endTick).toBeUndefined();
    const server = runBattle({ layout, seed: 11, fleet: FLEET, held, formation: 'STANDARD' }, s.commands, null);
    expect(battleResult(s.battle!)).toEqual(battleResult(server));
  });
  it('orders go to the ships chosen, or every living ship of the type chosen; not to a fallen building', () => {
    const s = scouted();
    commitPlan(s);
    battle(s, []);
    until(s, (x) => x.battle!.phase === 'SIEGE');
    chooseType(s, 'SNIPER');
    expect(s.chosen).toEqual([2, 3]);
    chooseShips(s, [4]);
    expect(s.chosen).toEqual([4]);
    expect(orderAt(s, 'nope')).toBeNull();
    expect(orderAt(s, 'cc')).toMatchObject({ ships: [4], building: 'cc' });
    expect(fleetTray(s).find((t) => t.ship === 'SNIPER')).toMatchObject({ alive: 2, total: 2 });
  });
  it('a capsule goes on the chosen field or the base, never elsewhere, as many as were brought', () => {
    const s = scouted();
    commitPlan(s);
    battle(s);
    selectCapsule(s, 'RAGE');
    const north = fieldToWorld('N', 20, 15);
    expect(throwAt(s, north.x, north.y)).toMatchObject({ ok: false, code: 'BAD_POSITION' });
    const mine = fieldToWorld('S', 20, MEYDAN.depth - 4);
    expect(throwAt(s, mine.x, mine.y)).toMatchObject({ ok: true });
    expect(capsuleTrayOf(s)).toEqual([{ capsule: 'RAGE', left: 0 }]);
    expect(throwAt(s, 20, 20)).toMatchObject({ ok: false, code: 'NO_CAPSULE_LEFT' });
  });
  it('what the server has not heard goes in the next checkpoint, once', () => {
    const s = scouted();
    commitPlan(s);
    battle(s, []);
    until(s, (x) => x.battle!.phase === 'SIEGE');
    orderAt(s, 'cc', [0]);
    expect(takeOutbox(s)).toHaveLength(1);
    expect(takeOutbox(s)).toEqual([]);
  });
  it('ends where the attacker gave up, with what the server has not heard yet', () => {
    const s = scouted();
    commitPlan(s);
    battle(s);
    for (let i = 0; i < 20; i++) advanceLive(s, 1000 / 30);
    const end = endBattle(s);
    expect(end.endTick).toBe(20);
    expect(s.battle!.finished).toBe(true);
    expect(s.phase).toBe('OVER');
  });
  it('every side gives the same kind of battle', () => {
    for (const side of BASE_SIDES) {
      const s = scouted();
      chooseSide(s, side);
      commitPlan(s);
      battle(s, []);
      until(s, (x) => x.battle!.phase === 'SIEGE');
      expect(s.battle!.side).toBe(side);
    }
  });
});

describe('v2 live raid wire', () => {
  const raid = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'SCOUTING', planetId: 'p1', opponent: 'Vega', arrivesAt: '2026-12-02T12:01:00.000Z',
    orbitExpiresAt: '2026-12-02T12:06:00.000Z', busy: false, aborted: null, result: null, fleet: FLEET };
  it('reads the scouted base and the battle the commit opens, with every kind of layout item', () => {
    const scout = scoutViewSchema.parse({ ...raid, base: { layout: layout.filter((i) => i.kind !== 'TRAP'), loot: { ALLOY: 1, CRYSTAL: 2, DEUTERIUM: 0 } } });
    expect(scout.base?.layout.length).toBe(layout.filter((i) => i.kind !== 'TRAP').length);
    const fight = battleViewSchema.parse({ ...raid, status: 'ACTIVE', seed: 11, base: { layout, garrisons: sampleKm5Garrisons(), formation: 'PINCER', loot: { perBuilding: { a: { ALLOY: 5 } }, total: { ALLOY: 5, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 9, CRYSTAL: 9, DEUTERIUM: 9 } } } });
    expect(fight.base.layout).toEqual(layout);
    expect(fight.base.formation).toBe('PINCER');
    expect(scoutViewSchema.parse({ ...raid, status: 'TURNED' }).base).toBeUndefined();
  });

  it('refuses a layout item of a type the game does not have', () => {
    expect(() => battleViewSchema.parse({ ...raid, seed: 1, base: { layout: [{ id: 'x', kind: 'BUILDING', type: 'DEATH_STAR', x: 1, y: 1, level: 1 }], garrisons: [], loot: { perBuilding: {}, total: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } } })).toThrow();
  });
});

describe('smooth motion between battle steps (owner 2026-12-05)', () => {
  function live(): LiveRaid {
    const s = scouted();
    commitPlan(s);
    battle(s);
    return s;
  }
  it('remembers where every ship stood before each step, in base tiles', () => {
    const s = live();
    advanceLive(s, 100);
    const u = s.battle!.field.ships[0]!;
    const now = fieldToWorld('S', u.x, u.y);
    advanceLive(s, 1000 / 30);
    expect(s.before.get(0)!.x).toBeCloseTo(now.x, 9);
    expect(s.before.get(0)!.y).toBeCloseTo(now.y, 9);
  });
  it('draws halfway between the last two positions at half a step', () => {
    const s = live();
    advanceLive(s, 200);
    advanceLive(s, 1000 / 30 + 1000 / 60);
    const was = s.before.get(0)!;
    const at = { x: 7, y: 9 };
    expect(s.carry).toBeCloseTo(500, 6);
    expect(drawnAt(s, { idx: 0, ...at })).toEqual({ x: (was.x + 7) / 2, y: (was.y + 9) / 2 });
  });
  it('a ship with no past is drawn where it is; nothing before any step', () => {
    const s = scouted();
    expect(s.before.size).toBe(0);
    expect(drawnAt(s, { idx: 99, x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });
});
