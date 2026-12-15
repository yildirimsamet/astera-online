import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { downgradePhysical } from '../src/v2base/warm.js';
import { FX_KIT } from '../src/v2base/useKitMesh.js';

describe('v2 base kit preload and rock material budget (V-06, V-07)', () => {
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

  // V-07 (review 2026-12-11, EN-19): border rocks from land_kit.glb must downgrade MeshPhysicalMaterial to MeshStandardMaterial.
  it('downgrades MeshPhysicalMaterial to MeshStandardMaterial while preserving textures and PBR properties', () => {
    const map = new THREE.Texture();
    const normalMap = new THREE.Texture();
    const phys = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#667788'),
      map,
      normalMap,
      roughness: 0.82,
      metalness: 0.15,
      clearcoat: 0.4,
    });
    const out = downgradePhysical(phys);
    expect(out).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(out).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    const std = out as THREE.MeshStandardMaterial;
    expect(std.map).toBe(map);
    expect(std.normalMap).toBe(normalMap);
    expect(std.roughness).toBeCloseTo(0.82, 5);
    expect(std.metalness).toBeCloseTo(0.15, 5);
    expect(std.color.getHexString()).toBe('667788');
    std.dispose();
    phys.dispose();

    const plain = new THREE.MeshStandardMaterial({ roughness: 0.5 });
    expect(downgradePhysical(plain)).toBe(plain);
    plain.dispose();
  });
});
