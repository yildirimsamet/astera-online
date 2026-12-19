import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BANK_MOST, BANK_ROLL_RATE, Banking, bakeHull, hullMatrix, smoothNormals } from '../src/v2base/hullModel.js';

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

/**
 * BANKING, BACK WITHOUT THE SWING (owner 2026-12-17: "Gemiler hareket ederken o yöne doğru hafif yatıyordu. O özelliği
 * geri getir." — and 2026-12-11: "Salıncak gibi sallanıyorlar. Bu animasyonu istemiyorum."). A ship leans a little into
 * a turn it holds; a heading that only wobbles, or flips side to side, leaves it level or rolls it over slowly.
 */
describe('a ship leaning into its turn, never swinging (owner 2026-12-17)', () => {
  const run = (bank: Banking, yawAt: (t: number) => number, seconds: number, from = 0): number[] => {
    const out: number[] = [];
    for (let i = 1; i <= Math.round(seconds * 30); i++) out.push(bank.lean(1, yawAt(from + i / 30), 1 / 30));
    return out;
  };

  it('stays level flying straight', () => {
    const bank = new Banking();
    for (const l of run(bank, () => 0.4, 1)) expect(l).toBeCloseTo(0, 6);
  });

  it('leans gently into a turn it holds, left one way and right the other, never past the most', () => {
    const left = run(new Banking(), (t) => t * 1.5, 1.5).at(-1) ?? 0;
    const right = run(new Banking(), (t) => -t * 1.5, 1.5).at(-1) ?? 0;
    expect(left).toBeGreaterThan(0.12);
    expect(right).toBeLessThan(-0.12);
    const hard = run(new Banking(), (t) => t * 6, 3);
    expect(Math.max(...hard)).toBeLessThanOrEqual(BANK_MOST + 1e-9);
    expect(hard.at(-1)).toBeCloseTo(BANK_MOST, 2);
    // "hafif": a slight lean, under 20 degrees.
    expect(BANK_MOST).toBeLessThan((20 * Math.PI) / 180);
  });

  it('does not rock on a heading that only wobbles (a ship steering round its neighbours)', () => {
    const wobble = run(new Banking(), (t) => 0.12 * Math.sin(t * 2 * Math.PI * 2.5), 3);
    for (const l of wobble) expect(Math.abs(l)).toBeLessThan(0.02);
  });

  it('rolls over slowly when a turn flips side, never snapping from one wing to the other', () => {
    const bank = new Banking();
    const into = run(bank, (t) => t * 3, 2);
    const back = run(bank, (t) => 6 - (t - 2) * 3, 2, 2);
    const all = [...into, ...back];
    for (let i = 1; i < all.length; i++) expect(Math.abs((all[i] ?? 0) - (all[i - 1] ?? 0))).toBeLessThanOrEqual(BANK_ROLL_RATE / 30 + 1e-9);
    expect(back.at(-1) ?? 0).toBeLessThan(-0.12);
  });

  it('turns the short way across the half turn and comes level again when the turn ends', () => {
    const bank = new Banking();
    const over = run(bank, (t) => Math.atan2(Math.sin(Math.PI - 0.6 + t * 1.5), Math.cos(Math.PI - 0.6 + t * 1.5)), 0.8);
    expect(over.at(-1) ?? 0).toBeGreaterThan(0.05);
    const settle = run(bank, () => Math.PI - 0.6 + 1.2, 3);
    expect(Math.abs(settle.at(-1) ?? 1)).toBeLessThan(0.01);
  });

  it('forgets a ship that is gone', () => {
    const bank = new Banking();
    run(bank, (t) => t * 3, 1);
    bank.keep(new Set([2]));
    expect(bank.lean(1, 5, 1 / 30)).toBeCloseTo(0, 6);
  });

  it('a lean drops the wing on the side it turns to (a growing heading turns towards +x)', () => {
    const m = hullMatrix(new THREE.Matrix4(), 0, 0, 0, 0, 1, 0, 0.25);
    expect(new THREE.Vector3(0.5, 0, 0).applyMatrix4(m).y).toBeLessThan(0);
    expect(new THREE.Vector3(-0.5, 0, 0).applyMatrix4(m).y).toBeGreaterThan(0);
  });

  it('keeps both wings level at every heading with no lean', () => {
    for (const yaw of [0, 0.7, Math.PI / 2, Math.PI, -1.2]) {
      const m = hullMatrix(new THREE.Matrix4(), 3, 2, -4, yaw, 1.5);
      expect(new THREE.Vector3(0.5, 0, 0).applyMatrix4(m).y).toBeCloseTo(2, 5);
      expect(new THREE.Vector3(-0.5, 0, 0).applyMatrix4(m).y).toBeCloseTo(2, 5);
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
