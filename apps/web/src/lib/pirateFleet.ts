import { SHIP_TYPES, applyWideHold, cargoHold, pirateLoot, type ShipType, type StoredResource, type TreeLevels } from '@astera/rules/base2d';
import type { PirateFleet } from '../api/schemas.js';

/** A PIRATE FLEET AS THE PLAYER READS IT (owner 2026-12-26: "Gemilerini ve dizilişini görürsün, yenip yenemeyeceğini sen tartarsın"): facts, never a verdict. */

export interface PirateCrew { ship: ShipType; level: number; count: number }
/** Its ships by type, each with its level. */
export function pirateCrew(fleet: Pick<PirateFleet, 'ships'>): PirateCrew[] {
  return SHIP_TYPES.flatMap((ship) => {
    const own = fleet.ships.filter((s) => s.ship === ship);
    return own.length > 0 ? [{ ship, level: Math.max(...own.map((s) => s.level)), count: own.length }] : [];
  });
}

/** What a win brings this commander home: the mother ship's hold by their own level, no more than their rocket carries. `short`: the rocket leaves some. */
export function pirateHaul(km: number, mine: { km: number; pad: number; tree: TreeLevels | undefined }): { haul: Record<StoredResource, number>; short: boolean } {
  const { total } = pirateLoot(km, mine.km);
  // No Launch Pad yet: nothing flies, so nothing limits what is told.
  if (mine.pad <= 0) return { haul: total, short: false };
  const hold = cargoHold(mine.pad);
  const fits = (r: StoredResource): number => Math.min(total[r], hold[r]);
  return {
    haul: applyWideHold({ ALLOY: fits('ALLOY'), CRYSTAL: fits('CRYSTAL'), DEUTERIUM: fits('DEUTERIUM') }, mine.tree),
    short: total.ALLOY > hold.ALLOY || total.CRYSTAL > hold.CRYSTAL || total.DEUTERIUM > hold.DEUTERIUM,
  };
}

/** Why no fleet may leave for it now, in the order the server asks; null: one may. `minutes`: the whole home fleet's flight there. */
export type PirateBlock = 'MINE_FLYING' | 'TAKEN' | 'NO_SHIPS' | 'LEAVES_FIRST';
export function pirateBlock(fleet: Pick<PirateFleet, 'leavesAt'>, at: { now: number; taken: boolean; mine: boolean; minutes: number }): PirateBlock | null {
  if (at.mine) return 'MINE_FLYING';
  if (at.taken) return 'TAKEN';
  if (at.minutes <= 0) return 'NO_SHIPS';
  return arrivesInTime(fleet.leavesAt.getTime(), at.now, at.minutes) ? null : 'LEAVES_FIRST';
}

/** A fleet flying `minutes` gets there before they go. */
export const arrivesInTime = (leavesAt: number, now: number, minutes: number): boolean => now + minutes * 60_000 <= leavesAt;
