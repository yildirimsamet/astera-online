/**
 * THE v2 FLEET'S PICTURES, STEP 1 (owner 2026-12-03, item 8). Astera's own hulls named in `KIT_SHIPS`
 * (`apps/web/src/v2base/kitModels.ts`) written out whole and plain for Blender: nose down +z (the measured facing and
 * pose of `fleet-v2-assets.ts`), middle on the origin, inside a circle one unit across whichever way they turn.
 *
 *   pnpm exec tsx tools/v2-base-fleet.mjs <dir>
 *   ~/Desktop/Blender-5.2.2/blender -b -P tools/v2-base-fleet-render.py -- <dir>
 *   python3 tools/v2-base-fleet-sheet.py <dir>
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import * as T from '../apps/web/node_modules/three/build/three.module.js';
import { COSMETICS } from '../packages/rules/src/index.ts';
import { KIT_SHIPS } from '../apps/web/src/v2base/kitModels.ts';
import { shipDress } from '../apps/web/src/v2base/shipSkin.ts';

const gltfRequire = createRequire(realpathSync(new URL('../node_modules/@gltf-transform/cli/package.json', import.meta.url)));
const { NodeIO } = gltfRequire('@gltf-transform/core');
const { ALL_EXTENSIONS } = gltfRequire('@gltf-transform/extensions');
const { dequantize, flatten, clearNodeTransform } = gltfRequire('@gltf-transform/functions');
const { MeshoptDecoder } = gltfRequire('meshoptimizer');

const out = process.argv[2];
if (!out) throw new Error('usage: v2-base-fleet.mjs <dir>');
await mkdir(out, { recursive: true });
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const AXIS = { '+z': 0, '-z': Math.PI, '-x': Math.PI / 2, '+x': -Math.PI / 2 };

// Every type's own hull, then each skin made for a type as `<TYPE>.<skin>` (owner 2026-12-16: its cards show the skin).
const looks = [
  ...Object.keys(KIT_SHIPS).map((type) => [type, shipDress(type)]),
  ...COSMETICS.filter((c) => c.category === 'SHIP' && c.hull in KIT_SHIPS)
    .map((c) => [`${c.hull}.${c.id.replace(/^ship-/, '')}`, shipDress(c.hull, { [c.hull]: c.id })]),
];
for (const [type, asset] of looks) {
  const source = asset.model.split('?')[0].split('/').slice(-2).join('/');
  const doc = await io.read(resolve('apps/web/public', asset.model.split('?')[0].slice(1)));
  await doc.transform(dequantize(), flatten());
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_meshopt_compression') e.dispose();
  const turn = new T.Matrix4().makeRotationY(typeof asset.facing === 'number' ? -asset.facing : AXIS[asset.facing]);
  const [px, py, pz] = asset.pose.rotation.map((d) => d * Math.PI / 180);
  const pose = new T.Matrix4().makeRotationFromEuler(new T.Euler(px, py, pz, 'XYZ'));
  const at = [];
  const v = new T.Vector3();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = new T.Matrix4().multiplyMatrices(pose, turn).multiply(new T.Matrix4().fromArray(node.getWorldMatrix()));
    node.setMatrix(m.toArray());
    clearNodeTransform(node);
    for (const prim of mesh.listPrimitives()) {
      const p = prim.getAttribute('POSITION');
      for (let i = 0; i < p.getCount(); i++) at.push(v.fromArray(p.getElement(i, [0, 0, 0])).clone());
    }
  }
  const box = new T.Box3().setFromPoints(at);
  const mid = box.getCenter(new T.Vector3());
  const r = Math.max(...at.map((p) => Math.hypot(p.x - mid.x, p.z - mid.z)));
  const k = 0.5 / r;
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    node.setScale([k, k, k]).setTranslation([-mid.x * k, -mid.y * k, -mid.z * k]);
  }
  await writeFile(join(out, `${type}.glb`), await io.writeBinary(doc));
  console.log(type.padEnd(10), source.padEnd(18), `height ${((box.max.y - box.min.y) * k).toFixed(2)}`, doc.getRoot().listMaterials().map((m) => [m.getBaseColorTexture() && 'base', m.getNormalTexture() && 'normal', m.getMetallicRoughnessTexture() && 'mr', m.getEmissiveTexture() && 'glow'].filter(Boolean).join('+')).join());
}
