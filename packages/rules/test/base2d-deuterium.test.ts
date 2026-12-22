import { describe, expect, it } from 'vitest';
import { COC_BUILDINGS, levelsOf, limitAt, starterBase, storageCapacity } from '../src/base2d/index.js';

/**
 * DEUTERIUM FROM THE START (owner 2026-12-03: "döteryum rafineri daha çabuk eklenmeli, yoksa uzun süre savaş
 * yapamazlar"). Every raid burns it, so a new base opens with some, the Command Center keeps a little from KM 1,
 * and the drill is built at KM 2; CoC's own ladder (KM 7) carries on from there.
 */
describe('deuterium early on', () => {
  it('a new base has fuel for its first raids, and room for it', () => {
    const base = starterBase(0).econ;
    expect(base.resources.DEUTERIUM).toBe(50);
    expect(storageCapacity(base).DEUTERIUM).toBe(100);
  });

  it('the Command Center keeps more at every level, up to CoC’s own', () => {
    const kept = levelsOf('COMMAND_CENTER').map((l) => l.storage?.DEUTERIUM ?? 0);
    expect(kept).toHaveLength(10);
    for (let i = 1; i < kept.length; i++) expect(kept[i]).toBeGreaterThan(kept[i - 1]!);
    expect(kept[6]).toBe(COC_BUILDINGS.COMMAND_CENTER.levels[6]!.storage!.DEUTERIUM);
    // The rest of the Command Center is CoC's, but for its hp (BUILDING_HP_TUNE, owner 2026-12-16).
    expect(levelsOf('COMMAND_CENTER').map(({ storage: _s, hp: _h, ...l }) => l)).toEqual(COC_BUILDINGS.COMMAND_CENTER.levels.map(({ storage: _s, hp: _h, ...l }) => l));
  });

  it('one drill from KM 2, its first levels before CoC’s seven', () => {
    expect(limitAt('DEUTERIUM_DRILL', 1)).toBe(0);
    for (const km of [2, 3, 4, 5]) expect(limitAt('DEUTERIUM_DRILL', km)).toBe(1);
    // KM 6's ships burn far more than one drill makes (owner 2026-12-22: "KM6'ya ikinci sondaj").
    for (const km of [6, 7, 8]) expect(limitAt('DEUTERIUM_DRILL', km)).toBe(2);
    expect(limitAt('DEUTERIUM_DRILL', 10)).toBe(3);
    const ladder = levelsOf('DEUTERIUM_DRILL');
    expect(ladder.map((l) => l.level)).toEqual(Array.from({ length: 10 }, (_, i) => i + 1));
    expect(ladder[0]?.km).toBe(2);
    expect(ladder.slice(3).map((l) => l.perHour)).toEqual(COC_BUILDINGS.DEUTERIUM_DRILL.levels.map((l) => l.perHour));
    for (let i = 1; i < ladder.length; i++) {
      expect(ladder[i]!.km).toBeGreaterThanOrEqual(ladder[i - 1]!.km);
      for (const k of ['cost', 'seconds', 'hp', 'perHour', 'collectorMax'] as const) expect(ladder[i]![k], `${k} at ${String(i + 1)}`).toBeGreaterThan(ladder[i - 1]![k]!);
    }
  });
});
