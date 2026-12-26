import { describe, expect, it } from 'vitest';
import { layoutOf, settleDoc, starterBase, type BaseDoc } from '../src/base2d/doc.js';
import { lootTable } from '../src/base2d/loot.js';
import { fleetReading, probeReport, scoutLayout, visitDoc } from '../src/base2d/probe.js';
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

/** Owner 2026-12-26: a clan mate's base is open without a probe: "üssünü, filosunu, kaynaklarını, araştırmalarını". */
describe('a clan mate’s base', () => {
  const NOW = 1_800_000_000_000;
  const start = starterBase(NOW);
  const mate: BaseDoc = {
    ...start,
    econ: { ...start.econ, gems: 777, resources: { ALLOY: 1200, CRYSTAL: 800, DEUTERIUM: 30 },
      buildings: [...start.econ.buildings, { id: 'lab', type: 'RESEARCH_LAB', level: 3, upgradeEndsAt: NOW + 60_000 }, { id: 'mine', type: 'PLASMA_MINE', level: 1 }, { id: 'arc', type: 'ARC_PYLON', level: 2 }] },
    placed: { ...start.placed, lab: { x: 4, y: 4 }, mine: { x: 10, y: 10 }, arc: { x: 12, y: 12 } },
    army: [{ ship: 'SWARM', level: 2, hpLost: 3 }], away: { SHIELD: 2 }, repair: { endsAt: NOW + 5000, ships: [{ ship: 'SNIPER', level: 1, hpLost: 9 }] },
    research: { SWARM: 2 }, tree: { ORE_YIELD: 2 }, researching: { node: 'ORE_YIELD', toLevel: 3, endsAt: NOW + 9000 },
    wrecks: { SWARM: 4 }, capsules: { RAGE: 2 }, modules: { FRACTURE_AMP: 2 }, loadouts: { SWARM: ['FRACTURE_AMP'] }, formation: 'STANDARD', clanHangar: [{ ship: 'SWARM', level: 1, hpLost: 0 }],
  };

  it('shows the buildings, the ships at home, away and in repair, the stores and the research as they stand', () => {
    const seen = visitDoc(mate);
    expect(layoutOf(seen)).toEqual(scoutLayout(layoutOf(mate)));
    expect(seen.econ.buildings.find((b) => b.id === 'lab')).toEqual({ id: 'lab', type: 'RESEARCH_LAB', level: 3, upgradeEndsAt: NOW + 60_000 });
    expect(seen).toMatchObject({ army: mate.army, away: mate.away, repair: mate.repair, research: mate.research, tree: mate.tree, researching: mate.researching });
    expect(seen.econ.resources).toEqual(mate.econ.resources);
  });

  it('keeps back the traps and hidden guns, and what its commander alone knows', () => {
    const seen = visitDoc(mate);
    expect(JSON.stringify(seen)).not.toMatch(/PLASMA_MINE|ARC_PYLON|"mine"|"arc"|RAGE|FRACTURE_AMP|STANDARD|777|wrecks/);
    expect(seen.econ.gems).toBe(0);
    expect(seen.clanHangar).toEqual([]);
  });

  it('settles forward like any base: what is being built and researched there finishes on time', () => {
    const later = settleDoc(visitDoc(mate), NOW + 61_000);
    expect(later.econ.buildings.find((b) => b.id === 'lab')?.level).toBe(4);
    expect(later.tree).toEqual({ ORE_YIELD: 3 });
  });
});
