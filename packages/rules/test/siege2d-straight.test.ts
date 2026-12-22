import { describe, expect, it } from 'vitest';
import { deployMask } from '../src/base2d/grid.js';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { createSiege, deployShip, placed, queueDrops, stepSiege, validateDrops, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';
import { SIEGE_SCENARIOS } from './fixtures/siegeScenarios.js';

/**
 * SHIPS FLY STRAIGHT (owner 2026-12-05: "neden zig zag yaparak ilerliyorlar?"). A ship no longer steers for the
 * middle of the next tile of its path, which drew a staircase of kinks: it flies at the furthest point along its
 * path it can see in a straight line, so it crosses open ground in one line and bends only round what is in its way.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level: 1, x, y });

/** Each tick's heading change of ship `idx` while it moves, in radians. */
function turns(s: SiegeState, idx: number, ticks: number): number[] {
  const out: number[] = [];
  let x = s.units[idx]!.x, y = s.units[idx]!.y;
  let heading: number | null = null;
  for (let t = 0; t < ticks; t++) {
    stepSiege(s);
    const u = s.units[idx]!;
    const dx = u.x - x, dy = u.y - y;
    x = u.x;
    y = u.y;
    if (Math.hypot(dx, dy) <= 1e-4) continue;
    const h = Math.atan2(dx, dy);
    if (heading !== null) out.push(Math.abs(Math.atan2(Math.sin(h - heading), Math.cos(h - heading))));
    heading = h;
  }
  return out;
}

describe('a ship on its way', () => {
  it('crosses open ground to its target in one straight line, at an angle no tile row lies along', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 30, 8)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 2.5, y: 30.5 });
    const t = turns(s, 0, 30 * 25);
    expect(t.length).toBeGreaterThan(100);
    expect(Math.max(...t)).toBeLessThan(0.05);
  });

  it('goes round a building in its way without flying through it, and still reaches its target', () => {
    // A Shield goes for the nearest defense: the storage between is only in its way.
    const s = createSiege({ layout: [B('gun', 'BASTION', 26, 18), B('st', 'ALLOY_STORAGE', 13, 17)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 2.5, y: 19.5 });
    const store = s.buildings[1]!;
    const gun = s.buildings[0]!;
    for (let t = 0; t < 30 * 40 && gun.hp === gun.maxHp; t++) {
      stepSiege(s);
      const u = s.units[0]!;
      expect(u.x > store.x && u.x < store.x + store.w && u.y > store.y && u.y < store.y + store.h).toBe(false);
    }
    expect(s.units[0]!.target).toEqual({ kind: 'BUILDING', idx: 0 });
    expect(gun.hp).toBeLessThan(gun.maxHp);
  });

  it('in a whole raid, a ship on its way seldom swings one way and straight back', () => {
    // Twelve seeds together (2026-12-23): one seed is luck. On v4.2 seed 7 alone passed, five of the twelve did not.
    for (const build of Object.values(SIEGE_SCENARIOS)) {
      let moves = 0, zig = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const sc = build();
        const d = validateDrops(sc.drops, sc.fleet, deployMask(sc.layout));
        if (!d.ok) throw new Error(d.code);
        const s = createSiege({ layout: sc.layout, seed, reserve: d.drops.length });
        queueDrops(s, d.drops);
        const last = new Map<number, { x: number; y: number; h?: number; sharp?: { t: number; sign: number } }>();
        for (let t = 0; t < 30 * 60 && !s.finished; t++) {
          stepSiege(s);
          for (const u of s.units) {
            // One in its place faces what it fights; only a ship on its way shows its turns.
            if (!u.alive || u.team !== 'ATTACK' || placed(u)) { last.delete(u.idx); continue; }
            const w = last.get(u.idx);
            const dx = u.x - (w?.x ?? u.x), dy = u.y - (w?.y ?? u.y);
            const next = { x: u.x, y: u.y, ...(w?.h !== undefined ? { h: w.h } : {}), ...(w?.sharp ? { sharp: w.sharp } : {}) };
            if (Math.hypot(dx, dy) > 0.01) {
              const h = Math.atan2(dx, dy);
              if (w?.h !== undefined) {
                moves++;
                const turn = Math.atan2(Math.sin(h - w.h), Math.cos(h - w.h));
                if (Math.abs(turn) > 0.35) {
                  if (w.sharp && t - w.sharp.t <= 45 && w.sharp.sign !== Math.sign(turn)) zig++;
                  next.sharp = { t, sign: Math.sign(turn) };
                }
              }
              next.h = h;
            }
            last.set(u.idx, next);
          }
        }
      }
      // Measured before (2026-12-05): 2.7 and 2.9 in every hundred moves.
      expect(zig / moves).toBeLessThan(0.006);
    }
  }, 120_000);
});
