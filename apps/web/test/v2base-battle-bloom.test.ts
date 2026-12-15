import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BATTLE_BLOOM } from '../src/v2base/BattleBloom.js';

/**
 * Light sources bloom in a battle (review 2026-12-15 D1, owner yes 2026-12-15). Only what is near white — engine
 * cores, muzzle flashes, a blast's first frames, a shield's rim — spills a little light; the hulls, the floor and the UI
 * never do. Tight and dim, so it is light from a source and never the banned soft halo (no-generic-glow-pulse).
 */
describe('v2 battle bloom', () => {
  it('only near-white light blooms, tight and dim', () => {
    expect(BATTLE_BLOOM.luminanceThreshold).toBeGreaterThanOrEqual(0.8);
    expect(BATTLE_BLOOM.intensity).toBeLessThanOrEqual(0.6);
    expect(BATTLE_BLOOM.radius).toBeLessThanOrEqual(0.55);
    expect(BATTLE_BLOOM.levels).toBeLessThanOrEqual(5);
  });

  it('is drawn in a battle only, behind the context guard, and never over the base', () => {
    const layer = readFileSync('src/v2base/SiegeLayer.tsx', 'utf8');
    expect(layer).toContain('<BattleBloom');
    expect(readFileSync('src/v2base/BaseScene.tsx', 'utf8')).not.toContain('Bloom');
    expect(readFileSync('src/v2base/BattleBloom.tsx', 'utf8')).toContain('<ComposerGuard');
  });
});
