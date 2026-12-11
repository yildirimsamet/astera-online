import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CHUNK_FROM_H, CHUNK_LOOK, CHUNK_POOL, CHUNK_TILES, Cargo, FLASH_S, FLIGHT_S, GHOSTS, LOB, POP_S, STAGGER_S, TRAIL_IN_S, TRAIL_MAX, TRAIL_MIN, burstStarts, chunkAt, chunkCount, chunkGeometry, landingSpark, ringFlash, trailAlpha, trailOf,
} from '../src/v2base/lootCargo.js';
import { HATCH_H, ROCKET_H, lootGrowth } from '../src/v2base/rocket.js';

/** THE LOOT CARGO (owner 2026-12-06): lit 3D ore chunks burst out of a storage and are pulled into the rocket's hatch. */
const hatch = { x: 20, h: 2.6, z: 18 };
const from = { x: 6, z: 9 };

describe('how many chunks a hit sends', () => {
  it('is one more than the powers of ten of the amount, at least two and at most eight (owner 2026-12-07: bigger, and more of them)', () => {
    expect(chunkCount(1)).toBe(2);
    expect(chunkCount(9)).toBe(2);
    expect(chunkCount(10)).toBe(3);
    expect(chunkCount(500)).toBe(4);
    expect(chunkCount(5000)).toBe(5);
    expect(chunkCount(1_000_000)).toBe(8);
    expect(chunkCount(1e12)).toBe(8);
  });
  it('sends two for an amount that is nothing, negative or not a number', () => {
    for (const amount of [0, -5, Number.NaN]) expect(chunkCount(amount)).toBe(2);
  });
  it('is 1.4 tiles across at full size, where a Hunter is 1.8: a phone at the battle zoom can see it', () => {
    expect(CHUNK_TILES).toBe(1.4);
  });
});

const triangles = (g: THREE.BufferGeometry): number => g.getAttribute('position').count / 3;
const distinct = (g: THREE.BufferGeometry): THREE.Vector3[] => {
  const seen = new Map<string, THREE.Vector3>();
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    seen.set(v.toArray().map((n) => n.toFixed(5)).join(','), v);
  }
  return [...seen.values()];
};

describe('the ore chunks', () => {
  for (const kind of ['ALLOY', 'DEUTERIUM'] as const) {
    it(`${kind} is a rough rock with veins: two groups that cover every face, veins last, a third of the faces`, () => {
      const g = chunkGeometry(kind);
      expect(g.index).toBeNull();
      expect(g.groups).toHaveLength(2);
      const [rock, vein] = g.groups as [THREE.BufferGeometry['groups'][number], THREE.BufferGeometry['groups'][number]];
      expect(rock.materialIndex).toBe(0);
      expect(vein.materialIndex).toBe(1);
      expect(rock.start).toBe(0);
      expect(vein.start).toBe(rock.count);
      expect(rock.count + vein.count).toBe(g.getAttribute('position').count);
      const share = vein.count / 3 / triangles(g);
      expect(share).toBeGreaterThanOrEqual(0.25);
      expect(share).toBeLessThanOrEqual(0.35);
      expect(vein.count % 9).toBe(0); // whole pentagons: three triangles each
    });

    it(`${kind} has pushed its corners out by at most 18 %, and moved the faces' shared corners together (no gaps)`, () => {
      const corners = distinct(chunkGeometry(kind));
      expect(corners).toHaveLength(20);
      const radii = corners.map((v) => v.length() / 0.5);
      for (const r of radii) { expect(r).toBeGreaterThanOrEqual(0.82 - 1e-6); expect(r).toBeLessThanOrEqual(1.18 + 1e-6); }
      expect(new Set(radii.map((r) => r.toFixed(4))).size).toBeGreaterThan(5);
    });
  }

  it('is the same rock every time it is made', () => {
    expect(Array.from(chunkGeometry('ALLOY').getAttribute('position').array)).toEqual(Array.from(chunkGeometry('ALLOY').getAttribute('position').array));
  });

  it('CRYSTAL is three long prisms in one group of the crystal material', () => {
    const g = chunkGeometry('CRYSTAL');
    expect(g.index).toBeNull();
    expect(g.groups).toEqual([{ start: 0, count: g.getAttribute('position').count, materialIndex: 1 }]);
    expect(triangles(g)).toBe(3 * 8);
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    expect(size.y).toBeGreaterThan(size.x * 1.5);
  });

  it('has normals, so flat shading lights each face', () => {
    for (const kind of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) {
      const n = chunkGeometry(kind).getAttribute('normal');
      expect(n.count).toBe(chunkGeometry(kind).getAttribute('position').count);
      expect(Number.isFinite(n.getX(0))).toBe(true);
    }
  });

  it('takes its colours from the ore it is: alloy hot orange, crystal blue, deuterium acid green', () => {
    expect(CHUNK_LOOK.rock).toBe('#2a2724');
    expect(CHUNK_LOOK.vein).toEqual({ ALLOY: '#ff7a1a', CRYSTAL: '#4fb4ff', DEUTERIUM: '#9cff3a' });
  });
});

