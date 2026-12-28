// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { describe, expect, it } from 'vitest';
import { HULL_MODEL, HULL_LOD_MODEL, MODEL_FACING, MODEL_POSE } from '../src/ui/assets.js';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';
import { posedCraft } from '../src/galaxy/model.js';
import { nativeEngineAnchors } from '../src/galaxy/engineAnchors.js';

/** The hulls renewed on 2026-12-15, 2026-12-16 and 2026-12-24 (owner picks), with the exhausts each one's stern shows. */
const RENEWED = {
  DART: 2, CORSAIR: 2, STRONGHOLD: 4, CITADEL: 4, GARBAGE_COLLECTOR: 2, TALON: 4, VIPER: 3, PIKE: 1, BALLISTA: 2, NULLIFIER: 2, PALADIN: 3,
  // 2026-12-16 (owner): Girdap and EMP get their own new hulls.
  WARDEN: 2, SENTINEL: 2,
  // 2026-12-24 (owner): the Hook's four drives (two over two), the Mirror's two, the Colossus's row of four.
  CATACLYSM: 4, PRAETORIAN: 2, LEVIATHAN: 4,
} as const;
type Renewed = keyof typeof RENEWED;
const HULLS = Object.keys(RENEWED) as Renewed[];

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Decode the actual shipped geometry; pixel decoding belongs to the browser review.
loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: () => Promise.resolve(new THREE.Texture()) }));

async function load(hull: Renewed, url: string) {
  const bytes = new Uint8Array(readFileSync(`public${url.split('?')[0]}`));
  const gltf = await loader.parseAsync(bytes.buffer, '');
  const craft = posedCraft(gltf.scene, MODEL_FACING[HULL_MODEL[hull]]!, MODEL_POSE[HULL_MODEL[hull]]);
  craft.updateWorldMatrix(true, true);
  return craft;
}

describe('the renewed hulls as shipped', () => {
  it.each(HULLS)('%s: both tiers level, centred and the same size, one unit at their longest', async (hull) => {
    const sizes = [];
    for (const url of [HULL_MODEL[hull], HULL_LOD_MODEL[hull]]) {
      const craft = await load(hull, url);
      const bounds = new THREE.Box3().setFromObject(craft);
      const size = bounds.getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(1, 3);
      expect(size.y).toBeLessThan(0.35);
      expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(0, 2);
      expect(bounds.getCenter(new THREE.Vector3()).z).toBeCloseTo(0, 2);
      sizes.push(size.toArray());
    }
    // the low tier may lose a fin tip to the cut, never more
    for (let axis = 0; axis < 3; axis++) expect(Math.abs(sizes[0]![axis]! - sizes[1]![axis]!)).toBeLessThan(0.02);
  });

  it.each(HULLS)('%s: every jet sits on its stern, where a ray from behind meets the hull', async (hull) => {
    const ports = nativeEngineAnchors(HULL_MODEL[hull]);
    expect(ports).toHaveLength(RENEWED[hull]);
    const craft = await load(hull, HULL_MODEL[hull]);
    for (const port of ports ?? []) {
      const ray = new THREE.Raycaster(new THREE.Vector3(port[0], port[1], -0.7), new THREE.Vector3(0, 0, 1));
      const hit = ray.intersectObject(craft, true)[0];
      expect(hit, `${hull}: nozzle ${port.join(',')} misses the hull`).toBeDefined();
      // The flame starts at the nozzle's lip: no gap behind it, not buried in it.
      expect(Math.abs(hit!.point.z - port[2]), `${hull}: nozzle ${port.join(',')}`).toBeLessThan(0.06);
      expect(hit!.point.z).toBeLessThan(-0.2); // a wing pod's drive may end ahead of the tail
    }
  });
});

/**
 * The cards and icons are pictures of the renewed hulls (review 2026-12-15 B1: the troop cards still showed the old
 * ships). Each is drawn from the hull itself (tools/v2-ship-cards.py), and its URL carries its content version so the
 * phone's immutable /assets cache cannot keep the old picture.
 */
describe('the renewed hulls\' pictures', () => {
  const sha = (url: string): string => createHash('sha256').update(readFileSync(`public${url.split('?')[0]}`)).digest('hex').slice(0, 10);

  it.each(HULLS)('%s: card and icon carry their own content version', (hull) => {
    const a = FLEET_V2_ASSET_MANIFEST[hull];
    for (const url of [a.card, a.icon]) expect(url).toBe(`${url.split('?')[0]}?v=${sha(url)}`);
  });
});
