import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { smoothNormals } from '../src/v2base/hullModel.js';

/**
 * Optimisation 2026-12-18 (docs/v2-optimizasyon-plani-2026-12-15.md): the corner normals cost ~2.9 s of a 4×-throttled
 * battle opening. The faster version must give exactly what the first one gave, number for number, so the borders do
 * not move by a pixel. `reference` is the first version, kept here as the oracle.
 */
function reference(geometry: THREE.BufferGeometry): Float32Array {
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

/** A seeded stream, so a failure repeats. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

/** Corners shared by several vertices, some a hair apart across the 0.1 mm rounding, some at −0, some with no normal sum. */
function awkward(seed: number): THREE.BufferGeometry {
  const rand = seeded(seed);
  const corners = Array.from({ length: 40 }, () => [rand() * 8 - 4, rand() * 8 - 4, rand() * 8 - 4] as const);
  const positions: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < 600; i++) {
    const c = corners[Math.floor(rand() * corners.length)] ?? [0, 0, 0];
    const nudge = rand() < 0.3 ? (rand() - 0.5) * 2e-4 : 0;
    positions.push(c[0] + nudge, c[1], rand() < 0.05 ? -0 : c[2]);
    normals.push(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
  }
  // Two vertices whose normals cancel: a zero sum stays zero, as before.
  positions.push(9, 9, 9, 9, 9, 9);
  normals.push(0, 1, 0, 0, -1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return g;
}

/** As the meshopt-packed ships arrive: positions in normalised Int16, normals in normalised Int8, interleaved. */
function packed(seed: number): THREE.BufferGeometry {
  const rand = seeded(seed);
  const count = 500;
  const at = new Int16Array(count * 4);
  const dir = new Int8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const shared = Math.floor(rand() * 60);
    at.set([shared * 97 - 3000, (shared * 31) % 2000, -shared * 13], i * 4);
    dir.set([Math.round(rand() * 254 - 127), Math.round(rand() * 254 - 127), Math.round(rand() * 254 - 127)], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(at, 4), 3, 0, true));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(dir.filter((_, k) => k % 4 !== 3)), 3, true));
  return g;
}

describe('corner normals, faster and exactly as before', () => {
  const cases: [string, () => THREE.BufferGeometry][] = [
    ['a box', () => new THREE.BoxGeometry(1, 2, 3)],
    ['a sphere', () => new THREE.SphereGeometry(1.3, 24, 16)],
    ['a torus knot, unindexed', () => new THREE.TorusKnotGeometry(1, 0.3, 64, 8).toNonIndexed()],
    ['awkward corners 1', () => awkward(1)],
    ['awkward corners 2', () => awkward(77)],
    ['packed and interleaved', () => packed(5)],
  ];
  for (const [name, make] of cases) {
    it(`gives the same numbers for ${name}`, () => {
      const geometry = make();
      expect(Array.from(smoothNormals(geometry))).toEqual(Array.from(reference(geometry)));
    });
  }

  it('leaves the geometry it reads untouched', () => {
    const geometry = awkward(3);
    const before = Array.from(geometry.getAttribute('position').array);
    smoothNormals(geometry);
    expect(Array.from(geometry.getAttribute('position').array)).toEqual(before);
  });
});
