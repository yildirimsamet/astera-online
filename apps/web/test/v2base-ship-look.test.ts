import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHIP_SIZE, SHIP_TYPES } from '@astera/rules/base2d';
import { createSiege, deployShip, type SiegeUnit } from '@astera/rules/siege2d';
import { AT_WALL, HIGH, HULL_METAL, LOW, MARK_PX, TEAM_MARK, TRANSIT_LIFT, alongHull, barShown, bobOf, cruiseHeight, easeHeight, flashOf, groundShadow, hullTint, inTransit, layerOf, markHeight, outlineOf, shipLook } from '../src/v2base/shipLook.js';

/**
 * A BATTLE YOU CAN READ (owner 2026-12-05). One place for how big a ship looks, how high it flies, where its nose
 * and tail are, and when it flashes or shows a health bar.
 */
describe('how a ship looks and flies', () => {
  it('draws every ship as wide as the battle engine counts it (one size table)', () => {
    for (const ship of SHIP_TYPES) expect(shipLook(ship)).toBe(SHIP_SIZE[ship]);
  });

  it('flies wall-jumpers high, wall-bound ships low, a wall-breaker at work lowest', () => {
    const at = (jumper: boolean, atWall: boolean) => cruiseHeight({ idx: 0, jumper, atWall, moving: false }) - layerOf(0);
    expect(at(true, false)).toBeCloseTo(HIGH, 9);
    expect(at(false, false)).toBeCloseTo(LOW, 9);
    expect(at(false, true)).toBeCloseTo(AT_WALL, 9);
    expect(at(true, true)).toBeCloseTo(AT_WALL, 9);
    expect(HIGH).toBeGreaterThan(LOW);
    expect(LOW).toBeGreaterThan(AT_WALL);
  });

  it('gives each ship its own layer within 0.45, the same every time', () => {
    const layers = Array.from({ length: 200 }, (_, i) => layerOf(i));
    for (const l of layers) expect(Math.abs(l)).toBeLessThanOrEqual(0.45);
    expect(layerOf(7)).toBe(layerOf(7));
    expect(new Set(layers.map((l) => l.toFixed(4))).size).toBeGreaterThan(150);
    expect(cruiseHeight({ idx: 5, jumper: false, atWall: false, moving: false })).toBeCloseTo(LOW + layerOf(5), 9);
  });

  it('bobs a little, the same for the same ship and time', () => {
    expect(bobOf(3, 1.5)).toBe(bobOf(3, 1.5));
    for (let t = 0; t < 20; t += 0.37) expect(Math.abs(bobOf(4, t))).toBeLessThanOrEqual(0.14 + 1e-9);
  });

  it('finds the nose and the tail along its yaw (0 points +y, a quarter turn +x)', () => {
    const nose = alongHull(10, 10, Math.PI / 2, 4, 0.42);
    expect(nose.x).toBeCloseTo(11.68, 6);
    expect(nose.y).toBeCloseTo(10, 6);
    const tail = alongHull(10, 10, 0, 4, -0.45);
    expect(tail.x).toBeCloseTo(10, 6);
    expect(tail.y).toBeCloseTo(8.2, 6);
  });

  it('flashes white-hot for 0.15 s after a hit, then not at all', () => {
    expect(flashOf(0)).toBe(1);
    expect(flashOf(0.075)).toBeCloseTo(0.5, 9);
    expect(flashOf(0.15)).toBe(0);
    expect(flashOf(3)).toBe(0);
  });

  it('shows a health bar only on a hurt ship', () => {
    expect(barShown(1)).toBe(false);
    expect(barShown(0.9995)).toBe(false);
    expect(barShown(0.99)).toBe(true);
    expect(barShown(0.2)).toBe(true);
  });
});

describe('the shadow under a flying ship (owner 2026-12-06)', () => {
  it('is 0.8 of the hull wide and 0.55 long, whatever the height', () => {
    for (const ship of SHIP_TYPES) for (const h of [0, 2, 6]) {
      const shadow = groundShadow(ship, h);
      expect(shadow.width).toBeCloseTo(0.8 * SHIP_SIZE[ship], 9);
      expect(shadow.length).toBeCloseTo(0.55 * SHIP_SIZE[ship], 9);
    }
  });

  it('is darkest on the ground, lighter the higher the ship, never lighter than 0.42 (it must read on the dark deck)', () => {
    expect(groundShadow('SWARM', 0).alpha).toBeCloseTo(0.62, 9);
    expect(groundShadow('SWARM', 2).alpha).toBeCloseTo(0.465, 9);
    expect(groundShadow('SWARM', 3).alpha).toBe(0.42);
    expect(groundShadow('SWARM', 50).alpha).toBe(0.42);
    expect(groundShadow('SWARM', 1).alpha).toBeGreaterThan(groundShadow('SWARM', 2).alpha);
  });
});

