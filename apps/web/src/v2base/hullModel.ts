import * as THREE from 'three';
import { posedCraft, type CraftPose, type Facing } from '../galaxy/model.js';
import { moveNumbers, type Renumbering } from './renumber.js';

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh;

/** Loaded scenes stay the same object while cached, so a weak scene key shares the bake. */
/** `fit`: from the model's own space to the baked hull's, for what is fastened to it. */
interface Baked { geometry: THREE.BufferGeometry; material: THREE.Material; fit: THREE.Matrix4 }
const BAKED = new WeakMap<THREE.Object3D, Map<string, Baked>>();

/**
 * THE RAID'S SHIPS IN 3D (S1, notebook; owner 2026-12-04 "oha, ne güzel yapmışlar"): the galaxy's own hulls,
 * baked once into one geometry each, nose along +z, centred, inside a circle one unit across, the size the baked
 * pictures had, so `SHIP_SIZE` sizes them the same.
 */
export function bakeHull(scene: THREE.Object3D, facing: Facing, pose?: CraftPose): Baked {
  // Baked once per model, facing and pose (optimisation 2026-12-18: ~3.4 s of a 4×-throttled battle opening went on
  // baking the same packed hulls again); each caller gets its own copy, so disposing one never touches another.
  const key = JSON.stringify([facing, pose ?? null]);
  let byPose = BAKED.get(scene);
  if (!byPose) BAKED.set(scene, byPose = new Map<string, Baked>());
  let baked = byPose.get(key);
  if (!baked) byPose.set(key, baked = bakeOnce(scene, facing, pose));
  return { ...baked, geometry: baked.geometry.clone() };
}

function meshOf(scene: THREE.Object3D): THREE.Mesh {
  const meshes: THREE.Mesh[] = [];
  scene.traverse((node) => { if (isMesh(node)) meshes.push(node); });
  if (!meshes[0]) throw new Error('A hull without a mesh');
  return meshes[0];
}

function bakeOnce(scene: THREE.Object3D, facing: Facing, pose?: CraftPose): Baked {
  const craft = posedCraft(scene, facing, pose);
  craft.updateWorldMatrix(true, true);
  const mesh = meshOf(craft);
  const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const centre = (geometry.boundingBox ?? new THREE.Box3()).getCenter(new THREE.Vector3());
  geometry.translate(-centre.x, -centre.y, -centre.z);
  const p = geometry.getAttribute('position');
  let far = 0;
  for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getZ(i)));
  const size = far > 0 ? 0.5 / far : 1;
  geometry.scale(size, size, size);
  geometry.computeBoundingSphere();
  // The border's corner normals (`smoothNormals`), worked out once with the bake rather than at every battle opening.
  geometry.setAttribute('aSmooth', new THREE.BufferAttribute(smoothNormals(geometry), 3));
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!material) throw new Error('A hull without a material');
  scene.updateWorldMatrix(true, true);
  const original = meshOf(scene);
  const fit = new THREE.Matrix4().makeScale(size, size, size).multiply(new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z))
    .multiply(mesh.matrixWorld).multiply(new THREE.Matrix4().copy(original.matrixWorld).invert());
  return { geometry, material, fit };
}

/**
 * BANKING (owner 2026-12-17: "hareket ederken o yöne doğru hafif yatıyordu, geri getir"), without the swing that took
 * it out on 2026-12-11 ("Salıncak gibi sallanıyorlar"): a ship leans a little into a turn it holds. How fast its
 * heading turns is smoothed over a third of a second, so steering round a neighbour, which turns it this way and back
 * several times a second, averages out; a turn slower than `BANK_DEAD` leans nothing; and the roll itself turns at
 * most `BANK_ROLL_RATE`, so a turn that flips side rolls the ship over in about a second instead of snapping it.
 */
export const BANK_MOST = 0.3;
export const BANK_ROLL_RATE = 0.4;
const BANK_DEAD = 0.8;
const BANK_PER_TURN = 0.3;
const BANK_SMOOTH = 0.5;
const BANK_EASE = 4;

export class Banking {
  private at = new Map<number, { yaw: number; turn: number; lean: number }>();

  /** The lean (radians, + drops the +x wing) of ship `idx` now that its heading is `yaw`, `seconds` after the last. */
  lean(idx: number, yaw: number, seconds: number): number {
    const was = this.at.get(idx);
    if (!was || seconds <= 0) {
      this.at.set(idx, { yaw, turn: was?.turn ?? 0, lean: was?.lean ?? 0 });
      return was?.lean ?? 0;
    }
    const now = Math.atan2(Math.sin(yaw - was.yaw), Math.cos(yaw - was.yaw)) / seconds;
    const turn = was.turn + (now - was.turn) * (1 - Math.exp(-seconds / BANK_SMOOTH));
    const want = Math.sign(turn) * Math.min(BANK_MOST, Math.max(0, Math.abs(turn) - BANK_DEAD) * BANK_PER_TURN);
    const eased = (want - was.lean) * (1 - Math.exp(-BANK_EASE * seconds));
    const most = BANK_ROLL_RATE * seconds;
    const lean = was.lean + Math.max(-most, Math.min(most, eased));
    this.at.set(idx, { yaw, turn, lean });
    return lean;
  }

  /** Only the ships still flying are remembered. */
  keep(alive: ReadonlySet<number>): void {
    for (const idx of this.at.keys()) if (!alive.has(idx)) this.at.delete(idx);
  }
}

