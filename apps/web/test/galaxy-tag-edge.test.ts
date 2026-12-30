import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { tagShift } from '../src/galaxy/tagEdge.js';

/** Design audit 2026-12-30 (B10): "…dk" stood at the left edge, the half of a tag whose thing was off the screen. Whole, or not at all. */
describe('a tag at the edge of the screen', () => {
  const camera = new THREE.PerspectiveCamera(50, 350 / 812, 0.1, 1000);
  camera.position.set(0, 0, 10);
  camera.updateMatrixWorld();
  const size = { width: 350, height: 812 };
  /** The world place seen at `x` pixels from the left. */
  const seenAt = (x: number) => new THREE.Vector3((x / 350) * 2 - 1, 0, 0.5).unproject(camera);
  const shift = (x: number, width = 120) => tagShift(seenAt(x), camera, size, width);

  it('stands where it is while the whole of it is seen', () => { expect(shift(175)).toBe(0); expect(shift(70)).toBe(0); });
  it('is moved in by exactly what would be cut, at either side', () => {
    expect(shift(20)).toBeCloseTo(46, 0);
    expect(shift(330)).toBeCloseTo(-46, 0);
  });
  it('is not there when its thing is off the screen or behind the eye', () => {
    expect([shift(-4), shift(354)]).toEqual([null, null]);
    expect(tagShift(new THREE.Vector3(0, 0, 20), camera, size, 120)).toBeNull();
  });
});
