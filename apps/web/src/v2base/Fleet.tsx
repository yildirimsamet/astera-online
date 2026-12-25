import type { UnitSprite } from './siegeView.js';

/**
 * WHAT EVERY SHIP DRAW IS TOLD (`Hulls`, `Exhaust`): the ships on the field, their headings and the clock. The sprite-sheet
 * pictures and their soft lower-right shadow that lived here are gone: each ship has one shadow (`GroundShadows`).
 */
/** A dropped ship starts this high over its place. */
export const DROP_FROM = 9;
/** Every body of two full fleets at the biggest base (84 Swarms of three drones a side). */
export const MOST = 504;
/** A whole fleet of the smallest ships chosen at once. */
export const MOST_CHOSEN = 112;
/** Every Shield of two full fleets. */
export const MOST_TAUNTS = 134;

export interface FleetHandle { draw: (units: readonly UnitSprite[], headings: { yaw: (idx: number) => number }, seconds: number) => void }
