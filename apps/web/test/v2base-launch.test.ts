import { describe, expect, it } from 'vitest';
import { BASE_LAUNCH_MINUTES, fleetTravelExact, missionFuel, type Fleet } from '@astera/rules';
import { baseLaunchPlan, wholeFleet, type LaunchOrigin } from '../src/v2base/launchPlan.js';

/**
 * A FLEET SENT AT A BASE (owner 2026-12-03: the flights as before, fuel and all, with a paid 1.25× and 1.5×). The
 * sheet's figures are the galaxy's own rules, the ones the server charges and flies by.
 */
const MODS = { boost: 1, tech: {} };
const origin = (over: Partial<LaunchOrigin> = {}): LaunchOrigin => ({
  position: { x: 0, y: 0, z: 0 }, ready: { SWARM: 10, SNIPER: 4 }, deuterium: 200, baysFree: 2, mods: MODS, ...over,
});
const TARGET = { x: 3000, y: 0, z: 0 };
const plan = (sending: Fleet, wanted: 1 | 0.5 | 1.25 | 1.5 = 1, over: Partial<LaunchOrigin> = {}) => baseLaunchPlan(origin(over), TARGET, sending, wanted);

describe('v2 launch plan', () => {
  /** Owner 2026-12-04 (L10): no raid leaves without a Launch Pad, nor while the cargo rocket is out; the key says so first. */
  it('says before the press that the base has no Launch Pad, or that its rocket is still out', () => {
    expect(plan({ SWARM: 10 }, 1, { rocket: 'NO_PAD' }).refusal).toBe('NO_PAD');
    expect(plan({ SWARM: 10 }, 1, { rocket: 'CAPSULE_AWAY' }).refusal).toBe('CAPSULE_AWAY');
    expect(plan({ SWARM: 10 }, 1, { rocket: null }).refusal).toBeNull();
  });

  it('starts with every ship that can fight', () => {
    expect(wholeFleet({ SWARM: 10, SNIPER: 4, DART: 3, SHIELD: 0 })).toEqual({ SWARM: 10, SNIPER: 4 });
  });

  it('flies at the slowest ship’s pace, pays the galaxy’s fuel both ways and comes home as slowly', () => {
    const p = plan({ SWARM: 10, SNIPER: 4 });
    expect(p.minutes).toBe(fleetTravelExact(3000, { SWARM: 10, SNIPER: 4 }, { ...MODS, pace: 1 }));
    expect(p.minutes).toBeGreaterThan(plan({ SWARM: 10 }).minutes);
    expect(p.fuel).toBe(missionFuel({ SWARM: 10, SNIPER: 4 }, 3000, 2, 'HOSTILE', 1));
    expect(p.refusal).toBeNull();
  });

  it('faster costs more and arrives sooner; a pace the flight may not take falls back to full speed', () => {
    const full = plan({ SNIPER: 4 });
    const fast = plan({ SNIPER: 4 }, 1.5);
    expect(fast.pace).toBe(1.5);
    expect(fast.minutes - BASE_LAUNCH_MINUTES).toBeCloseTo((full.minutes - BASE_LAUNCH_MINUTES) / 1.5);
    expect(fast.fuel).toBeGreaterThan(full.fuel);
    expect(fast.full).toEqual({ minutes: full.minutes, fuel: full.fuel });
    expect(plan({}, 1.5).pace).toBe(1);
  });

  it('flies HUNTER, GUARDIAN and LANCER at base-season speed with boost paces', () => {
    for (const ship of ['HUNTER', 'GUARDIAN', 'LANCER'] as const) {
      const full = plan({ [ship]: 5 }, 1);
      expect(full.minutes).toBe(fleetTravelExact(3000, { [ship]: 5 }, { ...MODS, pace: 1 }));
      expect(full.paces).toContain(1.25);
      expect(full.paces).toContain(1.5);
    }
  });

  /** Owner 2026-12-26: a commander's first three raids on abandoned bases, by the rule the server flies by (`raidMinutes`). */
  it('a quick raid is there in a minute at one speed only, for the fuel of its distance', () => {
    const usual = plan({ SWARM: 10, SNIPER: 4 });
    const quick = plan({ SWARM: 10, SNIPER: 4 }, 1.5, { quickRaids: 1 });
    expect(quick).toMatchObject({ minutes: 1, pace: 1, paces: [1], fuel: usual.fuel, quick: true });
    expect(plan({ SWARM: 10, SNIPER: 4 }, 1.5, { quickRaids: 0 })).toEqual(plan({ SWARM: 10, SNIPER: 4 }, 1.5));
    expect(usual.quick).toBe(false);
    // Nothing chosen flies nowhere.
    expect(plan({}, 1, { quickRaids: 2 })).toMatchObject({ minutes: 0, quick: false });
  });

  it('says why it cannot go: nothing chosen, no bay, no fuel', () => {
    expect(plan({}).refusal).toBe('EMPTY');
    expect(plan({ SWARM: 1 }, 1, { baysFree: 0 }).refusal).toBe('NO_BAY');
    expect(plan({ SNIPER: 4 }, 1, { deuterium: 0 }).refusal).toBe('NO_FUEL');
  });
});
