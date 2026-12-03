import { describe, expect, it } from 'vitest';
import { starterBase, type BaseDoc } from '../src/base2d/doc.js';
import { lootTable } from '../src/base2d/loot.js';
import { PROBE_LIMIT, probeCost, probeReport, probeSeconds } from '../src/base2d/probe.js';

/**
 * A PROBE (owner 2026-12-03, item 5: "sonda, filo galaksiden gezegenlere tıklayarak… gönderilmeye devam
 * edecek"). It flies twice as fast as a fleet, costs what CoC asks for a look at a village (the matchmaking
 * price by Command Center), and reports on arrival what CoC's scouting shows: the loot and the guns. Traps,
 * the garrison and the clan hangar stay hidden.
 */
const T0 = 1_000_000_000_000;

describe('base2d probe', () => {
  it('costs the sender CoC’s matchmaking price for their Command Center', () => {
    expect([1, 2, 3, 7, 10].map(probeCost)).toEqual([5, 10, 50, 350, 900]);
    expect(probeCost(0)).toBe(5);
    expect(probeCost(11)).toBe(900);
  });

  it('flies a fleet’s way in half the time', () => {
    expect([60, 180, 300].map(probeSeconds)).toEqual([30, 90, 150]);
    expect(PROBE_LIMIT).toBe(3);
  });

  it('reports the Command Center, the loot this sender would find, and each kind of gun with its best level', () => {
    const start = starterBase(T0);
    const doc: BaseDoc = {
      ...start,
      econ: { ...start.econ, resources: { ALLOY: 1000, CRYSTAL: 600, DEUTERIUM: 0 }, buildings: [...start.econ.buildings,
        { id: 'a', type: 'BASTION', level: 2 }, { id: 'b', type: 'BASTION', level: 3 }, { id: 'c', type: 'HARPOON', level: 1 },
        // Still being built, and nothing a look from orbit shows.
        { id: 'd', type: 'MORTAR', level: 0, upgradeEndsAt: T0 + 1 }, { id: 'e', type: 'PLASMA_MINE', level: 1 },
        { id: 'f', type: 'ENERGY_WALL', level: 4 }, { id: 'g', type: 'GARRISON_BAY', level: 2 }] },
    };
    const report = probeReport(doc, 1);
    expect(report.km).toBe(1);
    expect(report.loot).toEqual(lootTable(doc.econ, 1).total);
    expect(report.loot.ALLOY).toBeGreaterThan(0);
    expect(report.guns).toEqual([{ type: 'BASTION', level: 3, count: 2 }, { type: 'HARPOON', level: 1, count: 1 }]);
    expect(Object.keys(report).sort()).toEqual(['guns', 'km', 'loot']);
    expect(probeReport(doc, 4).loot.ALLOY).toBeLessThan(report.loot.ALLOY);
  });
});
