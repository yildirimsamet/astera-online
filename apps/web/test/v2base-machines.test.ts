import { describe, expect, it } from 'vitest';
import { OBSTACLE_GEMS, clearObstacle, levelsOf, settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { clearedSince, machinesOf, type MachineState, noteOnce, popStretch, productionStopped, raisedSince, selectHop, workMotion } from '../src/v2base/machines.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * WHAT EVERY MACHINE IS DOING, READ AT A GLANCE (owner 2026-12-02: "çalışıyor mu? dolu mu? durdu
 * mu?"). Each working building has one state; the scene moves, stops or labels it by that alone.
 */
const T0 = Date.UTC(2026, 11, 2);
const HOUR = 3_600_000;
const base = (): BaseDoc => settleDoc(withStarterCollectors(starterBase(T0)), T0);
const max = levelsOf('ALLOY_REFINERY')[0]!.collectorMax!;
const stocked = (units: number): BaseDoc => {
  const d = base();
  return { ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, stockUnits: units * HOUR } : b)) } };
};
const of = (d: BaseDoc, id: string, now = T0) => machinesOf(d, now).find((m) => m.id === id);

describe('v2 base machines', () => {
  it('a collector runs, says how full it is, and offers its stock once it is worth a tap', () => {
    expect(of(stocked(0), 'ref1')).toMatchObject({ state: 'RUNNING', fill: 0, collect: null });
    expect(of(stocked(max * 0.04), 'ref1')).toMatchObject({ state: 'RUNNING', collect: null });
    expect(of(stocked(max * 0.5), 'ref1')).toMatchObject({ state: 'RUNNING', fill: 0.5, collect: { resource: 'ALLOY', amount: max * 0.5 } });
  });

  it('24 hours after the last collect a collector is STOPPED, still offering what it holds (owner 2026-12-09)', () => {
    const d = stocked(max * 0.5);
    const late = T0 + 25 * HOUR;
    const quiet: BaseDoc = { ...d, econ: { ...d.econ, settledAt: late, collectedAt: T0 } };
    expect(of(quiet, 'ref1', late)).toMatchObject({ state: 'STOPPED', collect: { resource: 'ALLOY', amount: max * 0.5 } });
    expect(workMotion('STOPPED', 1)).toBeNull();
    expect(productionStopped(quiet, late)).toBe(true);
    expect(productionStopped(quiet, T0 + 23 * HOUR)).toBe(false);
  });

  it('a full collector has stopped', () => {
    expect(of(stocked(max), 'ref1')).toMatchObject({ state: 'FULL', fill: 1, collect: { resource: 'ALLOY', amount: max } });
  });

  it('says when its storage has no room, so a tap that would do nothing is not offered', () => {
    const d = stocked(max);
    const blocked = { ...d, econ: { ...d.econ, resources: { ...d.econ.resources, ALLOY: 1e9 } } };
    expect(of(blocked, 'ref1')).toMatchObject({ state: 'FULL', collect: null, storageFull: true });
  });

  it('a site being raised is BUILDING with its clock, whatever it makes, until the clock runs out', () => {
    const d = base();
    const raised = { ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, upgradeEndsAt: T0 + 5000 } : b)) } };
    expect(of(raised, 'ref1')).toMatchObject({ state: 'BUILDING', endsAt: T0 + 5000, totalMs: levelsOf('ALLOY_REFINERY')[1]!.seconds * 1000, collect: null });
    expect(of(raised, 'ref1', T0 + 6000)?.state).not.toBe('BUILDING');
  });

  it('a storage speaks up only when it is full', () => {
    const d = base();
    const withStore: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 's', type: 'ALLOY_STORAGE', level: 1 }] } };
    expect(of(withStore, 's')).toBeUndefined();
    expect(of({ ...withStore, econ: { ...withStore.econ, resources: { ...withStore.econ.resources, ALLOY: 1e9 } } }, 's')).toMatchObject({ state: 'FULL', collect: null });
  });

  it('a shipyard works only while ships are in its line, a lab only while it researches', () => {
    const d = base();
    const yard: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'lab', type: 'RESEARCH_LAB', level: 1 }] } };
    expect(of(yard, 'sy')?.state).toBe('IDLE');
    expect(of(yard, 'lab')?.state).toBe('IDLE');
    const line = [{ ship: 'SWARM' as const, paid: 25, seconds: 20, readyAt: T0 + 8000 }, { ship: 'SWARM' as const, paid: 25, seconds: 20, readyAt: T0 + 28000 }];
    expect(of({ ...yard, training: line }, 'sy'), 'the clock of the ship on the slip').toMatchObject({ state: 'WORKING', endsAt: T0 + 8000, totalMs: 20000 });
    expect(of({ ...yard, researching: { ship: 'SWARM', toLevel: 2, endsAt: T0 + 9000 } }, 'lab')).toMatchObject({ state: 'WORKING', endsAt: T0 + 9000 });
  });

  it('a repair yard works while it mends or rebuilds, a capsule lab while it makes, a module workshop while it levels a part (owner 2026-12-15)', () => {
    const d = base();
    const more: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'ry', type: 'REPAIR_YARD', level: 1 }, { id: 'cl', type: 'CAPSULE_LAB', level: 1 }, { id: 'mw', type: 'MODULE_WORKSHOP', level: 1 }] } };
    for (const id of ['ry', 'cl', 'mw']) expect(of(more, id)?.state, id).toBe('IDLE');
    expect(of({ ...more, repair: { endsAt: T0 + 5000, ships: [] } }, 'ry')).toMatchObject({ state: 'WORKING', endsAt: T0 + 5000 });
    expect(of({ ...more, rebuild: [{ ship: 'SWARM', paid: 5, seconds: 10, readyAt: T0 + 4000 }] }, 'ry')).toMatchObject({ state: 'WORKING', endsAt: T0 + 4000, totalMs: 10000 });
    expect(of({ ...more, repair: { endsAt: T0 - 1, ships: [] } }, 'ry')?.state, 'a mend already done').toBe('IDLE');
    expect(of({ ...more, capsuleQueue: [{ capsule: 'RAGE', paid: 10, seconds: 60, readyAt: T0 + 6000 }] }, 'cl')).toMatchObject({ state: 'WORKING', endsAt: T0 + 6000, totalMs: 60000 });
    expect(of({ ...more, moduleQueue: { module: 'POWER_CORE', toLevel: 2, endsAt: T0 + 7000 } }, 'mw')).toMatchObject({ state: 'WORKING', endsAt: T0 + 7000 });
  });

  it('leaves out what neither makes nor works (walls, traps, storages)', () => {
    const d = base();
    const more: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'w', type: 'ENERGY_WALL', level: 1 }, { id: 's', type: 'ALLOY_STORAGE', level: 1 }] } };
    expect(machinesOf(more, T0).map((m) => m.id).sort()).toEqual(['ext1', 'ref1']);
  });
});

