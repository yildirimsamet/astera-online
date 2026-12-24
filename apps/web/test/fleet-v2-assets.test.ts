import { existsSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { FLEET_V2_HULLS } from '@astera/rules';
import { LIVE_MOBILE_HULLS } from './liveLine.js';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { createElement } from 'react';
import * as assets from '../src/ui/assets.js';
import * as preload from '../src/lib/preload.js';
import { HullMark } from '../src/ui/icons/hulls.js';

interface FleetAsset {
  readonly card: string;
  readonly icon: string;
  readonly model: string;
  readonly lodModel: string;
  readonly facing: unknown;
  readonly scale: number;
  readonly pose: {
    readonly rotation: readonly [number, number, number];
    readonly height: number;
  };
  readonly light: { readonly color: string; readonly intensity: number; readonly distance: number };
  readonly trail: { readonly color: string; readonly width: number };
}

const fullManifest = (assets as unknown as {
  FLEET_V2_ASSET_MANIFEST?: Record<string, FleetAsset>;
}).FLEET_V2_ASSET_MANIFEST;
const liveIds = new Set<string>(LIVE_MOBILE_HULLS);
const manifest = fullManifest && Object.fromEntries(Object.entries(fullManifest).filter(([id]) => liveIds.has(id)));

const served = (url: string): string =>
  resolve(process.cwd(), 'public', url.replace(/^\//, '').replace(/\?.*$/, ''));

interface GlbDocument {
  readonly extensionsRequired?: readonly string[];
  readonly materials?: readonly unknown[];
  readonly images?: readonly { readonly mimeType?: string }[];
  readonly accessors?: readonly { readonly count?: number }[];
  readonly meshes?: readonly {
    readonly primitives?: readonly {
      readonly indices?: number;
      readonly attributes?: { readonly POSITION?: number };
    }[];
  }[];
}

const glbJson = (path: string): GlbDocument => {
  const data = readFileSync(path);
  let offset = 12;
  while (offset < data.length) {
    const length = data.readUInt32LE(offset);
    if (data.toString('ascii', offset + 4, offset + 8).startsWith('JSON')) {
      const parsed: unknown = JSON.parse(data.toString('utf8', offset + 8, offset + 8 + length));
      if (parsed === null || typeof parsed !== 'object') throw new Error(`${path} has invalid JSON`);
      return parsed;
    }
    offset += 8 + length;
  }
  throw new Error(`${path} has no GLB JSON chunk`);
};

const triangleCount = (document: GlbDocument): number =>
  (document.meshes ?? []).reduce((total, mesh) => total + (mesh.primitives ?? []).reduce(
    (meshTotal, primitive) => {
      const accessorIndex = primitive.indices ?? primitive.attributes?.POSITION;
      if (accessorIndex === undefined) return meshTotal;
      return meshTotal + (document.accessors?.[accessorIndex]?.count ?? 0) / 3;
    },
    0,
  ), 0);

describe('Fleet V2 canonical assets', () => {
  it('uses the shared parallel tier loader for formation models', () => {
    const source = readFileSync('src/galaxy/Fleets.tsx', 'utf8');
    // gltf-pair-cache.test.tsx exercises parallel requests, shared URLs and cache hits.
    expect(source).toContain('useGltfPair(url, lowUrl)');
  });

  it('declares one exhaustive entry for each craftable mobile hull', () => {
    expect(manifest).toBeDefined();
    expect(Object.keys(manifest ?? {}).sort()).toEqual([...LIVE_MOBILE_HULLS].sort());
    // Every hull, the physical line included, still has an entry to draw.
    expect(Object.keys(fullManifest ?? {}).sort()).toEqual([...FLEET_V2_HULLS].sort());
  });

  it('uses unique canonical runtime URLs rather than staging spellings', () => {
    const entries = Object.values(manifest ?? {});
    for (const asset of entries) {
      expect(asset.card).toMatch(/^\/assets\/images\/ships\/[a-z0-9-]+\.webp(?:\?v=[a-f0-9]{10})?$/);
      expect(asset.icon).toMatch(/^\/assets\/images\/ships\/icons\/[a-z0-9-]+\.webp(?:\?v=[a-f0-9]{10})?$/);
      expect(asset.model).toMatch(/^\/assets\/models\/ships\/[a-z0-9-]+\.glb(?:\?v=[a-f0-9]{10})?$/);
      expect(asset.lodModel).toMatch(/^\/assets\/models\/ships\/[a-z0-9-]+_lod\.glb(?:\?v=[a-f0-9]{10})?$/);
      expect(`${asset.card} ${asset.icon} ${asset.model} ${asset.lodModel}`)
        .not.toMatch(/new_test|shiled|lvl_/i);
    }
    // UNIQUENESS is the claim, so the count is read off the manifest rather than
    // typed: two hulls sharing one card is the bug, not a particular roster size.
    expect(new Set(entries.map(({ card }) => card)).size).toBe(entries.length);
    expect(new Set(entries.map(({ icon }) => icon)).size).toBe(entries.length);
    expect(new Set(entries.map(({ model }) => model)).size).toBe(entries.length);
    expect(new Set(entries.map(({ lodModel }) => lodModel)).size).toBe(entries.length);
  });

  it('replaces cached Dart geometry and pictures in flight and awards while retaining its tier', () => {
    const dart = manifest?.DART;
    if (!dart) throw new Error('No Dart asset');
    // Its pictures were drawn anew from the renewed hull (review 2026-12-15 B1), versioned past the cache.
    expect(dart.card).toMatch(/^\/assets\/images\/ships\/dart\.webp\?v=[0-9a-f]{10}$/);
    expect(dart.icon).toMatch(/^\/assets\/images\/ships\/icons\/dart\.webp\?v=[0-9a-f]{10}$/);
    expect(dart.scale).toBe(0.7);
    for (const url of [dart.model, dart.lodModel]) {
      const hash = createHash('sha256').update(readFileSync(served(url))).digest('hex').slice(0, 10);
      expect(new URL(url, 'https://astera.test').searchParams.get('v')).toBe(hash);
    }
  });

  it('resolves every canonical render, icon and model inside mobile transfer budgets', () => {
    for (const [id, asset] of Object.entries(manifest ?? {})) {
      expect(assets.HULL_LOD_MODEL[id as keyof typeof assets.HULL_LOD_MODEL])
        .toBe(asset.lodModel);
      for (const [kind, url, minKb, maxKb] of [
        ['card', asset.card, 0, 160],
        ['icon', asset.icon, 0, 40],
        /*
          THE FLOOR WAS 200 KB AND D197 CHANGED WHAT IT MEASURED.

          It was never a size requirement — it is a guard against a model that
          lost its material maps, written when every hull shipped its authored
          geometry and a file could only be small by being broken. `SHIP_TRIANGLE_CEILING`
          made geometry a POLICY: the Corsair went 10,132 triangles to 5,000 on the
          owner's instruction and its correct, fully-textured file is 182 KB.

          So the floor moves to where it still catches a stripped file and no
          longer catches a deliberately simplified one. The thing it was standing
          in for is asserted directly by the next test, which opens each GLB and
          requires meshopt geometry and each hull's authored WebP maps.
        */
        ['model', asset.model, 120, 300],
      ] as const) {
        const path = served(url);
        expect(existsSync(path), `${id} ${kind} is missing: ${url}`).toBe(true);
        if (existsSync(path)) {
          const sizeKb = statSync(path).size / 1024;
          expect(sizeKb, `${id} ${kind} is below ${minKb} KB`).toBeGreaterThanOrEqual(minKb);
          expect(sizeKb, `${id} ${kind} exceeds ${maxKb} KB`).toBeLessThanOrEqual(maxKb);
        }
      }
    }
  });

  it('ships meshopt geometry and each model’s authored WebP material maps', () => {
    for (const [id, asset] of Object.entries(manifest ?? {})) {
      const json = glbJson(served(asset.model));
      expect(json.extensionsRequired, `${id} mesh transport`).toContain('EXT_meshopt_compression');
      expect(json.extensionsRequired, `${id} texture transport`).toContain('EXT_texture_webp');
      expect(json.materials?.length, `${id} material`).toBeGreaterThan(0);
      // The replacement Dart is authored with one colour atlas, rather than three PBR maps.
      expect(json.images, `${id} texture count`).toHaveLength(3);
      expect(json.images?.every((image) => image.mimeType === 'image/webp'))
        .toBe(true);
    }
  });

  /** Hulls the owner gave whole and asked to keep so (2026-12-24: "poligon sayıları iyi, düşürme"); the far tier is still cut. */
  const KEPT_WHOLE: Readonly<Partial<Record<string, number>>> = { CATACLYSM: 9_986, PRAETORIAN: 7_090, LEVIATHAN: 10_462 };

  it('enforces full and low triangle ceilings for every formation hull', () => {
    for (const [id, asset] of Object.entries(manifest ?? {})) {
      const fullPath = served(asset.model);
      const lowPath = served(asset.lodModel);
      expect(existsSync(lowPath), `${id} LOD is missing: ${asset.lodModel}`).toBe(true);
      if (!existsSync(lowPath)) continue;

      const full = glbJson(fullPath);
      const low = glbJson(lowPath);
      const fullTriangles = triangleCount(full);
      const lowTriangles = triangleCount(low);
      const whole = KEPT_WHOLE[id];
      if (whole === undefined) expect(fullTriangles, `${id} full triangle ceiling`).toBeLessThanOrEqual(5_000);
      else expect(fullTriangles, `${id} keeps its triangles`).toBe(whole);
      // A hull kept whole is full of texture seams, which the cut never closes: the Hook stops at 3.9k.
      expect(lowTriangles, `${id} low triangle ceiling`).toBeLessThanOrEqual(whole === undefined ? 3_000 : 4_000);
      expect(lowTriangles, `${id} LOD must be cheaper`).toBeLessThan(fullTriangles);
      expect(low.extensionsRequired, `${id} LOD mesh transport`)
        .toContain('EXT_meshopt_compression');
      expect(low.extensionsRequired, `${id} LOD texture transport`).toContain('EXT_texture_webp');
      expect(low.images, `${id} LOD texture count`).toHaveLength(3);
      expect(low.images?.every((image) => image.mimeType === 'image/webp')).toBe(true);
      expect(statSync(lowPath).size / 1024, `${id} LOD transfer`).toBeLessThan(160);
    }
  });

  it('declares usable flight presentation metadata for every hull', () => {
    for (const [id, asset] of Object.entries(manifest ?? {})) {
      expect(asset.facing, `${id} facing`).toBeDefined();
      expect(asset.scale, `${id} scale`).toBeGreaterThan(0);
      expect(asset.light.color, `${id} light color`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(asset.light.intensity, `${id} light intensity`).toBeGreaterThan(0);
      expect(asset.light.distance, `${id} light distance`).toBeGreaterThan(0);
      expect(asset.trail.color, `${id} trail color`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(asset.trail.width, `${id} trail width`).toBeGreaterThan(0);
      expect(asset.pose.rotation, `${id} calibrated rotation`).toHaveLength(3);
      expect(asset.pose.rotation.every(Number.isFinite), `${id} finite rotation`).toBe(true);
      expect(Number.isFinite(asset.pose.height), `${id} finite height`).toBe(true);
    }
  });

  it('pins the owner-approved additive rotation and height calibration', () => {
    expect(Object.fromEntries(Object.entries(manifest ?? {}).map(([id, asset]) => [
      id,
      { ...asset.pose, rotation: [...asset.pose.rotation] },
    ]))).toEqual({
      DART: { rotation: [0, 0, 0], height: 0.12 },
      PIKE: { rotation: [0, 0, 0], height: 0.14 },
      RAMPART: { rotation: [0, 0, 0], height: 0.12 },
      WARDEN: { rotation: [0, 0, 0], height: 0.06 },
      COURIER: { rotation: [0, 0, 0], height: 0.12 },
      VIPER: { rotation: [0, 0, 0], height: 0.15 },
      TALON: { rotation: [0, 0, 0], height: 0.1 },
      STRONGHOLD: { rotation: [0, 0, 0], height: 0.09 },
      SENTINEL: { rotation: [0, 0, 0], height: 0.1 },
      WAYFARER: { rotation: [0, 0, 0], height: 0.12 },
      TEMPEST: { rotation: [0, 0, 0], height: 0.15 },
      BALLISTA: { rotation: [0, 0, 0], height: 0.09 },
      LEVIATHAN: { rotation: [0, 0, 0], height: 0.15 },
      PRAETORIAN: { rotation: [0, 0, 0], height: 0.16 },
      ATLAS: { rotation: [-15, 0, 0], height: 0.12 },
      NULLIFIER: { rotation: [0, 0, 0], height: 0 },
      GARBAGE_COLLECTOR: { rotation: [0, 0, 0], height: 0.12 },
      CATACLYSM: { rotation: [0, 0, 0], height: 0.13 },
      CORSAIR: { rotation: [0, 0, 0], height: 0.14 },
      CITADEL: { rotation: [0, 0, 0], height: 0.21 },
      PALADIN: { rotation: [0, 0, 0], height: 0.13 },
      ARGOSY: { rotation: [0, 0, 0], height: 0.12 },
    });
  });

  it('pins the nose axes measured in the six-side viewer', () => {
    // The eleven hulls renewed on 2026-12-15, and the Girdap (WARDEN) and EMP (SENTINEL) hulls renewed 2026-12-16 and
    // the Hook (CATACLYSM), Mirror (PRAETORIAN) and Colossus (LEVIATHAN) hulls of 2026-12-24, were
    // posed nose to -z by tools/polish_ship.py (ShipLab-checked).
    const measured = {
      DART: '-z', PIKE: '-z', RAMPART: '+x', WARDEN: '-z', COURIER: '+x',
      VIPER: '-z', TALON: '-z', STRONGHOLD: '-z', SENTINEL: '-z', WAYFARER: '+x',
      TEMPEST: '+x', BALLISTA: '-z', LEVIATHAN: '-z', PRAETORIAN: '-z', ATLAS: '+z',
      NULLIFIER: '-z', GARBAGE_COLLECTOR: '-z', CATACLYSM: '-z', CORSAIR: '-z',
      CITADEL: '-z', PALADIN: '-z', ARGOSY: '-x',
    } as const;
    expect(Object.fromEntries(
      Object.entries(manifest ?? {}).map(([id, asset]) => [id, asset.facing]),
    )).toEqual(measured);
  });

  it('uses each canonical icon in compact manifest surfaces', () => {
    for (const id of LIVE_MOBILE_HULLS) {
      const view = render(createElement(HullMark, { hull: id, className: 'size-6' }));
      expect(view.container.querySelector('img')).toHaveAttribute('src', manifest?.[id]?.icon);
      expect(view.container.querySelector('svg')).toBeNull();
      view.unmount();
    }
  });
});

describe('Fleet V2 opening preload', () => {
  const opening = (preload as unknown as { FLEET_V2_OPENING_ASSETS?: readonly string[] })
    .FLEET_V2_OPENING_ASSETS;

  it('warms Dart and no other Fleet V2 model', () => {
    expect(opening).toBeDefined();
    expect(manifest).toBeDefined();
    const dartModel = manifest?.DART?.model;
    expect(dartModel).toBeDefined();
    expect(opening).toContain(dartModel);
    const fleetModels = new Set(Object.values(manifest ?? {}).map(({ model }) => model));
    expect((opening ?? []).filter((url) => fleetModels.has(url))).toEqual([dartModel]);
  });

  it('keeps the approved opening model selection within 1.8 MB', () => {
    const bytes = (opening ?? []).reduce((total, url) => total + statSync(served(url)).size, 0);
    // The native asteroid maps add 40,252 B to the measured 1,756,053 B selection.
    // Wrecks, missile impacts and isotope bodies load separately from this list.
    expect(bytes).toBeLessThanOrEqual(1_800_000);
  });
});
