import * as THREE from 'three';
import { posedCraft, type CraftPose, type Facing } from '../galaxy/model.js';

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => o instanceof THREE.Mesh;

/**
 * THE RAID'S SHIPS IN 3D (S1, notebook; owner 2026-12-04 "oha, ne güzel yapmışlar"): the galaxy's own hulls,
 * baked once into one geometry each, nose along +z, centred, inside a circle one unit across, the size the baked
 * pictures had, so `SHIP_SIZE` sizes them the same.
 */
export function bakeHull(scene: THREE.Object3D, facing: Facing, pose?: CraftPose): { geometry: THREE.BufferGeometry; material: THREE.Material } {
  const craft = posedCraft(scene, facing, pose);
  craft.updateWorldMatrix(true, true);
  const meshes: THREE.Mesh[] = [];
  craft.traverse((node) => { if (isMesh(node)) meshes.push(node); });
  const mesh = meshes[0];
  if (!mesh) throw new Error('A hull without a mesh');
  const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const centre = (geometry.boundingBox ?? new THREE.Box3()).getCenter(new THREE.Vector3());
  geometry.translate(-centre.x, -centre.y, -centre.z);
  const p = geometry.getAttribute('position');
  let far = 0;
  for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getZ(i)));
  if (far > 0) geometry.scale(0.5 / far, 0.5 / far, 0.5 / far);
  geometry.computeBoundingSphere();
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!material) throw new Error('A hull without a material');
  return { geometry, material };
}

const TURN = new THREE.Quaternion();
const EULER = new THREE.Euler(0, 0, 0, 'YXZ');
const AT = new THREE.Vector3();
const SIZE = new THREE.Vector3();

/** A hull at (x, h, z), its nose along `yaw` (from +z towards +x), wings level (owner 2026-12-11: no banking sway), `size` across. */
export function hullMatrix(out: THREE.Matrix4, x: number, h: number, z: number, yaw: number, size: number, pitch = 0): THREE.Matrix4 {
  // A positive pitch drops the nose; roll stays zero so ships never swing side to side as they turn.
  TURN.setFromEuler(EULER.set(pitch, yaw, 0));
  return out.compose(AT.set(x, h, z), TURN, SIZE.set(size, size, size));
}

/**
 * One normal per corner, the average of every face meeting there (vertices at the same place, to 0.1 mm): the black
 * border is the hull pushed out along these, so it stays closed where hard edges split the hull's own normals.
 */
export function smoothNormals(geometry: THREE.BufferGeometry): Float32Array {
  const p = geometry.getAttribute('position');
  const n = geometry.getAttribute('normal');
  const sums = new Map<string, THREE.Vector3>();
  const keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${String(Math.round(p.getX(i) * 1e4))},${String(Math.round(p.getY(i) * 1e4))},${String(Math.round(p.getZ(i) * 1e4))}`;
    keys.push(key);
    const sum = sums.get(key) ?? new THREE.Vector3();
    sums.set(key, sum.add(new THREE.Vector3(n.getX(i), n.getY(i), n.getZ(i))));
  }
  const out = new Float32Array(p.count * 3);
  keys.forEach((key, i) => {
    const v = (sums.get(key) ?? new THREE.Vector3(0, 1, 0)).clone().normalize();
    out.set([v.x, v.y, v.z], i * 3);
  });
  return out;
}
