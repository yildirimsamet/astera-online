import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MINERAL_PX, mineralPixels } from '../src/v2base/mineralMap.js';

/** v2 H4: the land's mineral map is a picture made once (`tools/v2-base-ground.mjs`), never worked out on the phone as the base opens. */
describe('v2 base ground map', () => {
  it('is opaque, and the field in the middle is calmer than the land round it', () => {
    const n = 64;
    const p = mineralPixels(n);
    expect(p).toHaveLength(n * n * 4);
    for (let i = 3; i < p.length; i += 4) expect(p[i]).toBe(255);
    const at = (x: number, y: number) => [...p.subarray((y * n + x) * 4, (y * n + x) * 4 + 3)];
    expect(mineralPixels(n)).toEqual(p);
    expect(at(32, 32)).not.toEqual(at(2, 2));
  });

  it('is in the build at the size the land is drawn with', () => {
    const buf = readFileSync('public/assets/v2base/art/GROUND_MINERAL.webp');
    expect(buf.toString('latin1', 8, 16)).toBe('WEBPVP8 ');
    expect([buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff]).toEqual([MINERAL_PX, MINERAL_PX]);
    expect(buf.length).toBeLessThan(220_000);
  });
});
