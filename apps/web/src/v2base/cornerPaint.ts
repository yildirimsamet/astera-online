import * as THREE from 'three';

/**
 * THE PLAIN PAINT OF A HULL, a colour at each of its corners (owner 2026-12-31: "karttaki gibi"). A hull's picture is
 * hundreds of small pieces packed side by side; read from a battle's distance every plate mixed with its black
 * neighbours and its own panel lines, and the fleet turned grey. Here each face's paint is read from its own piece alone,
 * the panel lines left out, and a corner carries that of the faces round it: `battlePaint` shows it on a ship too small
 * for its picture.
 */
export interface Picture { readonly data: Uint8ClampedArray; readonly width: number; readonly height: number }

/** Where in a face its paint is read: barycentric, spread evenly and off its edges. */
const SPOTS: readonly (readonly [number, number])[] = [
  [0.337, 0.331], [0.583, 0.223], [0.217, 0.571], [0.191, 0.237], [0.773, 0.117], [0.109, 0.763], [0.113, 0.083], [0.443, 0.467], [0.427, 0.097], [0.089, 0.419], [0.659, 0.057], [0.271, 0.149],
];
/** Of a face's readings, dark to light, the ones that are its paint: the darkest are its panel lines, the lightest a glint. */
const FROM = Math.floor(SPOTS.length * 0.42), TO = Math.ceil(SPOTS.length * 0.92);

/** Four bytes a corner: its paint as the picture has it, and in the last how much light its place lets in (`shade`'s red). */
export function cornerPaint(geometry: THREE.BufferGeometry, paint: Picture, shade: Picture | null, lay: THREE.Matrix3): Uint8Array {
  const p = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), index = geometry.getIndex();
  const sums = new Float32Array(p.count * 5);
  const m = lay.elements;
  const places = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    places[i * 2] = m[0] * u + m[3] * v + m[6];
    places[i * 2 + 1] = m[1] * u + m[4] * v + m[7];
  }
  const texel = (of: Picture, u: number, v: number): number =>
    (Math.min(of.height - 1, Math.max(0, Math.floor(v * of.height))) * of.width + Math.min(of.width - 1, Math.max(0, Math.floor(u * of.width)))) * 4;
  // A face's readings, kept dark to light as they are taken.
  const spots = new Int32Array(SPOTS.length), lights = new Float32Array(SPOTS.length);
  const count = index ? index.count : p.count;
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (let t = 0; t + 2 < count; t += 3) {
    const a = index ? index.getX(t) : t, b = index ? index.getX(t + 1) : t + 1, c = index ? index.getX(t + 2) : t + 2;
    const u0 = places[a * 2]!, v0 = places[a * 2 + 1]!, u1 = places[b * 2]! - u0, v1 = places[b * 2 + 1]! - v0, u2 = places[c * 2]! - u0, v2 = places[c * 2 + 1]! - v0;
    let lets = 0;
    for (let k = 0; k < SPOTS.length; k++) {
      const s = SPOTS[k]![0], r = SPOTS[k]![1], u = u0 + u1 * s + u2 * r, v = v0 + v1 * s + v2 * r;
      const at = texel(paint, u, v), light = paint.data[at]! * 0.21 + paint.data[at + 1]! * 0.72 + paint.data[at + 2]! * 0.07;
      let i = k;
      for (; i > 0 && lights[i - 1]! > light; i--) { lights[i] = lights[i - 1]!; spots[i] = spots[i - 1]!; }
      lights[i] = light;
      spots[i] = at;
      lets += shade ? shade.data[texel(shade, u, v)]! : 255;
    }
    let red = 0, green = 0, blue = 0;
    for (let k = FROM; k < TO; k++) { const at = spots[k]!; red += paint.data[at]!; green += paint.data[at + 1]!; blue += paint.data[at + 2]!; }
    // A large face says more about the corner than a sliver beside it.
    A.fromBufferAttribute(p, a); B.fromBufferAttribute(p, b).sub(A); C.fromBufferAttribute(p, c).sub(A);
    const weight = B.cross(C).length() + 1e-12, n = TO - FROM;
    for (let k = 0; k < 3; k++) {
      const i = (k === 0 ? a : k === 1 ? b : c) * 5;
      sums[i] = sums[i]! + (red / n) * weight;
      sums[i + 1] = sums[i + 1]! + (green / n) * weight;
      sums[i + 2] = sums[i + 2]! + (blue / n) * weight;
      sums[i + 3] = sums[i + 3]! + (lets / SPOTS.length) * weight;
      sums[i + 4] = sums[i + 4]! + weight;
    }
  }
  const out = new Uint8Array(p.count * 4);
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = Math.round(sums[i * 5 + k]! / (sums[i * 5 + 4]! || 1));
  return out;
}

/** A texture's pixels, or null where they cannot be read (no picture yet, no canvas). */
export function pictureOf(texture: THREE.Texture | null): Picture | null {
  const image: unknown = texture?.image;
  if (!(image instanceof ImageBitmap || image instanceof HTMLImageElement) || image.width === 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height);
}

const PAINTED = new WeakMap<THREE.Texture, Uint8Array>();
/** Gives a baked hull its corners' paint (`aFace`), worked out once a model; false when its picture cannot be read. */
export function paintCorners(geometry: THREE.BufferGeometry, material: THREE.Material): boolean {
  if (!(material instanceof THREE.MeshStandardMaterial) || !material.map) return false;
  let paint = PAINTED.get(material.map);
  if (!paint) {
    const picture = pictureOf(material.map);
    if (!picture) return false;
    material.map.updateMatrix();
    PAINTED.set(material.map, paint = cornerPaint(geometry, picture, pictureOf(material.aoMap), material.map.matrix));
  }
  geometry.setAttribute('aFace', new THREE.BufferAttribute(paint, 4, true));
  return true;
}
