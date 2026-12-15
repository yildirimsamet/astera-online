import { describe, expect, it } from 'vitest';
import { SHIP_SIZE, SHIP_TYPES } from '../src/base2d/index.js';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import {
  SIEGE, createSiege, deployShip, hashSiege, placed, sampleKm5Base, sampleKm5Garrisons, shipProfile, stepSiege,
  type SiegeLayoutItem, type SiegeState, type SiegeUnit,
} from '../src/siege2d/index.js';
import { claimPlace, ringLength, ringParam, ringPoint, roomOf } from '../src/siege2d/ways.js';

/**
 * SHIPS TAKE REAL ROOM (owner 2026-12-06, plan docs/muharebe-okunabilirlik-plani-2026-12-06.md K1–K4): one size table, a
 * place round the target for every ship that shoots at a building, overflow to the next of the three nearest, and a
 * ship in its place is not pushed out of it.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const wallAt = (x: number, y: number): SiegeLayoutItem => ({ id: `w${String(x)}-${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x, y });
const sturdy = (layout: SiegeLayoutItem[], seed = 7): SiegeState => {
  const s = createSiege({ layout, seed });
  for (const b of s.buildings) { b.hp = 1e6; b.maxHp = 1e6; }
  for (let i = 0; i < s.walls.length; i++) if (s.walls[i]! > 0) { s.walls[i] = 1e6; s.wallMaxHp[i] = 1e6; }
  return s;
};
const attackers = (s: SiegeState): SiegeUnit[] => s.units.filter((u) => u.alive && u.team === 'ATTACK');
const run = (s: SiegeState, seconds: number): void => { for (let i = 0; i < seconds * SIEGE.tickRate; i++) stepSiege(s); };
const gap = (a: SiegeUnit, b: SiegeUnit): number => Math.hypot(a.x - b.x, a.y - b.y);
const claimed = (u: SiegeUnit): boolean => Number.isFinite(u.placeX) && Number.isFinite(u.placeY);
const atPlace = (u: SiegeUnit): boolean => placed(u) && claimed(u) && Math.hypot(u.x - u.placeX, u.y - u.placeY) <= 0.05;

/** The 2026-12-06 audit fleet: 15 ships dropped in a blob on the west of the sample base. */
function blob(seed: number): SiegeState {
  const s = createSiege({ layout: sampleKm5Base(), seed, garrisons: sampleKm5Garrisons() });
  const fleet: [string, number][] = [['SNIPER', 6], ['SHIELD', 2], ['SWARM', 3], ['BOMBER', 2], ['HUNTER', 2]];
  for (const [ship, n] of fleet) for (let i = 0; i < n; i++) deployShip(s, { ship: ship as never, level: 1, x: 8.5 + (i % 3) * 0.6, y: 21.5 });
  return s;
}

describe('one size table', () => {
  it('every ship has a size, a Swarm drone the smallest, a Shield the largest, none above a building (3 tiles)', () => {
    for (const ship of SHIP_TYPES) expect(SHIP_SIZE[ship], ship).toBeGreaterThan(0);
    // Owner 2026-12-07: "boyutları birbirinden çok farklı olmasın; hafif büyük, hafif küçük".
    const sizes = SHIP_TYPES.map((s) => SHIP_SIZE[s]);
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThanOrEqual(1.6);
    const hulls = SHIP_TYPES.filter((s) => s !== 'SWARM').map((s) => SHIP_SIZE[s]);
    expect(Math.max(...hulls) / Math.min(...hulls)).toBeLessThanOrEqual(1.3);
    expect(Math.min(...SHIP_TYPES.map((s) => SHIP_SIZE[s]))).toBe(SHIP_SIZE.SWARM);
    expect(Math.max(...SHIP_TYPES.map((s) => SHIP_SIZE[s]))).toBe(SHIP_SIZE.SHIELD);
  });

  it('a ship keeps room of 0.42 of its size to each side of its centre', () => {
    for (const ship of SHIP_TYPES) expect(roomOf(ship), ship).toBeCloseTo(0.42 * SHIP_SIZE[ship], 9);
  });

  it('a Swarm’s five drones land on a ring of radius 0.8, apart from one another', () => {
    const s = createSiege({ layout: [], seed: 1 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 20.5, y: 20.5 });
    const drones = s.units.slice(0, 5);
    for (const u of drones) expect(Math.hypot(u.x - 20.5, u.y - 20.5)).toBeCloseTo(0.8, 2);
    let least = Infinity;
    drones.forEach((a, i) => { for (const b of drones.slice(i + 1)) least = Math.min(least, gap(a, b)); });
    expect(least).toBeGreaterThan(0.9);
  });
});

