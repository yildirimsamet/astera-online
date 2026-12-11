import { describe, expect, it } from 'vitest';
import { ARRIVAL_FROM, arrivalAt, arrivalOrigins, trainedSince, type Parked } from '../src/v2base/parkedModel.js';

/**
 * A SHIP THAT WAS JUST TRAINED LEAVES ITS SHIPYARD (owner 2026-12-06). The base knows a ship is new from training
 * when the Shipyard's queue got shorter and the army longer; everything else that joins the hangars (a raid's
 * return) keeps flying in from the sky. No Shipyard standing: the sky too.
 */
const slot = (key: string, wx: number, wz: number): Parked => ({ ship: 'SWARM', hangar: 'h', wx, wz, key });
const yard = (wx: number, wz: number, roof = 3) => ({ wx, wz, roof });

describe('which ships were just trained', () => {
  it('none on the first look', () => { expect(trainedSince(null, { training: 2, army: 0 })).toBe(0); });
  it('a queue that got shorter while the army grew by as much', () => {
    expect(trainedSince({ training: 3, army: 4 }, { training: 1, army: 6 })).toBe(2);
  });
  it('a raid landing (army grows, queue the same) is not training', () => {
    expect(trainedSince({ training: 2, army: 4 }, { training: 2, army: 9 })).toBe(0);
  });
  it('a cancelled order (queue shorter, army the same) is not training', () => {
    expect(trainedSince({ training: 3, army: 4 }, { training: 0, army: 4 })).toBe(0);
  });
  it('never more than the army grew by', () => {
    expect(trainedSince({ training: 5, army: 4 }, { training: 0, army: 5 })).toBe(1);
  });
  it('a queue that got longer is nothing', () => { expect(trainedSince({ training: 1, army: 4 }, { training: 3, army: 4 })).toBe(0); });
});

describe('where each new ship starts', () => {
  const arrivals = [slot('a:0', 10, 10), slot('a:1', 12, 10)];
  const sky = (p: Parked) => ({ x: p.wx + ARRIVAL_FROM.x, z: p.wz + ARRIVAL_FROM.z });

  it('trained ships start at the shipyard centre, at its roof height', () => {
    expect(arrivalOrigins(arrivals, 2, [yard(-5, 4, 2.5)])).toEqual([{ x: -5, z: 4, roof: 2.5 }, { x: -5, z: 4, roof: 2.5 }]);
  });
  it('returning ships (none trained) start in the sky, as before', () => {
    expect(arrivalOrigins(arrivals, 0, [yard(-5, 4)])).toEqual(arrivals.map(sky));
  });
  it('only as many leave the shipyard as were trained', () => {
    expect(arrivalOrigins(arrivals, 1, [yard(-5, 4)])).toEqual([{ x: -5, z: 4, roof: 3 }, sky(arrivals[1]!)]);
  });
  it('no shipyard: the sky', () => { expect(arrivalOrigins(arrivals, 2, [])).toEqual(arrivals.map(sky)); });
  it('with several shipyards, the one nearest the ship\'s landing circle', () => {
    const far = yard(-30, -30), near = yard(14, 12, 4);
    expect(arrivalOrigins([slot('a:0', 10, 10)], 1, [far, near])).toEqual([{ x: 14, z: 12, roof: 4 }]);
  });
});

describe('a ship taking off from a roof', () => {
  const from = { x: 0, z: 0 }, to = { x: 10, z: 0 };
  it('starts at the roof height, over the shipyard, and ends parked', () => {
    expect(arrivalAt(from, to, 0, 2.5)).toMatchObject({ x: 0, z: 0, up: 2.5 });
    expect(arrivalAt(from, to, 1, 2.5)).toMatchObject({ x: 10, z: 0, up: 0, yaw: 0 });
  });
  it('rises before it moves sideways', () => {
    const early = arrivalAt(from, to, 0.1, 2.5);
    expect(early.x).toBeCloseTo(0, 9);
    expect(early.up).toBeGreaterThan(2.5);
    expect(arrivalAt(from, to, 0.5, 2.5).x).toBeGreaterThan(0);
  });
  it('never dips below the roof on the way up, and cruises above it', () => {
    for (let t = 0; t <= 0.7; t += 0.05) expect(arrivalAt(from, to, t, 2.5).up).toBeGreaterThanOrEqual(2.5 - 1e-9);
    expect(arrivalAt(from, to, 0.5, 6).up).toBeGreaterThan(6);
  });
  it('without a roof it is the old fly-in', () => {
    expect(arrivalAt(from, to, 0.5)).toEqual(arrivalAt(from, to, 0.5, undefined));
    expect(arrivalAt(from, to, 0.5).up).toBe(4);
  });
});