describe('v2 base motion: what moves says what works', () => {
  const samples = Array.from({ length: 40 }, (_, i) => i * 0.1);
  const moves = (state: MachineState | null): boolean => {
    const seen = samples.map((t) => JSON.stringify(workMotion(state, t)));
    return new Set(seen).size > 1;
  };

  it('a running collector and a working yard or lab pump; stopped, idle and building ones, and everything else, stand still', () => {
    expect(moves('RUNNING')).toBe(true);
    expect(moves('WORKING')).toBe(true);
    for (const state of ['FULL', 'BUILDING', 'IDLE', null] as const) expect(moves(state), String(state)).toBe(false);
  });

  it('a pump never leaves its size: at most a twentieth taller or shorter', () => {
    for (const t of samples) {
      const m = workMotion('RUNNING', t);
      expect(Math.abs((m?.stretch ?? 1) - 1)).toBeLessThanOrEqual(0.05);
    }
  });
});

describe('v2 base upgrade moment', () => {
  it('names what reached a new level between two looks at the base, and nothing that was merely placed', () => {
    const d = base();
    const raise = (id: string, level: number): BaseDoc => ({ ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.id === id ? { ...b, level } : b)) } });
    expect(raisedSince(d, d)).toEqual([]);
    expect(raisedSince(d, raise('ref1', 2))).toEqual([{ id: 'ref1', type: 'ALLOY_REFINERY', level: 2 }]);
    const placed: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'new', type: 'BASTION', level: 0 }] } };
    expect(raisedSince(d, placed)).toEqual([]);
    const built: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'new', type: 'BASTION', level: 1 }] } };
    expect(raisedSince(placed, built)).toEqual([{ id: 'new', type: 'BASTION', level: 1 }]);
    expect(raisedSince(d, built), 'a base read again after a while away is not a moment').toEqual([]);
  });

  it('the pop rises, settles within its time and ends where the building stands', () => {
    expect(popStretch(0)).toBeCloseTo(1);
    expect(Math.max(...Array.from({ length: 70 }, (_, i) => popStretch(i * 10)))).toBeGreaterThan(1.12);
    expect(popStretch(700)).toBe(1);
    expect(popStretch(5000)).toBe(1);
  });
});

