import { LAB_CAPSULES, type CapsuleCounts } from '../base2d/capsules.js';
import type { DropCommand, FleetShip } from './drops.js';
import type { SiegeResult } from './result.js';
import type { SiegeState } from './types.js';

/**
 * AFTER THE SIEGE (plan §4.3-7; owner 2026-12-02: wounds persist). Who lived, with what wounds.
 * Drop k took the first unused fleet ship of its type (as `validateDrops` chose); a ship whose
 * drop never landed — the battle ended first — comes home as it left. Garrison ships are told
 * apart by their bay; a bay never opened keeps every ship untouched.
 */
export function fleetAfter(fleet: readonly FleetShip[], cmds: readonly DropCommand[], result: SiegeResult): FleetShip[] {
  const outcome = new Map<number, SiegeResult['ships'][number]>();
  const used = new Array<boolean>(fleet.length).fill(false);
  cmds.forEach((c, k) => {
    const slot = fleet.findIndex((f, i) => !used[i] && f.ship === c.ship);
    if (slot < 0) return;
    used[slot] = true;
    const o = result.ships[k];
    if (o) outcome.set(slot, o);
  });
  return fleet.flatMap((f, i) => {
    const o = outcome.get(i);
    if (!o) return [{ ...f }];
    return o.alive ? [{ ...f, hpLost: o.hpLost }] : [];
  });
}

export function garrisonsAfter(state: SiegeState, result: SiegeResult): { buildingId: string; ships: FleetShip[] }[] {
  return state.garrisons.map((g) => ({
    buildingId: state.buildings[g.buildingIdx]!.id,
    ships: g.ships.flatMap((ship, i) => {
      const drop = g.drops[i] ?? -1;
      if (drop < 0) return [{ ...ship }];
      const o = result.defenders[drop];
      return o?.alive ? [{ ...ship, hpLost: o.hpLost }] : [];
    }),
  }));
}

/** Unused capsules returning home with the fleet (brought minus landed); the free one is not kept. */
export function capsulesAfter(brought: CapsuleCounts | null | undefined, used: CapsuleCounts | null | undefined): CapsuleCounts {
  const out: CapsuleCounts = {};
  if (!brought) return out;
  for (const type of LAB_CAPSULES) {
    const left = Math.max(0, (brought[type] ?? 0) - (used?.[type] ?? 0));
    if (left > 0) out[type] = left;
  }
  return out;
}
