import { describe, expect, it } from 'vitest';
import { deployMask } from '@astera/rules/base2d';
import {
  createSiege, queueDrops, sampleKm5Base, sampleKm5Garrisons, sampleShips, siegeResult, stepSiege, surrender, validateDrops,
  type DropCommand, type FleetShip,
} from '@astera/rules/siege2d';
import { battleViewSchema, scoutViewSchema } from '../src/api/v2Schemas.js';
import {
  advanceLive, beginBattle, drawnAt, dropAt, endBattle, scoutSession, selectShip, takeOutbox, trayOf, type LiveRaid,
} from '../src/v2base/liveRaid.js';
import { incomingSprites } from '../src/v2base/siegeView.js';

/**
 * v2 STEP 4.7a (notebook §10.7; plan §4.3 rules 4, 5, 7). The phone fights the same siege the
 * server will: it scouts the base without its secrets, the first drop commits (the server answers
 * with the seed and the whole base), every drop is checked as the server checks it, drops go up in
 * checkpoints, and the end names the tick the attacker gave up.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 2), ...sampleShips('SNIPER', 1, 2), ...sampleShips('SHIELD', 1, 1)];
const layout = sampleKm5Base();
const free = (): { x: number; y: number } => {
  const mask = deployMask(layout);
  for (let y = 0; y < 42; y++) for (let x = 0; x < 42; x++) if (mask[y * 42 + x] === 0) return { x: x + 0.5, y: y + 0.5 };
  throw new Error('no free tile');
};
const RED = { x: 21.5, y: 21.5 };
function scouted(): LiveRaid {
  return scoutSession({ raidId: 'r1', layout: layout.filter((i) => i.kind !== 'TRAP'), fleet: FLEET });
}
function battle(s: LiveRaid): void {
  beginBattle(s, { seed: 11, layout, garrisons: sampleKm5Garrisons() });
}

describe('v2 live raid session', () => {
  it('lists the fleet by type in the tray and starts nothing while scouting', () => {
    const s = scouted();
    expect(trayOf(s)).toEqual([{ ship: 'SWARM', left: 2, level: 1 }, { ship: 'SNIPER', left: 2, level: 1 }, { ship: 'SHIELD', left: 1, level: 1 }]);
    expect(s.phase).toBe('SCOUT');
    expect(advanceLive(s, 1000)).toBe(0);
  });

  it('turns the first drop into the commit, and refuses a drop with no ship chosen or in the red zone', () => {
    const s = scouted();
    expect(dropAt(s, free().x, free().y)).toEqual({ ok: false, code: 'NO_SHIP_CHOSEN' });
    selectShip(s, 'SWARM');
    expect(dropAt(s, RED.x, RED.y)).toEqual({ ok: false, code: 'RED_ZONE' });
    const first = dropAt(s, free().x, free().y);
    expect(first).toEqual({ ok: true, commit: { tick: 0, ship: 'SWARM', x: free().x, y: free().y } });
    expect(s.phase).toBe('COMMITTING');
  });

  it('keeps taking ships while the server answers the first: they fight from the start and go with the next checkpoint', () => {
    const s = scouted();
    selectShip(s, 'SWARM');
    dropAt(s, free().x, free().y);
    expect(dropAt(s, free().x, free().y)).toEqual({ ok: true });
    selectShip(s, 'SHIELD');
    expect(dropAt(s, free().x, free().y)).toEqual({ ok: true });
    expect(dropAt(s, free().x, free().y)).toEqual({ ok: false, code: 'NO_SHIP_LEFT' });
    expect(incomingSprites(s).map((u) => [u.idx, u.ship])).toEqual([
      ...[0, 1, 2, 3, 4].map((i) => [i, 'SWARM']), ...[5, 6, 7, 8, 9].map((i) => [i, 'SWARM']), [10, 'SHIELD'],
    ]);
    battle(s);
    expect(incomingSprites(s)).toHaveLength(11);
    advanceLive(s, 50);
    expect(incomingSprites(s)).toEqual([]);
    expect(s.siege!.units.map((u) => [u.idx, u.ship])).toEqual([...Array.from({ length: 10 }, (_, i) => [i, 'SWARM']), [10, 'SHIELD']]);
    expect(takeOutbox(s)).toHaveLength(2);
  });

  it('a predicted ship that turns out to stand on a hidden gun’s ground goes back to the tray; the rest fight', () => {
    const s = scouted();
    const spot = free();
    selectShip(s, 'SWARM');
    dropAt(s, spot.x, spot.y);
    // Found only once committed: this gun's ground is closed.
    const gun = { id: 'late', kind: 'BUILDING' as const, type: 'ARC_PYLON' as const, level: 1, x: 0, y: 39 };
    selectShip(s, 'SHIELD');
    expect(dropAt(s, 0.5, 39.5)).toEqual({ ok: true });
    selectShip(s, 'SNIPER');
    expect(dropAt(s, spot.x, spot.y)).toEqual({ ok: true });
    beginBattle(s, { seed: 11, layout: [...layout, gun], garrisons: [] });
    advanceLive(s, 50);
    expect(s.siege!.units.filter((u) => u.team === 'ATTACK').map((u) => u.ship)).toEqual(['SWARM', 'SWARM', 'SWARM', 'SWARM', 'SWARM', 'SNIPER']);
    expect(trayOf(s).find((b) => b.ship === 'SHIELD')?.left).toBe(1);
    expect(takeOutbox(s).map((d) => ('ship' in d ? d.ship : d.capsule))).toEqual(['SNIPER']);
  });

  it('fights once the server answers: the clock runs, later drops queue for the next checkpoint', () => {
    const s = scouted();
    selectShip(s, 'SWARM');
    dropAt(s, free().x, free().y);
    battle(s);
    expect(s.phase).toBe('LIVE');
    expect(advanceLive(s, 500)).toBe(15);
    selectShip(s, 'SNIPER');
    expect(dropAt(s, free().x, free().y)).toEqual({ ok: true });
    expect(takeOutbox(s)).toEqual([{ tick: 15, ship: 'SNIPER', x: free().x, y: free().y }]);
    expect(takeOutbox(s)).toEqual([]);
    expect(trayOf(s).find((t) => t.ship === 'SNIPER')?.left).toBe(1);
  });

  it('ends where the attacker gave up, with what the server has not heard yet', () => {
    const s = scouted();
    selectShip(s, 'SWARM');
    dropAt(s, free().x, free().y);
    battle(s);
    advanceLive(s, 1000);
    selectShip(s, 'SHIELD');
    dropAt(s, free().x, free().y);
    expect(endBattle(s)).toEqual({ drops: [{ tick: 30, ship: 'SHIELD', x: free().x, y: free().y }], endTick: 30 });
    expect(s.phase).toBe('OVER');
  });

  it('comes to the same outcome as the server fighting the same drops again', () => {
    const s = scouted();
    const at = free();
    selectShip(s, 'SWARM');
    dropAt(s, at.x, at.y);
    battle(s);
    const all: DropCommand[] = [{ tick: 0, ship: 'SWARM', x: at.x, y: at.y }];
    for (const ship of ['SNIPER', 'SHIELD', 'SWARM', 'SNIPER'] as const) {
      advanceLive(s, 700);
      selectShip(s, ship);
      expect(dropAt(s, at.x, at.y)).toEqual({ ok: true });
      all.push({ tick: s.siege!.tick, ship, x: at.x, y: at.y });
    }
    for (let i = 0; i < 400 && !s.siege!.finished; i++) advanceLive(s, 1000);
    const end = endBattle(s);

    const checked = validateDrops(all, FLEET, deployMask(layout));
    if (!checked.ok) throw new Error(checked.code);
    const server = createSiege({ layout, seed: 11, reserve: checked.drops.length, garrisons: sampleKm5Garrisons() });
    queueDrops(server, checked.drops);
    while (!server.finished) {
      if (end.endTick !== undefined && server.tick >= end.endTick) surrender(server);
      stepSiege(server);
    }
    const mine = siegeResult(s.siege!);
    const theirs = siegeResult(server);
    expect({ stars: mine.stars, percent: mine.percent, destroyed: mine.destroyed }).toEqual({ stars: theirs.stars, percent: theirs.percent, destroyed: theirs.destroyed });
  });
});

describe('v2 live raid wire', () => {
  const raid = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'SCOUTING', planetId: 'p1', opponent: 'Vega', arrivesAt: '2026-12-02T12:01:00.000Z',
    orbitExpiresAt: '2026-12-02T12:06:00.000Z', busy: false, aborted: null, result: null, fleet: FLEET };
  it('reads the scouted base and the battle the commit opens, with every kind of layout item', () => {
    const scout = scoutViewSchema.parse({ ...raid, base: { layout: layout.filter((i) => i.kind !== 'TRAP'), loot: { ALLOY: 1, CRYSTAL: 2, DEUTERIUM: 0 } } });
    expect(scout.base?.layout.length).toBe(layout.filter((i) => i.kind !== 'TRAP').length);
    const fight = battleViewSchema.parse({ ...raid, status: 'ACTIVE', seed: 11, base: { layout, garrisons: sampleKm5Garrisons(), loot: { perBuilding: { a: { ALLOY: 5 } }, total: { ALLOY: 5, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 9, CRYSTAL: 9, DEUTERIUM: 9 } } } });
    expect(fight.base.layout).toEqual(layout);
    expect(scoutViewSchema.parse({ ...raid, status: 'TURNED' }).base).toBeUndefined();
  });

  it('refuses a layout item of a type the game does not have', () => {
    expect(() => battleViewSchema.parse({ ...raid, seed: 1, base: { layout: [{ id: 'x', kind: 'BUILDING', type: 'DEATH_STAR', x: 1, y: 1, level: 1 }], garrisons: [], loot: { perBuilding: {}, total: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, cap: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } } })).toThrow();
  });
});

describe('smooth motion between battle steps (owner 2026-12-05)', () => {
  /** A live battle with one ship dropped, run `ms` of real time; the ship is `idx` 0. */
  function flying(ms: number): { s: LiveRaid; xs: number[] } {
    const s = scouted();
    selectShip(s, 'SWARM');
    dropAt(s, free().x, free().y);
    battle(s);
    const xs: number[] = [];
    // Each step's engine x of unit 0, in order (the step ends where `before` took the last).
    advanceLive(s, 100);
    xs.push(s.siege!.units[0]!.x);
    for (let i = 0; i < 3; i++) { advanceLive(s, 1000 / 30); xs.push(s.siege!.units[0]!.x); }
    advanceLive(s, ms);
    return { s, xs };
  }

  it('remembers where every unit stood before each step', () => {
    const s = scouted();
    selectShip(s, 'SWARM');
    dropAt(s, free().x, free().y);
    battle(s);
    advanceLive(s, 100);
    const unit = s.siege!.units[0]!;
    const now = { x: unit.x, y: unit.y };
    advanceLive(s, 1000 / 30);
    expect(s.before.get(0)).toEqual(now);
  });

  it('draws halfway between the last two engine positions at half a step', () => {
    const s = scouted();
    selectShip(s, 'SWARM');
    dropAt(s, free().x, free().y);
    battle(s);
    advanceLive(s, 200);
    advanceLive(s, 1000 / 30 + 1000 / 60);
    const u = s.siege!.units[0]!;
    const was = s.before.get(0)!;
    expect(s.carry).toBeCloseTo(500, 6);
    const at = drawnAt(s, u);
    expect(at.x).toBeCloseTo((was.x + u.x) / 2, 9);
    expect(at.y).toBeCloseTo((was.y + u.y) / 2, 9);
    expect(at.x === u.x && at.y === u.y).toBe(false);
  });

  it('draws the previous position when the step has just happened, and the engine one when it is due', () => {
    const { s } = flying(0);
    const u = s.siege!.units[0]!;
    const was = s.before.get(0)!;
    s.carry = 0;
    expect(drawnAt(s, u)).toEqual(was);
    s.carry = 1000;
    expect(drawnAt(s, u)).toEqual({ x: u.x, y: u.y });
    s.carry = 99_000;
    expect(drawnAt(s, u)).toEqual({ x: u.x, y: u.y });
    s.carry = -5;
    expect(drawnAt(s, u)).toEqual(was);
  });

  it('a unit with no past (it has just landed) is drawn where it is', () => {
    const s = scouted();
    expect(drawnAt(s, { idx: 99, x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
    s.before.set(5, { x: 0, y: 0 });
    s.carry = 0;
    expect(drawnAt(s, { idx: 6, x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });

  it('is empty before any step', () => {
    expect(scouted().before.size).toBe(0);
  });
});
