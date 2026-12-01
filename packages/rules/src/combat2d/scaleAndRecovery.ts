import { DEFAULT_SHIP_BLUEPRINTS, SHIP_TYPE_ORDER } from './constants.js';
import type { FleetCounts, ShipTypeId } from './types.js';

/**
 * How many ships a world holds is the live Hangar's rule alone (owner, 2026-11-27). ESCAPE is
 * Sürüm 2 (owner, 2026-11-28); ruleset 22 has none. `fleetEntityCount` stays for the CPU cap.
 */
export const RETREAT_RECOVERY_MINUTES = 60;
export const RETREAT_RECOVERY_MS = RETREAT_RECOVERY_MINUTES * 60 * 1000;

export function unitEntityWeight(type: ShipTypeId): number {
  return DEFAULT_SHIP_BLUEPRINTS[type].isGround ? 0 : 1;
}

export function fleetEntityCount(counts: FleetCounts): number {
  let total = 0;
  for (const type of SHIP_TYPE_ORDER) {
    const n = Math.max(0, Math.floor(counts[type]));
    if (n <= 0) continue;
    total += n * unitEntityWeight(type);
  }
  return total;
}

/**
 * 60-minute Retreat Recovery Window (V5 §4.7 / C5): pure clock-free checks.
 */
export function isFleetRecovering(recoveryUntilMs: number | null | undefined, nowMs: number): boolean {
  return typeof recoveryUntilMs === 'number' && Number.isFinite(recoveryUntilMs) && nowMs < recoveryUntilMs;
}

export function nextRecoveryUntilMs(nowMs: number, triggeredRetreat: boolean): number | null {
  return triggeredRetreat ? nowMs + RETREAT_RECOVERY_MS : null;
}
