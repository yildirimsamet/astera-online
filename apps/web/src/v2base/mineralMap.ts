import { GRID } from '@astera/rules/base2d';
import { TERRAIN_HALF, mineralsAt, noise2, octaves, ramp } from './terrain.js';

/**
 * THE LAND'S MINERALS, worked out once into `GROUND_MINERAL.webp` (`tools/v2-base-ground.mjs`): a million points of
 * noise held the phone still for about a second each time the base opened.
 */
export const MINERAL_PX = 1024;
const FIELD = GRID.size / 2;

type Rgb = readonly [number, number, number];
/** Slate dust everywhere, rusty iron plains, dark basalt seas and ice, as a real moon's false-colour map. */
const REGOLITH: Rgb = [84, 90, 104];
const FIELD_DUST: Rgb = [80, 86, 100];
const IRON: Rgb = [112, 82, 72];
const BASALT: Rgb = [52, 55, 68];
const ICE: Rgb = [92, 112, 136];

/** RGBA, row by row, the land from corner to corner. */
export function mineralPixels(px: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(px * px * 4);
  for (let py = 0; py < px; py++) {
    for (let pxx = 0; pxx < px; pxx++) {
      const x = (pxx / px) * TERRAIN_HALF * 2 - TERRAIN_HALF;
      const z = (py / px) * TERRAIN_HALF * 2 - TERRAIN_HALF;
      const edge = Math.max(Math.abs(x), Math.abs(z)) + (noise2(x / 3, z / 3) - 0.5) * 3;
      const out = ramp(FIELD - 1, FIELD + 5, edge);
      const { iron, basalt, ice } = mineralsAt(x, z);
      const tone = 0.9 + octaves(x / 5 + 3, z / 5 + 1) * 0.2;
      const far = ramp(FIELD + 20, TERRAIN_HALF, edge);
      const o = (py * px + pxx) * 4;
      for (let k = 0; k < 3; k++) {
        let v = FIELD_DUST[k]! + (REGOLITH[k]! - FIELD_DUST[k]!) * out;
        v += (IRON[k]! - v) * iron * 0.75;
        v += (BASALT[k]! - v) * basalt * 0.85;
        v += (ICE[k]! - v) * ice * 0.6;
        data[o + k] = v * tone * (1 - far * 0.28);
      }
      data[o + 3] = 255;
    }
  }
  return data;
}
