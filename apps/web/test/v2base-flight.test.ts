import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { IGNITE_S, Thrust, commanderBurn, flareOf, ignitionDelays, jetsOf, spool } from '../src/v2base/exhaust.js';
import { SURGE_MOST, Surge } from '../src/v2base/hullModel.js';
import { shipLook } from '../src/v2base/shipLook.js';

/**
 * HOW A SHIP FLIES (owner 2026-12-31: "egzoz alevleri, uçuş kalitesi"): its drives answer what it does. They spool up
 * and down, the outer one pushes it round a turn, and at the order to attack they light in a wave from the front.
 */
const at = { idx: 0, x: 10, y: 10, team: 'ATTACK' } as const;

describe('the drives answer the flight', () => {
  it('spool up at once and die down slowly, and settle where the flight is', () => {
    const up = spool(0, 2, 0.1), down = 2 - spool(2, 0, 0.1);
    expect(up).toBeGreaterThan(down * 1.5);
    let burn = 0;
    for (let i = 0; i < 120; i++) burn = spool(burn, 2, 1 / 60);
    expect(burn).toBeCloseTo(2, 2);
    expect(spool(1.3, 2, 0)).toBe(1.3);
  });

  it('in a turn the outer drive burns longer than the inner one, and the fire swings to push the tail round', () => {
    // Yaw 0 flies down +y; yaw grows towards +x, so a positive turn swings the nose to +x and the outer side is −x.
    const turning = jetsOf({ ...at, ship: 'SHREDDER', turn: 2 }, 0, 2, 1), level = jetsOf({ ...at, ship: 'SHREDDER' }, 0, 2, 1);
    const longer = (jets: typeof turning, i: number): number => jets[i]!.length / level[i]!.length;
    const outer = turning.findIndex((j) => j.x < 10), inner = turning.findIndex((j) => j.x > 10);
    expect(longer(turning, outer)).toBeGreaterThan(1.05);
    expect(longer(turning, inner)).toBeLessThan(0.95);
    // The nose goes to +x, so the tail is pushed to −x: the fire leaves towards +x.
    for (const j of turning) { expect(j.dx).toBeGreaterThan(0.05); expect(Math.hypot(j.dx, j.dy)).toBeCloseTo(1, 6); expect(j.dy).toBeLessThan(-0.9); }
    for (const j of level) expect(j.dx).toBeCloseTo(0, 9);
  });

  it('however hard it turns, a flame stays shorter than its hull and points astern', () => {
    for (const ship of SHIP_TYPES) for (const turn of [-9, 9]) for (const j of jetsOf({ ...at, ship, turn }, 0, 4, 0)) {
      expect(j.length, ship).toBeLessThan(shipLook(ship) * 0.9);
      expect(j.dy, ship).toBeLessThan(-0.85);
    }
  });

  it('says how hard each drive pushes, for the fire\'s look: a lick at rest, all of it flat out', () => {
    const rest = jetsOf({ ...at, ship: 'SWARM' }, 0, 0, 1)[0]!, full = jetsOf({ ...at, ship: 'SWARM' }, 0, 4, 1)[0]!;
    expect(rest.push).toBeLessThan(0.2);
    expect(full.push).toBeCloseTo(1, 6);
  });
});

describe('the order to attack lights the fleet', () => {
  const line = [{ idx: 0, x: 5, y: 10 }, { idx: 1, x: 5, y: 14 }, { idx: 2, x: 5, y: 12 }, { idx: 3, x: 9, y: 14 }].map((u) => ({ ...u, team: 'ATTACK' as const }));
  it('from the front rank to the back, ships side by side together', () => {
    const delays = ignitionDelays(line, () => 0);
    expect(delays.get(1)).toBe(0);
    expect(delays.get(3)).toBe(0);
    expect(delays.get(2)!).toBeGreaterThan(0);
    expect(delays.get(0)!).toBeGreaterThan(delays.get(2)!);
    expect(delays.get(0)!).toBeLessThanOrEqual(IGNITE_S);
  });

  it('each side from its own front', () => {
    const both = [...line, { idx: 7, x: 5, y: 30, team: 'DEFENSE' as const }, { idx: 8, x: 5, y: 36, team: 'DEFENSE' as const }];
    const delays = ignitionDelays(both, (idx) => (idx > 6 ? Math.PI : 0));
    expect(delays.get(7)).toBe(0);
    expect(delays.get(8)!).toBeGreaterThan(0);
  });

  it('a flare leaps up and is over within a second', () => {
    expect(flareOf(-0.1)).toBe(0);
    expect(Math.max(...Array.from({ length: 60 }, (_, i) => flareOf(i / 60)))).toBeGreaterThan(0.9);
    expect(flareOf(1)).toBe(0);
    const lit = jetsOf({ ...at, ship: 'SWARM', flare: 1 }, 0, 1, 1)[0]!, plain = jetsOf({ ...at, ship: 'SWARM' }, 0, 1, 1)[0]!;
    expect(lit.length).toBeGreaterThan(plain.length * 1.5);
  });
});

