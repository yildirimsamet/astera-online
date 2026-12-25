/**
 * THE LOOKS, CUT OUT (owner 2026-12-23, 2026-12-24): each drawn by the shop's own 3D stage on a clear ground and trimmed to
 * itself. Without names it draws the welcome week's three; with names it draws those looks for the shop's shelves. Needs the
 * web dev server and a GPU.
 *
 *   WEB=http://127.0.0.1:5173 node tools/skin-cutouts.mjs
 *   WEB=http://127.0.0.1:5173 node tools/skin-cutouts.mjs planet-lava ring-aurora ...
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
import { chromium } from 'playwright';
const sharp = createRequire(`${realpathSync('node_modules/@gltf-transform/cli')}/`)('sharp');

const named = process.argv.slice(2);
const OUT = named.length > 0 ? 'apps/web/public/assets/images/shop/looks' : 'apps/web/public/assets/images/cosmetics/cutout';
const WIDTH = named.length > 0 ? 460 : 560;
const web = process.env.WEB ?? 'http://localhost:5173';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan'] });
const queue = named.length > 0 ? [...named] : ['ring-helios', 'engine-titan', 'ring-envoy'];
const draw = async (id) => {
  const planet = id.startsWith('planet-');
  const stage = planet ? '[data-skin-stage]' : '[data-cosmetic-stage]';
  const page = await browser.newPage({ viewport: { width: 600, height: 400 }, deviceScaleFactor: 2 });
  await page.goto(`${web}/v2-gallery.html?view=${planet ? 'skin' : 'cosmetic'}-card:${id}&lng=en`, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: `html, body, body * { background: transparent !important; visibility: hidden; }
    ${stage}, ${stage} * { visibility: visible !important; }
    ${stage} { position: fixed !important; inset: 0 !important; width: 600px !important; height: 400px !important; }` });
  await page.locator(planet ? '[data-skin-ready="true"]' : '[data-cosmetic-ready="true"]').waitFor({ timeout: 50_000 });
  // The stage grew to its new size after it was ready: let it draw at that size.
  await page.waitForTimeout(500);
  const clear = await page.screenshot({ omitBackground: true });
  // Light brighter than its own cover (a black hole's gas, a star's shafts) washes out on a clear ground: its colour is read on black.
  await page.addStyleTag({ content: 'html { background: #000 !important; visibility: visible; }' });
  const dark = await page.screenshot();
  await page.close();
  const { data, info } = await sharp(clear).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const seen = await sharp(dark).removeAlpha().raw().toBuffer();
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    const cover = Math.max(data[i + 3], seen[j], seen[j + 1], seen[j + 2]);
    data[i + 3] = cover;
    for (let k = 0; k < 3; k++) data[i + k] = cover === 0 ? 0 : Math.round(seen[j + k] / cover * 255);
  }
  const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 6 }).resize({ width: WIDTH, height: WIDTH, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84, alphaQuality: 88 }).toFile(`${OUT}/${id}.webp`);
  assert.ok(cut.width > 200 && cut.size > 3_000, id);
  console.log(`${id}: ${String(cut.width)}×${String(cut.height)}, ${String(Math.round(cut.size / 1024))} KB`);
};
try {
  await Promise.all([1, 2, 3].map(async () => {
    for (let id = queue.shift(); id; id = queue.shift()) await draw(id);
  }));
} finally {
  await browser.close();
}
