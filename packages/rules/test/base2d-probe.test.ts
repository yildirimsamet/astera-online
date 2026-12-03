import { describe, expect, it } from 'vitest';
import { starterBase, type BaseDoc } from '../src/base2d/doc.js';
import { lootTable } from '../src/base2d/loot.js';
import { probeReport } from '../src/base2d/probe.js';

/**
 * A PROBE (owner 2026-12-03, item 5: "sonda, filo galaksiden gezegenlere tıklayarak… gönderilmeye devam
 * edecek"). Its flight and price are the galaxy's probe; over a base it reports what CoC's scouting shows: the loot
 * and the guns. Traps, the garrison and the clan hangar stay hidden.
 */
const T0 = 1_000_000_000_000;

describe('base2d probe', () => {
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
    expect(Object.keys(report).sort()).toEqual(['fleet', 'guns', 'km', 'loot']);
    expect(probeReport(doc, 4).loot.ALLOY).toBeLessThan(report.loot.ALLOY);
  });

  it('counts the fleet at home, which defends (G4), and not the ships away', () => {
    const start = starterBase(T0);
    const doc: BaseDoc = { ...start, army: [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 2, hpLost: 5 }, { ship: 'SHIELD', level: 1, hpLost: 0 }] };
    expect(probeReport(doc, 1).fleet).toEqual({ SWARM: 2, SHIELD: 1 });
    expect(probeReport(start, 1).fleet).toEqual({});
  });
});