describe('a hull under thrust', () => {
  const fly = (speed: (t: number) => number, seconds: number): number[] => {
    const surge = new Surge(), out: number[] = [];
    for (let i = 0; i <= seconds * 60; i++) out.push(surge.pitch(1, speed(i / 60), i === 0 ? 0 : 1 / 60));
    return out;
  };
  it('dips its nose as it picks up speed, lifts it as it brakes, and flies level at a steady pace', () => {
    const away = fly((t) => Math.min(2.4, t * 4), 3);
    expect(Math.max(...away)).toBeGreaterThan(0.05);
    expect(away.at(-1)!).toBeCloseTo(0, 2);
    expect(Math.min(...fly((t) => Math.max(0, 2.4 - t * 4), 3))).toBeLessThan(-0.05);
  });

  it('never more than a little, and never in a jerk, whatever the engine says', () => {
    const wild = fly((t) => (Math.floor(t * 30) % 2 === 0 ? 0 : 5), 2);
    for (const p of wild) expect(Math.abs(p)).toBeLessThanOrEqual(SURGE_MOST);
    for (let i = 1; i < wild.length; i++) expect(Math.abs(wild[i]! - wild[i - 1]!)).toBeLessThan(0.02);
    // Shaken to and fro it does not rock (owner 2026-12-11: "salıncak gibi sallanıyorlar").
    expect(Math.max(...wild.slice(30)) - Math.min(...wild.slice(30))).toBeLessThan(0.05);
  });

  it('forgets the ships that are gone', () => {
    const surge = new Surge();
    for (let i = 0; i < 20; i++) surge.pitch(1, i, 1 / 60);
    surge.keep(new Set());
    expect(surge.pitch(1, 0, 1 / 60)).toBe(0);
  });
});

describe('a battle that numbers its ships anew (`numbersAtStart`)', () => {
  // 5 becomes 0: without the move, ship 0 would seem to have leapt from where another stood and burn at full for a second.
  const moved = new Map([[5, 0]]);
  it('does not fire the drives of a ship that only changed its number', () => {
    const thrust = new Thrust();
    thrust.step({ idx: 0, x: 2, y: 2 }, 0, 1 / 60);
    thrust.step({ idx: 5, x: 20, y: 20 }, 0, 1 / 60);
    thrust.renumber(moved);
    expect(thrust.step({ idx: 0, x: 20, y: 20 }, 0, 1 / 60).pace).toBeLessThan(0.1);
  });

  it('nor tips its nose', () => {
    const surge = new Surge();
    for (let i = 0; i < 60; i++) { surge.pitch(0, 3, 1 / 60); surge.pitch(5, 0, 1 / 60); }
    surge.renumber(moved);
    expect(surge.pitch(0, 0, 1 / 60)).toBe(0);
  });
});

describe('a Commander Ship burns as its fleet does', () => {
  it('low at rest, hard flat out, and leaps at the order to attack', () => {
    const rest = commanderBurn(0, 0, false), flat = commanderBurn(3, 0, false), order = commanderBurn(0, 1, false);
    expect(rest.throttle).toBeLessThan(flat.throttle);
    expect(rest.length).toBeLessThan(flat.length);
    expect(order.length).toBeGreaterThan(flat.length);
  });

  it('a loaded blow burns longest, and no throttle passes full', () => {
    for (const pace of [0, 1, 9]) for (const flare of [0, 1]) for (const charged of [false, true]) expect(commanderBurn(pace, flare, charged).throttle).toBeLessThanOrEqual(1);
    expect(commanderBurn(1, 0, true).length).toBeGreaterThan(commanderBurn(1, 0, false).length);
  });
});
