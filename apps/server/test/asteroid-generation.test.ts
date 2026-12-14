import { describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION, currentAsteroidGeneration, LEGACY_ASTEROID_GENERATION, MULTI_WORLD } from '@astera/rules';
import { parseAsteroidGeneration } from '../src/services/asteroidGeneration.js';
import { asteroidId, privateAsteroidHour } from '../src/services/asteroidField.js';

describe('persisted asteroid generation', () => {
  it('reads a pre-migration row with immutable legacy inputs', () => {
    expect(parseAsteroidGeneration(null)).toEqual(LEGACY_ASTEROID_GENERATION);
  });

  it.each([
    { version: 2 },
    { oreByLevel: [] },
    { lifeHoursMin: 6, lifeHoursMax: 1 },
  ])('rejects corrupt or unsupported persisted settings: %j', (change) => {
    expect(() => parseAsteroidGeneration({ ...currentAsteroidGeneration(), ...change })).toThrow();
  });

  /** A base hour stores that its isotope lane turns each hour (review 2026-12-14); it must read back, not fail the hour. */
  it('reads back what a base hour and a live hour store, and still refuses an unknown field', () => {
    const base = currentAsteroidGeneration(BASE_RULESET_VERSION);
    expect(parseAsteroidGeneration(JSON.parse(JSON.stringify(base)))).toEqual(base);
    const live = currentAsteroidGeneration(MULTI_WORLD.rulesetVersion);
    expect(parseAsteroidGeneration(JSON.parse(JSON.stringify(live)))).toEqual(live);
    expect(() => parseAsteroidGeneration({ ...base, isotope: { ...base.isotope, rotateByHour: false } })).toThrow();
    expect(() => parseAsteroidGeneration({ ...base, isotope: { ...base.isotope, surprise: 1 } })).toThrow();
  });

  it('includes the full generation snapshot in the cached hour while preserving public IDs', () => {
    const key = 'asteroid-generation-cache-fixture';
    const generation = currentAsteroidGeneration();
    const hour = {
      hourOrdinal: 120, levelWeights: [0, 1, 0, 0, 0, 0], generation,
      lanes: [{ fromMinute: 7200, untilMinute: 7260, count: 2, frontCount: 0 }],
    };
    const original = privateAsteroidHour(key, hour);
    const changed = privateAsteroidHour(key, {
      ...hour, generation: { ...generation, oreByLevel: generation.oreByLevel.map((ore) => ore * 2) },
    });
    expect(changed.map((rock) => rock.ore)).toEqual(original.map((rock) => rock.ore * 2));
    expect(changed.map((rock) => asteroidId(key, rock.index)))
      .toEqual(original.map((rock) => asteroidId(key, rock.index)));
    expect(privateAsteroidHour(key, hour)).toEqual(original);
  });
});
