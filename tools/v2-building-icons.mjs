/**
 * v2 BUILDING ICONS (owner 2026-12-16: the build menu's pictures were the old paintings, not the models the base
 * stands). Each building, wall and trap with a 3D model is photographed by the base's own renderer from the DEV page
 * `?v2base=1&icon=TYPE` and written as a 256 px WebP to `apps/web/public/assets/v2base/icons/model/<TYPE>.webp`.
 * Run it again whenever a building's model changes, with the web dev server up (GPU Chromium, as every v2 shot):
 *
 *   node tools/v2-building-icons.mjs [http://localhost:5173] [TYPE…]
 */
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const { chromium } = require('playwright');
const sharp = createRequire(new URL('../packages/ui-audit/package.json', import.meta.url))('sharp');

const [origin = 'http://localhost:5173', ...only] = process.argv.slice(2);
const out = resolve('apps/web/public/assets/v2base/icons/model');
// Every thing the shop sells (`SHOP_TABS`), plus what the base stands that it no longer sells.
const TYPES = [
  'ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR', 'DEUTERIUM_DRILL', 'ALLOY_STORAGE', 'CRYSTAL_STORAGE', 'DEUTERIUM_STORAGE', 'MINING_DOCK', 'BUILDER_DOCK',
  'BASTION', 'HARPOON', 'MORTAR', 'THORN', 'ARC_PYLON', 'RADAR_STATION', 'PROBE_BATTERY', 'INTERCEPT_RAMP', 'ENERGY_WALL',
  'SHIPYARD', 'FLEET_HANGAR', 'LAUNCH_PAD', 'RESEARCH_LAB', 'CAPSULE_LAB', 'MODULE_WORKSHOP', 'REPAIR_YARD', 'WEAPONS_WORKSHOP',
  'PLASMA_MINE', 'PULSE_SPRING', 'EMP_TRAP', 'COMMAND_CENTER', 'CLAN_HANGAR',
];

const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=vulkan'] });
const tab = await browser.newPage({ viewport: { width: 512, height: 512 } });
tab.on('pageerror', (e) => { console.error('page error', String(e).slice(0, 300)); });
await mkdir(out, { recursive: true });
for (const type of TYPES.filter((t) => only.length === 0 || only.includes(t))) {
  await tab.goto(`${origin}/?v2base=1&icon=${type}`);
  await tab.addStyleTag({ content: 'html, body, #root, #root * { background: transparent !important; }' });
  await tab.waitForSelector('body[data-icon-ready], body[data-icon-none]', { state: 'attached', timeout: 60_000 });
  if (await tab.locator('body[data-icon-none]').count()) { console.log(type, 'no model: skipped'); continue; }
  // The surfaces' textures land a moment after the model.
  await tab.waitForTimeout(1500);
  const png = await tab.locator('canvas').screenshot({ omitBackground: true });
  const icon = await sharp(png).trim({ threshold: 1 })
    .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 90, alphaQuality: 100 }).toBuffer();
  await writeFile(resolve(out, `${type}.webp`), icon);
  console.log(type);
}
await browser.close();
