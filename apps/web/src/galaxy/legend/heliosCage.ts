import * as THREE from 'three';
import { Builder } from './shapeBuilder.js';

/**
 * THE CAGE ROUND THE STAR: a ball of hexagons (twelve of them must be pentagons), some closed by a collector plate and
 * some left open, held together by one beam an edge. Built by rule, so every screen draws the same cage and none downloads it.
 */

interface Cell { readonly centre: THREE.Vector3; readonly corners: readonly THREE.Vector3[]; readonly closed: boolean }

/** A steady 0..1 for one cell. */
const chance = (index: number, salt: number): number => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

/** The cells of a ball cut from an icosahedron: one a vertex, its corners the middles of the triangles that meet there. */
export function cageCells(detail: number): readonly Cell[] {
  const ball = new THREE.IcosahedronGeometry(1, detail);
  const position = ball.getAttribute('position');
  const byVertex = new Map<string, { centre: THREE.Vector3; corners: THREE.Vector3[] }>();
  for (let i = 0; i < position.count; i += 3) {
    const triangle = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(position, i + k));
    const middle = new THREE.Vector3().add(triangle[0]!).add(triangle[1]!).add(triangle[2]!).normalize();
    for (const vertex of triangle) {
      const key = vertex.toArray().map(value => Math.round(value * 1e4)).join();
      const cell = byVertex.get(key) ?? { centre: vertex.clone().normalize(), corners: [] };
      cell.corners.push(middle);
      byVertex.set(key, cell);
    }
  }
  ball.dispose();
  return [...byVertex.values()].map(({ centre, corners }, index) => {
    const x = new THREE.Vector3().subVectors(corners[0]!, centre).cross(centre).normalize();
    const y = new THREE.Vector3().crossVectors(centre, x);
    const around = (corner: THREE.Vector3) => Math.atan2(corner.dot(y), corner.dot(x));
    // Whole belts stand open so the star shows from every side; strays keep the edge of a belt ragged.
    const lane = Math.sin(centre.y * 5.2 + 2.1 * Math.sin(Math.atan2(centre.z, centre.x) * 2 + centre.y * 2));
    return { centre, corners: corners.sort((a, b) => around(a) - around(b)), closed: lane + (chance(index, 1) - 0.5) * 0.9 > 0.02 };
  });
}

export const CAGE = { inner: 0.945, outer: 0.985 } as const;
export const KIND = { plate: 0, frame: 1, beam: 2, spire: 3, inside: 4 } as const;

const between = (a: THREE.Vector3, b: THREE.Vector3, t: number): THREE.Vector3 => a.clone().lerp(b, t);

