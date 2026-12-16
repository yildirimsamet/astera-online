/**
 * THE CARGO ROCKET IN POLISHED TITANIUM (owner 2026-12-16: "parlak titanium parlak metal", polish the skin). Reads agy's
 * gunmetal rocket (kept as the source), re-grades its painted maps and writes the game's model:
 * - base colour: the grey metal goes to bright, faintly cool titanium with its panel detail kept; painted accents
 *   (the cyan rings, the hazard stripes, the stencils) keep their own colour;
 * - ORM: the metal is made fully metal and smoother (polished), the accents keep theirs; AO is kept.
 * Geometry, normals, emissive and node names are untouched.
 *
 *   node tools/v2-rocket-titanium.mjs
 */
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// The root has only the gltf-transform CLI; its own core, extensions, meshoptimizer and sharp are reached through it.
const fromCli = createRequire(`${realpathSync('node_modules/@gltf-transform/cli')}/`);
const { NodeIO } = fromCli('@gltf-transform/core');
const { ALL_EXTENSIONS } = fromCli('@gltf-transform/extensions');
const { MeshoptDecoder, MeshoptEncoder } = fromCli('meshoptimizer');
const sharp = fromCli('sharp');

const SOURCE = 'assets/source/models/rocket/cargo_rocket.gunmetal.glb';
const OUT = 'apps/web/public/assets/v2base/rocket/cargo_rocket.glb';
/** Titanium from shadowed to lit panel, sRGB 0–1 (a little blue in the light, as bead-blasted titanium reads). */
const DARK = [0.34, 0.35, 0.37];
const LIGHT = [0.9, 0.91, 0.93];
/** The source's metal spans about this much luminance; it is stretched over DARK → LIGHT. */
const SPAN = 0.5;
const POLISH = { rough: [0.16, 0.38], roughScale: 0.55, metal: 0.92 };

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How much a pixel is a painted accent rather than bare metal, 0–1. */
const accent = (r, g, b) => {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  return smooth(0.22, 0.42, hi > 0 ? (hi - lo) / hi : 0) * smooth(0.12, 0.28, hi);
};

async function raw(image) {
  const { data, info } = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}

async function regrade(io) {
  const doc = await io.read(SOURCE);
  const mat = doc.getRoot().listMaterials()[0];
  if (!mat) throw new Error('the rocket has no material');
  const base = mat.getBaseColorTexture(), orm = mat.getMetallicRoughnessTexture();
  if (!base || !orm) throw new Error('the rocket lost its base colour or ORM map');
  const colour = await raw(base.getImage());
  const out = Buffer.alloc(colour.data.length);
  for (let i = 0; i < colour.data.length; i += 3) {
    const r = colour.data[i] / 255, g = colour.data[i + 1] / 255, b = colour.data[i + 2] / 255;
    const t = Math.pow(Math.min(1, (0.2126 * r + 0.7152 * g + 0.0722 * b) / SPAN), 0.8);
    const a = accent(r, g, b);
    for (let c = 0; c < 3; c++) {
      const metal = DARK[c] + (LIGHT[c] - DARK[c]) * t;
      const own = Math.min(1, [r, g, b][c] * 1.15);
      out[i + c] = Math.round(255 * (metal + (own - metal) * a));
    }
  }
  base.setImage(await sharp(out, { raw: colour.info }).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');

  const ormRaw = await raw(orm.getImage());
  const mask = await sharp(colour.data, { raw: colour.info }).resize(ormRaw.info.width, ormRaw.info.height).raw().toBuffer();
  const ormOut = Buffer.from(ormRaw.data);
  for (let i = 0; i < ormRaw.data.length; i += 3) {
    const a = accent(mask[i] / 255, mask[i + 1] / 255, mask[i + 2] / 255);
    const rough = ormRaw.data[i + 1] / 255, metal = ormRaw.data[i + 2] / 255;
    const polished = Math.min(POLISH.rough[1], Math.max(POLISH.rough[0], rough * POLISH.roughScale));
    ormOut[i + 1] = Math.round(255 * (polished + (rough - polished) * a));
    ormOut[i + 2] = Math.round(255 * (POLISH.metal + (metal - POLISH.metal) * a));
  }
  orm.setImage(await sharp(ormOut, { raw: ormRaw.info }).webp({ quality: 90 }).toBuffer()).setMimeType('image/webp');
  return doc;
}

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await regrade(io);
writeFileSync(OUT, await io.writeBinary(doc));
console.log(`titanium rocket: ${String(readFileSync(OUT).length)} bytes -> ${OUT}`);
