import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * THE BASE'S WORK HAS ITS OWN SOUNDS (owner 2026-12-07: "tıs tıs tıs … hem uzun sürüyor, hem sinir bozucu"): a building
 * set down lands with a heavy plate, work begun (upgrade, train, finish) strikes metal, a repair clicks a tool. The long
 * synthesized weld is gone from the base; it stays only for the prologue's patch.
 */
describe('the base work sounds', () => {
  it.each(['place', 'build', 'repair'])('ships %s as a short file the mixer loads', (cue) => {
    expect(existsSync(`public/assets/audio/premium/${cue}-v1.mp3`)).toBe(true);
  });
  it('plays no weld anywhere on the base', () => {
    for (const file of ['src/v2base/V2Shell.tsx', 'src/v2base/useCleared.ts']) {
      expect(readFileSync(file, 'utf8'), file).not.toContain("playSound('weld'");
    }
  });
});