describe('v2 a tapped building answers (docs/v2-ux-karsilastirma row 14)', () => {
  it('hops: up a little and back in a fifth of a second, then stands', () => {
    expect(selectHop(-1)).toBe(1);
    expect(selectHop(0)).toBe(1);
    expect(selectHop(110)).toBeGreaterThan(1.05);
    expect(selectHop(110)).toBeLessThanOrEqual(1.1);
    expect(selectHop(220)).toBe(1);
    expect(selectHop(5000)).toBe(1);
  });
});

describe('v2 level notes (a row of walls raised at once)', () => {
  it('every building says its level; walls raised in one moment say it once, over the middle one', () => {
    const r = (id: string, type: string, at: number) => ({ id, type, at });
    // w1..w3 stand in a line at x 0, 4, 2 (out of order in the list): x 2 is the middle one.
    const where = new Map([['w1', { x: 0, z: 0 }], ['w2', { x: 4, z: 0 }], ['w3', { x: 2, z: 0 }], ['w9', { x: 9, z: 9 }]]);
    const said = noteOnce([r('cc', 'COMMAND_CENTER', 5), r('w1', 'ENERGY_WALL', 9), r('w2', 'ENERGY_WALL', 9), r('w3', 'ENERGY_WALL', 9), r('w9', 'ENERGY_WALL', 12)], (id) => where.get(id));
    expect([...said].sort()).toEqual(['cc', 'w3', 'w9']);
    // The wall the commander tapped says it, when it is one of them.
    expect([...noteOnce([r('w1', 'ENERGY_WALL', 9), r('w2', 'ENERGY_WALL', 9), r('w3', 'ENERGY_WALL', 9)], (id) => where.get(id), 'w1')]).toEqual(['w1']);
  });
});

/** H2 (owner 2026-12-03: "zümrüt mü kazandım, kaç tane, belli olmuyor"): what each cleared piece paid, as the base's count says. */
describe('v2 debris cleared', () => {
  const clearing = (id: string, at: number, d: BaseDoc): BaseDoc => {
    const sent = clearObstacle(d, id, at);
    if (!sent.ok) throw new Error(sent.code);
    return sent.doc;
  };

  it('names each piece that was being cleared and is gone, where it stood, with the gems it paid', () => {
    const d = base();
    const [one] = d.obstacles;
    if (!one) throw new Error('no debris on a starter base');
    const sent = clearing(one.id, T0, d);
    expect(clearedSince(sent, sent)).toEqual([]);
    const after = settleDoc(sent, T0 + HOUR);
    expect(clearedSince(sent, after)).toEqual([{ id: one.id, x: one.x, y: one.y, size: one.size, gems: OBSTACLE_GEMS[sent.obstaclesCleared % OBSTACLE_GEMS.length] }]);
    expect(after.econ.gems - sent.econ.gems).toBe(OBSTACLE_GEMS[sent.obstaclesCleared % OBSTACLE_GEMS.length]);
  });

  it('several done between two looks are paid in the order they were done, to the gem', () => {
    const d = { ...base(), econ: { ...base().econ, resources: { ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 1e6 } } };
    const [one, two] = d.obstacles;
    if (!one || !two) throw new Error('too little debris');
    const withDock: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'bd2', type: 'BUILDER_DOCK', level: 1 }] } };
    const sent = clearing(one.id, T0 + 50, clearing(two.id, T0, withDock));
    const after = settleDoc(sent, T0 + HOUR);
    const cleared = clearedSince(sent, after);
    expect(cleared.map((c) => c.id).sort()).toEqual([one.id, two.id].sort());
    expect(cleared.reduce((n, c) => n + c.gems, 0)).toBe(after.econ.gems - sent.econ.gems);
  });

  it('a piece gone with no clearing under way pays nothing here', () => {
    const d = base();
    expect(clearedSince(d, { ...d, obstacles: d.obstacles.slice(1) })).toEqual([]);
  });
});
