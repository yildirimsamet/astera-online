import { describe, expect, it } from 'vitest';
import {
  COC_BUILDINGS,
  COC_COUNTS_PER_KM,
  COC_GLOBALS,
  COC_LOOT_PER_KM,
  COC_TRAPS,
  COC_VERSION,
} from '../src/base2d/cocData.generated.js';

/**
 * v2 STEP 1.2 (plan §10.4, EN-20). Astera v2 copies Clash of Clans' own numbers (owner
 * 2026-12-02: verbatim for now). The generated table must be complete and internally sane,
 * so a bad regeneration fails here rather than in a player's base.
 */
const BUILDING_IDS = ['COMMAND_CENTER', 'ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL', 'ALLOY_STORAGE',
  'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE', 'SHIPYARD', 'FLEET_HANGAR', 'CLAN_HANGAR', 'RESEARCH_LAB', 'BUILDER_DOCK',
  'ENERGY_WALL', 'BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON'];
const TRAP_IDS = ['PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP'];
const KMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe('base2d CoC data', () => {
  it('names its source and holds every plan building and trap', () => {
    expect(COC_VERSION).toBe('18.350.7');
    expect(Object.keys(COC_BUILDINGS).sort()).toEqual([...BUILDING_IDS].sort());
    expect(Object.keys(COC_TRAPS).sort()).toEqual([...TRAP_IDS].sort());
  });

  it('every level is numbered from 1, unlocks no earlier than the one before, and costs a whole non-negative amount', () => {
    for (const [id, b] of [...Object.entries(COC_BUILDINGS), ...Object.entries(COC_TRAPS)]) {
      b.levels.forEach((lvl, i) => {
        expect(lvl.level, id).toBe(i + 1);
        expect(Number.isSafeInteger(lvl.cost) && lvl.cost >= 0, `${id} ${String(lvl.level)}`).toBe(true);
        expect(Number.isSafeInteger(lvl.seconds) && lvl.seconds >= 0).toBe(true);
        if (i > 0) expect(lvl.km, `${id} ${String(lvl.level)}`).toBeGreaterThanOrEqual(b.levels[i - 1]!.km);
      });
    }
  });

  it('matches the CoC rows the plan was checked against (spot values)', () => {
    expect(COC_BUILDINGS.COMMAND_CENTER.footprint).toBe(4);
    expect(COC_BUILDINGS.COMMAND_CENTER.levels[1]).toMatchObject({ level: 2, cost: 1000, resource: 'ALLOY', seconds: 10, hp: 800 });
    expect(COC_BUILDINGS.ALLOY_REFINERY.levels[0]).toMatchObject({ cost: 150, perHour: 200, collectorMax: 1000, hp: 75 });
    expect(COC_BUILDINGS.FLEET_HANGAR.levels.map((l) => l.housing)).toEqual([20, 30, 35, 40, 45, 50, 55, 60]);
    expect(COC_GLOBALS.SPEED_UP_DIAMOND_COST_1_HOUR).toBe(20);
    expect(COC_GLOBALS.RESOURCE_PRODUCTION_LOOT_PERCENTAGE).toBe(50);
    expect(COC_GLOBALS.RESOURCE_PRODUCTION_LOOT_PERCENTAGE_DARK_ELIXIR).toBe(75);
  });

  it('building counts never fall as the Command Center rises', () => {
    for (const id of [...BUILDING_IDS, ...TRAP_IDS]) {
      const counts = KMS.map((km) => COC_COUNTS_PER_KM[km]?.[id] ?? 0);
      counts.forEach((n, i) => { if (i > 0) expect(n, `${id} at KM ${String(i + 1)}`).toBeGreaterThanOrEqual(counts[i - 1]!); });
    }
    expect(COC_COUNTS_PER_KM[1]?.COMMAND_CENTER).toBe(1);
  });

  it('plan §3.2 invariant: the next Command Center always fits in the storage the current one allows', () => {
    for (const km of KMS.slice(0, -1)) {
      const next = COC_BUILDINGS.COMMAND_CENTER.levels[km]!;
      const storages = COC_COUNTS_PER_KM[km]?.ALLOY_STORAGE ?? 0;
      const best = Math.max(0, ...COC_BUILDINGS.ALLOY_STORAGE.levels.filter((l) => l.km <= km).map((l) => l.storage?.ALLOY ?? 0));
      const inside = COC_BUILDINGS.COMMAND_CENTER.levels[km - 1]!.storage?.ALLOY ?? 0;
      expect(next.cost, `KM ${String(km)} → ${String(km + 1)}`).toBeLessThanOrEqual(storages * best + inside);
    }
  });

  it('loot shares and caps exist for every Command Center level', () => {
    for (const km of KMS) {
      const loot = COC_LOOT_PER_KM[km];
      expect(loot, `KM ${String(km)}`).toBeDefined();
      expect(loot!.storagePercent).toBeGreaterThan(0);
      expect(loot!.storageCap).toBeGreaterThan(0);
    }
  });
});
