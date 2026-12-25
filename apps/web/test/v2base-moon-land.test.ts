// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ISO, eyeOf, type View } from '../src/v2base/cameraView.js';
import { groundZones, nearFade, zoomRange } from '../src/v2base/terrain.js';
import { DISHES, DRILLS, HULLS, LAND, LAND_LINES, LAND_ROCKS, PANELS, SHARDS, floorAt, floorsUnder, heightAt, landUv, parseLand, roadLine } from '../src/v2base/moonLand.js';
import { LAND_ROADS } from '../src/v2base/moonRoads.generated.js';

/**
 * THE LAND ROUND THE BASE (owner 2026-12-25: one land for the base and its battles, "farklı farklı olmasın"). Its shape is
 * made offline (tools/moonbase) and shipped as numbers; these check what the game relies on: fleets land and fight on
 * level ground, and nothing of the land ever stands on, or in front of, what is played.
 */
const file = readFileSync(new URL('../public/assets/v2base/land/land.bin', import.meta.url));
const land = parseLand(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const { fields } = groundZones();
const outside = (v: number, half: number) => Math.max(0, Math.abs(v) - half);
/** How far a place is from the deck, and from the nearest landing ground. */
const toDeck = (x: number, z: number) => Math.hypot(outside(x, LAND.deck), outside(z, LAND.deck));
const toField = (x: number, z: number) => Math.min(...fields.map((f) => Math.hypot(Math.max(f.x0 - x, 0, x - f.x1), Math.max(f.z0 - z, 0, z - f.z1))));
const clear = (x: number, z: number) => Math.min(toDeck(x, z), toField(x, z));
/** The stones and beacons along the landing grounds' borders. */
const isEdging = (kind: number) => /^(kerb|beacon)/.test(LAND_ROCKS[kind]!.node);
const reach = Math.tan((55 * Math.PI) / 180);

describe('the land: its picture and its mesh', () => {
  it('lays the picture edge to edge, twelve pixels a tile near the base and thinner beyond', () => {
    expect(landUv(-LAND.half)).toBeCloseTo(0, 9);
    expect(landUv(0)).toBeCloseTo(0.5, 9);
    expect(landUv(LAND.half)).toBeCloseTo(1, 9);
    expect((landUv(10) - landUv(9)) * LAND.size).toBeCloseTo(LAND.dense, 6);
    expect((landUv(100) - landUv(99)) * LAND.size).toBeLessThan(LAND.dense);
    // Past its edge the plain runs on in the picture's last tone.
    expect(landUv(900)).toBe(1);
  });

  it('its lines run evenly out to the edge, one on each bend of the picture, mirrored', () => {
    expect(LAND_LINES[0]).toBe(-LAND.half);
    expect(LAND_LINES.at(-1)).toBe(LAND.half);
    for (const v of [-LAND.near, 0, LAND.near]) expect(LAND_LINES).toContain(v);
    for (let i = 1; i < LAND_LINES.length; i++) expect(LAND_LINES[i]!).toBeGreaterThan(LAND_LINES[i - 1]!);
    // A phone draws it as one mesh, lighter than the rocks it replaced.
    expect((LAND_LINES.length - 1) ** 2 * 2).toBeLessThan(80_000);
  });

  it('refuses a file cut short', () => {
    expect(() => parseLand(new ArrayBuffer(64))).toThrow(/moon land/);
  });
});

describe('the land: where fleets land and fight', () => {
  it('is level ground, just under the deck\'s own height, over the whole of every field', () => {
    for (const f of fields) for (let x = f.x0 + 1; x < f.x1; x++) for (let z = f.z0 + 1; z < f.z1; z++) {
      expect(heightAt(land, x, z), `${String(x)},${String(z)}`).toBeCloseTo(LAND.field, 2);
    }
  });

  it('nothing stands on it; its border stones lie low along its edge', () => {
    for (const r of land.rocks) {
      const at = `${LAND_ROCKS[r.kind]!.node} ${String(r.x)},${String(r.z)}`;
      expect(toField(r.x, r.z), at).toBeGreaterThan(isEdging(r.kind) ? 0.3 : r.scale * 0.5);
      if (isEdging(r.kind)) expect(r.y + LAND_ROCKS[r.kind]!.top * r.scale, at).toBeLessThan(1);
    }
    // Nor does a stone lie in the sunken road, not even off its trucks' way.
    for (const r of land.rocks) expect(Math.max(Math.abs(r.x), Math.abs(r.z)), `${LAND_ROCKS[r.kind]!.node} ${String(r.x)},${String(r.z)}`).toBeGreaterThan(LAND.wall);
    expect(land.rocks.filter((r) => isEdging(r.kind)).length).toBeGreaterThan(150);
  });
});

describe('the land: its shape', () => {
  it('lies sunk round the deck, where the road runs', () => {
    for (const x of LAND_LINES) for (const z of LAND_LINES) {
      const edge = Math.max(Math.abs(x), Math.abs(z));
      if (edge < 24.5) expect(heightAt(land, x, z), `${String(x)},${String(z)}`).toBeCloseTo(LAND.level, 2);
    }
  });

  it('steps up into bluffs in the corners', () => {
    expect(Math.max(...land.heights)).toBeGreaterThan(6);
  });

  it('never rises into the line of sight: seen at the game\'s tilt from any turn, nothing hides the deck or a field', () => {
    // The eye looks down at 55° (ISO): a thing hides what lies within its height ÷ tan 55° = 0.7 of it.
    for (const x of LAND_LINES) for (const z of LAND_LINES) {
      const h = heightAt(land, x, z);
      if (h > 0.05) expect(h / reach, `${String(x)},${String(z)}`).toBeLessThan(clear(x, z));
    }
    for (const r of land.rocks) {
      if (isEdging(r.kind)) continue;
      const top = r.y + LAND_ROCKS[r.kind]!.top * r.scale;
      expect(top / reach, `${LAND_ROCKS[r.kind]!.node} at ${String(r.x)},${String(r.z)}`).toBeLessThan(clear(r.x, r.z) - r.scale * 0.5);
    }
    for (const s of SHARDS) expect((heightAt(land, s.x, s.z) + s.scale) / reach).toBeLessThan(clear(s.x, s.z));
    for (const m of [...PANELS, ...DISHES, ...DRILLS, ...HULLS]) expect((m.y + 2) / reach).toBeLessThan(clear(m.x, m.z));
  });

  it('from the opening view no rock is so near the eye that it thins', () => {
    for (const [width, height] of [[350, 740], [1440, 900]] as const) {
      const view: View = { x: 0, z: 0, zoom: zoomRange(width, height).start, pose: ISO };
      const eye = eyeOf(view, { width, height }), away = Math.hypot(eye.x, eye.y, eye.z);
      for (const r of land.rocks) expect(nearFade(Math.hypot(eye.x - r.x, eye.y - r.y, eye.z - r.z), away), `${String(r.x)},${String(r.z)}`).toBe(1);
    }
  });

  it('its rocks stand on the ground, every kind used, few enough for a phone', () => {
    expect(new Set(land.rocks.map((r) => r.kind)).size).toBe(LAND_ROCKS.length);
    expect(land.rocks.length).toBeLessThan(900);
    for (const r of land.rocks) {
      expect(Math.abs(r.y - heightAt(land, r.x, r.z)), `${String(r.x)},${String(r.z)}`).toBeLessThan(0.3 + r.scale * 0.6);
      expect(r.lit).toBeGreaterThanOrEqual(0);
      expect(r.lit).toBeLessThanOrEqual(1);
    }
  });
});

describe('the roads', () => {
  it('each runs round and back to where it began, level, through no rock and nothing built', () => {
    expect(LAND_ROADS.length).toBe(5);
    for (const road of LAND_ROADS) {
      expect(road[0]).toEqual(road.at(-1));
      road.forEach(([x, z], i) => {
        const at = `${String(x)},${String(z)}`, next = road[i + 1];
        expect(toDeck(x, z), at).toBeGreaterThan(1.5);
        expect(toField(x, z), at).toBeGreaterThan(1);
        // A border stone is long and thin and lies along the way: its half depth, and half a truck.
        for (const r of land.rocks) expect(Math.hypot(r.x - x, r.z - z), at).toBeGreaterThan(isEdging(r.kind) ? 1.2 : r.scale + 0.7);
        for (const m of [...PANELS, ...DISHES, ...DRILLS, ...HULLS, ...SHARDS]) expect(Math.hypot(m.x - x, m.z - z), at).toBeGreaterThan(1.8);
        if (!next) return;
        const run = Math.hypot(next[0] - x, next[1] - z);
        expect(run, at).toBeLessThan(2);
        expect(Math.abs(heightAt(land, next[0], next[1]) - heightAt(land, x, z)) / run, at).toBeLessThan(0.25);
      });
    }
  });

  const square = roadLine([[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]);
  it('a truck is found on one by how far it has come, both its axles on the road, round and round', () => {
    expect(square.length).toBe(40);
    const mid = square.at(5);
    expect([mid.x, mid.z]).toEqual([5, 0]);
    expect(mid.heading).toBeCloseTo(Math.PI / 2, 9);
    const down = square.at(15);
    expect([down.x, down.z]).toEqual([10, 5]);
    expect(down.heading).toBeCloseTo(0, 9);
    // Past the end it is on its next round.
    expect(square.at(45)).toEqual(mid);
    expect(square.at(-35)).toEqual(mid);
    // Over a corner it swings round, it does not jump.
    const swing = square.at(10).heading;
    expect(swing).toBeGreaterThan(0.2);
    expect(swing).toBeLessThan(1.4);
  });

  it('what falls in battle comes to rest on the deck, on a bridge or a landing ground, and over the sunken road down on it', () => {
    expect(floorAt(0, 0)).toBe(0);
    expect(floorAt(LAND.deck - 0.1, 10)).toBe(0);
    for (const [x, z] of [[22, 10], [-22, 10], [10, 22], [10, -22], [24.9, 24.9]] as const) expect(floorAt(x, z), `${String(x)},${String(z)}`).toBe(LAND.level);
    for (const [x, z] of [[22, 1], [-22, -1], [1, 22], [-1, -22]] as const) expect(floorAt(x, z), `bridge ${String(x)},${String(z)}`).toBe(0);
    expect(floorAt(LAND.wall + 0.5, 3)).toBe(0);
    expect(floorAt(0, 60)).toBe(0);
  });

  it('a shadow by the sunken road falls on both levels, anywhere else on the one under it', () => {
    expect(floorsUnder(0, 0, 1.5)).toEqual([0]);
    expect(floorsUnder(5, 40, 1.5)).toEqual([0]);
    for (const [x, z] of [[18.5, 3], [22, 10], [0.5, -22], [26, 4]] as const) expect(floorsUnder(x, z, 1.5), `${String(x)},${String(z)}`).toEqual([0, LAND.level]);
  });
});
