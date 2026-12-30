#!/usr/bin/env node
/**
 * The light copies of the three Commander Ships and their runway (phase 14D, owner 2026-12-29): the base, the battle and
 * the galaxy draw a hull some 60 to 160 px long, and load these; only the ship's own sheet loads the full model. The full runway is no game file: it stays in assets/source.
 * Meshopt geometry, webp maps. No normal map: it was baked for the full model's own normals, and over the thinned plates
 * it lay as blotches; the colour map holds the panel lines at this size.
 * The build fails when a copy is over `MAX_KB` or stands in another box than its model.
 *
 * Usage: node tools/v2-commander-lods.mjs (Blender thins the geometry: `BLENDER` names it, or the one on the Desktop)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const CLI = join(ROOT, 'node_modules/.bin/gltf-transform');
const MAX_KB = 120;
/** What a hull that size on the screen needs. */
const TRIANGLES = 3_400;
/** The runway's arrows are paint on flat plates, and thinning pulled them out of shape: it keeps every triangle. */
const RUNWAY = { from: 'assets/source/models/commander/command_pad.glb', to: 'apps/web/public/assets/v2base/buildings/command_pad.glb', triangles: 1e6 };
const BLENDER = process.env.BLENDER ?? join(homedir(), 'Desktop/Blender-5.2.2/blender');
const HULLS = ['akinci', 'hisar', 'kilavuz'].map((hull) => `apps/web/public/assets/v2base/commander/commander_${hull}`)
  .map((path) => ({ from: `${path}.glb`, to: `${path}_lod.glb`, triangles: TRIANGLES }));

const fromCli = createRequire(`${realpathSync(join(ROOT, 'node_modules/@gltf-transform/cli'))}/`);
const { NodeIO, getBounds } = fromCli('@gltf-transform/core');
const { ALL_EXTENSIONS } = fromCli('@gltf-transform/extensions');
const { MeshoptDecoder } = fromCli('meshoptimizer');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const boxOf = async (file) => getBounds((await io.read(file)).getRoot().listScenes()[0]);

const scratch = mkdtempSync(join(tmpdir(), 'astera-commander-lods-'));
const run = (...args) => { execFileSync(CLI, args, { stdio: 'pipe' }); };
try {
  for (const model of [...HULLS, RUNWAY]) {
    const from = join(ROOT, model.from), to = join(ROOT, model.to);
    const [a, b, c] = [1, 2, 3].map((n) => join(scratch, `${String(n)}.glb`));
    execFileSync(BLENDER, ['-b', '-P', join(ROOT, 'tools/v2-commander-lods.py'), '--', from, c, String(model.triangles)], { stdio: 'pipe' });
    run('resize', c, a, '--width', '192', '--height', '192', '--pattern', '*{orm,emissive}');
    run('resize', a, b, '--width', '512', '--height', '512', '--pattern', '*albedo');
    run('webp', b, a, '--quality', '58');
    run('meshopt', a, to, '--level', 'high', '--quantize-position', '12', '--quantize-texcoord', '11');
    const kb = statSync(to).size / 1024;
    if (kb > MAX_KB) throw new Error(`${model.to} is ${kb.toFixed(0)} KB, at most ${String(MAX_KB)}`);
    const [full, light] = [await boxOf(from), await boxOf(to)];
    for (let i = 0; i < 3; i++) for (const side of ['min', 'max']) {
      if (Math.abs(full[side][i] - light[side][i]) > 0.03) throw new Error(`${model.to} stands in another box: ${String(light[side])} for ${String(full[side])}`);
    }
    console.log(`${model.to}: ${(statSync(from).size / 1024).toFixed(0)} KB, light ${kb.toFixed(0)} KB`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
