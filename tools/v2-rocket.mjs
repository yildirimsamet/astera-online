#!/usr/bin/env node
/**
 * The cargo rocket for the game (owner 2026-12-08: "Kapsül roketinin modeli çok basit ve çirkin"): agy's Blender model
 * (`assets/source/models/rocket/cargo_rocket/cargo_rocket.glb`, spec `astera-agy/B2f.md` part 2) becomes
 * `apps/web/public/assets/v2base/rocket/cargo_rocket.glb`: meshopt geometry, webp maps, the colour map at most 512 px and
 * the rest 256 px. Its nodes stay (`cargo_rocket`, `leg_pivot_0..3` with `leg_0..3`, the `flame` and `hatch` empties):
 * the game animates them (`rocket.ts`). The contract is checked here and the build fails if it is broken.
 *
 * Usage: node tools/v2-rocket.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SOURCE = join(ROOT, 'assets/source/models/rocket/cargo_rocket/cargo_rocket.glb');
const OUT = join(ROOT, 'apps/web/public/assets/v2base/rocket');
const TARGET = join(OUT, 'cargo_rocket.glb');
const CLI = join(ROOT, 'node_modules/.bin/gltf-transform');

mkdirSync(OUT, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), 'astera-v2-rocket-'));
try {
  const small = join(scratch, 'cargo_rocket.glb');
  execFileSync(CLI, ['resize', SOURCE, small, '--width', '256', '--height', '256', '--pattern', '*{normal,orm,emissive}'], { stdio: 'pipe' });
  execFileSync(CLI, ['optimize', small, TARGET, '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '512',
    '--join', 'false', '--flatten', 'false', '--instance', 'false', '--simplify', 'false', '--palette', 'false',
    // The empties (`flame`, `hatch`) carry no mesh; pruning would drop them.
    '--prune', 'false'], { stdio: 'pipe' });
  console.log(`cargo_rocket: ${String(Math.round(statSync(SOURCE).size / 1024))} KB → ${String(Math.round(statSync(TARGET).size / 1024))} KB`);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const fromCli = createRequire(`${realpathSync(join(ROOT, 'node_modules/@gltf-transform/cli'))}/`);
const { NodeIO, getBounds } = fromCli('@gltf-transform/core');
const { ALL_EXTENSIONS } = fromCli('@gltf-transform/extensions');
const { MeshoptDecoder } = fromCli('meshoptimizer');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(TARGET);
const nodes = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
const need = (name) => { const n = nodes.get(name); if (!n) throw new Error(`cargo_rocket.glb has no ${name}`); return n; };
const near = (a, b, what) => { if (Math.abs(a - b) > 0.02) throw new Error(`cargo_rocket.glb: ${what} is ${String(a)}, the contract says ${String(b)}`); };
const hull = getBounds(need('cargo_rocket'));
near(hull.min[1], 0, 'the tail');
near(hull.max[1], 6, 'the nose');
near(need('flame').getTranslation()[1], 0, 'the flame');
near(need('hatch').getTranslation()[1], 2.94, 'the hatch');
for (let i = 0; i < 4; i++) { near(need(`leg_pivot_${String(i)}`).getTranslation()[1], 0.9, `leg_pivot_${String(i)}`); need(`leg_${String(i)}`); }
console.log('contract: tail 0, nose 6, flame 0, hatch 2.94, four leg pivots at 0.9');
