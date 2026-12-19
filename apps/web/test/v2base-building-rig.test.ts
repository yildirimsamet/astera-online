import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BuildingRig } from '../src/v2base/buildingRig.js';

/**
 * A model drawn many times at once: its still parts merged into one draw, each moving part (a clip's target, or the
 * gun's yaw and pitch) its own draw, every copy posed on its own clock and aim.
 */
function turret(): { scene: THREE.Group; clips: THREE.AnimationClip[] } {
  const material = new THREE.MeshStandardMaterial();
  const scene = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), material);
  base.position.y = 0.5;
  const plate = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 2.4), material);
  const yaw = new THREE.Group(); yaw.name = 'yaw'; yaw.position.y = 1;
  const pitch = new THREE.Group(); pitch.name = 'pitch'; pitch.position.y = 0.5;
  const head = new THREE.Mesh(new THREE.BoxGeometry(1, 0.6, 1), material);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1.2), material);
  barrel.name = 'barrel'; barrel.position.z = 0.8;
  const dish = new THREE.Group(); dish.name = 'sensor'; dish.position.set(0.6, 0.2, 0);
  dish.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.05), material));
  yaw.add(head, pitch, dish); pitch.add(barrel);
  scene.add(base, plate, yaw);
  const spin = new THREE.QuaternionKeyframeTrack('sensor.quaternion', [0, 2], [0, 0, 0, 1, ...new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI).toArray()]);
  const kick = new THREE.VectorKeyframeTrack('barrel.position', [0, 0.1, 0.4], [0, 0, 0.8, 0, 0, 0.5, 0, 0, 0.8]);
  return { scene, clips: [new THREE.AnimationClip('idle', 2, [spin]), new THREE.AnimationClip('fire', 0.4, [kick])] };
}
const at = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m);

