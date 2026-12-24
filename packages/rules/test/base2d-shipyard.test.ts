import { describe, expect, it } from 'vitest';
import { SHIPS, SHIP_TYPES, levelsOf, limitAt } from '../src/base2d/index.js';

/** Owner 2026-12-22 (D4-2, "Boş seviyeleri kaldır"): a player never pays for a Shipyard level that opens no ship. */
describe('the Shipyard ladder', () => {
  const levels = levelsOf('SHIPYARD');

  it('opens at least one ship at every level', () => {
    for (const { level } of levels) expect(SHIP_TYPES.filter((s) => SHIPS[s].shipyardLevel === level), `level ${String(level)}`).not.toEqual([]);
  });

  it('opens each ship at the Command Center level the ship is meant for', () => {
    for (const s of SHIP_TYPES) expect(levels[SHIPS[s].shipyardLevel - 1]?.km, s).toBe(SHIPS[s].unlockKm);
  });

  it('keeps the price and time of every level that stays, numbered without a gap', () => {
    expect(levels.map((l) => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(levels.map((l) => l.cost)).toEqual([100, 500, 20_000, 120_000, 270_000, 600_000, 1_000_000, 1_400_000, 2_600_000, 3_700_000]);
    expect(levels.map((l) => l.seconds)).toEqual([10, 15, 7_200, 14_400, 21_600, 43_200, 86_400, 129_600, 172_800, 345_600]);
  });

  it('is one building, so its level is the base’s', () => {
    expect(limitAt('SHIPYARD', 10)).toBe(1);
  });
});
