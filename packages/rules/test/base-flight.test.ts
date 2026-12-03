import { describe, expect, it } from 'vitest';
import { BOOST_PACES, GALAXY, MISSION_PACES, PHYSICAL_HULLS, UNAIDED, allowedPaces, fleetTravelExact, fuelMass, isMissionPace, missionFuel, pacesForMinutes, type Fleet } from '../src/index.js';

/**
 * FLIGHTS OF THE BASE SEASON (owner 2026-12-03, notebook §11 G3): the round galaxy and its v1 flights, but a
 * neighbour is about a minute away and the farthest world 15–25 minutes; and for more deuterium a fleet may be
 * hurried 1.25× or 1.5×.
 */
const across = GALAXY.radius * 2;
const minutes = (dist: number, fleet: Fleet, pace: 1 | 1.25 | 1.5 = 1) => fleetTravelExact(dist, fleet, { ...UNAIDED, pace });

describe('base season flights', () => {
  it('a neighbour is about a minute away, the far side of the galaxy 11–25 minutes', () => {
    for (const hull of PHYSICAL_HULLS) {
      expect(minutes(450, { [hull]: 1 }), hull).toBeLessThan(1.25);
      expect(minutes(across, { [hull]: 1 }), hull).toBeGreaterThan(11);
      expect(minutes(across, { [hull]: 1 }), hull).toBeLessThanOrEqual(25);
    }
  });

  it('a swift fleet and a heavy one are told apart: the slowest ship sets the pace', () => {
    const order = ['SWARM', 'ASSASSIN', 'SNIPER', 'BOMBER', 'EMP', 'VORTEX', 'REPAIR', 'SHIELD'] as const;
    const times = order.map((hull) => minutes(3000, { [hull]: 1 }));
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(minutes(3000, { SWARM: 9, SHIELD: 1 })).toBe(minutes(3000, { SHIELD: 1 }));
  });

  it('a warship fleet may be hurried 1.25× or 1.5×, for more deuterium than it saves in time', () => {
    const fleet: Fleet = { SWARM: 200, SHIELD: 30 };
    expect(BOOST_PACES).toEqual([1.5, 1.25]);
    for (const p of BOOST_PACES) expect(isMissionPace(p)).toBe(true);
    expect(allowedPaces(3000, fleet, UNAIDED)).toEqual([...BOOST_PACES, ...MISSION_PACES]);
    expect(minutes(3000, fleet, 1.25)).toBeCloseTo(minutes(3000, fleet) / 1.25);
    expect(minutes(3000, fleet, 1.5)).toBeCloseTo(minutes(3000, fleet) / 1.5);
    const full = missionFuel(fleet, 3000, 2);
    expect(missionFuel(fleet, 3000, 2, 'HOSTILE', 1.25) / full).toBeCloseTo(1.6, 1);
    expect(missionFuel(fleet, 3000, 2, 'HOSTILE', 1.5) / full).toBeCloseTo(2.3, 1);
  });

  it('the hurried paces are the warships’ alone: a legacy wing and a joint strike keep the old ladder', () => {
    expect(allowedPaces(300, { DART: 3 }, UNAIDED)).toEqual(MISSION_PACES);
    expect(pacesForMinutes(20)).toEqual(MISSION_PACES);
  });

  it('a first raid on a neighbour costs a few drops of deuterium, a full fleet across the galaxy a real sum', () => {
    expect(fuelMass({ SWARM: 4 })).toBeGreaterThan(0);
    expect(missionFuel({ SWARM: 4 }, 600, 2)).toBeLessThanOrEqual(4);
    expect(missionFuel({ SWARM: 30, SNIPER: 20, SHIELD: 6 }, across, 2)).toBeGreaterThan(100);
  });
});