describe('a chunk on its way', () => {
  const at = (t: number, seed = 3) => chunkAt(t, from, hatch, seed);

  it('starts at the storage top, whole size', () => {
    const a = at(0);
    expect(a.x).toBe(from.x);
    expect(a.z).toBe(from.z);
    expect(a.h).toBe(CHUNK_FROM_H);
    expect(a.scale).toBe(1);
  });

  it('bursts up and out for 0.32 s: higher than it began, 1.6 tiles a second to the side', () => {
    expect(POP_S).toBe(0.32);
    expect(at(0.15).h).toBeGreaterThan(CHUNK_FROM_H);
    expect(at(POP_S).h).toBeGreaterThan(CHUNK_FROM_H);
    expect(Math.hypot(at(POP_S).x - from.x, at(POP_S).z - from.z)).toBeCloseTo(1.6 * POP_S, 9);
  });

  it('is up 7 plus or minus 1.2 tiles a second, under a gravity of 20, so the pop ends between 2.03 and 2.80 high', () => {
    for (let seed = 0; seed < 60; seed++) {
      const h = at(POP_S, seed).h;
      expect(h).toBeGreaterThanOrEqual(CHUNK_FROM_H + 5.8 * POP_S - 10 * POP_S * POP_S - 1e-9);
      expect(h).toBeLessThanOrEqual(CHUNK_FROM_H + 8.2 * POP_S - 10 * POP_S * POP_S + 1e-9);
    }
  });

  it('bursts a different way for a different seed, the same way for the same', () => {
    expect(at(POP_S, 1)).toEqual(at(POP_S, 1));
    expect(at(POP_S, 1).x).not.toBe(at(POP_S, 2).x);
  });

  it('is lobbed to the hatch and pulled to the hatch: monotonic, and there at 1.02 s', () => {
    expect(FLIGHT_S).toBeCloseTo(1.02, 9);
    // Along the ground: the lob lifts it over the straight way, so only the ground distance falls all the way.
    const dist = (t: number) => { const a = at(t); return Math.hypot(a.x - hatch.x, a.z - hatch.z); };
    let last = dist(POP_S);
    for (let t = POP_S + 0.02; t < FLIGHT_S; t += 0.02) { const d = dist(t); expect(d).toBeLessThan(last); last = d; }
    expect(at(FLIGHT_S)).toMatchObject({ x: hatch.x, h: hatch.h, z: hatch.z, scale: 0.5 });
    expect(at(FLIGHT_S + 3)).toMatchObject({ x: hatch.x, h: hatch.h, z: hatch.z, scale: 0.5 });
  });

  it('is dragged in fast: it covers 70 % of the way in the last third of the pull', () => {
    const left = (t: number) => Math.hypot(at(t).x - hatch.x, at(t).h - hatch.h, at(t).z - hatch.z);
    const start = left(POP_S);
    expect(left(POP_S + (FLIGHT_S - POP_S) * (2 / 3))).toBeGreaterThan(start * 0.6);
    expect(left(POP_S + (FLIGHT_S - POP_S) * (2 / 3))).toBeLessThan(start * 0.8);
  });

  it('shrinks to half while it is pulled, and spins faster and faster', () => {
    expect(at(POP_S).scale).toBe(1);
    expect(at(0.7).scale).toBeLessThan(1);
    expect(at(0.7).scale).toBeGreaterThan(0.5);
    const turn = (a: number, b: number) => at(b).spin - at(a).spin;
    expect(turn(0, 0.1)).toBeGreaterThan(0);
    expect(turn(FLIGHT_S - 0.1, FLIGHT_S)).toBeGreaterThan(turn(0, 0.1) * 2);
  });

  it('is nowhere before it is sent', () => {
    expect(at(-0.01)).toMatchObject({ x: from.x, z: from.z, h: CHUNK_FROM_H, scale: 1 });
  });
});

