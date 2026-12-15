/**
 * v2-fx-kit.mjs — cut the base's small effect kit (`fx-kit.glb`: the build frame, the builder drone, a debris piece) out of
 * `base-kit.glb`, so opening the base does not download the whole 3.8 MB kit (review 2026-12-11 V-06). Keeps every vertex
 * attribute, UVs included: the pieces are painted from the kit atlas, and without UVs they read one corner pixel (black).
 *
 *   node tools/v2-fx-kit.mjs
 */
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cli = createRequire(createRequire(join(root, 'package.json')).resolve('@gltf-transform/cli'));
const load = (name) => import(pathToFileURL(cli.resolve(name)).href);
const { NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS } = await load('@gltf-transform/extensions');
const { prune } = await load('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder } = await load('meshoptimizer');

const KEEP = new Set(['FX_FRAME', 'FX_DRONE', 'OB_DEBRIS']);
const dir = join(root, 'apps/web/public/assets/v2base');
await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(join(dir, 'base-kit.glb'));
const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
for (const node of doc.getRoot().listNodes()) if (!KEEP.has(node.getName()) && node.getParentNode() === null) scene.removeChild(node);
for (const node of doc.getRoot().listNodes()) if (!KEEP.has(node.getName()) && node.getParentNode() === null && !scene.listChildren().includes(node)) node.dispose();
// keepAttributes: the kit's materials carry no texture (the atlas is set in the game), so a plain prune drops the UVs.
await doc.transform(prune({ keepAttributes: true }));
await io.write(join(dir, 'fx-kit.glb'), doc);
console.log('fx-kit.glb:', doc.getRoot().listNodes().map((n) => n.getName()).join(', '));
