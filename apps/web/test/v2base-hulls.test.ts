import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import * as hullModel from '../src/v2base/hullModel.js';
import { bakeHull, hullMatrix, smoothNormals } from '../src/v2base/hullModel.js';

/**
 * S1 (notebook, owner 2026-12-04): the raid's ships are the galaxy's own hulls in 3D, turning smoothly with wings
 * level (owner 2026-12-11: no banking/roll sway), the same size the pictures were (inside a circle one unit across).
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

/** Owner 2026-12-11: "Bazı gemilerde sağa sola sallanma animasyonu var. Salıncak gibi sallanıyorlar. Bu animasyonu istemiyorum." */
describe('ships fly level without banking sway (owner 2026-12-11)', () => {
  it('removes banking logic from hullModel so ships never roll when turning', () => {
    expect('Banking' in hullModel).toBe(false);
    expect('BANK_MOST' in hullModel).toBe(false);
  });

  it('keeps both wings level at every heading', () => {
    for (const yaw of [0, 0.7, Math.PI / 2, Math.PI, -1.2]) {
      const m = hullMatrix(new THREE.Matrix4(), 3, 2, -4, yaw, 1.5);
      const rightWing = new THREE.Vector3(0.5, 0, 0).applyMatrix4(m);
      const leftWing = new THREE.Vector3(-0.5, 0, 0).applyMatrix4(m);
      expect(rightWing.y).toBeCloseTo(2, 5);
      expect(leftWing.y).toBeCloseTo(2, 5);
    }
  });
});

describe("a hull's place", () => {
  it('stands at its spot, sized, its nose along its heading', () => {
    const m = hullMatrix(new THREE.Matrix4(), 3, 2, -4, Math.PI / 2, 1.5);
    const nose = new THREE.Vector3(0, 0, 0.5).applyMatrix4(m);
    expect(nose.x).toBeCloseTo(3 + 0.75, 5);
    expect(nose.y).toBeCloseTo(2, 5);
    expect(nose.z).toBeCloseTo(-4, 5);
  });

  it('pitches the nose downward without rolling the wings', () => {
    const m = hullMatrix(new THREE.Matrix4(), 0, 2, 0, 0, 1, 0.35);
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
