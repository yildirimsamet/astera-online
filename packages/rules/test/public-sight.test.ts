import { describe, expect, it } from 'vitest';
import { BASE_RULESET_VERSION, PUBLIC_SIGHT_REACH, sensorSphere, sensorZone, sightIsPublic, radarContactRange } from '../src/index.js';

/**
 * THE TELESCOPE IS CLOSED IN A BASE SEASON (owner 2026-12-03: "teleskop ile sağlanan bilgilerin hepsini public yapalım
 * ama radar kalsın"). Every world identifies every craft and world wherever it is; the radar keeps its own reach.
 */
describe('public sight', () => {
  it('is the base season’s, not the old game’s', () => {
    expect(sightIsPublic(BASE_RULESET_VERSION)).toBe(true);
    expect(sightIsPublic(BASE_RULESET_VERSION - 1)).toBe(false);
  });

  it('a world with no telescope identifies across the whole galaxy, and its radar reaches as before', () => {
    const eye = sensorSphere({ x: 0, y: 0, z: 0 }, 0, 3, 'p1', { public: true });
    expect(eye.identify).toBe(PUBLIC_SIGHT_REACH);
    expect(eye.detect).toBe(radarContactRange(3));
    expect(sensorZone([eye], { x: 9_000, y: 4_000, z: -3_000 })).toBe('IDENTIFIED');
  });

  it('the old game keeps its telescope', () => {
    expect(sensorSphere({ x: 0, y: 0, z: 0 }, 0, 0).identify).toBeLessThan(PUBLIC_SIGHT_REACH);
  });
});

describe('probe retarget wait', () => {
  it('is a minute at one world in a base season, five seconds in the old game', async () => {
    const { probeRetargetMinutes, PROBE } = await import('../src/index.js');
    expect(probeRetargetMinutes(BASE_RULESET_VERSION)).toBe(1);
    expect(probeRetargetMinutes(BASE_RULESET_VERSION - 1)).toBe(PROBE.retargetCooldownMinutes);
  });
});
