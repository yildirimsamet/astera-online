import { canDeployAt } from '../base2d/grid.js';
import type { CapsuleCounts, CapsuleType } from '../base2d/capsules.js';
import type { ShipType } from '../base2d/ships.js';
import type { WornModule } from '../base2d/modules.js';
import { SIEGE } from './setup.js';
import type { SiegeState } from './types.js';

/**
 * DROPS (v2 plan §4.3, EN-21). What the phone sends, checked before the server replays it.
 * The fleet lists every ship it brought; ships of one type leave in that order.
 */
export interface DropCommand { tick: number; ship: ShipType; x: number; y: number }
export interface CapsuleDrop { tick: number; capsule: CapsuleType; x: number; y: number }
export type SiegeCommand = DropCommand | CapsuleDrop;
export const isCapsuleDrop = (c: SiegeCommand): c is CapsuleDrop => 'capsule' in c;

export function splitCommands(cmds: readonly SiegeCommand[]): { ships: DropCommand[]; capsules: CapsuleDrop[] } {
  const ships: DropCommand[] = [];
  const capsules: CapsuleDrop[] = [];
  for (const c of cmds) {
    if (isCapsuleDrop(c)) capsules.push(c);
    else ships.push(c);
  }
  return { ships, capsules };
}

/** `modules`: the parts it wears, frozen when the fleet left (Faz 3, C1). */
export interface FleetShip { ship: ShipType; level: number; hpLost: number; modules?: readonly WornModule[] }
export interface PlannedDrop extends DropCommand { level: number; hpLost: number; modules?: readonly WornModule[] }
export type DropRefusal = 'BAD_TICK' | 'OUT_OF_ORDER' | 'BAD_POSITION' | 'RED_ZONE' | 'NO_SHIP_LEFT';
export type CapsuleDropRefusal = 'BAD_TICK' | 'OUT_OF_ORDER' | 'BAD_POSITION' | 'NOT_COMMITTED' | 'NO_CAPSULE_LEFT';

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
    const f = fleet[slot]!;
    drops.push({ tick: c.tick, ship: c.ship, x: c.x, y: c.y, level: f.level, hpLost: f.hpLost, ...(f.modules ? { modules: f.modules } : {}) });
  }
  return { ok: true, drops };
}

/** Hand validated drops to the siege; each lands at the start of its tick. */
export function queueDrops(state: SiegeState, drops: readonly PlannedDrop[]): void {
  state.pending.push(...drops);
}

/** Validate capsule drops: anywhere on the field (no red zone), only at/after first ship drop, within brought counts. */
export function validateCapsuleDrops(
  cmds: readonly CapsuleDrop[],
  brought: CapsuleCounts,
  firstShipTick: number | null,
): { ok: true; drops: CapsuleDrop[] } | { ok: false; index: number; code: CapsuleDropRefusal } {
  const left: CapsuleCounts = { ...brought };
  const drops: CapsuleDrop[] = [];
  let last = 0;
  for (let index = 0; index < cmds.length; index++) {
    const c = cmds[index]!;
    if (!Number.isInteger(c.tick) || c.tick < 0 || c.tick >= SIEGE.maxTicks) return { ok: false, index, code: 'BAD_TICK' };
    if (c.tick < last) return { ok: false, index, code: 'OUT_OF_ORDER' };
    if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || c.x < 0 || c.y < 0 || c.x >= SIEGE.size || c.y >= SIEGE.size) {
      return { ok: false, index, code: 'BAD_POSITION' };
    }
    if (firstShipTick === null || c.tick < firstShipTick) return { ok: false, index, code: 'NOT_COMMITTED' };
    const have = left[c.capsule] ?? 0;
    if (have <= 0) return { ok: false, index, code: 'NO_CAPSULE_LEFT' };
    left[c.capsule] = have - 1;
    last = c.tick;
    drops.push({ tick: c.tick, capsule: c.capsule, x: c.x, y: c.y });
  }
  return { ok: true, drops };
}

/** Hand validated capsule drops to the siege; each lands at the start of its tick after due ship drops. */
export function queueCapsuleDrops(state: SiegeState, drops: readonly CapsuleDrop[]): void {
  state.pendingCapsules.push(...drops);
}
