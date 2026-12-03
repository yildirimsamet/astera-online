/**
 * v2 BASE GROUND (H4). The land's mineral map (`mineralMap.ts`) as a picture:
 * `apps/web/public/assets/v2base/art/GROUND_MINERAL.webp`. Run after the minerals change:
 *
 *   pnpm exec tsx tools/v2-base-ground.mjs
 */
import { createRequire } from 'node:module';
import { MINERAL_PX, mineralPixels } from '../apps/web/src/v2base/mineralMap.ts';

const sharp = createRequire(new URL('../packages/ui-audit/package.json', import.meta.url))('sharp');
const out = 'apps/web/public/assets/v2base/art/GROUND_MINERAL.webp';
const info = await sharp(Buffer.from(mineralPixels(MINERAL_PX).buffer), { raw: { width: MINERAL_PX, height: MINERAL_PX, channels: 4 } })
  .removeAlpha().webp({ quality: 90, smartSubsample: true }).toFile(out);
console.log(out, info.size);
