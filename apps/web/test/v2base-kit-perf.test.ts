import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FX_KIT } from '../src/v2base/useKitMesh.js';

describe('v2 base kit preload budget (V-06)', () => {
  // V-06 (review 2026-12-11, EN-19): base-kit.glb (3.8 MB) must not download on base open; FX nodes live in tiny fx-kit.glb.
  it('ships fx-kit.glb under 100 KB with FX_FRAME, FX_DRONE and OB_DEBRIS, and uses it in BaseScene and SiegeLayer', () => {
    expect(FX_KIT).toBe('/assets/v2base/fx-kit.glb');
    const path = 'public/assets/v2base/fx-kit.glb';
    const bytes = statSync(path).size;
    expect(bytes).toBeLessThan(100_000);
    const buf = readFileSync(path);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as { nodes: { name?: string }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] };
    const names = new Set(gltf.nodes.map((n) => n.name));
    // Their faces are painted from the kit atlas: without UVs every face reads one corner pixel, and the drone went black.
    for (const m of gltf.meshes) for (const p of m.primitives) expect(Object.keys(p.attributes)).toContain('TEXCOORD_0');
    expect(names.has('FX_FRAME')).toBe(true);
    expect(names.has('FX_DRONE')).toBe(true);
    expect(names.has('OB_DEBRIS')).toBe(true);

    const baseScene = readFileSync('src/v2base/BaseScene.tsx', 'utf8');
    expect(baseScene).toContain('FX_KIT');
    expect(baseScene).toMatch(/models\.length > 0 \|\| modelsHeld\.length > 0/);
    const siege = readFileSync('src/v2base/SiegeLayer.tsx', 'utf8');
    expect(siege).toContain('FX_KIT');
  });
});
