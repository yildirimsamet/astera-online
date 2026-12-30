#!/usr/bin/env node
/**
 * The three Commander Ships and their runway, from the bare models in assets/source. First the paint (design audit A3,
 * 2026-12-30, `tools/v2-commander-paint.py`): only the albedo and orm maps change, never the mesh. Then the light copies
 * (phase 14D, owner 2026-12-29): the base, the battle and the galaxy draw a hull some 60 to 160 px long, and load these;
 * only the ship's own sheet loads the full painted model. The full runway is no game file.
 * Meshopt geometry, webp maps. No normal map: it was baked for the full model's own normals, and over the thinned plates
 * it lay as blotches; the colour map holds the panel lines at this size.
 * The build fails when a copy is over `MAX_KB` or stands in another box than its model.
 *
 * After a change of paint: `tools/v2-commander-portraits.py`, so the pictures wear it too.
 *
 * Usage: node tools/v2-commander-lods.mjs (Blender thins the geometry: `BLENDER` names it, or the one on the Desktop)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CLI = join(ROOT, 'node_modules/.bin/gltf-transform');
const MAX_KB = 120;
/** What a hull that size on the screen needs. */
const TRIANGLES = 3_400;
const SOURCE = 'assets/source/models/commander', GAME = 'apps/web/public/assets/v2base';
const BLENDER = process.env.BLENDER ?? join(homedir(), 'Desktop/Blender-5.2.2/blender');
const MODELS = [
  ...['akinci', 'hisar', 'kilavuz'].map((hull) => ({
    paint: hull, bare: `${SOURCE}/commander_${hull}.glb`, full: `${GAME}/commander/commander_${hull}.glb`, light: `${GAME}/commander/commander_${hull}_lod.glb`, triangles: TRIANGLES,
  })),
  // The runway's arrows are paint on flat plates, and thinning pulled them out of shape: it keeps every triangle.
  { paint: 'pad', bare: `${SOURCE}/command_pad.glb`, full: null, light: `${GAME}/buildings/command_pad.glb`, triangles: 1e6 },
];

const fromCli = createRequire(`${realpathSync(join(ROOT, 'node_modules/@gltf-transform/cli'))}/`);
const { NodeIO, getBounds } = fromCli('@gltf-transform/core');
const { ALL_EXTENSIONS } = fromCli('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptEncoder } = fromCli('meshoptimizer');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const boxOf = async (file) => getBounds((await io.read(file)).getRoot().listScenes()[0]);

const scratch = mkdtempSync(join(tmpdir(), 'astera-commander-lods-'));
const run = (...args) => { execFileSync(CLI, args, { stdio: 'pipe' }); };

/** `bare` with its plates painted, written to `to`: the painter is given every corner's place and its spot in the atlas. */
async function painted(bare, paint, to) {
  const model = await io.read(bare);
  const corners = [];
  for (const plates of model.getRoot().listMeshes().flatMap((m) => m.listPrimitives())) {
    const place = plates.getAttribute('POSITION'), uv = plates.getAttribute('TEXCOORD_0'), order = plates.getIndices();
    for (let i = 0; i < order.getCount(); i++) corners.push(...place.getElement(order.getScalar(i), []), ...uv.getElement(order.getScalar(i), []));
  }
  writeFileSync(join(scratch, 'mesh.bin'), new Uint8Array(new Float32Array(corners).buffer));
  const maps = ['albedo', 'orm'].map((name) => ({ name, map: model.getRoot().listTextures().find((t) => t.getName().endsWith(name)) }));
  for (const { name, map } of maps) writeFileSync(join(scratch, `${name}.webp`), map.getImage());
  execFileSync('python3', ['-I', join(ROOT, 'tools/v2-commander-paint.py'), scratch, paint], { stdio: ['ignore', 'inherit', 'inherit'] });
  for (const { name, map } of maps) map.setImage(readFileSync(join(scratch, `${name}.png`))).setMimeType('image/png');
  const wet = join(scratch, 'wet.glb');
  await io.write(wet, model);
  run('webp', wet, to, '--formats', 'png', '--quality', '88');
}

try {
  for (const model of MODELS) {
    const from = model.full ? join(ROOT, model.full) : join(scratch, 'full.glb'), to = join(ROOT, model.light);
    await painted(join(ROOT, model.bare), model.paint, from);
    const [a, b, c] = [1, 2, 3].map((n) => join(scratch, `${String(n)}.glb`));
    execFileSync(BLENDER, ['-b', '-P', join(ROOT, 'tools/v2-commander-lods.py'), '--', from, c, String(model.triangles)], { stdio: 'pipe' });
    run('resize', c, a, '--width', '192', '--height', '192', '--pattern', '*{orm,emissive}');
    run('resize', a, b, '--width', '512', '--height', '512', '--pattern', '*albedo');
    run('webp', b, a, '--quality', '54');
    run('meshopt', a, to, '--level', 'high', '--quantize-position', '12', '--quantize-texcoord', '11');
    const kb = statSync(to).size / 1024;
    if (kb > MAX_KB) throw new Error(`${model.light} is ${kb.toFixed(0)} KB, at most ${String(MAX_KB)}`);
    const [full, light] = [await boxOf(from), await boxOf(to)];
    for (let i = 0; i < 3; i++) for (const side of ['min', 'max']) {
      if (Math.abs(full[side][i] - light[side][i]) > 0.03) throw new Error(`${model.light} stands in another box: ${String(light[side])} for ${String(full[side])}`);
    }
    console.log(`${model.light}: full ${(statSync(from).size / 1024).toFixed(0)} KB, light ${kb.toFixed(0)} KB`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
