import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const Texture = z.object({ index: z.number(), texCoord: z.number().optional() });
const Gltf = z.object({
  materials: z.array(z.object({
    name: z.string(),
    normalTexture: Texture.optional(),
    extras: z.object({ melt: z.boolean().optional() }).optional(),
    emissiveTexture: Texture.optional(),
    pbrMetallicRoughness: z.object({ baseColorTexture: Texture.optional(), metallicRoughnessTexture: Texture.optional() }).optional(),
  })),
  images: z.array(z.object({ mimeType: z.string().optional() })).optional(),
  extensionsUsed: z.array(z.string()).optional(),
  meshes: z.array(z.object({ primitives: z.array(z.object({ attributes: z.record(z.string(), z.number()) })) })),
  nodes: z.array(z.object({
    name: z.string().optional(), children: z.array(z.number()).optional(), rotation: z.array(z.number()).optional(),
    translation: z.array(z.number()).optional(), scale: z.array(z.number()).optional(), mesh: z.number().optional(),
  })).optional(),
  accessors: z.array(z.object({ componentType: z.number(), normalized: z.boolean().optional(), min: z.array(z.number()).optional(), max: z.array(z.number()).optional() })),
  scenes: z.array(z.object({ nodes: z.array(z.number()) })).optional(),
});

function gltfOf(path: string): z.infer<typeof Gltf> {
  const glb = readFileSync(path);
  const length = glb.readUInt32LE(12);
  const parsed: unknown = JSON.parse(glb.subarray(20, 20 + length).toString('utf8'));
  return Gltf.parse(parsed);
}

/**
 * Owner 2026-12-10: level-1 models from an image-to-3D tool (Meshy / Tripo), repaired and polished by
 * assets/pipeline/intake.py, ship with their own painted maps: one ordinary material the game lights as it is, its
 * colour, metal-roughness and normal maps as webp, the geometry meshopt-packed.
 */
/**
 * Meshy sent these takes (2026-12-11, `*_v2.glb`) with no normal map and one flat metal-roughness (shipped as factors,
 * not a map): the owner re-exports them with their maps.
 */
const NO_NORMAL_YET = new Set(['capsule_lab', 'weapons_workshop',
  // The steel-pad re-export (cfc76375, 2026-12-16) dropped these normal maps; they had them before (5e354006). Re-export owed.
  'command_center', 'deuterium_drill', 'deuterium_storage', 'thorn', 'harpoon', 'clan_hangar', 'research_lab', 'arc_pylon', 'probe_battery']);

/** Every model stands on its own steel pad since the 2026-12-16 re-export: a second, plain material beside its painted one. */
const painted = (gltf: z.infer<typeof Gltf>) => gltf.materials
  .filter((m) => !/_pad_steel(\.\d+)?$/.test(m.name) && m.pbrMetallicRoughness?.baseColorTexture !== undefined);

/** A node and everything under it. */
function subtree(nodes: NonNullable<z.infer<typeof Gltf>['nodes']>, at: number): number[] {
  return [at, ...(nodes[at]?.children ?? []).flatMap((c) => subtree(nodes, c))];
}

