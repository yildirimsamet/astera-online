import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/**
 * Owner 2026-12-10, the shared-surface pipeline: a shipped pipeline building keeps what the game draws it from after
 * tools/v2-buildings.mjs compresses it: one `surface` material with its bake, and on every primitive the corners the
 * shared material reads (the metre `uv` too, which an image-less material would otherwise lose to pruning).
 */
const Gltf = z.object({
  materials: z.array(z.object({ name: z.string(), normalTexture: z.object({ texCoord: z.number() }).optional() })),
  images: z.array(z.unknown()).optional(),
  meshes: z.array(z.object({ primitives: z.array(z.object({ attributes: z.record(z.string(), z.number()) })) })),
  accessors: z.array(z.object({ componentType: z.number(), normalized: z.boolean().optional() })),
});

function gltfOf(path: string): z.infer<typeof Gltf> {
  const glb = readFileSync(path);
  const length = glb.readUInt32LE(12);
  const parsed: unknown = JSON.parse(glb.subarray(20, 20 + length).toString('utf8'));
  return Gltf.parse(parsed);
}

describe('a shipped pipeline building', () => {
  it('the Command Center carries its surface corners', () => {
    const gltf = gltfOf(resolve('public/assets/v2base/buildings/command_center.glb'));
    expect(gltf.materials.map((m) => m.name)).toEqual(['surface']);
    // Its bake (relief + depth from its detail parts) rides as the material's normal texture on the second uv.
    expect(gltf.materials[0]?.normalTexture?.texCoord).toBe(1);
    expect(gltf.images).toHaveLength(1);
    for (const mesh of gltf.meshes) {
      for (const p of mesh.primitives) {
        expect(Object.keys(p.attributes).sort()).toEqual(['NORMAL', 'POSITION', 'TEXCOORD_0', 'TEXCOORD_1', '_MAT', '_SURF']);
        // Packed small (tools/v2-buildings.mjs): the tint as √ in bytes, the metre uv as shorts over SURF_UV_SPAN.
        const kind = (name: string) => gltf.accessors[p.attributes[name] ?? -1];
        expect(kind('_SURF')).toEqual({ componentType: 5121, normalized: true });
        expect(kind('TEXCOORD_0')).toEqual({ componentType: 5122, normalized: true });
      }
    }
  });
});
