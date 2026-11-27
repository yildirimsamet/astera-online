import type { TeamTickData } from './targeting.js';
import type { ShipBlueprint, SimShip, StackRuntime } from './types.js';

/** One alive ship's Phase-1 decision context (B2: read from the frozen tick snapshot). */
export interface ShipTurn {
  i: number;
  s: SimShip;
  bp: ShipBlueprint;
  st: StackRuntime;
  td: TeamTickData;
  /** +1 for team A (advances to +x), -1 for team B. */
  dir: 1 | -1;
  /** Mobility speed after the strongest gravity-well slow on the ship. */
  effectiveSpeed: number;
}

export function canonicalAngleDiff(targetAngle: number, currentAngle: number): number {
  let diff = targetAngle - currentAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}
