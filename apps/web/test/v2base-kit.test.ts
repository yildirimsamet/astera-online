import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { SHIP_TYPES, OBSTACLES, isBaseItemType, spanOf } from '@astera/rules/base2d';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';
import { FLEET_SHEET, FLEET_SHEET_SHIPS, FLEET_SHIP_TINT, FOE_RIM, KIT_FX, OWN_RIM, KIT_MODELS, KIT_OBSTACLES, KIT_SHIPS, headingFrame, modelNode, rimOf, sheetRowOf } from '../src/v2base/kitModels.js';

/**
 * v2 STEP 4.1 (notebook §10.7). Every building, wall, trap and debris kind has a model in the base
 * kit, built by `tools/v2-base-assets.mjs` from the Synty packs: one tile is one unit, each model
 * stands on y = 0 inside its footprint, centred on its tiles. The kit is meshopt-compressed; the
 * quantisation leaves each node a scale and offset over normalised int16 positions, and the
 * accessor's min/max stay in the JSON, so the world bounds are read without decoding.
 */
const KIT = 'public/assets/v2base/base-kit.glb';
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const gltf = z.object({
  nodes: z.array(z.object({ name: z.string(), mesh: z.number().optional(), translation: vec3.optional(), scale: vec3.optional(), rotation: z.array(z.number()).optional() })),
  meshes: z.array(z.object({ primitives: z.array(z.object({ attributes: z.object({ POSITION: z.number(), NORMAL: z.number().optional(), TEXCOORD_0: z.number().optional() }), indices: z.number().optional() })) })),
  accessors: z.array(z.object({ count: z.number(), min: vec3.optional(), max: vec3.optional(), componentType: z.number(), normalized: z.boolean().optional() })),
});
type Gltf = z.infer<typeof gltf>;

function readGlb(path: string): Gltf {
  const buf = readFileSync(path);
  const length = buf.readUInt32LE(12);
  return gltf.parse(JSON.parse(buf.subarray(20, 20 + length).toString('utf8')));
}

/** A stored component as a float: normalised int16 (5122) divides by 32767, a float stays. */
const unpack = (v: number, type: number, normalized: boolean | undefined) => (normalized && type === 5122 ? Math.max(v / 32767, -1) : v);

function worldBounds(kit: Gltf, name: string): { min: number[]; max: number[] } {
  const node = kit.nodes.find((n) => n.name === name);
  if (node?.mesh === undefined) throw new Error(`${name}: no mesh node`);
  expect(node.rotation, `${name} is not rotated`).toBeUndefined();
  const scale = node.scale ?? [1, 1, 1];
  const offset = node.translation ?? [0, 0, 0];
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const p of kit.meshes[node.mesh]!.primitives) {
    const a = kit.accessors[p.attributes.POSITION]!;
    for (let i = 0; i < 3; i++) {
      const lo = unpack(a.min![i]!, a.componentType, a.normalized) * scale[i]! + offset[i]!;
      const hi = unpack(a.max![i]!, a.componentType, a.normalized) * scale[i]! + offset[i]!;
      min[i] = Math.min(min[i]!, lo, hi);
      max[i] = Math.max(max[i]!, lo, hi);
    }
  }
  return { min, max };
}

