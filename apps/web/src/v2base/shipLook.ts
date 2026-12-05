import type { ShipType } from '@astera/rules/base2d';
import { SHIP_BODY } from './crowd.js';

/**
 * HOW A SHIP LOOKS AND FLIES (owner 2026-12-05: "bir savaşı okuyabilmeliyim"). One place for how wide a hull is drawn,
 * the room it keeps, how high it cruises, where its nose and tail are, and when it flashes or shows its health.
 * Nothing here is read by the battle.
 */
/** How wide a ship's hull is drawn, in tiles (owner 2026-12-05: twice, then a quarter more). */
export const LOOK_SCALE = 1.25;
export const shipLook = (ship: ShipType): number => SHIP_BODY[ship] * 2 * LOOK_SCALE;
/** The room a drawn ship keeps from another: a bit over half its width, so flying hulls overlap and stack in height. */
export const crowdRoom = (ship: ShipType): number => shipLook(ship) * 0.5 * 0.6;
/** Farthest a drawn ship may stand from where the battle has it, in tiles. */
export const MOST_OFF = 1.6;
/** Cruise heights (tiles): ships that fly over walls (`jumper`) high, wall-bound ships low, a wall-breaker at work lower still. */
export const HIGH = 3.4, LOW = 2.0, AT_WALL = 1.4;
/** Each ship's own layer, ±0.45, from its number: the same ship always flies at the same layer. */
export const layerOf = (idx: number): number => (((idx * 0.6180339887) % 1) - 0.5) * 0.9;
export const cruiseHeight = (u: { idx: number; jumper: boolean; atWall: boolean }): number =>
  (u.atWall ? AT_WALL : u.jumper ? HIGH : LOW) + layerOf(u.idx);
/** A small bob, as the hulls always had. */
export const bobOf = (idx: number, seconds: number): number => Math.sin(seconds * 1.9 + idx * 1.7) * 0.1 + Math.sin(seconds * 3.1 + idx * 4.3) * 0.04;
/** Where a hull's nose and tail are: `along` = +0.42 nose, −0.45 tail, of its drawn width, along its yaw (0 points +y, π/2 points +x). */
export const alongHull = (x: number, y: number, yaw: number, width: number, along: number): { x: number; y: number } =>
  ({ x: x + Math.sin(yaw) * width * along, y: y + Math.cos(yaw) * width * along });
/** 1 at the moment of a hit, 0 a sixth of a second later. */
export const flashOf = (sinceHit: number): number => Math.max(0, 1 - sinceHit / 0.15);
/** Only a hurt ship carries a bar. */
export const barShown = (health: number): boolean => health < 0.999;
