import { describe, expect, it } from 'vitest';
import {
  BASE_ASTEROID_CRYSTAL_SHARE,
  BASE_ASTEROID_ISOTOPE,
  BASE_ASTEROID_ORE_BY_LEVEL,
  BASE_PROSPECTOR_HOLD_BY_DOCK,
  BASE_RULESET_VERSION,
  GALAXY,
  PROSPECTOR,
  asteroidBandForKm,
  baseAsteroidLevelWeights,
  baseProspectorHold,
  claimOre,
  currentAsteroidGeneration,
  isotopeProfile,
  prospectorHold,
} from '../src/index.js';
import { COC_BUILDINGS, collectorPerHour, limitAt, topLevelAt } from '../src/base2d/index.js';

/** Max hourly Alloy + Crystal production at a given Command Center level when every collector is maxed. */
function maxHourlyAlloyPlusCrystal(km: number): number {
  const alloyCount = limitAt('ALLOY_REFINERY', km);
  const alloyTop = topLevelAt('ALLOY_REFINERY', km);
  const crystalCount = limitAt('CRYSTAL_EXTRACTOR', km);
  const crystalTop = topLevelAt('CRYSTAL_EXTRACTOR', km);
  const alloyPerHour = alloyCount * collectorPerHour('ALLOY_REFINERY', alloyTop);
  const crystalPerHour = crystalCount * collectorPerHour('CRYSTAL_EXTRACTOR', crystalTop);
  // Sanity: CoC base economy keeps alloy and crystal production symmetric.
  expect(COC_BUILDINGS.ALLOY_REFINERY.levels.length).toBeGreaterThan(0);
  expect(alloyPerHour).toBe(crystalPerHour);
  return alloyPerHour + crystalPerHour;
}

describe('v2 asteroid economy, KM bands, fair spawning, and prospector scaling', () => {
  it('maps Command Center levels 1..10 cleanly into 5 asteroid bands (2 KM levels per band)', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(asteroidBandForKm)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(asteroidBandForKm(0)).toBe(1);
    expect(asteroidBandForKm(12)).toBe(5);
  });

  it('prices each v2 asteroid level as the exact average max hourly production of its two Command Center levels', () => {
    for (let level = 1; level <= 5; level++) {
      const kmA = level * 2 - 1;
      const kmB = level * 2;
      const expected = (maxHourlyAlloyPlusCrystal(kmA) + maxHourlyAlloyPlusCrystal(kmB)) / 2;
      expect(BASE_ASTEROID_ORE_BY_LEVEL[level], `band ${String(level)} (KM ${String(kmA)}-${String(kmB)})`).toBe(expected);
    }
    expect(BASE_ASTEROID_ORE_BY_LEVEL).toEqual([0, 1_800, 11_500, 30_800, 46_200, 63_700]);
  });

  it('requires 2 to 3 single-Prospector trips to strip a same-band asteroid', () => {
    for (let band = 1; band <= 5; band++) {
      const ore = BASE_ASTEROID_ORE_BY_LEVEL[band]!;
      const hold = baseProspectorHold(band);
      expect(hold).toBe(BASE_PROSPECTOR_HOLD_BY_DOCK[band]);
      const trips = ore / hold;
      expect(trips, `band ${String(band)}`).toBeGreaterThan(2.0);
      expect(trips, `band ${String(band)}`).toBeLessThan(3.0);
    }
    expect(baseProspectorHold(0)).toBe(0);
    expect(baseProspectorHold(9)).toBe(BASE_PROSPECTOR_HOLD_BY_DOCK[5]);
  });

  it('returns v2 generation parameters for v2 ruleset and keeps v1 generation untouched', () => {
    const v1 = currentAsteroidGeneration(BASE_RULESET_VERSION - 1);
    expect(v1.oreByLevel).toEqual([...GALAXY.asteroidOreByLevel]);
    expect(currentAsteroidGeneration()).toEqual(v1);

    const v2 = currentAsteroidGeneration(BASE_RULESET_VERSION);
    expect(v2.oreByLevel).toEqual([...BASE_ASTEROID_ORE_BY_LEVEL]);
    expect(v2.levelUnlockByDay).toEqual([5]);
    expect(v2.crystalShareMin).toBe(BASE_ASTEROID_CRYSTAL_SHARE.min);
    expect(v2.crystalShareMax).toBe(BASE_ASTEROID_CRYSTAL_SHARE.max);
    expect(v2.isotope).toEqual(BASE_ASTEROID_ISOTOPE);
  });

  it('yields a modest non-zero Deuterium bonus on v2 isotope asteroids at every band', () => {
    const richProfiles = Array.from({ length: 100 }, (_, i) => isotopeProfile(42, i, 0, BASE_ASTEROID_ISOTOPE)).filter((p) => p.rich);
    expect(richProfiles.length).toBeGreaterThan(10);
    for (const p of richProfiles) {
      expect(p.deuteriumShare).toBeGreaterThanOrEqual(BASE_ASTEROID_ISOTOPE.isotopeShareMin);
      expect(p.deuteriumShare).toBeLessThanOrEqual(BASE_ASTEROID_ISOTOPE.isotopeShareMax);
    }
    for (let band = 1; band <= 5; band++) {
      const hold = baseProspectorHold(band);
      const low = claimOre(BASE_ASTEROID_ORE_BY_LEVEL[band]!, hold, 0.5, BASE_ASTEROID_ISOTOPE.isotopeShareMin);
      const high = claimOre(BASE_ASTEROID_ORE_BY_LEVEL[band]!, hold, 0.5, BASE_ASTEROID_ISOTOPE.isotopeShareMax);
      expect(low.deuterium, `band ${String(band)} low`).toBeGreaterThanOrEqual(2);
      expect(high.deuterium, `band ${String(band)} high`).toBeGreaterThan(low.deuterium);
      expect(low.alloy).toBeGreaterThan(0);
      expect(low.crystal).toBeGreaterThan(0);
    }
  });

  it('computes fair asteroid level weights across populated KM bands with zero waste on empty bands', () => {
    // Empty galaxy -> uniform across all 5 bands.
    expect(baseAsteroidLevelWeights([0, 0, 0, 0, 0, 0])).toEqual([0, 0.2, 0.2, 0.2, 0.2, 0.2]);

    // Only band 1 populated -> 100% Lv 1 rocks (no wasted invisible high-level rocks on day 1).
    expect(baseAsteroidLevelWeights([0, 12, 0, 0, 0, 0])).toEqual([0, 1, 0, 0, 0, 0]);

    // Skewed galaxy (98 in band 1, 2 in band 5) -> 50% equal share + 50% proportional share.
    const skewed = baseAsteroidLevelWeights([0, 98, 0, 0, 0, 2]);
    expect(skewed[0]).toBe(0);
    expect(skewed[2]).toBe(0);
    expect(skewed[3]).toBe(0);
    expect(skewed[4]).toBe(0);
    expect(skewed[1]).toBeCloseTo(0.74, 6);
    expect(skewed[5]).toBeCloseTo(0.26, 6);
    expect(skewed.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });

  it('uses Mining Dock hold in v2 without multiplying by the v1 Derrick hold bonus, while v1 keeps Derrick ×2', () => {
    expect(prospectorHold([], {})).toBe(PROSPECTOR.hold);
    expect(prospectorHold(['DERRICK'], {})).toBe(PROSPECTOR.hold * 2);
    // v2: hold comes straight from Mining Dock level even when Derrick is installed for speed.
    expect(prospectorHold(['DERRICK'], {}, 3)).toBe(12_000);
    expect(prospectorHold([], {}, 1)).toBe(700);
  });
});
