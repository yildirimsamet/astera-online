import * as THREE from 'three';

/** Where one copy of a shape stands and how it differs from its neighbours; what the four numbers mean is its shader's business. */
export type Seat = readonly [number, number, number, number];

/** One mesh holding a copy of the shape for every seat (`aSeat`): a whole ring of things in a single draw. */
export function seated(shape: THREE.BufferGeometry, seats: readonly Seat[]): THREE.BufferGeometry {
  const source = shape.index ? shape.toNonIndexed() : shape;
  const count = source.getAttribute('position').count;
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) {
    const values = attribute.array as Float32Array;
    const all = new Float32Array(values.length * seats.length);
    seats.forEach((_, i) => { all.set(values, i * values.length); });
    out.setAttribute(name, new THREE.BufferAttribute(all, attribute.itemSize));
  }
  const seat = new Float32Array(count * seats.length * 4);
  seats.forEach((own, i) => { for (let v = 0; v < count; v++) seat.set(own, (i * count + v) * 4); });
  out.setAttribute('aSeat', new THREE.BufferAttribute(seat, 4));
  return out;
}

/** Several shapes with the same attributes as one. */
export function joined(shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const parts = shapes.map(shape => shape.index ? shape.toNonIndexed() : shape);
  const out = new THREE.BufferGeometry();
  for (const [name, first] of Object.entries(parts[0]?.attributes ?? {})) {
    const all = new Float32Array(parts.reduce((sum, part) => sum + part.getAttribute(name).array.length, 0));
    let at = 0;
    for (const part of parts) { const { array } = part.getAttribute(name); all.set(array, at); at += array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(all, first.itemSize));
  }
  return out;
}

/** A steady 0..1 for one thing: every screen builds the same ring. */
export const chance = (index: number, salt: number): number => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** Any three.js shape as one part of a ring: place, normal and which kind of material it is. */
export function made(shape: THREE.BufferGeometry, kind: number): THREE.BufferGeometry {
  const source = shape.index ? shape.toNonIndexed() : shape;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', source.getAttribute('position'));
  out.setAttribute('normal', source.getAttribute('normal'));
  out.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(source.getAttribute('position').count).fill(kind), 1));
  return out;
}

/** A flat outline given a thickness and a bevelled rim, its middle at z = 0. */
export function plate(outline: readonly (readonly [number, number])[], thick: number, bevel: number, smooth = false): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const points = outline.map(([x, y]) => new THREE.Vector2(x, y));
  if (smooth) { shape.moveTo(points[0]!.x, points[0]!.y); shape.splineThru([...points.slice(1), points[0]!]); } else shape.setFromPoints(points);
  const body = new THREE.ExtrudeGeometry(shape, { depth: Math.max(thick - bevel * 2, 1e-4), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 3 });
  body.translate(0, 0, -Math.max(thick - bevel * 2, 1e-4) / 2);
  return body;
}