describe('a shipped image-to-3D building', () => {
  it.each(['command_center', 'alloy_refinery', 'alloy_storage', 'crystal_extractor', 'crystal_storage', 'deuterium_drill',
    'deuterium_storage', 'fleet_hangar', 'launch_pad', 'intercept_ramp', 'bastion', 'thorn', 'harpoon', 'mortar',
    'capsule_lab', 'clan_hangar', 'mining_dock', 'repair_yard', 'research_lab', 'shipyard', 'weapons_workshop', 'arc_pylon',
    'probe_battery'])('%s wears its own painted maps', (id) => {
    const gltf = gltfOf(resolve(`public/assets/v2base/buildings/${id}.glb`));
    expect(painted(gltf)).toHaveLength(1);
    const [m] = painted(gltf);
    expect(m?.name).not.toBe('surface');
    expect(m?.pbrMetallicRoughness?.baseColorTexture).toBeDefined();
    if (!NO_NORMAL_YET.has(id)) {
      expect(m?.pbrMetallicRoughness?.metallicRoughnessTexture).toBeDefined();
      expect(m?.normalTexture).toBeDefined();
    }
    expect(gltf.images?.every((i) => i.mimeType === 'image/webp')).toBe(true);
    expect(gltf.extensionsUsed).toContain('EXT_meshopt_compression');
    for (const mesh of gltf.meshes) {
      for (const p of mesh.primitives) expect(Object.keys(p.attributes).sort()).toEqual(['NORMAL', 'POSITION', 'TEXCOORD_0']);
    }
  });

  // buildingRig.ts turns a gun by its `yaw` node: a taken gun's head is cut off onto it, its base the parent mesh.
  it.each(['bastion', 'thorn', 'harpoon', 'probe_battery'])('%s kicks its barrels back on a recoil node under its head', (id) => {
    const nodes = gltfOf(resolve(`public/assets/v2base/buildings/${id}.glb`)).nodes ?? [];
    const recoil = nodes.findIndex((n) => n.name === 'recoil');
    expect(recoil).toBeGreaterThanOrEqual(0);
    expect(subtree(nodes, nodes.findIndex((n) => n.name === 'yaw'))).toContain(recoil);
  });

  it.each(['bastion', 'thorn', 'harpoon', 'mortar', 'probe_battery'])('%s turns its head on a yaw node', (id) => {
    const gltf = gltfOf(resolve(`public/assets/v2base/buildings/${id}.glb`));
    const nodes = gltf.nodes ?? [];
    const yaw = nodes.findIndex((n) => n.name === 'yaw');
    expect(yaw).toBeGreaterThanOrEqual(0);
    // In the drawn scene, under the base or beside it at the root (the re-export puts it there); the rig finds it by name.
    expect((gltf.scenes?.[0]?.nodes ?? []).flatMap((r) => subtree(nodes, r))).toContain(yaw);
    expect(nodes[yaw]?.rotation ?? [0, 0, 0, 1]).toEqual([0, 0, 0, 1]);
  });

  // A gun's base is drawn still and its head turned (buildingRig.ts): a barrel end left in the base stays pointing one way
  // while the head turns (harpoon_3, 2026-12-16: its harpoon tip and rear thruster were cut outside the head).
  it.each(['harpoon', 'harpoon_2', 'harpoon_3'])('%s keeps its whole barrel on its head: the still base stays under the barrel and on its tiles', (id) => {
    const gltf = gltfOf(resolve(`public/assets/v2base/buildings/${id}.glb`));
    const nodes = gltf.nodes ?? [];
    const yaw = nodes.find((n) => n.name === 'yaw');
    const recoil = nodes.find((n) => n.name === 'recoil');
    const barrel = (yaw?.translation?.[1] ?? 0) + (recoil?.translation?.[1] ?? 0);
    expect(recoil).toBeDefined();
    const still = (gltf.scenes?.[0]?.nodes ?? []).map((i) => nodes[i]).filter((n) => n?.mesh !== undefined && !n.name?.endsWith('_pad'));
    expect(still.length).toBeGreaterThan(0);
    for (const node of still) {
      const mesh = gltf.meshes[node?.mesh ?? -1];
      const position = gltf.accessors[mesh?.primitives[0]?.attributes.POSITION ?? -1];
      expect(node?.rotation).toBeUndefined();
      const unit = position?.normalized && position.componentType === 5122 ? 1 / 32767 : 1;
      const at = (k: number, v: number | undefined) => (node?.translation?.[k] ?? 0) + (node?.scale?.[k] ?? 1) * (v ?? 0) * unit;
      expect(at(1, position?.max?.[1])).toBeLessThan(barrel);
      for (const k of [0, 2]) {
        expect(at(k, position?.min?.[k])).toBeGreaterThanOrEqual(-1.4);
        expect(at(k, position?.max?.[k])).toBeLessThanOrEqual(1.4);
      }
    }
  });

  // Owner 2026-12-10, "alaşım rafineriye lav akma": its melt glows from an emissive map, marked for the flowing glow.
  it('the Alloy Refinery carries its molten alloy', () => {
    const [m] = painted(gltfOf(resolve('public/assets/v2base/buildings/alloy_refinery.glb')));
    expect(m?.emissiveTexture).toBeDefined();
    expect(m?.extras?.melt).toBe(true);
  });
});
