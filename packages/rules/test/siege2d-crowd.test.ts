import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { SIEGE, createSiege, deployShip, hashSiege, stepSiege, type SiegeLayoutItem, type SiegeState, type SiegeUnit } from '../src/siege2d/index.js';

/**
 * v2 H3 (owner 2026-12-03 evening): ships must not move and fire as one body. CoC gives every troop its own
 * attack position, its own wait before the first blow, and pushes those standing in one another apart; here
 * each ship's own way comes from the battle's seed and its number, so every phone and the server see the same.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const wall = (x: number, y: number): SiegeLayoutItem => ({ id: `w${String(x)}-${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 1, x, y });
const N = SIEGE.size;
const gap = (a: SiegeUnit, b: SiegeUnit): number => Math.hypot(a.x - b.x, a.y - b.y);
const closest = (units: readonly SiegeUnit[]): number => {
  let best = Infinity;
  units.forEach((a, i) => { for (const b of units.slice(i + 1)) best = Math.min(best, gap(a, b)); });
  return best;
};
/** Big enough to outlast the test. */
const sturdy = (seed = 7): SiegeState => {
  const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 20, 20)], seed });
  s.buildings[0]!.hp = s.buildings[0]!.maxHp = 1e6;
  return s;
};
const snipers = (n: number, seed = 7): SiegeState => {
  const s = sturdy(seed);
  for (let i = 0; i < n; i++) deployShip(s, { ship: 'SNIPER', level: 1, x: 10.5, y: 21.5 });
  return s;
};
const edge = (u: SiegeUnit): number => Math.hypot(Math.max(20 - u.x, 0, u.x - 23), Math.max(20 - u.y, 0, u.y - 23));

describe('siege2d: ships each go their own way', () => {
  it('a Swarm’s five drones come down around the drop, not in one point', () => {
    const s = createSiege({ layout: [], seed: 1 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 12.5, y: 12.5 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 0.1, y: 0.1 });
    expect(closest(s.units.slice(0, 5))).toBeGreaterThan(0.3);
    for (const u of s.units.slice(0, 5)) expect(Math.hypot(u.x - 12.5, u.y - 12.5)).toBeLessThan(0.9);
    for (const u of s.units) expect(u.x >= 0 && u.y >= 0 && u.x < N && u.y < N).toBe(true);
  });

  it('ten ships dropped on one spot fly apart on the way instead of in one line', () => {
    const s = snipers(10);
    for (let i = 0; i < 50; i++) stepSiege(s);
    expect(closest(s.units)).toBeGreaterThan(0.25);
    const across = s.units.map((u) => u.y);
    expect(Math.max(...across) - Math.min(...across)).toBeGreaterThan(1);
    const along = s.units.map((u) => u.x);
    expect(Math.max(...along) - Math.min(...along)).toBeGreaterThan(0.6);
  });

  it('they take different places around the target, every one within its reach', () => {
    const s = snipers(10);
    for (let i = 0; i < 30 * 12; i++) stepSiege(s);
    expect(closest(s.units)).toBeGreaterThan(0.5);
    for (const u of s.units) expect(edge(u)).toBeLessThanOrEqual(u.range + 1e-9);
    const away = s.units.map(edge);
    expect(Math.max(...away) - Math.min(...away)).toBeGreaterThan(0.4);
  });

  it('they do not fire in one volley, and keep their full rate of fire', () => {
    const s = snipers(10);
    const last = new Map<number, number>();
    const first = new Map<number, number>();
    const perTick = new Map<number, number>();
    let shots = 0;
    for (let i = 0; i < 30 * 30; i++) {
      stepSiege(s);
      for (const u of s.units) {
        if (u.cooldown === u.attackTicks) {
          perTick.set(i, (perTick.get(i) ?? 0) + 1);
          if (!first.has(u.idx)) first.set(u.idx, i);
          if (last.has(u.idx)) expect(i - last.get(u.idx)!).toBe(u.attackTicks);
          last.set(u.idx, i);
          shots++;
        }
      }
    }
    expect(new Set(first.values()).size).toBeGreaterThanOrEqual(7);
    expect(Math.max(...perTick.values())).toBeLessThanOrEqual(3);
    const ideal = [...first.values()].reduce((n, f) => n + Math.floor((900 - 1 - f) / s.units[0]!.attackTicks) + 1, 0);
    expect(shots).toBe(ideal);
  });

  it('close-in drones spread along the target’s sides', () => {
    const s = sturdy();
    for (let i = 0; i < 2; i++) deployShip(s, { ship: 'SWARM', level: 1, x: 10.5, y: 21.5 });
    for (let i = 0; i < 30 * 12; i++) stepSiege(s);
    expect(closest(s.units)).toBeGreaterThan(0.2);
    const up = s.units.map((u) => u.y);
    expect(Math.max(...up) - Math.min(...up)).toBeGreaterThan(2);
  });

  it('spreading never puts a ship in a standing building or through a standing wall', () => {
    const layout = [B('a', 'ALLOY_STORAGE', 20, 20), B('b', 'CRYSTAL_STORAGE', 20, 24), B('c', 'BASTION', 16, 20)];
    for (let y = 12; y < 32; y++) layout.push(wall(14, y));
    const s = createSiege({ layout, seed: 3 });
    for (let i = 0; i < 12; i++) deployShip(s, { ship: 'SNIPER', level: 1, x: 4.5, y: 22.5 });
    for (let i = 0; i < 30 * 40; i++) {
      stepSiege(s);
      for (const u of s.units) {
        if (!u.alive) continue;
        const tx = Math.floor(u.x), ty = Math.floor(u.y);
        expect(s.walls[ty * N + tx]!).toBe(0);
        expect(s.buildings.some((b) => b.alive && tx >= b.x && tx < b.x + b.size && ty >= b.y && ty < b.y + b.size)).toBe(false);
      }
    }
    expect(s.buildings.some((b) => !b.alive)).toBe(true);
  });

  it('is the same battle every time for a seed, and another one for another seed', () => {
    const end = (seed: number): string => { const s = snipers(6, seed); for (let i = 0; i < 300; i++) stepSiege(s); return hashSiege(s); };
    expect(end(7)).toBe(end(7));
    expect(end(8)).not.toBe(end(7));
  });
});