describe('ships in transit fly on their own layer (owner 2026-12-06, plan §3)', () => {
  it('lifts a moving ship by exactly 1.1 tiles, and leaves a standing one alone', () => {
    expect(TRANSIT_LIFT).toBe(1.1);
    for (const [jumper, atWall] of [[false, false], [true, false], [false, true]] as const) {
      const standing = cruiseHeight({ idx: 3, jumper, atWall, moving: false });
      expect(cruiseHeight({ idx: 3, jumper, atWall, moving: true })).toBeCloseTo(standing + 1.1, 9);
    }
  });

  const unit = (over: Partial<SiegeUnit>): SiegeUnit => {
    const s = createSiege({ layout: [], seed: 1 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 10.5, y: 10.5 });
    return Object.assign(s.units[0]!, over);
  };

  it('is in transit until it stands at its place for its target, and again when it leaves it', () => {
    expect(inTransit(unit({}))).toBe(true);
    const there = unit({ target: { kind: 'BUILDING', idx: 4 }, placedFor: 4, placeX: 10.5, placeY: 10.5 });
    expect(inTransit(there)).toBe(false);
    expect(inTransit(Object.assign(there, { x: 10.54 }))).toBe(false);
    expect(inTransit(Object.assign(there, { x: 10.6 }))).toBe(true);
    // Placed for another target than it has now: moving to the new one.
    expect(inTransit(Object.assign(there, { x: 10.5, target: { kind: 'BUILDING', idx: 5 } }))).toBe(true);
    // No place claimed: it stands where it got within reach, which counts as standing.
    expect(inTransit(unit({ target: { kind: 'BUILDING', idx: 4 }, placedFor: 4 }))).toBe(false);
  });

  it('eases to its height over 0.45 s, both ways', () => {
    let up = 2;
    for (let i = 0; i < 27; i++) up = easeHeight(up, 3.1, 1 / 60);
    expect(up).toBeGreaterThan(2 + 1.1 * 0.94);
    expect(up).toBeLessThan(3.1);
    let down = 3.1;
    for (let i = 0; i < 27; i++) down = easeHeight(down, 2, 1 / 60);
    expect(down).toBeLessThan(2 + 1.1 * 0.06);
    expect(easeHeight(2, 2, 0.1)).toBe(2);
    expect(easeHeight(2, 5, 0)).toBe(2);
  });
});

/**
 * Owner 2026-12-08 (night): "every ship blue in battle makes them hard to tell apart"; "the outline goes round every part,
 * I want the outer border, a silhouette, black"; "a small blue / red mark on top says whose"; "not white: shiny
 * titanium metal". The team moves from the paint to a small mark; the type keeps its own paint.
 */
describe('v2 ships: type by paint, team by a mark, a black border', () => {
  it('a hull keeps its own paint on either side; a hit flashes it brighter', () => {
    expect(hullTint('ATTACK', 0).getHex()).toBe(hullTint('DEFENSE', 0).getHex());
    expect(hullTint('ATTACK', 0).getHex()).toBe(0xffffff);
    expect(hullTint('DEFENSE', 1).r).toBeGreaterThan(1.5);
  });

  it('the border is black; a ship in stealth is only a beating border in its side\'s colour', () => {
    expect(outlineOf('ATTACK', false, 3).getHex()).toBe(0x000000);
    expect(outlineOf('DEFENSE', false, 3).getHex()).toBe(0x000000);
    const own = outlineOf('ATTACK', true, 0.1), foe = outlineOf('DEFENSE', true, 0.1);
    expect(own.b).toBeGreaterThan(own.r);
    expect(foe.r).toBeGreaterThan(foe.b);
    expect(outlineOf('ATTACK', true, 0.1).getHex()).not.toBe(outlineOf('ATTACK', true, 0.4).getHex());
  });

  it('each side has a mark of its own colour, small, just over the hull', () => {
    expect(TEAM_MARK.ATTACK).not.toBe(TEAM_MARK.DEFENSE);
    expect(new THREE.Color(TEAM_MARK.ATTACK).b).toBeGreaterThan(new THREE.Color(TEAM_MARK.ATTACK).r);
    expect(new THREE.Color(TEAM_MARK.DEFENSE).r).toBeGreaterThan(new THREE.Color(TEAM_MARK.DEFENSE).b);
    for (const ship of ['SWARM', 'SHIELD'] as const) {
      const over = markHeight(2, ship);
      expect(over).toBeGreaterThan(2);
      expect(over).toBeLessThan(2 + shipLook(ship));
    }
    expect(MARK_PX).toBeLessThanOrEqual(12);
  });

  it('the hulls are bare titanium: metal that catches the sky, not paint lit white', () => {
    expect(HULL_METAL.metalness).toBeGreaterThanOrEqual(0.7);
    expect(HULL_METAL.roughness).toBeLessThanOrEqual(0.45);
    expect(HULL_METAL.selfLit).toBeLessThanOrEqual(0.08);
  });
});
