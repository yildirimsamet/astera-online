import { describe, expect, it } from 'vitest';
import { levelsOf, settleDoc, starterBase, type BaseDoc, type BaseItemType } from '@astera/rules/base2d';
import { machinesOf, popStretch, raisedSince, workMotion, type MachineState } from '../src/v2base/machines.js';

/**
 * WHAT EVERY MACHINE IS DOING, READ AT A GLANCE (owner 2026-12-02: "çalışıyor mu? dolu mu? durdu
 * mu?"). Each working building has one state; the scene moves, stops or labels it by that alone.
 */
const T0 = Date.UTC(2026, 11, 2);
const HOUR = 3_600_000;
const base = (): BaseDoc => settleDoc(starterBase(T0), T0);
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

  it('leaves out what neither makes nor works (walls, traps, storages)', () => {
    const d = base();
    const more: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'w', type: 'ENERGY_WALL', level: 1 }, { id: 's', type: 'ALLOY_STORAGE', level: 1 }] } };
    expect(machinesOf(more, T0).map((m) => m.id).sort()).toEqual(['ext1', 'ref1']);
  });
});

describe('v2 base motion: what moves says what works', () => {
  const samples = Array.from({ length: 40 }, (_, i) => i * 0.1);
  const moves = (type: BaseItemType, state: MachineState | null): boolean => {
    const seen = samples.map((t) => JSON.stringify(workMotion(type, state, t)));
    return new Set(seen).size > 1;
  };

  it('a running collector and a working yard or lab pump; stopped, idle and building ones stand still', () => {
    for (const type of ['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL'] as const) {
      expect(moves(type, 'RUNNING'), type).toBe(true);
      expect(moves(type, 'FULL'), type).toBe(false);
      expect(moves(type, 'BUILDING'), type).toBe(false);
    }
    expect(moves('SHIPYARD', 'WORKING')).toBe(true);
    expect(moves('SHIPYARD', 'IDLE')).toBe(false);
    expect(moves('RESEARCH_LAB', 'WORKING')).toBe(true);
  });

  it('a Bastion on guard sweeps its gun, other buildings do not move', () => {
    expect(moves('BASTION', null)).toBe(true);
    expect(moves('BASTION', 'BUILDING')).toBe(false);
    expect(moves('ALLOY_STORAGE', null)).toBe(false);
    expect(moves('ENERGY_WALL', null)).toBe(false);
  });

  it('a pump never leaves its size: at most a twentieth taller or shorter', () => {
    for (const t of samples) {
      const m = workMotion('ALLOY_REFINERY', 'RUNNING', t);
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