describe('a building model, drawn many times', () => {
  it('merges every part that never moves into one draw; each moving node is a draw of its own', () => {
    const { scene, clips } = turret();
    const rig = new BuildingRig(scene, clips);
    const names = rig.parts.map((p) => p.node?.name ?? 'still').sort();
    // The barrel moves in `fire`; the sensor in `idle`; the yaw is aimed (its head turns with it); the pitch is aimed
    // too but has no mesh of its own (the barrel under it moves with it); the rest stands still.
    expect(names).toEqual(['barrel', 'sensor', 'still', 'yaw']);
    const still = rig.parts.find((p) => p.node === null)!;
    still.geometry.computeBoundingBox();
    // The base and its plate, in the model's own space.
    expect(still.geometry.boundingBox!.min.y).toBeCloseTo(-0.05, 5);
    expect(still.geometry.boundingBox!.max.y).toBeCloseTo(1, 5);
    expect(still.geometry.boundingBox!.max.x).toBeCloseTo(1.2, 5);
  });

  it('keeps a packed model whole: quantized corners scaled up by their node are not cut back to one metre', () => {
    // As the game's files hold them (KHR_mesh_quantization): positions as normalized int16, the size on the node.
    const packed = new THREE.BufferGeometry();
    packed.setAttribute('position', new THREE.BufferAttribute(new Int16Array([-32767, 0, -32767, 32767, 32767, 32767, 32767, 0, -32767]), 3, true));
    const wide = new THREE.Mesh(packed, new THREE.MeshStandardMaterial());
    wide.scale.setScalar(1.8);
    const scene = new THREE.Group();
    scene.add(wide);
    const rig = new BuildingRig(scene, []);
    const still = rig.parts[0]!.geometry;
    still.computeBoundingBox();
    expect(still.boundingBox!.max.x).toBeCloseTo(1.8, 3);
    expect(still.boundingBox!.max.y).toBeCloseTo(1.8, 3);
  });

  it('at rest every part stands where the model put it', () => {
    const { scene, clips } = turret();
    const rig = new BuildingRig(scene, clips);
    rig.pose(null, 0);
    const barrel = rig.parts.find((p) => p.node?.name === 'barrel')!;
    expect(at(rig.matrixOf(barrel)).toArray().map((v) => +v.toFixed(5))).toEqual([0, 1.5, 0.8]);
  });

  it('turns the gun to its aim: the barrel swings round the yaw node', () => {
    const { scene, clips } = turret();
    const rig = new BuildingRig(scene, clips);
    rig.pose(null, 0, { yaw: Math.PI / 2 });
    const barrel = rig.parts.find((p) => p.node?.name === 'barrel')!;
    const p = at(rig.matrixOf(barrel));
    expect(p.x).toBeCloseTo(0.8, 5);
    expect(p.z).toBeCloseTo(0, 5);
  });

  it('kicks a gun’s barrels back along its aim when it fires (owner 2026-12-10: "taretlere hafif bir geri tepme")', () => {
    const material = new THREE.MeshStandardMaterial();
    const scene = new THREE.Group();
    const yaw = new THREE.Group(); yaw.name = 'yaw'; yaw.position.y = 1;
    const recoil = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1), material);
    recoil.name = 'recoil'; recoil.position.z = 0.6;
    yaw.add(recoil);
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 1, 2), material), yaw);
    const rig = new BuildingRig(scene, []);
    const barrels = () => at(rig.matrixOf(rig.parts.find((q) => q.node?.name === 'recoil')!));
    rig.pose(null, 0, { yaw: Math.PI / 2, recoil: 0.2 });
    expect(barrels().x).toBeCloseTo(0.4, 5);
    expect(barrels().z).toBeCloseTo(0, 5);
    // Back where it was the next time it is posed without a kick.
    rig.pose(null, 0, { yaw: Math.PI / 2 });
    expect(barrels().x).toBeCloseTo(0.6, 5);
  });

  it('raises the barrel round the pitch node', () => {
    const { scene, clips } = turret();
    const rig = new BuildingRig(scene, clips);
    rig.pose(null, 0, { pitch: Math.PI / 2 });
    const p = at(rig.matrixOf(rig.parts.find((q) => q.node?.name === 'barrel')!));
    expect(p.y).toBeCloseTo(2.3, 5);
    expect(p.z).toBeCloseTo(0, 5);
  });

  it('plays a clip at each copy\'s own time, and one copy\'s pose never leaks into the next', () => {
    const { scene, clips } = turret();
    const rig = new BuildingRig(scene, clips);
    const barrel = rig.parts.find((p) => p.node?.name === 'barrel')!;
    rig.pose('fire', 0.1);
    expect(at(rig.matrixOf(barrel)).z).toBeCloseTo(0.5, 5);
    // The next copy plays `idle`, which never touches the barrel: it is back at rest.
    rig.pose('idle', 1);
    expect(at(rig.matrixOf(barrel)).z).toBeCloseTo(0.8, 5);
    const sensor = rig.parts.find((p) => p.node?.name === 'sensor')!;
    const q = new THREE.Quaternion().setFromRotationMatrix(rig.matrixOf(sensor));
    expect(Math.abs(q.y)).toBeCloseTo(Math.SQRT1_2, 4);
  });

  it('loops a clip past its end', () => {
    const { scene, clips } = turret();
    const rig = new BuildingRig(scene, clips);
    const barrel = rig.parts.find((p) => p.node?.name === 'barrel')!;
    rig.pose('fire', 0.5);
    expect(at(rig.matrixOf(barrel)).z).toBeCloseTo(0.5, 5);
  });

  it('names the spots a model marks for its effects (fx_*), and finds each where its moving part has carried it', () => {
    const material = new THREE.MeshStandardMaterial();
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(2, 0.2, 2), material));
    const arm = new THREE.Group(); arm.name = 'arm_0'; arm.position.set(1, 0.2, 0);
    arm.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 1), material));
    const tip = new THREE.Object3D(); tip.name = 'fx_weld_0'; tip.position.set(0, 0, 1);
    arm.add(tip);
    const stack = new THREE.Object3D(); stack.name = 'fx_smoke_0'; stack.position.set(-0.5, 1.5, 0);
    scene.add(arm, stack);
    const quarter = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2).toArray();
    const sway = new THREE.QuaternionKeyframeTrack('arm_0.quaternion', [0, 1, 2], [0, 0, 0, 1, ...quarter, 0, 0, 0, 1]);
    const rig = new BuildingRig(scene, [new THREE.AnimationClip('work', 2, [sway])]);
    expect(rig.spots.map((s) => s.name).sort()).toEqual(['fx_smoke_0', 'fx_weld_0']);
    // An empty is no part to draw.
    expect(rig.parts.map((p) => p.node?.name ?? 'still').sort()).toEqual(['arm_0', 'still']);
    const weld = rig.spots.find((s) => s.name === 'fx_weld_0')!;
    const smoke = rig.spots.find((s) => s.name === 'fx_smoke_0')!;
    const where = new THREE.Vector3();
    rig.pose(null, 0);
    expect(rig.spotAt(weld, where).toArray().map((v) => Number(v.toFixed(5)))).toEqual([1, 0.2, 1]);
    rig.pose('work', 1);
    // A quarter turn about the arm's root takes the tip from +z to +x.
    expect(rig.spotAt(weld, where).toArray().map((v) => Number(v.toFixed(5)))).toEqual([2, 0.2, 0]);
    expect(rig.spotAt(smoke, where).toArray().map((v) => Number(v.toFixed(5)))).toEqual([-0.5, 1.5, 0]);
  });
});

