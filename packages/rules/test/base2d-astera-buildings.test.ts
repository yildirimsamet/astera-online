import { describe, expect, it } from 'vitest';
import { INTEL, PROBE_DEFENCE } from '../src/index.js';
import { ASTERA_BUILDINGS, isAsteraBuilding, isBaseItemType, levelsOf, limitAt, miningDockCraft, miningDockDerrick, miningDockHold, needsFor, repairSpeed, spanOf, startUpgrade, templateBase, topLevelAt, type BaseState } from '../src/base2d/index.js';
import { createSiege } from '../src/siege2d/index.js';

/**
 * v2 G6 (owner 2026-12-03): the old game's parts become base buildings, levelled there. Astera's own buildings sit in
 * one table beside the CoC ones: one of each per base, from the Command Center level their first level asks.
 */
describe('Astera buildings', () => {
  it('are one table, each a known base item, one per base once unlocked', () => {
    for (const type of ['REPAIR_YARD', 'RADAR_STATION', 'PROBE_BATTERY'] as const) {
      expect(isAsteraBuilding(type)).toBe(true);
      expect(isBaseItemType(type)).toBe(true);
      const first = levelsOf(type)[0]!.km;
      expect(limitAt(type, first - 1)).toBe(0);
      expect(limitAt(type, first)).toBe(1);
      expect(limitAt(type, 15)).toBe(1);
      const f = ASTERA_BUILDINGS[type].footprint;
      expect(spanOf(type)).toEqual({ w: f, h: f });
    }
    expect(isAsteraBuilding('BASTION')).toBe(false);
  });

  it('the Garrison Bay is gone: the fleet at home defends by itself (owner 2026-12-04, the brief)', () => {
    expect(isBaseItemType('GARRISON_BAY')).toBe(false);
  });

  it('the Repair Yard is a building of its own, from KM 1, a level a Command Center level; each level works faster', () => {
    const levels = levelsOf('REPAIR_YARD');
    expect(levels).toHaveLength(8);
    levels.forEach((l, i) => {
      expect(l.km).toBe(i + 1);
      expect(l.hp).toBeGreaterThan(0);
      if (i > 0) { expect(l.cost).toBeGreaterThan(levels[i - 1]!.cost); expect(l.seconds).toBeGreaterThan(levels[i - 1]!.seconds); }
    });
    expect(repairSpeed(0)).toBe(1);
    expect(repairSpeed(1)).toBe(1);
    for (let l = 2; l <= 8; l++) expect(repairSpeed(l)).toBeGreaterThan(repairSpeed(l - 1));
    expect(repairSpeed(8)).toBe(2);
  });

  it('the Radar Station is the old radar’s ladder, a level a Command Center level, from KM 2', () => {
    const levels = levelsOf('RADAR_STATION');
    expect(levels.length).toBe(INTEL.radarRange.length - 1);
    levels.forEach((l, i) => {
      expect(l.level).toBe(i + 1);
      expect(l.km).toBe(i + 2);
      expect(l.hp).toBeGreaterThan(0);
      if (i > 0) { expect(l.cost).toBeGreaterThan(levels[i - 1]!.cost); expect(l.seconds).toBeGreaterThan(levels[i - 1]!.seconds); }
    });
  });

  it('the Probe Battery is the old battery’s four levels, each standing where the radar it needs can', () => {
    const levels = levelsOf('PROBE_BATTERY');
    expect(levels.length).toBe(PROBE_DEFENCE.levels.length);
    levels.forEach((l, i) => {
      expect(topLevelAt('RADAR_STATION', l.km)).toBeGreaterThanOrEqual(PROBE_DEFENCE.levels[i]!.requiredRadar);
      expect(l.hp).toBeGreaterThan(0);
    });
  });

  it('a ready base holds them, and the battle reads them as buildings to break, not guns', () => {
    const base = templateBase(9, 7);
    for (const type of ['RADAR_STATION', 'PROBE_BATTERY'] as const) expect(base.filter((i) => i.type === type).length).toBe(1);
    const siege = createSiege({ layout: base, seed: 1 });
    const radar = siege.buildings.find((b) => b.type === 'RADAR_STATION');
    expect(radar?.isDefense).toBe(false);
    expect(radar?.hp).toBeGreaterThan(0);
  });
});

describe('the Probe Battery asks for its radar', () => {
  const state = (radar: number): BaseState => ({
    buildings: [{ id: 'cc', type: 'COMMAND_CENTER', level: 7 }, { id: 'bd', type: 'BUILDER_DOCK', level: 1 },
      { id: 'rs', type: 'RADAR_STATION', level: radar }, { id: 'pb', type: 'PROBE_BATTERY', level: 0 }],
    resources: { ALLOY: 1_000_000, CRYSTAL: 1_000_000, DEUTERIUM: 0 }, gems: 0, boostUntil: 0, settledAt: 0,
  });

  it('a level stands only over the Radar Station level the old battery needed', () => {
    expect(needsFor('PROBE_BATTERY', 1)).toEqual({ type: 'RADAR_STATION', level: PROBE_DEFENCE.levels[0].requiredRadar });
    expect(needsFor('RADAR_STATION', 1)).toBeNull();
    expect(startUpgrade(state(2), 'pb', 0)).toEqual({ ok: false, code: 'NEEDS_BUILDING' });
    expect(startUpgrade(state(3), 'pb', 0).ok).toBe(true);
  });
});

/**
 * v2 G7a (owner 2026-12-03: miners and the collector in one dock). The Mining Dock holds the world's Prospectors and,
 * from its third level, does what the old Derrick satellite did (its hold and its speed).
 */
describe('the Mining Dock', () => {
  it('is an Astera building from KM 1 with 5 upgradable levels, 1 Prospector per planet, rising hold, and Derrick speed from level 3', () => {
    expect(isAsteraBuilding('MINING_DOCK')).toBe(true);
    expect(limitAt('MINING_DOCK', 0)).toBe(0);
    expect(limitAt('MINING_DOCK', 1)).toBe(1);
    expect(levelsOf('MINING_DOCK').map((l) => l.km)).toEqual([1, 3, 5, 7, 9]);
    expect([0, 1, 2, 3, 4, 5].map(miningDockCraft)).toEqual([0, 1, 1, 1, 1, 1]);
    expect([0, 1, 2, 3, 4, 5].map(miningDockHold)).toEqual([0, 700, 4_500, 12_000, 18_000, 25_000]);
    expect([2, 3].map(miningDockDerrick)).toEqual([false, true]);
  });

  it('a ready base holds one', () => {
    expect(templateBase(5, 3).filter((i) => i.type === 'MINING_DOCK')).toHaveLength(1);
  });
});