describe('v2 base kit', () => {
  it('maps every thing a base holds, and each level to the model it wears', () => {
    for (const [type, models] of Object.entries(KIT_MODELS)) {
      expect(models[0]?.from, type).toBe(0);
      models.forEach((m, i) => { if (i > 0) expect(m.from).toBeGreaterThan(models[i - 1]!.from); });
    }
    expect(Object.keys(KIT_OBSTACLES).sort()).toEqual(Object.keys(OBSTACLES).sort());
    expect(modelNode('BASTION', 0)).toBe('BASTION_1');
    expect(modelNode('BASTION', 5)).toBe('BASTION_4');
    expect(modelNode('BASTION', 12)).toBe('BASTION_10');
    expect(modelNode('MORTAR', 3)).toBe('MORTAR');
  });

  it('the built kit holds each model on the ground, inside its footprint', () => {
    const kit = readGlb(KIT);
    const tolerance = 2 / 32767 * 2;   // int16 rounding at the largest model's scale
    const check = (name: string, size: number) => {
      const { min, max } = worldBounds(kit, name);
      expect(Math.abs(min[1]!), `${name} stands on the ground`).toBeLessThan(0.01);
      expect(max[0]! - min[0]!, `${name} width`).toBeLessThanOrEqual(size + tolerance);
      expect(max[2]! - min[2]!, `${name} depth`).toBeLessThanOrEqual(size + tolerance);
      expect(Math.abs((max[0]! + min[0]!) / 2), `${name} centred`).toBeLessThan(0.01);
      expect(Math.abs((max[2]! + min[2]!) / 2), `${name} centred`).toBeLessThan(0.01);
    };
    // A kit model is square: a rectangle's (the Fleet Hangar, 2026-12-11) fits its long side; its own model fits both.
    for (const type of Object.keys(KIT_MODELS).filter(isBaseItemType)) for (const m of KIT_MODELS[type]) check(m.node, Math.max(spanOf(type).w, spanOf(type).h));
    for (const [kind, m] of Object.entries(KIT_OBSTACLES)) check(m.node, OBSTACLES[kind]!.size);
    // The construction pieces are one tile: the scene scales the frame to the footprint and flies the drone above it.
    for (const m of Object.values(KIT_FX)) check(m.node, 1);
  });

  it('a wall is a slim post (the field between posts is drawn by the scene)', () => {
    expect(KIT_MODELS.ENERGY_WALL[0]?.source).toContain('platform-barrier-pillar-01');
    const { min, max } = worldBounds(readGlb(KIT), 'ENERGY_WALL');
    expect(Math.max(max[0]! - min[0]!, max[2]! - min[2]!)).toBeLessThanOrEqual(0.34);
    expect(max[1]! - min[1]!).toBeGreaterThan(0.8);
    expect(max[1]! - min[1]!).toBeLessThan(1);
  });

  it('the fleet is the game’s own ships (owner 2026-12-03), a different hull for each type', () => {
    const hulls = SHIP_TYPES.map((t) => KIT_SHIPS[t]);
    expect(new Set(hulls).size).toBe(hulls.length);
    for (const hull of hulls) expect(Object.keys(FLEET_V2_ASSET_MANIFEST)).toContain(hull);
  });

  it('the fleet sheet holds every baked ship at every heading, and every ship maps onto a row with tint for reused art', () => {
    const buf = readFileSync('public/assets/v2base/fleet-sheet.webp');
    // VP8X: the canvas is 24-bit little-endian, less one, at bytes 24 and 27.
    expect(buf.toString('latin1', 12, 16)).toBe('VP8X');
    expect([buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1]).toEqual([FLEET_SHEET.across * FLEET_SHEET.cell, ((FLEET_SHEET_SHIPS.length * FLEET_SHEET.turns) / FLEET_SHEET.across) * FLEET_SHEET.cell]);
    for (const s of SHIP_TYPES) {
      const row = sheetRowOf(s);
      expect(row, s).toBeGreaterThanOrEqual(0);
      expect(row, s).toBeLessThan(FLEET_SHEET_SHIPS.length);
    }
    for (const s of ['HUNTER', 'GUARDIAN', 'LANCER'] as const) expect(FLEET_SHIP_TINT[s]).toBeDefined();
    // A phone's texture is 4096 across at most.
    expect(FLEET_SHEET.across * FLEET_SHEET.cell).toBeLessThanOrEqual(4096);
    expect(buf.length).toBeLessThan(1_300_000);
  });

  it('a heading picks the nearest frame, all the way round', () => {
    const step = (Math.PI * 2) / FLEET_SHEET.turns;
    expect(headingFrame(0)).toBe(0);
    expect(headingFrame(step * 0.6)).toBe(1);
    expect(headingFrame(-step)).toBe(FLEET_SHEET.turns - 1);
    expect(headingFrame(Math.PI * 2)).toBe(0);
    expect(headingFrame(Math.PI * 7)).toBe(FLEET_SHEET.turns / 2);
  });
});

/**
 * A SHIP'S RIM ON THE BASE AS IN THE GALAXY (owner 2026-12-04, night): one of the commander's own wears its hull's
 * neon from the galaxy; a defender wears one red, in the same thin glow, so the sides still read apart.
 */
describe('a ship’s rim', () => {
  it('an attacker’s is its galaxy hull’s glow; a defender’s is the foe red', () => {
    expect(rimOf('SWARM', 'ATTACK')).toBe(FLEET_V2_ASSET_MANIFEST[KIT_SHIPS.SWARM].light.color);
    expect(rimOf('EMP', 'ATTACK')).toBe(FLEET_V2_ASSET_MANIFEST[KIT_SHIPS.EMP].light.color);
    expect(rimOf('SWARM', 'DEFENSE')).toBe(FOE_RIM);
    expect(rimOf('EMP', 'DEFENSE')).toBe(FOE_RIM);
  });
  it('in a battle every one of mine wears the same cold rim, so a glance tells the sides apart (owner 2026-12-06)', () => {
    for (const ship of ['SWARM', 'ASSASSIN', 'BOMBER', 'EMP'] as const) {
      expect(rimOf(ship, 'ATTACK', true)).toBe(OWN_RIM);
      expect(rimOf(ship, 'DEFENSE', true)).toBe(FOE_RIM);
    }
  });
});
