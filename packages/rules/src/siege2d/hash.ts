import type { CapsuleType } from '../base2d/capsules.js';
import type { SiegeState } from './types.js';

/**
 * Exact-bit fingerprint of a siege (MP-05 desync check, golden tests): FNV-1a over the IEEE 754
 * bits of every unit's position and hit points, every building's and wall's hit points, the
 * traps, active capsule zones, the rounds in the air, when a Fortress Shield was first hit, and the tick.
 */
const view = new DataView(new ArrayBuffer(8));
const CAPSULE_CODE: Record<CapsuleType, number> = { RAGE: 1, MEND: 2, PLASMA: 3, BLIGHT: 4, BREAKER: 5, SMOKE: 6, FIELD_MEND: 7 };

export function hashSiege(state: SiegeState): string {
  let h = 0x811c9dc5;
  const mix = (n: number): void => { h = Math.imul(h ^ n, 0x01000193); };
  const bits = (v: number): void => { view.setFloat64(0, v); mix(view.getUint32(0)); mix(view.getUint32(4)); };
  mix(state.tick);
  for (const u of state.units) { bits(u.x); bits(u.y); bits(u.hp); mix(u.alive ? 1 : 0); }
  for (const b of state.buildings) { bits(b.hp); mix(b.alive ? 1 : 0); }
  for (let i = 0; i < state.walls.length; i++) if (state.wallMaxHp[i]! > 0) bits(state.walls[i]!);
  for (const t of state.traps) { mix(t.armed ? 1 : 0); if (t.fuse !== undefined) { mix(t.idx); mix(t.fuse); } }
  for (const z of state.zones) {
    mix(z.id); mix(CAPSULE_CODE[z.capsule]); bits(z.x); bits(z.y); mix(z.endTick); mix(z.boltsLeft); mix(z.nextBoltTick);
  }
  for (const r of state.rounds) { mix(r.land); bits(r.x); bits(r.y); bits(r.blow); }
  if (state.shieldFrom !== null) mix(state.shieldFrom);
  const rt = state.commanderRuntime;
  if (rt) {
    const u = state.units[rt.unitIdx];
    mix(rt.activeCd); mix(rt.activeLeft); mix(rt.hisarHits); mix(rt.hisarShockCd); mix(rt.activesUsed);
    if (u) { bits(u.barrier); bits(u.barrierMax); }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
