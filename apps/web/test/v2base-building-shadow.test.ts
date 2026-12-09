import { describe, expect, it } from 'vitest';
import { shadowMoved } from '../src/v2base/buildingModels.js';

/**
 * Owner 2026-12-09 (M9): "Üs'de … hareketli modellerin gölgeleri hareketi geç takip ediyor. Özellikle turretler."
 * The base's shadows are drawn again only when something standing changes; a gun turning or a dish spinning is such a
 * change, the frame it happens, and a model standing still is not (the shadow pass costs a whole drawing of the base).
 */
describe('the base\'s shadows follow its moving parts', () => {
  it('a part that turned this frame asks for its shadow again; one standing still does not', () => {
    const seen = new Float32Array(16);
    const still = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 4, 0, 2, 1]);
    expect(shadowMoved(seen, still)).toBe(true);
    expect(shadowMoved(seen, still)).toBe(false);
    const turned = still.slice();
    turned[0] = Math.cos(0.01); turned[2] = -Math.sin(0.01); turned[8] = Math.sin(0.01); turned[10] = Math.cos(0.01);
    expect(shadowMoved(seen, turned)).toBe(true);
    expect(shadowMoved(seen, turned)).toBe(false);
  });

  it('a change too small to move a shadow\'s pixel is not a change', () => {
    const seen = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const near = seen.slice();
    near[12] = 1e-7;
    expect(shadowMoved(seen, near)).toBe(false);
  });

  it('more parts than were seen (a building placed) is a change', () => {
    const seen = new Float32Array(16);
    expect(shadowMoved(seen, new Float32Array(32))).toBe(true);
  });
});
