import { describe, expect, it } from 'vitest';
import { tournament } from './fixtures/tournament.js';

/**
 * Faz 5 G5 and G6 (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md §2). A long test: it plays 60 whole raids, so it
 * runs only with ASTERA_INCLUDE_LONG_TESTS=1 (CLAUDE.md "Uzun testler"). KM4–6 only: the owner keeps KM2–3 an easy
 * learning tier ("KM2–3 kolay kalsın") and KM7–8 wait for the Faz 6/7 ships (all 2026-12-16).
 */
const LONG = process.env.ASTERA_INCLUDE_LONG_TESTS === '1';
const KMS = [4, 5, 6] as const;
const SEEDS = 10;
const HOUR = 60 * 60 * 1000;

describe.skipIf(!LONG)('Faz 5 tournament', () => {
  const plain = KMS.flatMap((km) => (LONG ? tournament(km, SEEDS) : []));

  it('G5: a field winner at KM4–6 averages 1.7–2.3★, takes 3★ in 5–25 % of raids and 0★ in at most 15 %', () => {
    expect(plain.length).toBeGreaterThanOrEqual(KMS.length * SEEDS * 0.8);
    const share = (stars: number) => plain.filter((r) => r.stars === stars).length / plain.length;
    const mean = plain.reduce((n, r) => n + r.stars, 0) / plain.length;
    expect(mean).toBeGreaterThanOrEqual(1.7);
    expect(mean).toBeLessThanOrEqual(2.3);
    expect(share(3)).toBeGreaterThanOrEqual(0.05);
    expect(share(3)).toBeLessThanOrEqual(0.25);
    expect(share(0)).toBeLessThanOrEqual(0.15);
  }, HOUR);

  // Measured +7.6 (KM4 +1.7, KM5 +10.4, KM6 +10.8); owner 2026-12-16: "Yeterli say". This guards that level.
  it('G6: the same fleets on the same bases one defence level lower destroy at least 7 points more', () => {
    const lower = KMS.flatMap((km) => tournament(km, SEEDS, true));
    const pct = (raids: typeof plain) => raids.reduce((n, r) => n + r.percent, 0) / raids.length;
    expect(pct(lower) - pct(plain)).toBeGreaterThanOrEqual(7);
  }, HOUR);
});