/**
 * Optimisation 2026-12-18: a packed file's corners (normalized ints) were read back one component at a time through
 * three's accessors (~0.2 s of a battle opening at 4× CPU). Read straight from the array, every float must come out
 * exactly as before: the oracle is the old way, `getComponent` into floats, then the same move into the rig's space.
 */
describe('a packed model, unpacked quicker', () => {
  function packed(): THREE.BufferGeometry {
    let seed = 7;
    const next = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const n = 97;
    const ints = <T extends Int8Array | Int16Array | Uint8Array | Uint16Array>(make: new (length: number) => T, size: number, lo: number, hi: number): T => {
      const a = new make(n * size);
      for (let i = 0; i < a.length; i++) a[i] = Math.round(lo + next() * (hi - lo));
      a[0] = lo; // the most negative int: clamped to −1
      return a;
    };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(ints(Int16Array, 3, -32768, 32767), 3, true));
    g.setAttribute('normal', new THREE.BufferAttribute(ints(Int8Array, 3, -128, 127), 3, true));
    g.setAttribute('tangent', new THREE.BufferAttribute(ints(Int8Array, 4, -128, 127), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(ints(Uint16Array, 2, 0, 65535), 2, true));
    g.setAttribute('color', new THREE.BufferAttribute(ints(Uint8Array, 4, 0, 255), 4, true));
    g.setAttribute('_mat', new THREE.BufferAttribute(ints(Uint16Array, 4, 0, 400), 4, false));
    g.setAttribute('plain', new THREE.BufferAttribute(new Float32Array(n * 2).map(() => next() * 9 - 3), 2));
    const woven = new THREE.InterleavedBuffer(ints(Int16Array, 4, -32768, 32767), 4);
    g.setAttribute('woven', new THREE.InterleavedBufferAttribute(woven, 2, 1, true));
    g.setIndex(Array.from({ length: n }, (_, i) => (i * 7) % n));
    return g;
  }

  function oracle(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
    const out = new THREE.BufferGeometry();
    if (geometry.index) out.setIndex(geometry.index.clone());
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      const size = attribute.itemSize;
      const values = new Float32Array(attribute.count * size);
      for (let i = 0; i < attribute.count; i++) for (let k = 0; k < size; k++) values[i * size + k] = attribute.getComponent(i, k);
      out.setAttribute(name, new THREE.BufferAttribute(values, size));
    }
    return out.applyMatrix4(matrix);
  }

  it('gives every corner exactly the floats it had before', () => {
    const geometry = packed();
    const scene = new THREE.Group();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
    mesh.position.set(0.3, -1.2, 2.5);
    mesh.rotation.set(0.4, -1.1, 0.25);
    mesh.scale.set(1.7, 0.6, 2.2);
    scene.add(mesh);
    const rig = new BuildingRig(scene, []);
    scene.updateMatrixWorld(true);
    const want = oracle(geometry, mesh.matrixWorld);
    const got = rig.parts[0]?.geometry;
    expect(got).toBeDefined();
    expect(Object.keys(got?.attributes ?? {}).sort()).toEqual(Object.keys(want.attributes).sort());
    for (const [name, attribute] of Object.entries(want.attributes)) {
      expect(Array.from(got?.getAttribute(name).array ?? []), name).toEqual(Array.from(attribute.array));
      expect(got?.getAttribute(name).itemSize, name).toBe(attribute.itemSize);
    }
    expect(Array.from(got?.index?.array ?? [])).toEqual(Array.from(want.index?.array ?? []));
    // the file's own geometry is left as it was
    expect(geometry.getAttribute('position').array).toBeInstanceOf(Int16Array);
  });
});
