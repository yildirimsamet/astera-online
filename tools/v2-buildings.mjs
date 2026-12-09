#!/usr/bin/env node
/**
 * The base's 3D buildings for the game (savaş kalbi §12 Z2; owner 2026-12-08: "üs 3 boyutlu"): every model agy made
 * in Blender (`assets/source/models/buildings/<id>/<id>.glb`, spec `astera-agy/B2.md`) becomes
 * `apps/web/public/assets/v2base/buildings/<id>.glb`: meshopt geometry, webp maps, the colour map at most 512 px and
 * the normal, ORM and emissive maps 256 px (a building is at most ~300 device px across on a phone, and every map is a
 * full RGBA copy on the GPU until KTX2: tools/arena-ktx2.mjs, run on the VPS). Hierarchy, empties and clips stay.
 * A base has one command centre, the most looked-at building: its maps are twice that (owner 2026-12-09, B2i: its
 * markings and seams blur at 512).
 *
 * It then measures every game model and writes `apps/web/src/v2base/buildingModels.generated.ts`: each type's half width,
 * its height and its clips, which the game and its tests read without loading a model.
 *
 * Usage: node tools/v2-buildings.mjs [id ...]   (no ids: all of them; the measured file always lists every model)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'assets/source/models/buildings');
const OUT = join(ROOT, 'apps/web/public/assets/v2base/buildings');
const CLI = join(ROOT, 'node_modules/.bin/gltf-transform');
/** Not game models: agy's first tries and the approved style pilot (its game model is `bastion`). */
const SKIP = new Set(['_old', 'bastion_r']);

const ids = process.argv.slice(2).length > 0 ? process.argv.slice(2)
  : readdirSync(SRC).filter((d) => !SKIP.has(d) && existsSync(join(SRC, d, `${d}.glb`)));
/** Models drawn with twice the map size (see above). */
const SHARP = new Set(['command_center']);
mkdirSync(OUT, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), 'astera-v2-buildings-'));
try {
  for (const id of ids) {
    const lesser = SHARP.has(id) ? '512' : '256', colour = SHARP.has(id) ? '1024' : '512';
    const source = join(SRC, id, `${id}.glb`);
    const small = join(scratch, `${id}.glb`);
    const target = join(OUT, `${id}.glb`);
    // Shrink the lesser maps first, from the lossless source, so each is compressed to webp only once.
    execFileSync(CLI, ['resize', source, small, '--width', lesser, '--height', lesser, '--pattern', '*{normal,orm,emissive}'], { stdio: 'pipe' });
    execFileSync(CLI, ['optimize', small, target, '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', colour,
      '--join', 'false', '--flatten', 'false', '--instance', 'false', '--simplify', 'false', '--palette', 'false'], { stdio: 'pipe' });
    console.log(`${id}: ${String(Math.round(statSync(source).size / 1024))} KB → ${String(Math.round(statSync(target).size / 1024))} KB`);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

const fromCli = createRequire(`${realpathSync(join(ROOT, 'node_modules/@gltf-transform/cli'))}/`);
const { NodeIO, getBounds } = fromCli('@gltf-transform/core');
const { ALL_EXTENSIONS } = fromCli('@gltf-transform/extensions');
const { MeshoptDecoder } = fromCli('meshoptimizer');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const round = (v) => Math.round(v * 100) / 100;
const lines = [];
for (const file of readdirSync(OUT).filter((f) => f.endsWith('.glb')).sort()) {
  const doc = await io.read(join(OUT, file));
  const { min, max } = getBounds(doc.getRoot().listScenes()[0]);
  const id = file.slice(0, -4);
  const clips = doc.getRoot().listAnimations().map((a) => `'${a.getName()}'`).join(', ');
  // Half its width (a gun's barrel may reach out past the front), how high it stands, how deep it hides below the ground.
  lines.push(`  ${id.toUpperCase()}: { file: '${id}', half: ${String(round(Math.max(-min[0], max[0], -min[2])))}, top: ${String(round(max[1]))}, below: ${String(round(-min[1]))}, clips: [${clips}] },`);
}
writeFileSync(join(ROOT, 'apps/web/src/v2base/buildingModels.generated.ts'), `// Written by tools/v2-buildings.mjs from the game models: do not edit by hand.
export const BUILDING_MODELS = {
${lines.join('\n')}
} as const satisfies Readonly<Record<string, { file: string; half: number; top: number; below: number; clips: readonly string[] }>>;
`);
console.log(`measured ${String(lines.length)} models`);
