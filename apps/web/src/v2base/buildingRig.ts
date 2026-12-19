import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * A BUILDING MODEL DRAWN MANY TIMES AT ONCE (savaş kalbi §12 Z2). The model's parts that never move are merged into one
 * geometry in the model's own space; each node that moves (a clip's target, or the gun's `yaw` and `pitch`, which are
 * aimed) keeps its meshes in its own space. A scene then draws one instanced mesh per part, and poses this rig once
 * per copy (its own clip, clock and aim) to read where each moving part stands.
 */
export interface Part { node: THREE.Object3D | null; geometry: THREE.BufferGeometry; material: THREE.Material }
/** A gun's aim: its head's turn and its barrel's lift (radians), and how far its barrels are kicked back (m). */
export interface Aim { yaw?: number; pitch?: number; recoil?: number }
type Path = 'position' | 'quaternion' | 'scale';
interface Channel { node: THREE.Object3D; path: Path; sample: THREE.Interpolant }
interface Clip { duration: number; channels: Channel[] }
interface Rest { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }

const PATHS: ReadonlySet<string> = new Set<Path>(['position', 'quaternion', 'scale']);
const isPath = (p: string): p is Path => PATHS.has(p);
/** Nodes a gun is aimed by: turned round its up axis, then raised round its across axis. */
const AIMED = ['yaw', 'pitch', 'recoil'] as const;
const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(1, 0, 0);
const TURN = new THREE.Quaternion();

function nodeNamed(scene: THREE.Object3D, name: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = scene.getObjectByName(name) ?? null;
  if (!found) scene.traverse((o) => { if (o.uuid === name) found = o; });
  return found;
}

/** A track's own sampler, as it was keyed (a quaternion track slerps). */
function sampler(track: THREE.KeyframeTrack): THREE.Interpolant {
  const mode = track.getInterpolation();
  if (mode === THREE.InterpolateDiscrete) return track.InterpolantFactoryMethodDiscrete();
  if (mode === THREE.InterpolateSmooth) return track.InterpolantFactoryMethodSmooth();
  return track.InterpolantFactoryMethodLinear();
}

/**
 * A geometry with every attribute as plain floats: a packed file's normalized int16 corners and normals, moved into
 * another space, would be cut back to ±1 when written back into their own type.
 */
function unpacked(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  if (geometry.index) out.setIndex(geometry.index.clone());
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (attribute instanceof THREE.BufferAttribute && attribute.array instanceof Float32Array && !attribute.normalized) {
      out.setAttribute(name, attribute.clone());
      continue;
    }
    const size = attribute.itemSize;
    const values = new Float32Array(attribute.count * size);
    if (!fromInts(attribute, values)) for (let i = 0; i < attribute.count; i++) for (let k = 0; k < size; k++) values[i * size + k] = attribute.getComponent(i, k);
    out.setAttribute(name, new THREE.BufferAttribute(values, size));
  }
  for (const group of geometry.groups) out.addGroup(group.start, group.count, group.materialIndex);
  return out;
}

/** What a normalized int of each kind is divided by (`MathUtils.denormalize`), and whether it is signed. */
const NORMS: readonly [new (...args: never[]) => ArrayLike<number>, number, boolean][] = [
  [Int8Array, 127, true], [Int16Array, 32767, true], [Int32Array, 2147483647, true],
  [Uint8Array, 255, false], [Uint16Array, 65535, false], [Uint32Array, 4294967295, false],
];

/**
 * An attribute's ints into floats straight from its array (its own, or the woven buffer it shares), as `getComponent`
 * gives them (optimisation 2026-12-18: one call per component was ~0.2 s of a battle opening at 4× CPU). False for an
 * array kind it does not know.
 */
function fromInts(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, out: Float32Array): boolean {
  const woven = attribute instanceof THREE.InterleavedBufferAttribute;
  const array: ArrayLike<number> = woven ? attribute.data.array : attribute.array;
  const norm = NORMS.find(([kind]) => array instanceof kind);
  if (!norm) return false;
  const [, by, signed] = norm;
  const size = attribute.itemSize;
  const stride = woven ? attribute.data.stride : size;
  const offset = woven ? attribute.offset : 0;
  const read = !attribute.normalized ? (v: number) => v : signed ? (v: number) => Math.max(v / by, -1) : (v: number) => v / by;
  for (let i = 0; i < attribute.count; i++) {
    for (let k = 0; k < size; k++) out[i * size + k] = read(array[i * stride + offset + k] ?? 0);
  }
  return true;
}

const isGeometry = (v: unknown): v is THREE.BufferGeometry => v instanceof THREE.BufferGeometry;
const isMaterial = (v: unknown): v is THREE.Material => v instanceof THREE.Material;

/** Merged where the geometries agree on their attributes; each alone where they do not. */
function mergedOrEach(list: THREE.BufferGeometry[]): THREE.BufferGeometry[] {
  // All are plain floats (`unpacked`): they merge when they carry the same attributes.
  const names = (g: THREE.BufferGeometry) => Object.keys(g.attributes).sort().join();
  if (list.length === 1 || !list.every((g) => names(g) === names(list[0] ?? g))) return list;
  const indexed = list.every((g) => g.index !== null);
  return [mergeGeometries(indexed ? list : list.map((g) => (g.index ? g.toNonIndexed() : g)))];
}

