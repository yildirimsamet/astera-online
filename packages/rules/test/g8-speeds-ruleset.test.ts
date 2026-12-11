import { describe, expect, it } from 'vitest';
import {
  BASE_RULESET_VERSION,
  HULLS,
  MOBILE_HULLS,
  MULTI_WORLD,
  PROBE,
  PROSPECTOR,
  SATELLITES,
  hullOfferedInRuleset,
  probeSpeed,
  prospectorReturnSpeed,
  prospectorSpeed,
  travelExact,
} from '../src/index.js';

/**
 * G8 BELONGS TO THE BASE SEASON (owner 2026-12-11: "G8 hızları -> v2 için").
 *
 * G8 (owner 2026-12-04) made the Prospector 3× faster, let it fly home laden at full speed and slowed the probe a
 * further 10 %. It shipped as edits to the shared constants, so a live galaxy would have changed pace mid-season
 * (review 4, Y-02). The constants keep the live numbers; a base-season galaxy (ruleset ≥ BASE_RULESET_VERSION) reads
 * G8's through the ruleset-aware speeds.
 */
const LIVE = MULTI_WORLD.rulesetVersion;
const BASE = BASE_RULESET_VERSION;
const DISTANCE = 1_200;

describe('the live galaxy keeps its pace', () => {
  it('pins the live numbers in the constants', () => {
    expect(PROSPECTOR.speed).toBe(990 * 0.90);
    expect(PROSPECTOR.speed).toBe(891);
    expect(PROSPECTOR.returnSpeedFactor).toBe(1 / 2);
    expect(HULLS.PROSPECTOR.speed).toBe(PROSPECTOR.speed);
    expect(PROBE.speed).toBe(2632.5 * 0.90);
    expect(PROBE.speed).toBe(2369.25);
  });

  it('flies a live prospector out at the constant and home laden at half speed', () => {
    expect(LIVE).toBeLessThan(BASE);
    expect(prospectorSpeed([], LIVE)).toBe(891);
    expect(prospectorReturnSpeed([], true, LIVE)).toBe(891 / 2);
    expect(prospectorReturnSpeed([], false, LIVE)).toBe(891);
    expect(travelExact(DISTANCE, prospectorReturnSpeed([], true, LIVE)))
      .toBeCloseTo(2 * travelExact(DISTANCE, prospectorSpeed([], LIVE)), 12);
  });

  it('flies a live probe at the constant, still ahead of the drill and every live hull', () => {
    expect(probeSpeed(LIVE)).toBe(PROBE.speed);
    expect(probeSpeed(LIVE)).toBeGreaterThan(prospectorSpeed([], LIVE));
    for (const id of MOBILE_HULLS.filter(h => hullOfferedInRuleset(h, LIVE))) {
      expect(probeSpeed(LIVE), `a ${HULLS[id].name} outruns a live probe`).toBeGreaterThan(HULLS[id].speed);
    }
  });

  it('treats every galaxy dealt before the base season as live, the oldest included', () => {
    for (const version of [0, 1, 14, BASE - 1]) {
      expect(prospectorSpeed([], version)).toBe(891);
      expect(prospectorReturnSpeed([], true, version)).toBe(891 / 2);
      expect(probeSpeed(version)).toBe(2369.25);
    }
  });
});

describe('a base-season galaxy flies at G8', () => {
  it('flies the prospector 3× faster, home laden at full speed', () => {
    for (const version of [BASE, BASE + 1]) {
      expect(prospectorSpeed([], version)).toBe(990 * 0.90 * 3);
      expect(prospectorReturnSpeed([], true, version)).toBe(prospectorSpeed([], version));
      expect(prospectorReturnSpeed([], false, version)).toBe(prospectorSpeed([], version));
    }
  });

  it('slows the probe a further 10 %, and it still outruns every hull sent at somebody', () => {
    expect(probeSpeed(BASE)).toBe(2632.5 * 0.90 * 0.90);
    expect(probeSpeed(BASE + 1)).toBe(probeSpeed(BASE));
    for (const id of MOBILE_HULLS.filter(h => hullOfferedInRuleset(h, BASE))) {
      expect(probeSpeed(BASE), `a ${HULLS[id].name} outruns a base-season probe`).toBeGreaterThan(HULLS[id].speed);
    }
  });

  it('lets a Derrick lift both legs in the same proportion in either galaxy', () => {
    for (const version of [LIVE, BASE]) {
      const lift = SATELLITES.DERRICK.speed;
      expect(prospectorSpeed(['DERRICK'], version)).toBeCloseTo(prospectorSpeed([], version) * lift, 9);
      expect(prospectorReturnSpeed(['DERRICK'], true, version))
        .toBeCloseTo(prospectorReturnSpeed([], true, version) * lift, 9);
    }
  });
});
