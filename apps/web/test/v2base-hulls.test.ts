import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Banking, BANK_MOST, bakeHull, hullMatrix, smoothNormals } from '../src/v2base/hullModel.js';

/**
 * S1 (notebook, owner 2026-12-04): the raid's ships are the galaxy's own hulls in 3D, turning smoothly and leaning
 * into their turns, the same size the pictures were (inside a circle one unit across).
 */
const isMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh;
const longAlongMinusX = (): THREE.Object3D => {
  const scene = new THREE.Group();
  // 4 long (x), 1 wide (z), 0.5 tall, standing off the origin: a hull authored nose to -x.
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 0.5, 1), new THREE.MeshStandardMaterial());
  mesh.position.set(10, 3, -2);
  scene.add(mesh);
  return scene;
};

const extent = (g: THREE.BufferGeometry) => {
  g.computeBoundingBox();
  const box = g.boundingBox ?? new THREE.Box3();
  return { size: box.getSize(new THREE.Vector3()), centre: box.getCenter(new THREE.Vector3()) };
};

describe('a hull baked for the raid', () => {
  it('lies nose along +z, centred, inside a circle one unit across', () => {
    const { geometry } = bakeHull(longAlongMinusX(), '-x');
    const { size, centre } = extent(geometry);
    expect(size.z).toBeGreaterThan(size.x * 3);
    expect(centre.x).toBeCloseTo(0, 5);
    expect(centre.z).toBeCloseTo(0, 5);
    expect(centre.y).toBeCloseTo(0, 5);
    const p = geometry.getAttribute('position');
    let far = 0;
    for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getZ(i)));
    expect(far).toBeCloseTo(0.5, 5);
  });

  it('keeps the model it was given untouched', () => {
    const scene = longAlongMinusX();
    const mesh = scene.children[0];
    if (!mesh || !isMesh(mesh)) throw new Error('no mesh');
    const before = mesh.geometry.getAttribute('position').array.slice();
    bakeHull(scene, '-x');
    expect(mesh.geometry.getAttribute('position').array).toEqual(before);
  });
});

describe('a ship leaning into its turn', () => {
  it('stays level flying straight', () => {
    const bank = new Banking();
    for (let i = 0; i < 30; i++) expect(bank.lean(1, 0.4, 1 / 30)).toBeCloseTo(0, 6);
  });

  it('leans one way turning left and the other turning right, and never past the most', () => {
    const left = new Banking();
    const right = new Banking();
    let l = 0;
    let r = 0;
    for (let i = 0; i <= 30; i++) {
      l = left.lean(1, i * 0.2, 1 / 30);
      r = right.lean(1, -i * 0.2, 1 / 30);
    }
    expect(l).toBeGreaterThan(0.1);
    expect(r).toBeLessThan(-0.1);
    expect(Math.abs(l)).toBeLessThanOrEqual(BANK_MOST);
    const hard = new Banking();
    let h = 0;
    for (let i = 0; i <= 60; i++) h = hard.lean(1, i * 3, 1 / 30);
    expect(h).toBeCloseTo(BANK_MOST, 3);
  });

  it('turns the short way across the half turn and comes level again when the turn ends', () => {
    const bank = new Banking();
    bank.lean(1, Math.PI - 0.05, 1 / 30);
    // Over the seam: a small left turn, not a whole turn right.
    expect(bank.lean(1, -Math.PI + 0.05, 1 / 30)).toBeGreaterThan(0);
    let settle = 1;
    for (let i = 0; i < 90; i++) settle = bank.lean(1, -Math.PI + 0.05, 1 / 30);
    expect(Math.abs(settle)).toBeLessThan(0.01);
  });

  it('forgets a ship that is gone', () => {
    const bank = new Banking();
    for (let i = 0; i <= 10; i++) bank.lean(1, i * 0.3, 1 / 30);
    bank.keep(new Set([2]));
    expect(bank.lean(1, 5, 1 / 30)).toBeCloseTo(0, 6);
  });
});

describe("a hull's place", () => {
  it('stands at its spot, sized, its nose along its heading', () => {
    const m = hullMatrix(new THREE.Matrix4(), 3, 2, -4, Math.PI / 2, 0, 1.5);
    const nose = new THREE.Vector3(0, 0, 0.5).applyMatrix4(m);
    expect(nose.x).toBeCloseTo(3 + 0.75, 5);
    expect(nose.y).toBeCloseTo(2, 5);
    expect(nose.z).toBeCloseTo(-4, 5);
  });

  it('a lean drops the wing on the side it turns to (a growing heading turns towards +x)', () => {
    const m = hullMatrix(new THREE.Matrix4(), 0, 0, 0, 0, 0.4, 1);
    const turnSide = new THREE.Vector3(0.5, 0, 0).applyMatrix4(m);
    const outside = new THREE.Vector3(-0.5, 0, 0).applyMatrix4(m);
    expect(turnSide.y).toBeLessThan(0);
    expect(outside.y).toBeGreaterThan(0);
  });

  it('pitches the nose downward without rolling the wings when lean is zero', () => {
    const m = hullMatrix(new THREE.Matrix4(), 0, 2, 0, 0, 0, 1, 0.35);
    const nose = new THREE.Vector3(0, 0, 0.5).applyMatrix4(m);
    const rightWing = new THREE.Vector3(0.5, 0, 0).applyMatrix4(m);
    const leftWing = new THREE.Vector3(-0.5, 0, 0).applyMatrix4(m);
    expect(nose.y).toBeLessThan(2);
    expect(rightWing.y).toBeCloseTo(2, 5);
    expect(leftWing.y).toBeCloseTo(2, 5);
  });
});

/** The black border is the hull pushed out along its normals; split normals at hard edges would crack it open. */
describe('a hull\'s border normals', () => {
  it('every corner shared by faces gets one normal, their average, so the pushed-out border stays closed', () => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const smooth = smoothNormals(box);
    const p = box.getAttribute('position');
    expect(smooth.length).toBe(p.count * 3);
    const at = (i: number) => new THREE.Vector3(smooth[i * 3], smooth[i * 3 + 1], smooth[i * 3 + 2]);
    for (let i = 0; i < p.count; i++) {
      const corner = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
      expect(at(i).length()).toBeCloseTo(1, 5);
      // A cube's corner normal points out along its diagonal, whichever face the vertex came from.
      expect(at(i).dot(corner.clone().normalize())).toBeCloseTo(1, 5);
    }
  });
});