/** A spot a model marks for an effect: an empty named `fx_*` (owner 2026-12-15), riding the part it hangs from. */
export interface Spot { name: string; node: THREE.Object3D }

export class BuildingRig {
  readonly parts: Part[] = [];
  readonly spots: Spot[] = [];
  private readonly root: THREE.Object3D;
  private readonly clips = new Map<string, Clip>();
  private readonly rest = new Map<THREE.Object3D, Rest>();
  private readonly aimed: Partial<Record<(typeof AIMED)[number], THREE.Object3D>> = {};
  private readonly fromRoot = new THREE.Matrix4();
  private readonly out = new THREE.Matrix4();

  constructor(scene: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    this.root = scene;
    scene.updateMatrixWorld(true);
    this.fromRoot.copy(scene.matrixWorld).invert();
    for (const clip of clips) {
      const channels = clip.tracks.flatMap((track): Channel[] => {
        const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
        const node = nodeNamed(scene, nodeName);
        return node && isPath(propertyName) ? [{ node, path: propertyName, sample: sampler(track) }] : [];
      });
      this.clips.set(clip.name, { duration: clip.duration, channels });
    }
    for (const name of AIMED) {
      const node = scene.getObjectByName(name);
      if (node) this.aimed[name] = node;
    }
    const moving = new Set<THREE.Object3D>([...this.clips.values()].flatMap((c) => c.channels.map((ch) => ch.node)));
    for (const node of Object.values(this.aimed)) moving.add(node);
    for (const node of moving) this.rest.set(node, { position: node.position.clone(), quaternion: node.quaternion.clone(), scale: node.scale.clone() });

    // Each mesh goes with the nearest moving node over it (itself included), else with the still parts.
    const groups = new Map<THREE.Object3D | null, Map<THREE.Material, THREE.BufferGeometry[]>>();
    const toOwner = new THREE.Matrix4();
    scene.traverse((o) => {
      if (o.name.startsWith('fx_')) this.spots.push({ name: o.name, node: o });
      if (!(o instanceof THREE.Mesh)) return;
      const geometry: unknown = o.geometry, material: unknown = o.material;
      if (!isGeometry(geometry) || !isMaterial(material)) return;
      let owner: THREE.Object3D | null = o;
      while (owner && owner !== scene && !moving.has(owner)) owner = owner.parent;
      if (owner === scene) owner = null;
      toOwner.copy(owner ? owner.matrixWorld : scene.matrixWorld).invert().multiply(o.matrixWorld);
      const byMaterial = groups.get(owner) ?? new Map<THREE.Material, THREE.BufferGeometry[]>();
      groups.set(owner, byMaterial);
      const list = byMaterial.get(material) ?? [];
      byMaterial.set(material, list);
      list.push(unpacked(geometry).applyMatrix4(toOwner));
    });
    for (const [node, byMaterial] of groups) {
      for (const [material, list] of byMaterial) for (const geometry of mergedOrEach(list)) this.parts.push({ node, geometry, material });
    }
  }

  /** Poses one copy: every moving node back at rest, then the clip at `seconds` (looped), then the aim. */
  pose(clip: string | null, seconds: number, aim: Aim = {}): void {
    for (const [node, rest] of this.rest) {
      node.position.copy(rest.position);
      node.quaternion.copy(rest.quaternion);
      node.scale.copy(rest.scale);
    }
    const playing = clip === null ? undefined : this.clips.get(clip);
    if (playing && playing.duration > 0) {
      const t = ((seconds % playing.duration) + playing.duration) % playing.duration;
      for (const ch of playing.channels) ch.node[ch.path].fromArray(ch.sample.evaluate(t));
    }
    if (aim.yaw !== undefined && this.aimed.yaw) this.aimed.yaw.quaternion.multiply(TURN.setFromAxisAngle(UP, aim.yaw));
    // Raised: the barrel's front (+z) tips up, which is a turn the other way round +x.
    if (aim.pitch !== undefined && this.aimed.pitch) this.aimed.pitch.quaternion.multiply(TURN.setFromAxisAngle(ACROSS, -aim.pitch));
    // Fired: the barrels slide back along their own front (-z).
    if (aim.recoil !== undefined && this.aimed.recoil) this.aimed.recoil.position.z -= aim.recoil;
    this.root.updateMatrixWorld(true);
  }

  /** Where a part stands in the model's space at the last pose (the still parts never move). */
  /** Where a spot stands in the model's space at the last pose. */
  spotAt(spot: Spot, out: THREE.Vector3): THREE.Vector3 {
    return out.setFromMatrixPosition(this.out.multiplyMatrices(this.fromRoot, spot.node.matrixWorld));
  }

  matrixOf(part: Part): THREE.Matrix4 {
    return part.node ? this.out.multiplyMatrices(this.fromRoot, part.node.matrixWorld) : this.out.identity();
  }
}
