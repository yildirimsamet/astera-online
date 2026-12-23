/**
 * THE LOOKS OF THE WELCOME WEEK, CUT OUT (owner 2026-12-23): each drawn by the shop's own 3D stage on a clear ground and
 * trimmed to itself, for its box and for the stage until the live model is up. Needs the web dev server.
 *
 *   WEB=http://127.0.0.1:5173 node tools/skin-cutouts.mjs
 */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
import { chromium } from 'playwright';
const sharp = createRequire(`${realpathSync('node_modules/@gltf-transform/cli')}/`)('sharp');

const OUT = 'apps/web/public/assets/images/cosmetics/cutout';
const web = process.env.WEB ?? 'http://localhost:5173';
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  await Promise.all(['ring-helios', 'engine-titan', 'ring-envoy'].map(async (id) => {
    const page = await browser.newPage({ viewport: { width: 600, height: 400 }, deviceScaleFactor: 2 });
    await page.goto(`${web}/v2-gallery.html?view=cosmetic-card:${id}&lng=en`, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: `html, body, body * { background: transparent !important; visibility: hidden; }
      [data-cosmetic-stage], [data-cosmetic-stage] * { visibility: visible !important; }
      [data-cosmetic-stage] { position: fixed !important; inset: 0 !important; width: 600px !important; height: 400px !important; }` });
    await page.locator('[data-cosmetic-ready="true"]').waitFor({ timeout: 50_000 });
    // The stage grew to its new size after it was ready: let it draw at that size.
    await page.waitForTimeout(500);
    const png = await page.screenshot({ omitBackground: true });
    const cut = await sharp(png).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 6 }).resize({ width: 560, withoutEnlargement: true }).webp({ quality: 88, alphaQuality: 90 }).toFile(`${OUT}/${id}.webp`);
    assert.ok(cut.width > 300 && cut.size > 4_000, id);
    console.log(`${id}: ${String(cut.width)}×${String(cut.height)}, ${String(Math.round(cut.size / 1024))} KB`);
  }));
} finally {
  await browser.close();
}