describe('a burst, its tail and the hatch ring', () => {
  it('sends the chunks of one hit 0.06 s apart', () => {
    expect(STAGGER_S).toBe(0.06);
    expect(burstStarts(10, 3)).toEqual([10, 10.06, 10.12]);
    expect(burstStarts(10, 1)).toEqual([10]);
  });

  it('draws each chunk with two fainter, smaller ghosts behind it', () => {
    expect(GHOSTS).toEqual([{ lag: 0.035, scale: 0.75, opacity: 0.45 }, { lag: 0.07, scale: 0.5, opacity: 0.45 }]);
    expect(CHUNK_POOL).toBe(48);
  });

  it('flashes the ring in the ore colour for 0.25 s after a landing, then back', () => {
    expect(FLASH_S).toBe(0.25);
    expect(ringFlash(0)).toBe(1);
    expect(ringFlash(0.125)).toBeCloseTo(0.5, 9);
    expect(ringFlash(FLASH_S)).toBe(0);
    expect(ringFlash(1)).toBe(0);
    expect(ringFlash(-0.5)).toBe(0);
  });

  it('lands in the rocket\'s middle: between its two neon rings', () => {
    expect(HATCH_H).toBeGreaterThan(1.0);
    expect(HATCH_H).toBeLessThan(4.88);
    expect(HATCH_H).toBeLessThan(ROCKET_H);
  });
});

describe('what the loot has grown by', () => {
  it('says how much each building\'s resource gained, never for what shrank or stood still', () => {
    expect(lootGrowth({ a: { ALLOY: 5 } }, { a: { ALLOY: 5 } })).toEqual([]);
    expect(lootGrowth({ a: { ALLOY: 5 } }, { a: { ALLOY: 9 } })).toEqual([{ id: 'a', resource: 'ALLOY', amount: 4 }]);
    expect(lootGrowth({}, { b: { CRYSTAL: 120 } })).toEqual([{ id: 'b', resource: 'CRYSTAL', amount: 120 }]);
    expect(lootGrowth({ a: { ALLOY: 9 } }, { a: { ALLOY: 4 } })).toEqual([]);
    expect(lootGrowth({ a: { ALLOY: 1, CRYSTAL: 1 } }, { a: { ALLOY: 1, CRYSTAL: 2 } })).toEqual([{ id: 'a', resource: 'CRYSTAL', amount: 1 }]);
  });
});

describe('the cargo in the air', () => {
  const send = (cargo: Cargo, kind: 'ALLOY' | 'CRYSTAL' | 'DEUTERIUM', amount: number, now: number) => cargo.send(kind, from, hatch, amount, now);

  it('sends as many chunks as the amount deserves, each leaving 0.06 s after the one before', () => {
    const cargo = new Cargo();
    expect(send(cargo, 'ALLOY', 500, 10)).toBe(4);
    expect(cargo.step(9.99).posed).toHaveLength(0);
    expect(cargo.step(10).posed).toHaveLength(1);
    expect(cargo.step(10.07).posed).toHaveLength(2);
    expect(cargo.step(10.13).posed).toHaveLength(3);
    expect(cargo.step(10.19).posed).toHaveLength(4);
  });

  it('puts each chunk at its own place on its own way: the seeds differ', () => {
    const cargo = new Cargo();
    send(cargo, 'ALLOY', 500, 0);
    const at = cargo.step(0.5).posed;
    expect(new Set(at.map((p) => p.pose.x.toFixed(4))).size).toBe(at.length);
  });

  it('says a chunk has landed once, when it reaches the hatch, and then lets it go', () => {
    const cargo = new Cargo();
    send(cargo, 'CRYSTAL', 5, 0);
    expect(cargo.step(FLIGHT_S - 0.01).landed).toEqual([]);
    expect(cargo.step(FLIGHT_S).landed.map((l) => l.kind)).toEqual(['CRYSTAL']);
    expect(cargo.step(FLIGHT_S + STAGGER_S).landed.map((l) => l.kind)).toEqual(['CRYSTAL']);
    expect(cargo.step(FLIGHT_S + 0.1).landed).toEqual([]);
    expect(cargo.step(FLIGHT_S + 0.1).posed).toHaveLength(0);
    expect(cargo.count()).toBe(0);
  });

  it('says a landing even when the frame that carries it jumps well past the end', () => {
    const cargo = new Cargo();
    send(cargo, 'DEUTERIUM', 5, 0);
    expect(cargo.step(30).landed.map((l) => l.kind)).toEqual(['DEUTERIUM', 'DEUTERIUM']);
  });

  it('holds 48 of each kind in the air and no more', () => {
    const cargo = new Cargo();
    for (let i = 0; i < 20; i++) send(cargo, 'ALLOY', 1_000_000, 0);
    expect(cargo.count('ALLOY')).toBe(CHUNK_POOL);
    expect(send(cargo, 'CRYSTAL', 5, 0)).toBe(2);
    expect(cargo.count('CRYSTAL')).toBe(2);
  });

  it('forgets everything on a reset', () => {
    const cargo = new Cargo();
    send(cargo, 'ALLOY', 500, 0);
    cargo.clear();
    expect(cargo.count()).toBe(0);
  });
});

