import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * No post-processing over a battle (owner 2026-12-15: "gezegenin üstüne sis/pus çöküyor ... kaldır onu"). The bloom's
 * composer lifted the whole picture about a quarter brighter, a white haze over the base; the battle draws straight.
 */
describe('v2 battle: no haze', () => {
  it('mounts no bloom or effect composer over a battle or the base', () => {
    for (const f of ['src/v2base/SiegeLayer.tsx', 'src/v2base/BaseScene.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toContain('Bloom');
      expect(src, f).not.toContain('EffectComposer');
    }
    expect(existsSync('src/v2base/BattleBloom.tsx')).toBe(false);
  });
});
