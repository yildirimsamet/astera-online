import { describe, expect, it } from 'vitest';
import { starterBase, type BaseDoc } from '../src/base2d/doc.js';
import { lootTable } from '../src/base2d/loot.js';
import { fleetReading, probeReport, scoutLayout } from '../src/base2d/probe.js';
import type { LayoutItem } from '../src/base2d/doc.js';

/**
 * A PROBE (owner 2026-12-03, item 5: "sonda, filo galaksiden gezegenlere tıklayarak… gönderilmeye devam
 * edecek"). Its flight and price are the galaxy's probe; over a base it reports what CoC's scouting shows: the loot
 * and the guns. Traps and the clan hangar stay hidden.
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
        { id: 'f', type: 'ENERGY_WALL', level: 4 }, { id: 'g', type: 'REPAIR_YARD', level: 2 }] },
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

/**
 * THE BASE AS THE PROBE SAW IT (owner 2026-12-16): "sonda yolladığım bir gezegenin üssünü yolladığım andaki snapshot'ına
 * göre görebilmeliyim… Filo gözükmemeli… tahmini çalışmalı." The layout is kept as it stood, without what a probe
 * cannot see (traps and the hidden Arc Pylon, owner the same day: "gizli kalsın"); the fleet is read as a band per type.
 */
describe('base2d scout view', () => {
  const at = (id: string, type: string, x: number, y: number, level: number, kind: LayoutItem['kind'] = 'BUILDING'): LayoutItem =>
    ({ id, kind, type, x, y, level } as LayoutItem);

  it('keeps every building, wall and obstacle where it stood at its level, and leaves out traps and the hidden Arc Pylon', () => {
    const layout: LayoutItem[] = [
      at('cc', 'COMMAND_CENTER', 18, 18, 4), at('bs', 'BASTION', 10, 10, 3), at('site', 'MORTAR', 14, 10, 0),
      at('w1', 'ENERGY_WALL', 9, 9, 2, 'WALL'), at('arc', 'ARC_PYLON', 22, 22, 1),
      at('mine', 'PLASMA_MINE', 5, 5, 1, 'TRAP'), at('emp', 'EMP_TRAP', 6, 5, 1, 'TRAP'),
      { id: 'o1', kind: 'OBSTACLE', type: 'DEBRIS', x: 30, y: 30, size: 2, level: 0 },
    ];
    expect(scoutLayout(layout).map((i) => i.id)).toEqual(['cc', 'bs', 'site', 'w1', 'o1']);
    expect(scoutLayout(layout).find((i) => i.id === 'bs')).toEqual(at('bs', 'BASTION', 10, 10, 3));
  });

  it('reads the fleet at home as one band per ship type that holds the true count, and names no type that is absent', () => {
    const bands = fleetReading({ SWARM: 6, SHIELD: 1, SNIPER: 0 }, (n) => ({ low: n - 1, high: n + 2 }));
    expect(bands).toEqual({ SWARM: { low: 5, high: 8 }, SHIELD: { low: 0, high: 3 } });
    expect(fleetReading({}, () => ({ low: 0, high: 0 }))).toEqual({});
  });
});
