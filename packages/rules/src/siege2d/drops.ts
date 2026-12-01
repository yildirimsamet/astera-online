import { canDeployAt } from '../base2d/grid.js';
import type { ShipType } from '../base2d/ships.js';
import { SIEGE } from './setup.js';
import type { SiegeState } from './types.js';

/**
 * DROPS (v2 plan §4.3, EN-21). What the phone sends, checked before the server replays it.
 * The fleet lists every ship it brought; ships of one type leave in that order.
 */
export interface DropCommand { tick: number; ship: ShipType; x: number; y: number }
export interface FleetShip { ship: ShipType; level: number; hpLost: number }
export interface PlannedDrop extends DropCommand { level: number; hpLost: number }
export type DropRefusal = 'BAD_TICK' | 'OUT_OF_ORDER' | 'BAD_POSITION' | 'RED_ZONE' | 'NO_SHIP_LEFT';

export function validateDrops(cmds: readonly DropCommand[], fleet: readonly FleetShip[], mask: Uint8Array):
  { ok: true; drops: PlannedDrop[] } | { ok: false; index: number; code: DropRefusal } {
  const used = new Array<boolean>(fleet.length).fill(false);
  const drops: PlannedDrop[] = [];
  let last = 0;
  for (let index = 0; index < cmds.length; index++) {
    const c = cmds[index]!;
    if (!Number.isInteger(c.tick) || c.tick < 0 || c.tick >= SIEGE.maxTicks) return { ok: false, index, code: 'BAD_TICK' };
    if (c.tick < last) return { ok: false, index, code: 'OUT_OF_ORDER' };
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || c.x < 0 || c.y < 0 || c.x >= SIEGE.size || c.y >= SIEGE.size) {
      return { ok: false, index, code: 'BAD_POSITION' };
    }
    if (!canDeployAt(mask, c.x, c.y)) return { ok: false, index, code: 'RED_ZONE' };
    const slot = fleet.findIndex((f, i) => !used[i] && f.ship === c.ship);
    if (slot < 0) return { ok: false, index, code: 'NO_SHIP_LEFT' };
    used[slot] = true;
    last = c.tick;
    drops.push({ tick: c.tick, ship: c.ship, x: c.x, y: c.y, level: fleet[slot]!.level, hpLost: fleet[slot]!.hpLost });
  }
  return { ok: true, drops };
}

/** Hand validated drops to the siege; each lands at the start of its tick. */
export function queueDrops(state: SiegeState, drops: readonly PlannedDrop[]): void {
  state.pending.push(...drops);
}
