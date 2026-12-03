import { describe, expect, it } from 'vitest';
import { FAR_GALAXIES, farGalaxies, spiralStars } from '../src/galaxy/spiral.js';

/** THE GALAXIES OF THE UNIVERSE VIEW (owner 2026-12-03, 5): discs of stars in arms, the same every time. */
describe('a spiral of stars', () => {
  it('is the same stars every time, in a thin disc of one unit', () => {
    const a = spiralStars(2000, 7);
    expect(Array.from(spiralStars(2000, 7).position)).toEqual(Array.from(a.position));
    expect(Array.from(spiralStars(2000, 8).position)).not.toEqual(Array.from(a.position));
    expect(a.position.length).toBe(6000);
    expect(a.color.length).toBe(6000);
    expect(a.size.length).toBe(2000);
    for (let i = 0; i < 2000; i++) {
      expect(Math.hypot(a.position[i * 3]!, a.position[i * 3 + 2]!)).toBeLessThanOrEqual(1);
      expect(Math.abs(a.position[i * 3 + 1]!)).toBeLessThanOrEqual(0.16);
      expect(a.size[i]!).toBeGreaterThan(0);
    }
  });

  it('gathers at its core and in its arms', () => {
    const { position } = spiralStars(8000, 3);
    const r = Array.from({ length: 8000 }, (_, i) => Math.hypot(position[i * 3]!, position[i * 3 + 2]!));
    // A fifth of the disc's width holds far more than its share of the area (4 %).
    expect(r.filter((x) => x < 0.2).length / 8000).toBeGreaterThan(0.2);
    // Round one ring the stars are not spread evenly: some twelfths hold over twice what others do.
    const turns = Array.from({ length: 12 }, () => 0);
    for (let i = 0; i < 8000; i++) if (r[i]! > 0.5 && r[i]! < 0.6) turns[Math.floor(((Math.atan2(position[i * 3 + 2]!, position[i * 3]!) / (Math.PI * 2)) + 1) * 12) % 12]!++;
    expect(Math.max(...turns)).toBeGreaterThan(Math.min(...turns) * 2);
  });

  it('far galaxies stand all round, beyond every galaxy that is lived in', () => {
    const far = farGalaxies();
    expect(far).toHaveLength(FAR_GALAXIES.count);
    for (const g of far) expect(Math.hypot(...g.position)).toBeGreaterThanOrEqual(FAR_GALAXIES.near);
  });
});
