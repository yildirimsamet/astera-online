import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { createSiege, deployShip, hashSiege, stepSiege, wallAt, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * G1 §2: Wall gates in siege2d. Attackers treat a gate like a wall of the same level. The home fleet fights on the
 * field since 2026-12-13, so no defending ship walks the base any more (owner 2026-12-16: the garrison code is gone).
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const W = (x: number, y: number, opts?: { level?: number; gate?: true }): SiegeLayoutItem => ({
  id: `w${String(x)}_${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', level: opts?.level ?? 1, x, y,
  ...(opts?.gate ? { gate: true as const } : {}),
});
const run = (s: SiegeState, ticks: number): void => { for (let i = 0; i < ticks && !s.finished; i++) stepSiege(s); };

/** A wall ring on x ∈ 15..25, y ∈ 15..25 around a hangar at (18, 18) (4×4 -> 18..21). */
function walledRing(opts?: { gate?: [number, number]; gap?: [number, number]; level?: number }): SiegeLayoutItem[] {
  const out: SiegeLayoutItem[] = [B('bay', 'FLEET_HANGAR', 18, 18), B('st', 'ALLOY_STORAGE', 4, 4)];
  for (let i = 15; i <= 25; i++) {
    for (const [x, y] of [[i, 15], [i, 25], ...(i > 15 && i < 25 ? [[15, i], [25, i]] as const : [])] as const) {
      if (opts?.gap?.[0] === x && opts.gap[1] === y) continue;
      const isGate = opts?.gate?.[0] === x && opts.gate[1] === y;
      out.push(W(x, y, { level: opts?.level ?? 4, ...(isGate ? { gate: true as const } : {}) }));
    }
  }
  return out;
}

describe('siege2d wall gates (G1)', () => {
  it('makes attackers still break a gate like a normal wall of the same level', () => {
    const layout: SiegeLayoutItem[] = [B('st', 'ALLOY_STORAGE', 20, 20)];
    for (let i = 19; i <= 23; i++) {
      layout.push(W(i, 19, { level: 1 }), W(i, 23, { level: 1, gate: true }));
    }
    for (let i = 20; i <= 22; i++) layout.push(W(19, i, { level: 1 }), W(23, i, { level: 1 }));
    const s = createSiege({ layout, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 30.5 });
    run(s, 150);
    expect(s.units[0]!.target?.kind).toBe('WALL');
    run(s, 120 * 30);
    expect(wallAt(s, 21, 23)).toBe(0);
    expect(s.buildings[0]!.alive).toBe(false);
  });

  it('is deterministic: same seed twice produces the same hash', () => {
    const layout = [...walledRing({ gate: [20, 15] }), B('south', 'ALLOY_STORAGE', 19, 32, 6)];
    const runOnce = (): string => {
      const s = createSiege({
        layout,
        seed: 42,
      });
      deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 28.5 });
      run(s, 20 * 30);
      return hashSiege(s);
    };
    expect(runOnce()).toBe(runOnce());
  });
});
