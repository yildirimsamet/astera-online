import { MEYDAN, formationPlaces, type FieldPlace, type FleetShip, type Formation } from '../src/siege2d/index.js';

/**
 * The attacker standing exactly as the home fleet would, seen from the other end. The attacker's own ready line-up differs
 * (its front stands by hp, owner 2026-12-26), so a test that measures the ENGINE takes this one: a mirror needs two equal
 * sides, and a ship's numbers are not to move with the ready line-up.
 */
export const homeLine = (fleet: readonly FleetShip[], formation: Formation = 'STANDARD'): FieldPlace[] =>
  formationPlaces(fleet, formation, 'DEFENSE').map((p) => ({ x: p.x, y: MEYDAN.depth - p.y }));