describe('the chunk lobs and trails (owner 2026-12-07: no bars across the base, the chunks tell the pull)', () => {
  const at = (t: number) => chunkAt(t, from, hatch, 3);
  it('flies a slight arc: above the straight way in the middle of the pull, on it at both ends', () => {
    expect(LOB).toBeGreaterThan(0);
    expect(LOB).toBeLessThanOrEqual(1.6);
    const a = at(POP_S), b = at(FLIGHT_S);
    expect(b.h).toBe(hatch.h);
    const u = 0.5, t = POP_S + u * (FLIGHT_S - POP_S);
    const straight = a.h + (hatch.h - a.h) * (u * u * u);
    expect(at(t).h).toBeGreaterThan(straight + 0.3);
  });
  it('has no trail while it bursts, shows one as the pull begins, and none at the landing', () => {
    expect(trailAlpha(0)).toBe(0);
    expect(trailAlpha(POP_S)).toBe(0);
    expect(trailAlpha(POP_S + TRAIL_IN_S)).toBe(1);
    expect(trailAlpha(FLIGHT_S)).toBe(0);
    expect(trailAlpha(FLIGHT_S + 1)).toBe(0);
  });
  it('fades as the chunk comes in: never up again, within 0..1', () => {
    let last = 1;
    for (let t = POP_S + TRAIL_IN_S; t <= FLIGHT_S; t += 0.01) { const a = trailAlpha(t); expect(a).toBeLessThanOrEqual(last + 1e-12); expect(a).toBeGreaterThanOrEqual(0); last = a; }
  });
  it('is a short tapered streak behind the chunk, 1.0 to 1.4 tiles, never a line to the hatch', () => {
    expect([TRAIL_MIN, TRAIL_MAX]).toEqual([1, 1.4]);
    const way = Math.hypot(hatch.x - from.x, hatch.z - from.z);
    for (let t = POP_S + 0.02; t < FLIGHT_S; t += 0.03) {
      const tr = trailOf(t, from, hatch, 3);
      const head = at(t);
      expect(tr.head).toEqual({ x: head.x, h: head.h, z: head.z });
      const len = Math.hypot(tr.head.x - tr.tail.x, tr.head.h - tr.tail.h, tr.head.z - tr.tail.z);
      expect(len).toBeGreaterThanOrEqual(TRAIL_MIN - 1e-9);
      expect(len).toBeLessThanOrEqual(TRAIL_MAX + 1e-9);
      expect(len).toBeLessThan(way / 4);
    }
  });
  it('lies behind the chunk: the tail is farther from the hatch than the head', () => {
    for (let t = POP_S + 0.05; t < FLIGHT_S - 0.02; t += 0.05) {
      const tr = trailOf(t, from, hatch, 3);
      const d = (p: { x: number; h: number; z: number }) => Math.hypot(p.x - hatch.x, p.z - hatch.z);
      expect(d(tr.tail)).toBeGreaterThan(d(tr.head));
    }
  });
  it('rides on every chunk in the pull, with the same alpha', () => {
    const cargo = new Cargo();
    cargo.send('ALLOY', from, hatch, 500, 0);
    const posed = cargo.step(0.6).posed;
    expect(posed.length).toBeGreaterThan(0);
    for (const p of posed) expect(p.trail.alpha).toBeCloseTo(trailAlpha(p.t), 12);
  });
});

describe('the landing spark', () => {
  const landing = { kind: 'ALLOY', amount: 100, hatch } as const;
  it('is one small spark on the hatch, in the ore colour: nothing that spans from the hatch to the building', () => {
    const grid = 42;
    const motes = landingSpark(landing, grid / 2);
    expect(motes).toHaveLength(1);
    for (const m of motes) {
      expect(m.art).toBe('SPARK');
      expect(m.from).toEqual(m.to);
      expect(m.reach).not.toBe('BEAM');
      expect(m.color).toBe(CHUNK_LOOK.vein.ALLOY);
      expect(m.from).toEqual([hatch.x + grid / 2, hatch.z + grid / 2, hatch.h]);
      expect(m.life).toBeLessThanOrEqual(0.3);
    }
  });
});

describe('what a landing carries', () => {
  it('is the hit split evenly among its chunks, with where the hatch is', () => {
    const cargo = new Cargo();
    cargo.send('ALLOY', from, hatch, 1200, 0);
    const n = chunkCount(1200);
    const landed = cargo.step(30).landed;
    expect(landed).toHaveLength(n);
    for (const l of landed) { expect(l.amount).toBeCloseTo(1200 / n, 9); expect(l.hatch).toEqual(hatch); }
  });
  it('is nothing for a hit of nothing', () => {
    const cargo = new Cargo();
    cargo.send('ALLOY', from, hatch, Number.NaN, 0);
    for (const l of cargo.step(30).landed) expect(l.amount).toBe(0);
  });
});
