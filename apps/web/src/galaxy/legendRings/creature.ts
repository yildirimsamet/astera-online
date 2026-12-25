import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * WHAT A RING'S LIVING BODIES ARE MADE OF. Every point carries its paint (`aPaint`: colour, and how open it lies to the
 * light) and its nature (`aFx`: gloss, own light, how loosely it hangs, scales), and rides its creature's spine: `aSpine`
 * is how far back along the way it hangs (radians), then whatever its shader needs.
 */
export type Look = Readonly<{ rgb: readonly [number, number, number]; gloss?: number; glow?: number; sway?: number; scale?: number }>;
export type Spine = readonly [back: number, number, number, number];

const four = (count: number, of: (index: number) => readonly number[]): THREE.BufferAttribute => {
  const all = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) all.set(of(i), i * 4);
  return new THREE.BufferAttribute(all, 4);
};

/** One body of a sculpted model (`tools/legend-rings/sculpt.mjs`), unpacked: its parts are merged with others and moved. */
export function sculpted(model: THREE.Object3D, name: string): THREE.BufferGeometry {
  const mesh = model.getObjectByName(name);
  if (!(mesh instanceof THREE.Mesh)) throw new Error(`the model has no ${name}`);
  const from = mesh.geometry as THREE.BufferGeometry, out = new THREE.BufferGeometry();
  const plain = (key: string, size: number): THREE.BufferAttribute => {
    const source = from.getAttribute(key), all = new Float32Array(source.count * size);
    for (let i = 0; i < source.count; i++) for (let k = 0; k < size; k++) all[i * size + k] = source.getComponent(i, k);
    return new THREE.BufferAttribute(all, size);
  };
  out.setAttribute('position', plain('position', 3));
  out.setAttribute('normal', plain('normal', 3));
  out.setAttribute('aPaint', plain('color', 4));
  out.setAttribute('aFx', plain('_fx', 4));
  out.setIndex([...from.index!.array]);
  return out;
}

/** A shape made in code, painted point by point. */
export function painted(shape: THREE.BufferGeometry, look: Look | ((point: THREE.Vector3, index: number) => Look)): THREE.BufferGeometry {
  const place = shape.getAttribute('position'), point = new THREE.Vector3(), out = new THREE.BufferGeometry();
  const looks = Array.from({ length: place.count }, (_, i) => typeof look === 'function' ? look(point.fromBufferAttribute(place, i), i) : look);
  out.setAttribute('position', place);
  out.setAttribute('normal', shape.getAttribute('normal'));
  out.setAttribute('aPaint', four(place.count, i => [...looks[i]!.rgb, 1]));
  out.setAttribute('aFx', four(place.count, i => { const { gloss = 0.5, glow = 0, sway = 0, scale = 0 } = looks[i]!; return [gloss, glow, sway, scale]; }));
  out.setIndex(shape.index ? [...shape.index.array] : Array.from({ length: place.count }, (_, i) => i));
  return out;
}

/** Hangs a body on the spine; `spine` may move the point it is given. */
export function hung(shape: THREE.BufferGeometry, spine: (point: THREE.Vector3) => Spine): THREE.BufferGeometry {
  const out = shape.clone(), place = out.getAttribute('position'), point = new THREE.Vector3();
  out.setAttribute('aSpine', four(place.count, i => {
    const own = spine(point.fromBufferAttribute(place, i));
    place.setXYZ(i, point.x, point.y, point.z);
    return own;
  }));
  return out;
}

export const together = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(parts, false);

/** A tapering lock, whisker or fin along a curve, `wide` at each step, flattened to `flat` across `face`. */
export function lock(path: readonly THREE.Vector3[], wide: (t: number) => number, steps: number, sides: number, flat = 1): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([...path]), { normals, binormals } = curve.computeFrenetFrames(steps, false);
  const place: number[] = [], normal: number[] = [], index: number[] = [], at = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    curve.getPointAt(i / steps, at);
    for (let s = 0; s < sides; s++) {
      const a = s / sides * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), size = wide(i / steps);
      place.push(...n.copy(at).addScaledVector(normals[i]!, c * size).addScaledVector(binormals[i]!, d * size * flat).toArray());
      normal.push(...n.set(0, 0, 0).addScaledVector(normals[i]!, c * flat).addScaledVector(binormals[i]!, d).normalize().toArray());
      if (i < steps) { const a0 = i * sides + s, b0 = i * sides + (s + 1) % sides; index.push(a0, b0, b0 + sides, a0, b0 + sides, a0 + sides); }
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
  shape.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  shape.setIndex(index);
  return shape;
}
