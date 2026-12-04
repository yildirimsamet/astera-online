import type { SiegeState } from './types.js';

/**
 * Exact-bit fingerprint of a siege (MP-05 desync check, golden tests): FNV-1a over the IEEE 754
 * bits of every unit's position and hit points, every building's and wall's hit points, the
 * traps, and the tick.
 */
const view = new DataView(new ArrayBuffer(8));

export function hashSiege(state: SiegeState): string {
  let h = 0x811c9dc5;
  const mix = (n: number): void => { h = Math.imul(h ^ n, 0x01000193); };
  const bits = (v: number): void => { view.setFloat64(0, v); mix(view.getUint32(0)); mix(view.getUint32(4)); };
  mix(state.tick);
  for (const u of state.units) { bits(u.x); bits(u.y); bits(u.hp); mix(u.alive ? 1 : 0); }
  for (const b of state.buildings) { bits(b.hp); mix(b.alive ? 1 : 0); }
  for (let i = 0; i < state.walls.length; i++) if (state.wallMaxHp[i]! > 0) bits(state.walls[i]!);
  for (const t of state.traps) mix(t.armed ? 1 : 0);
  for (const g of state.garrisons) {
    mix(g.alarmed ? 1 : 0); mix(g.launched); mix(g.nextTick);
    for (const d of g.drops) mix(d);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