/**
 * A HULL UNDER THRUST (owner 2026-12-31: "uçuş kalitesi"; GF-07): picking up speed its nose dips, braking it lifts, and at
 * a steady pace it flies level. It follows how far the pace has run ahead of its own third-of-a-second average, so the
 * small shoves of a crowd cancel out, and it tips at most `SURGE_RATE`: no rocking (owner 2026-12-11).
 */
export const SURGE_MOST = 0.14;
const SURGE_SMOOTH = 0.35;
const SURGE_PER_PACE = 0.08;
const SURGE_RATE = 0.5;

export class Surge {
  private readonly at = new Map<number, { mean: number; pitch: number }>();

  /** Nose down (radians, up when negative) of ship `idx` now that it makes `pace` tiles a second, `seconds` after the last. */
  pitch(idx: number, pace: number, seconds: number): number {
    const was = this.at.get(idx) ?? { mean: pace, pitch: 0 };
    const mean = was.mean + (pace - was.mean) * (1 - Math.exp(-seconds / SURGE_SMOOTH));
    const want = Math.max(-SURGE_MOST, Math.min(SURGE_MOST, (pace - mean) * SURGE_PER_PACE));
    const most = SURGE_RATE * seconds;
    const pitch = was.pitch + Math.max(-most, Math.min(most, want - was.pitch));
    this.at.set(idx, { mean, pitch });
    return pitch;
  }

  /** The battle numbered its ships anew (`numbersAtStart`): each keeps its own flight. */
  renumber(moved: Renumbering): void { moveNumbers(this.at, moved); }

  /** Only the ships still flying are remembered. */
  keep(alive: ReadonlySet<number>): void {
    for (const idx of this.at.keys()) if (!alive.has(idx)) this.at.delete(idx);
  }
}

/** The places taken in each model's draws this frame: a ship in stealth takes one in its cloak's alone, any other in its hull's and border's. */
export class HullSlots {
  private readonly plain = new Map<string, number>();
  private readonly cloaked = new Map<string, number>();
  /** The next free place, or null when the draw is full (`most`). */
  take(model: string, cloaked: boolean, most: number): number | null {
    const next = this.taken(model, cloaked);
    if (next >= most) return null;
    (cloaked ? this.cloaked : this.plain).set(model, next + 1);
    return next;
  }
  taken(model: string, cloaked: boolean): number { return (cloaked ? this.cloaked : this.plain).get(model) ?? 0; }
  clear(): void { this.plain.clear(); this.cloaked.clear(); }
}

const TURN = new THREE.Quaternion();
const EULER = new THREE.Euler(0, 0, 0, 'YXZ');
const AT = new THREE.Vector3();
const SIZE = new THREE.Vector3();

/** A hull at (x, h, z), its nose along `yaw` (from +z towards +x), `size` across, leaning `lean` into its turn (`Banking`). */
export function hullMatrix(out: THREE.Matrix4, x: number, h: number, z: number, yaw: number, size: number, pitch = 0, lean = 0): THREE.Matrix4 {
  // A positive pitch drops the nose. A growing heading turns towards +x, so that wing drops: a turn about the nose that takes +x down.
  TURN.setFromEuler(EULER.set(pitch, yaw, -lean));
  return out.compose(AT.set(x, h, z), TURN, SIZE.set(size, size, size));
}

/**
 * One normal per corner, the average of every face meeting there (vertices at the same place, to 0.1 mm): the black
 * border is the hull pushed out along these, so it stays closed where hard edges split the hull's own normals.
 */
export function smoothNormals(geometry: THREE.BufferGeometry): Float32Array {
  const p = geometry.getAttribute('position');
  const n = geometry.getAttribute('normal');
  const count = p.count;
  // Optimisation 2026-12-18: places found in a numeric hash table instead of a string key and a vector each; the same
  // sums in the same order, so the numbers match the first version exactly (v2base-smooth-normals.test.ts).
  const keys = new Float64Array(count * 3);
  const groupOf = new Int32Array(count);
  const sums = new Float64Array(count * 3);
  let size = 16;
  while (size < count * 2) size *= 2;
  /** For each filled cell, the first vertex at that place. */
  const table = new Int32Array(size).fill(-1);
  let groups = 0;
  for (let i = 0; i < count; i++) {
    const x = Math.round(p.getX(i) * 1e4);
    const y = Math.round(p.getY(i) * 1e4);
    const z = Math.round(p.getZ(i) * 1e4);
    keys[i * 3] = x;
    keys[i * 3 + 1] = y;
    keys[i * 3 + 2] = z;
    let cell = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791)) & (size - 1);
    let group = -1;
    while (group < 0) {
      const first = table[cell] ?? -1;
      if (first < 0) {
        table[cell] = i;
        group = groups++;
      } else if (keys[first * 3] === x && keys[first * 3 + 1] === y && keys[first * 3 + 2] === z) {
        group = groupOf[first] ?? 0;
      } else {
        cell = (cell + 1) & (size - 1);
      }
    }
    groupOf[i] = group;
    sums[group * 3] = (sums[group * 3] ?? 0) + n.getX(i);
    sums[group * 3 + 1] = (sums[group * 3 + 1] ?? 0) + n.getY(i);
    sums[group * 3 + 2] = (sums[group * 3 + 2] ?? 0) + n.getZ(i);
  }
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const g = (groupOf[i] ?? 0) * 3;
    const x = sums[g] ?? 0;
    const y = sums[g + 1] ?? 0;
    const z = sums[g + 2] ?? 0;
    // As `Vector3.normalize`: a zero sum stays zero.
    const inverse = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    out[i * 3] = x * inverse;
    out[i * 3 + 1] = y * inverse;
    out[i * 3 + 2] = z * inverse;
  }
  return out;
}