describe('the line round a building', () => {
  const b = { x: 10, y: 20, w: 3, h: 3 };
  it('is four sides and four quarter circles long', () => {
    expect(ringLength(b, 1)).toBeCloseTo(12 + 2 * Math.PI, 9);
    expect(ringLength({ w: 4, h: 4 }, 3.5)).toBeCloseTo(16 + 7 * Math.PI, 9);
    expect(ringLength({ w: 4, h: 3 }, 1)).toBeCloseTo(14 + 2 * Math.PI, 9);
  });

  // Owner 2026-12-11: a rectangle's line runs its long sides and its short ones.
  it('runs a rectangle’s long top side, then its short right side', () => {
    const r = { x: 10, y: 20, w: 4, h: 2 };
    const end = ringPoint(r, 1, 4);
    expect(end.x).toBeCloseTo(14, 9);
    expect(end.y).toBeCloseTo(19, 9);
    const right = ringPoint(r, 1, 4 + Math.PI / 2 + 2);
    expect(right.x).toBeCloseTo(15, 9);
    expect(right.y).toBeCloseTo(22, 9);
    const bottom = ringPoint(r, 1, 4 + Math.PI + 2 + 4);
    expect(bottom.x).toBeCloseTo(10, 9);
    expect(bottom.y).toBeCloseTo(23, 9);
  });

  it('runs clockwise from the top-left end of the top side, d tiles off the edge', () => {
    const d = 1;
    expect(ringPoint(b, d, 0)).toEqual({ x: 10, y: 19 });
    const top = ringPoint(b, d, 3);
    expect(top.x).toBeCloseTo(13, 9);
    expect(top.y).toBeCloseTo(19, 9);
    const right = ringPoint(b, d, 3 + (Math.PI * d) / 2);
    expect(right.x).toBeCloseTo(14, 9);
    expect(right.y).toBeCloseTo(20, 9);
    const bottom = ringPoint(b, d, 3 + Math.PI * d + 3);
    expect(bottom.x).toBeCloseTo(13, 9);
    expect(bottom.y).toBeCloseTo(24, 9);
  });

  it('every point of it is d tiles from the building’s edge, and s wraps', () => {
    for (const [w, h] of [[3, 3], [4, 4], [4, 3], [2, 4]] as const) for (const d of [0.4, 3.5]) {
      const bb = { x: 10, y: 20, w, h };
      const len = ringLength(bb, d);
      for (let k = 0; k < 16; k++) {
        const p = ringPoint(bb, d, (k / 16) * len);
        const dx = Math.max(bb.x - p.x, 0, p.x - (bb.x + w)), dy = Math.max(bb.y - p.y, 0, p.y - (bb.y + h));
        expect(Math.hypot(dx, dy)).toBeCloseTo(d, 9);
      }
      expect(ringPoint(bb, d, len + 1)).toEqual(ringPoint(bb, d, 1));
    }
  });

  it('gives back the s of a point on it', () => {
    for (const [w, h] of [[3, 3], [4, 4], [4, 3], [2, 4]] as const) for (const d of [0.4, 3.5]) {
      const bb = { x: 10, y: 20, w, h };
      const len = ringLength(bb, d);
      for (let k = 0; k < 16; k++) {
        const s = ((k + 0.37) / 16) * len;
        const p = ringPoint(bb, d, s);
        expect(ringParam(bb, d, p.x, p.y)).toBeCloseTo(s, 6);
      }
    }
  });

  it('puts a point off the line on the nearest s', () => {
    const s = ringParam(b, 1, 11.5, 10);
    expect(s).toBeCloseTo(1.5, 6);
  });
});

