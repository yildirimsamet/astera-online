import { describe, expect, it } from 'vitest';
import { collectorResource, collectorsFullAt, levelsOf, settleBaseAt, starterBase, type BaseBuilding, type BaseState } from '../src/base2d/index.js';

const HOUR = 3_600_000;
const T0 = Date.parse('2026-12-24T12:00:00.000Z');
const base = (buildings: BaseBuilding[], boostUntil = 0): BaseState => ({ ...starterBase(T0).econ, buildings, settledAt: T0, collectedAt: T0, boostUntil });
const max = (b: BaseBuilding): number => levelsOf(b.type)[b.level - 1]!.collectorMax!;
const allFull = (s: BaseState): boolean => s.buildings.filter((b) => collectorResource(b.type) !== undefined && b.level > 0).every((b) => (b.stockUnits ?? 0) >= max(b) * HOUR - 1);

/** The moment the last collector is full: what "your refineries are full" is set to on the phone (owner 2026-12-24). */
describe('collectorsFullAt', () => {
  it('is the moment settling fills the last collector, and not a minute earlier', () => {
    for (const boostUntil of [0, T0 + HOUR]) {
      const s = base([
        { id: 'a', type: 'ALLOY_REFINERY', level: 1 },
        { id: 'c', type: 'CRYSTAL_EXTRACTOR', level: 2, stockUnits: 100 * HOUR },
      ], boostUntil);
      const at = collectorsFullAt(s)!;
      expect(allFull(settleBaseAt(s, at))).toBe(true);
      expect(allFull(settleBaseAt(s, at - 60_000))).toBe(false);
    }
  });

  it('has no answer without a working collector, when all are full, or when they stop first', () => {
    expect(collectorsFullAt(base([{ id: 'cc', type: 'COMMAND_CENTER', level: 1 }]))).toBeNull();
    expect(collectorsFullAt(base([{ id: 'a', type: 'ALLOY_REFINERY', level: 0, upgradeEndsAt: T0 + HOUR }]))).toBeNull();
    const full: BaseBuilding = { id: 'a', type: 'ALLOY_REFINERY', level: 1 };
    expect(collectorsFullAt(base([{ ...full, stockUnits: max(full) * HOUR }]))).toBeNull();
    expect(collectorsFullAt({ ...base([full]), collectedAt: T0 - 23 * HOUR })).toBeNull();
  });

  it('leaves out a collector under upgrade: it makes nothing until it is done', () => {
    const a: BaseBuilding = { id: 'a', type: 'ALLOY_REFINERY', level: 1 };
    expect(collectorsFullAt(base([a, { id: 'c', type: 'CRYSTAL_EXTRACTOR', level: 1, upgradeEndsAt: T0 + 9 * HOUR }]))).toBe(collectorsFullAt(base([a])));
  });
});
