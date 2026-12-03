/**
 * v2 BASE KIT (notebook §10.7, step 4.1). Offline authoring: the Synty FBX models named in
 * `apps/web/src/v2base/kitModels.ts` become one GLB, one tile = one unit. Each model is a single
 * mesh node standing on y = 0 and centred on its footprint, so the scene only places it
 * (quantisation may give the node a scale and offset; its world bounds are what count). The two pack atlases go beside it as WebP; the mesh's material name says which.
 *
 *   pnpm exec tsx tools/v2-base-assets.mjs [path to game-assets/library/models]
 *
 * The source FBX files stay in the shared library (licence: use in the game, no redistribution).
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import * as T from '../apps/web/node_modules/three/build/three.module.js';
import { FBXLoader } from '../apps/web/node_modules/three/examples/jsm/loaders/FBXLoader.js';
import { GLTFExporter } from '../apps/web/node_modules/three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from '../apps/web/node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';
import { KIT_FX, KIT_SHIPS, KIT_MODELS, KIT_OBSTACLES } from '../apps/web/src/v2base/kitModels.ts';
import { OBSTACLES, footprintOf } from '../packages/rules/src/base2d/index.ts';

/** sharp is a dependency of the ui-audit package; gltf-transform and meshoptimizer come with its CLI. */
const sharp = createRequire(new URL('../packages/ui-audit/package.json', import.meta.url))('sharp');
const gltfRequire = createRequire(realpathSync(new URL('../node_modules/@gltf-transform/cli/package.json', import.meta.url)));
const { NodeIO } = gltfRequire('@gltf-transform/core');
const { ALL_EXTENSIONS } = gltfRequire('@gltf-transform/extensions');
const { meshopt, simplify, weld } = gltfRequire('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = gltfRequire('meshoptimizer');

/** FBXLoader touches `document` only to make texture images; textures are not loaded here. */
const ignore = () => undefined;
globalThis.document = { createElementNS: () => ({ style: {}, addEventListener: ignore, removeEventListener: ignore, setAttribute: ignore }) };
/** GLTFExporter writes the binary through a FileReader. */
globalThis.FileReader = class {
  result = null;
  onloadend = null;
  readAsArrayBuffer(blob) { void blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); }); }
};

const library = resolve(process.argv[2] ?? '../game-assets/library/models');
const out = resolve('apps/web/public/assets/v2base');
const ATLAS = {
  worlds: 'textures/polygon-scifi-worlds/polygonscifiworlds--textures--alts--polygonscifiworlds-01-a.png',
  space: 'textures/polygon-scifi-space/textures--polygonscifispace-texture-01-a.png',
};
/** How much of its footprint a model may cover, and how tall it may stand (in footprints). A wall is a
 * slim post: the scene draws the field between two posts (`WallField`). */
const FILL = { WALL: 1, POST: 0.32, OTHER: 0.86 };
const MAX_HEIGHT = 1.5;

const materials = { worlds: new T.MeshStandardMaterial({ name: 'worlds' }), space: new T.MeshStandardMaterial({ name: 'space' }) };

async function build(node, source, footprint, fill, keep = ['position', 'normal', 'uv']) {
  const [folder, stem] = source.split('::');
  const buf = await readFile(resolve(library, folder, `${stem}.fbx`));
  const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
  obj.updateMatrixWorld(true);
  const parts = [];
  obj.traverse((n) => {
    if (!n.isMesh) return;
    const g = n.geometry.clone().applyMatrix4(n.matrixWorld);
    for (const name of Object.keys(g.attributes)) if (!keep.includes(name)) g.deleteAttribute(name);
    g.clearGroups();
    parts.push(g.index ? g.toNonIndexed() : g);
  });
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error(`${node}: meshes do not merge`);
  if (keep.includes('normal')) merged.normalizeNormals();
  const geometry = mergeVertices(merged, 1e-4);
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = box.getSize(new T.Vector3());
  const k = Math.min(footprint * fill / Math.max(size.x, size.z), footprint * MAX_HEIGHT / size.y);
  const c = box.getCenter(new T.Vector3());
  geometry.translate(-c.x, -box.min.y, -c.z);
  geometry.scale(k, k, k);
  const mesh = new T.Mesh(geometry, folder.includes('scifi-space') ? materials.space : materials.worlds);
  mesh.name = node;
  return mesh;
}

const scene = new T.Scene();
const sources = [];
for (const [type, models] of Object.entries(KIT_MODELS)) {
  for (const m of models) {
    scene.add(await build(m.node, m.source, footprintOf(type), type === 'ENERGY_WALL' ? FILL.POST : FILL.OTHER));
    sources.push([m.node, m.source]);
  }
}
for (const m of Object.values(KIT_FX)) {
  scene.add(await build(m.node, m.source, 1, FILL.WALL));
  sources.push([m.node, m.source]);
}
for (const [kind, m] of Object.entries(KIT_OBSTACLES)) {
  scene.add(await build(m.node, m.source, OBSTACLES[kind].size, FILL.OTHER));
  sources.push([m.node, m.source]);
}

await mkdir(out, { recursive: true });
// Meshopt (EXT_meshopt_compression + quantisation): the web already decodes it (`facing.ts`).
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
async function writeKit(root, file, ratio = 1) {
  const raw = await new GLTFExporter().parseAsync(root, { binary: true });
  const doc = await io.readBinary(new Uint8Array(raw));
  if (ratio < 1) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.04 }));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const bytes = await io.writeBinary(doc);
  await writeFile(resolve(out, file), bytes);
  return bytes.byteLength;
}
const glb = { byteLength: await writeKit(scene, 'base-kit.glb') };
// The battle's ships: a hundred may be on the field, so a third of their triangles. They are shaded
// flat from their faces, so no normals: that lets neighbouring faces share corners and be simplified.
const fleet = new T.Scene();
for (const m of Object.values(KIT_SHIPS)) {
  fleet.add(await build(m.node, m.source, 1, 1, ['position', 'uv']));
  sources.push([m.node, m.source]);
}
await MeshoptSimplifier.ready;
console.log(`fleet-kit.glb ${String(await writeKit(fleet, 'fleet-kit.glb', 0.3))} bytes`);
for (const [name, path] of Object.entries(ATLAS)) {
  await sharp(resolve(library, path)).resize(1024, 1024).webp({ quality: 88 }).toFile(resolve(out, `atlas-${name}.webp`));
}
for (const [node, source] of sources) console.log(`${node.padEnd(20)} ${source}`);
console.log(`base-kit.glb ${String(glb.byteLength)} bytes`);