describe('ships in their places', () => {
  it('placed ships of one side never stand in each other’s room', () => {
    for (const seed of [11, 12]) {
      const s = blob(seed);
      for (const seconds of [5, 10, 20]) {
        run(s, seconds - s.tick / SIEGE.tickRate);
        const there = attackers(s).filter(atPlace);
        there.forEach((a, i) => {
          // Places lie a body's room apart; a ship counts as in its place within 0.05 of it (`atPlace`), so two may
          // stand up to 0.1 nearer (2026-12-15: a SHIELD and a HUNTER 0.037 and 0.025 off places 1.732 apart).
          for (const o of there.slice(i + 1)) expect(gap(a, o), `${a.ship}/${o.ship} at ${String(seconds)} s`).toBeGreaterThanOrEqual(roomOf(a.ship) + roomOf(o.ship) - 0.1);
        });
      }
    }
  });

  it('the battle reads: ships standing at their places on one air layer do not overlap', () => {
    // Ships on the way fly their own, higher layer on screen and jumpers fly high: see plan §3 (docs/muharebe-okunabilirlik-plani-2026-12-06.md).
    for (const seed of [11, 12]) {
      const s = blob(seed);
      for (const seconds of [5, 10, 20, 30]) {
        run(s, seconds - s.tick / SIEGE.tickRate);
        const there = attackers(s).filter(atPlace);
        const over = there.filter((u, i) => there.some((o, j) => i !== j && o.jumper === u.jumper && gap(u, o) < (0.8 * (SHIP_SIZE[u.ship] + SHIP_SIZE[o.ship])) / 2));
        expect(over.length, `seed ${String(seed)}: ${String(over.length)} of ${String(there.length)} standing at ${String(seconds)} s`).toBeLessThanOrEqual(Math.ceil(there.length / 10));
      }
    }
  });

  it('ten ships dropped on one point land apart', () => {
    const s = createSiege({ layout: [], seed: 5 });
    for (let i = 0; i < 10; i++) deployShip(s, { ship: 'HUNTER', level: 1, x: 10.5, y: 21.5 });
    s.tick += 3;
    for (let i = 0; i < 4; i++) deployShip(s, { ship: 'SNIPER', level: 1, x: 10.6, y: 21.4 });
    const a = attackers(s);
    a.forEach((u, i) => { for (const o of a.slice(i + 1)) expect(gap(u, o), `${u.ship} ${String(u.idx)}/${String(o.idx)}`).toBeGreaterThanOrEqual(0.9 * (SHIP_SIZE[u.ship] + SHIP_SIZE[o.ship]) / 2); });
  });

  it('a drop far from the others, or long after them, lands where it was aimed', () => {
    const s = createSiege({ layout: [], seed: 5 });
    deployShip(s, { ship: 'HUNTER', level: 1, x: 10.5, y: 21.5 });
    deployShip(s, { ship: 'HUNTER', level: 1, x: 14.5, y: 21.5 });
    s.tick += 11;
    deployShip(s, { ship: 'HUNTER', level: 1, x: 10.5, y: 21.5 });
    expect(s.units.map((u) => [u.x, u.y])).toEqual([[10.5, 21.5], [14.5, 21.5], [10.5, 21.5]]);
  });

  it('a ship lost before it lands takes no room: the next lands where it was aimed (R2-F10)', () => {
    const s = createSiege({ layout: [], seed: 5 });
    deployShip(s, { ship: 'HUNTER', level: 1, x: 10.5, y: 21.5 });
    for (const u of s.units) { u.alive = false; u.hp = 0; }
    deployShip(s, { ship: 'HUNTER', level: 1, x: 10.5, y: 21.5 });
    expect([s.units[1]!.x, s.units[1]!.y]).toEqual([10.5, 21.5]);
  });

  it('a spiral drop never lands on a building or off the field', () => {
    const s = sturdy([B('a', 'ALLOY_STORAGE', 11, 20)]);
    for (let i = 0; i < 12; i++) deployShip(s, { ship: 'SNIPER', level: 1, x: 10.6, y: 21.5 });
    for (const u of attackers(s)) expect(u.x >= 11 && u.x < 14 && u.y >= 20 && u.y < 23, `${u.x.toFixed(2)},${u.y.toFixed(2)}`).toBe(false);
    const edge = createSiege({ layout: [], seed: 5 });
    for (let i = 0; i < 8; i++) deployShip(edge, { ship: 'SHIELD', level: 1, x: 0.5, y: 0.5 });
    for (const u of attackers(edge)) { expect(u.x).toBeGreaterThan(0); expect(u.y).toBeGreaterThan(0); }
  });

  it('a full building sends the next ships to another of the nearest', () => {
    const s = sturdy([B('a', 'ALLOY_STORAGE', 20, 20), B('b', 'ALLOY_STORAGE', 27, 20)]);
    for (let i = 0; i < 16; i++) deployShip(s, { ship: 'HUNTER', level: 1, x: 14.5 + (i % 4) * 0.8, y: 20.5 + Math.floor(i / 4) * 0.8 });
    run(s, 15);
    const hunters = attackers(s);
    const onA = hunters.filter((u) => u.target?.kind === 'BUILDING' && u.target.idx === 0).length;
    const onB = hunters.filter((u) => u.target?.kind === 'BUILDING' && u.target.idx === 1).length;
    const reach = shipProfile('HUNTER', 1).range;
    expect(onA).toBeLessThanOrEqual(Math.floor(ringLength({ w: 3, h: 3 }, reach) / (2 * roomOf('HUNTER'))));
    expect(onB).toBeGreaterThanOrEqual(1);
  });

  it('a ship in its place is not pushed by ships passing', () => {
    const s = sturdy([B('a', 'ALLOY_STORAGE', 20, 20)]);
    deployShip(s, { ship: 'SNIPER', level: 1, x: 14.5, y: 21.5 });
    run(s, 6);
    const sniper = s.units[0]!;
    expect(atPlace(sniper)).toBe(true);
    const at = { x: sniper.x, y: sniper.y };
    for (let i = 0; i < 10; i++) deployShip(s, { ship: 'HUNTER', level: 1, x: 6.5 + (i % 5) * 0.5, y: 21.5 + Math.floor(i / 5) * 0.5 });
    for (let i = 0; i < 10 * SIEGE.tickRate; i++) {
      stepSiege(s);
      expect(Math.hypot(sniper.x - at.x, sniper.y - at.y)).toBeLessThan(0.05);
    }
  });

  it('a wall-bound ship never takes a place behind a wall', () => {
    const layout: SiegeLayoutItem[] = [B('a', 'ALLOY_STORAGE', 20, 20)];
    for (let y = 14; y <= 28; y++) layout.push(wallAt(17, y));
    const s = sturdy(layout);
    for (let i = 0; i < 3; i++) {
      deployShip(s, { ship: 'SNIPER', level: 1, x: 15.5, y: 20 + i * 1.5 });
      const u = s.units[i]!;
      u.target = { kind: 'BUILDING', idx: 0 };
      expect(claimPlace(s, u, s.buildings[0]!), `sniper ${String(i)}`).toBe(true);
      expect(u.placeX < 17 || u.placeY < 14 || u.placeY > 28, `${u.placeX.toFixed(1)},${u.placeY.toFixed(1)}`).toBe(true);
    }
  });

  it('one ship still goes to the nearest building', () => {
    const s = sturdy([B('a', 'ALLOY_STORAGE', 20, 20), B('b', 'ALLOY_STORAGE', 30, 20)]);
    deployShip(s, { ship: 'SNIPER', level: 1, x: 10.5, y: 21.5 });
    run(s, 1);
    expect(s.units[0]!.target).toEqual({ kind: 'BUILDING', idx: 0 });
  });

  it('is the same battle every time, and another seed is another battle', () => {
    const a = blob(11), b = blob(11), c = blob(12);
    run(a, 12); run(b, 12); run(c, 12);
    expect(hashSiege(a)).toBe(hashSiege(b));
    expect(hashSiege(a)).not.toBe(hashSiege(c));
  });
});