/** The metal of the cage. `simple` drops everything a world a few pixels wide cannot show. */
export function cageGeometry(simple = false): THREE.BufferGeometry {
  const cells = cageCells(3);
  const mesh = new Builder();
  cells.forEach((cell, index) => {
    const n = cell.corners.length;
    const own = chance(index, 2);
    if (cell.closed) {
      const lift = CAGE.outer + (own - 0.5) * 0.02;
      // A few plates stand ajar on one edge, letting the star breathe.
      const ajar = n === 6 && chance(index, 3) > 0.84 ? 0.32 + 0.3 * chance(index, 4) : 0;
      const hinge = between(cell.corners[0]!, cell.corners[1]!, 0.5).normalize().multiplyScalar(CAGE.outer);
      const pin = new THREE.Vector3().subVectors(cell.corners[1]!, cell.corners[0]!).normalize();
      if (new THREE.Vector3().subVectors(cell.centre, hinge).applyAxisAngle(pin, 0.1).dot(cell.centre) < new THREE.Vector3().subVectors(cell.centre, hinge).dot(cell.centre)) pin.negate();
      const swing = (point: THREE.Vector3) => ajar === 0 ? point : point.sub(hinge).applyAxisAngle(pin, ajar).add(hinge);
      const up = ajar === 0 ? cell.centre : cell.centre.clone().applyAxisAngle(pin, ajar);
      const middle = swing(cell.centre.clone().multiplyScalar(lift + 0.004));
      const heart = swing(cell.centre.clone().multiplyScalar(CAGE.inner));
      for (let i = 0; i < n; i++) {
        const a = cell.corners[i]!, b = cell.corners[(i + 1) % n]!;
        const ring = (t: number, r: number) => [swing(between(cell.centre, a, t).normalize().multiplyScalar(r)), swing(between(cell.centre, b, t).normalize().multiplyScalar(r))] as const;
        const [p0, p1] = ring(0.74, lift), [f0, f1] = ring(0.8, lift + 0.014), [e0, e1] = ring(0.9, lift + 0.01), [s0, s1] = ring(0.93, CAGE.inner);
        mesh.triangle(middle, p0, p1, [0, 1, 1], KIND.plate, own, up);
        if (!simple) {
          mesh.quad(p0, f0, f1, p1, [0, 1, 1, 0], KIND.frame, own);
          mesh.quad(f0, e0, e1, f1, [0, 1, 1, 0], KIND.frame, own);
        } else mesh.quad(p0, e0, e1, p1, [0, 1, 1, 0], KIND.frame, own);
        mesh.quad(e0, s0, s1, e1, [0, 1, 1, 0], KIND.inside, own);
        mesh.triangle(heart, s1, s0, [0, 1, 1], KIND.inside, own);
      }
    }
    if (n === 5) {
      // Twelve spires stand where the pentagons are: the cage's anchors, a beacon at each tip.
      const side = new THREE.Vector3().crossVectors(cell.centre, cell.corners[0]!).normalize();
      const other = new THREE.Vector3().crossVectors(cell.centre, side);
      const foot = (angle: number, wide: number, r: number) => cell.centre.clone().multiplyScalar(r)
        .addScaledVector(side, Math.cos(angle) * wide).addScaledVector(other, Math.sin(angle) * wide);
      const sides = simple ? 3 : 6;
      const steps = [[0.95, 0.075], [1.03, 0.055], [1.06, 0.026], [1.2, 0.016], [1.31, 0.002]] as const;
      for (let s = 0; s + 1 < steps.length; s++) for (let i = 0; i < sides; i++) {
        const [r0, w0] = steps[s]!, [r1, w1] = steps[s + 1]!;
        const a = i / sides * Math.PI * 2, b = (i + 1) / sides * Math.PI * 2;
        mesh.quad(foot(a, w0, r0), foot(b, w0, r0), foot(b, w1, r1), foot(a, w1, r1), [(r0 - 0.95) / 0.36, (r0 - 0.95) / 0.36, (r1 - 0.95) / 0.36, (r1 - 0.95) / 0.36], KIND.spire, own);
      }
    }
  });
  if (!simple) {
    // One beam an edge, however many cells share it.
    const seen = new Set<string>();
    for (const cell of cells) cell.corners.forEach((a, i) => {
      const b = cell.corners[(i + 1) % cell.corners.length]!;
      const key = [a, b].map(point => point.toArray().map(value => Math.round(value * 1e3)).join()).sort().join('|');
      if (seen.has(key)) return;
      seen.add(key);
      const up = a.clone().add(b).normalize();
      const across = new THREE.Vector3().subVectors(b, a).cross(up).normalize();
      const at = (end: THREE.Vector3, wide: number, r: number) => end.clone().multiplyScalar(r).addScaledVector(across, wide);
      const wide = 0.011, top = 0.974, low = CAGE.inner - 0.012;
      mesh.quad(at(a, -wide, top), at(a, wide, top), at(b, wide, top), at(b, -wide, top), [0, 1, 1, 0], KIND.beam, 0, up);
      mesh.quad(at(a, wide, top), at(a, wide, low), at(b, wide, low), at(b, wide, top), [0, 1, 1, 0], KIND.beam, 0, across);
      mesh.quad(at(a, -wide, low), at(a, -wide, top), at(b, -wide, top), at(b, -wide, low), [1, 0, 0, 1], KIND.beam, 0, across.clone().negate());
    });
  }
  return mesh.build();
}

/** Light standing in each open cell: a short tapering shaft of it, from the star's side outward. uv.x runs out along it. */
export function shaftGeometry(simple = false): THREE.BufferGeometry {
  const mesh = new Builder();
  cageCells(3).forEach((cell, index) => {
    if (cell.closed || cell.corners.length === 5 || (simple && index % 2 === 1)) return;
    const n = cell.corners.length;
    const own = chance(index, 5);
    const long = 1.22 + own * 0.26;
    for (let i = 0; i < n; i++) {
      const a = cell.corners[i]!, b = cell.corners[(i + 1) % n]!;
      const at = (corner: THREE.Vector3, t: number, r: number) => between(cell.centre, corner, t).normalize().multiplyScalar(r);
      mesh.quad(at(a, 0.86, 0.9), at(b, 0.86, 0.9), at(b, 1.02, long), at(a, 1.02, long), [0, 0, 1, 1], 0, own);
    }
  });
  return mesh.build();
}
