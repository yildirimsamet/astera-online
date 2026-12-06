import { SHIP_SIZE, type ShipType } from '@astera/rules/base2d';
import { placed, type SiegeUnit } from '@astera/rules/siege2d';

/**
 * HOW A SHIP LOOKS AND FLIES (owner 2026-12-05: "bir savaşı okuyabilmeliyim"). One place for how wide a hull is drawn,
 * the room it keeps, how high it cruises, where its nose and tail are, and when it flashes or shows its health.
 * Nothing here is read by the battle.
 */
/** How wide a ship's hull is drawn, in tiles: the battle engine's own size table, so what is drawn is what takes room. */
export const shipLook = (ship: ShipType): number => SHIP_SIZE[ship];
/** Cruise heights (tiles): ships that fly over walls (`jumper`) high, wall-bound ships low, a wall-breaker at work lower still. */
export const HIGH = 3.4, LOW = 2.0, AT_WALL = 1.4;
/** Each ship's own layer, ±0.45, from its number: the same ship always flies at the same layer. */
export const layerOf = (idx: number): number => (((idx * 0.6180339887) % 1) - 0.5) * 0.9;
/** A ship on its way to a place or a target flies this much higher than one standing at its place (plan §3). */
export const TRANSIT_LIFT = 1.1;
export const cruiseHeight = (u: { idx: number; jumper: boolean; atWall: boolean; moving: boolean }): number =>
  (u.atWall ? AT_WALL : u.jumper ? HIGH : LOW) + layerOf(u.idx) + (u.moving ? TRANSIT_LIFT : 0);
/** On its way: not yet in its place for the target it has, or more than 0.05 tiles from the place it claimed. */
export const inTransit = (u: SiegeUnit): boolean => !placed(u) || (Number.isFinite(u.placeX) && Math.hypot(u.x - u.placeX, u.y - u.placeY) > 0.05);
/** The height a ship has `seconds` on from `h`, reaching `want`: 95 % of the way in 0.45 s, going up or down. */
export const easeHeight = (h: number, want: number, seconds: number): number => h + (want - h) * (1 - Math.exp((-3 * seconds) / 0.45));
/** A small bob, as the hulls always had. */
export const bobOf = (idx: number, seconds: number): number => Math.sin(seconds * 1.9 + idx * 1.7) * 0.1 + Math.sin(seconds * 3.1 + idx * 4.3) * 0.04;
/** Where a hull's nose and tail are: `along` = +0.42 nose, −0.45 tail, of its drawn width, along its yaw (0 points +y, π/2 points +x). */
export const alongHull = (x: number, y: number, yaw: number, width: number, along: number): { x: number; y: number } =>
  ({ x: x + Math.sin(yaw) * width * along, y: y + Math.cos(yaw) * width * along });
/** 1 at the moment of a hit, 0 a sixth of a second later. */
export const flashOf = (sinceHit: number): number => Math.max(0, 1 - sinceHit / 0.15);
/** Only a hurt ship carries a bar. */
export const barShown = (health: number): boolean => health < 0.999;

/**
 * The shadow under a flying ship: a hard dark ellipse on the deck at the ship's engine point, 0.8 of its hull wide and
 * 0.55 long, lighter the higher it flies (never under 0.42, so it reads on the dark deck). VFX brief: the ship blocks the light, so a dark ellipse lies
 * under it (what); the shader is the rocket's contact shadow, no library asset (library); on an isometric view a flying
 * ship's true spot is its shadow, as in CoC (why).
 */
export function groundShadow(ship: ShipType, h: number): { width: number; length: number; alpha: number } {
  return { width: 0.8 * shipLook(ship), length: 0.55 * shipLook(ship), alpha: Math.max(0.42, 0.62 * (1 - h / 8)) };
}
