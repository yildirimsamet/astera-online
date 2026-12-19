import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bakeHull, smoothNormals } from '../src/v2base/hullModel.js';

/**
 * Optimisation 2026-12-18 (docs/v2-optimizasyon-plani-2026-12-15.md): baking a packed hull costs ~3.4 s of a
 * 4×-throttled battle opening, and every opening baked every model again. A model is baked once; each caller still gets
 * its own copy, so one screen disposing its hull never touches another's.
 */
const hullScene = (): THREE.Object3D => {
  const scene = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1, 4, 12), new THREE.MeshStandardMaterial());
  mesh.position.set(3, -1, 2);
  mesh.rotation.set(0.2, 0.5, 0);
  scene.add(mesh);
  return scene;
};
const numbers = (g: THREE.BufferGeometry, name: string) => Array.from(g.getAttribute(name).array);

afterEach(() => { vi.restoreAllMocks(); });

describe('a hull baked once per model', () => {
  it('gives the same numbers the second time as a fresh bake', () => {
    const scene = hullScene();
    bakeHull(scene, '-x');
    const again = bakeHull(scene, '-x');
    const fresh = bakeHull(hullScene(), '-x');
    expect(numbers(again.geometry, 'position')).toEqual(numbers(fresh.geometry, 'position'));
    expect(numbers(again.geometry, 'normal')).toEqual(numbers(fresh.geometry, 'normal'));
    expect(again.geometry.boundingSphere?.radius).toBe(fresh.geometry.boundingSphere?.radius);
    expect(again.material).toBe(bakeHull(scene, '-x').material);
  });

  it('hands each caller its own copy', () => {
    const scene = hullScene();
    const one = bakeHull(scene, '+z');
    const two = bakeHull(scene, '+z');
    expect(two.geometry).not.toBe(one.geometry);
    const before = numbers(two.geometry, 'position');
    const corners = numbers(two.geometry, 'aSmooth');
    one.geometry.getAttribute('position').setX(0, 99);
    one.geometry.getAttribute('aSmooth').setX(0, 99);
    one.geometry.dispose();
    expect(numbers(two.geometry, 'position')).toEqual(before);
    expect(numbers(bakeHull(scene, '+z').geometry, 'aSmooth')).toEqual(corners);
  });

  it('bakes each facing and pose on its own', () => {
    const scene = hullScene();
    const nose = numbers(bakeHull(scene, '-x').geometry, 'position');
    expect(numbers(bakeHull(scene, '+z').geometry, 'position')).not.toEqual(nose);
    expect(numbers(bakeHull(scene, '-x', { height: 0.3, rotation: [10, 0, 0] }).geometry, 'position')).not.toEqual(nose);
  });

  it('carries its corner normals for the border, worked out from the baked hull', () => {
    const { geometry } = bakeHull(hullScene(), '-x');
    const bare = geometry.clone();
    bare.deleteAttribute('aSmooth');
    expect(numbers(geometry, 'aSmooth')).toEqual(Array.from(smoothNormals(bare)));
  });

  it('does not transform the model again for the same facing and pose', () => {
    const scene = hullScene();
    bakeHull(scene, '-x', { height: 0, rotation: [0, 0, 5] });
    const transform = vi.spyOn(THREE.BufferGeometry.prototype, 'applyMatrix4');
    bakeHull(scene, '-x', { height: 0, rotation: [0, 0, 5] });
    expect(transform).not.toHaveBeenCalled();
  });
});
