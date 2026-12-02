import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { OBSTACLES, footprintOf, isBaseItemType } from '@astera/rules/base2d';
import { KIT_ENV, KIT_FX, KIT_MODELS, KIT_OBSTACLES, envNode, modelNode } from '../src/v2base/kitModels.js';
import { ENV_KINDS } from '../src/v2base/terrain.js';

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
  meshes: z.array(z.object({ primitives: z.array(z.object({ attributes: z.object({ POSITION: z.number() }) })) })),
  accessors: z.array(z.object({ min: vec3.optional(), max: vec3.optional(), componentType: z.number(), normalized: z.boolean().optional() })),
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
    for (const type of Object.keys(KIT_MODELS).filter(isBaseItemType)) for (const m of KIT_MODELS[type]) check(m.node, footprintOf(type));
    for (const [kind, m] of Object.entries(KIT_OBSTACLES)) check(m.node, OBSTACLES[kind]!.size);
    // The construction pieces are one tile: the scene scales the frame to the footprint and flies the drone above it.
    for (const m of Object.values(KIT_FX)) check(m.node, 1);
  });

  it('the land kit holds every variant of every kind that grows round the field, one tile wide, on the ground', () => {
    const kit = readGlb('public/assets/v2base/env-kit.glb');
    const tolerance = 2 / 32767 * 2;
    for (const [kind, spec] of Object.entries(ENV_KINDS)) {
      for (let v = 0; v < spec.variants; v++) {
        const node = envNode(kind, v);
        expect(KIT_ENV[node], node).toBeDefined();
        const { min, max } = worldBounds(kit, node);
        expect(Math.abs(min[1]!), `${node} stands on the ground`).toBeLessThan(0.01);
        expect(Math.max(max[0]! - min[0]!, max[2]! - min[2]!), `${node} width`).toBeLessThanOrEqual(1 + tolerance);
      }
    }
  });
});
