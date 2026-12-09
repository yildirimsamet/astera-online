import { describe, expect, it } from 'vitest';
import { materialTone } from '../src/v2base/BuildingModels.js';

/**
 * Owner 2026-12-09, the asset pipeline: its models are authored for the game's own light (judged in the Asset Lab), so
 * the game draws them as made; only agy's older models keep the paint and neon correction they were tuned with.
 */
describe('how the game tones a building material', () => {
  it('draws a pipeline palette as authored', () => {
    expect(materialTone('palette.command_center')).toEqual({ paint: 1, neon: 1 });
  });

  it("keeps the older models' correction", () => {
    expect(materialTone('bld_metal')).toEqual({ paint: 0.85, neon: 3 });
  });
});
