import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { SHADE_CELL, ShadeSheet, shapeOf, silhouette } from '../src/v2base/shipShade.js';
import { SHADE_ROOM, castShade, groundShadow, shipLook } from '../src/v2base/shipLook.js';

/**
 * Owner 2026-12-31: a flying ship's shadow in a battle is its own shape, a little to the side, not an ellipse. The shapes
 * are cut once from the hulls and all lie in one picture, so every shadow stays one draw of two triangles.
 */
/** A dart: its nose at +z, its wings at the back (-z), inside the unit circle a baked hull fills. */
const dart = (): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.48, 0.3, 0.1, -0.3, -0.3, -0.1, -0.3]), 3));
  return g;
};
const at = (cell: Uint8Array, x: number, z: number): number =>
  cell[Math.floor((0.5 - z * SHADE_ROOM) * SHADE_CELL) * SHADE_CELL + Math.floor((0.5 + x * SHADE_ROOM) * SHADE_CELL)]!;

describe('a hull\'s shape from above', () => {
  it('is solid under the hull and empty round it, the nose up the picture', () => {
    const cell = silhouette(dart());
    expect(cell).toHaveLength(SHADE_CELL * SHADE_CELL);
    expect(at(cell, 0, 0)).toBe(255);
    expect(at(cell, 0.2, -0.25)).toBe(255);
    // Beside the thin nose there is nothing, and nothing past the tail.
    expect(at(cell, 0.2, 0.35)).toBe(0);
    expect(at(cell, 0, -0.42)).toBe(0);
  });

  it('never reaches its cell\'s edge, so neighbours in the picture do not bleed in', () => {
    const round = new THREE.CylinderGeometry(0.5, 0.5, 0.1, 32);
    const cell = silhouette(round);
    for (let k = 0; k < SHADE_CELL; k++) for (const i of [k, k * SHADE_CELL, k * SHADE_CELL + SHADE_CELL - 1, (SHADE_CELL - 1) * SHADE_CELL + k]) expect(cell[i]).toBe(0);
  });

  it('reads an indexed hull as well as a plain one', () => {
    expect(at(silhouette(new THREE.BoxGeometry(0.4, 0.2, 0.6)), 0.15, 0.25)).toBe(255);
  });
});

describe('the shape of a ship made of many parts (the pirates\' mother ship)', () => {
  it('is all its solid parts where they stand on it, whatever place and size it is drawn at; flames and borders cast none', () => {
    const ship = new THREE.Group(), solid = new THREE.MeshStandardMaterial();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 8), solid), wing = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 1), solid);
    wing.position.z = -3;
    const flame = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 20), new THREE.ShaderMaterial());
    flame.position.z = -10;
    ship.add(hull, wing, flame);
    ship.position.set(40, 3, 9);
    ship.scale.setScalar(2);
    const { cell, across } = shapeOf(ship);
    // The circle round its solid parts, in its own units.
    expect(across / 2).toBeCloseTo(Math.hypot(3, 3.5), 1);
    expect(at(cell, 0, 3.8 / across)).toBe(255);
    expect(at(cell, 2.8 / across, -3 / across)).toBe(255);
    expect(at(cell, 2.8 / across, 2 / across)).toBe(0);
  });
});

describe('the sheet of shapes', () => {
  it('cuts each model once, however many ships wear it, and knows a ship by its name', () => {
    const sheet = new ShadeSheet();
    const hull = dart();
    sheet.add('a.glb', hull, ['ATTACK|SWARM', 'DEFENSE|SWARM']);
    sheet.add('b.glb', dart(), ['ATTACK|SNIPER']);
    sheet.add('a.glb', hull, ['ATTACK|SWARM']);
    expect(sheet.cellOf('ATTACK|SWARM')).toBe(0);
    expect(sheet.cellOf('DEFENSE|SWARM')).toBe(0);
    expect(sheet.cellOf('ATTACK|SNIPER')).toBe(1);
    // Not loaded yet: the plain ellipse stands in.
    expect(sheet.cellOf('ATTACK|HOOK')).toBe(-1);
  });

  it('keeps a model\'s shape for the next sheet: a battle\'s opening makes several while its files load', () => {
    const first = new ShadeSheet(), next = new ShadeSheet();
    first.add('kept.glb', dart(), ['ATTACK|SWARM']);
    // Nothing left to cut from: the shape is the kept one.
    next.add('kept.glb', new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3)), ['ATTACK|SWARM']);
    expect(first.texture.image.data).toContain(255);
    expect(next.texture.image.data).toEqual(first.texture.image.data);
  });

  it('has room for both sides in a different skin for every type, and their Commander Ships', () => {
    const sheet = new ShadeSheet();
    const names = Array.from({ length: SHIP_TYPES.length * 2 + 3 }, (_, i) => `m${String(i)}`);
    for (const name of names) sheet.add(name, dart(), [name]);
    expect(new Set(names.map((n) => sheet.cellOf(n))).size).toBe(names.length);
    expect(names.every((n) => sheet.cellOf(n) >= 0)).toBe(true);
  });
});

describe('where the shadow falls', () => {
  it('as wide as the hull, away from the sun, farther the higher it flies, and still under the ship', () => {
    for (const ship of SHIP_TYPES) {
      const low = castShade(ship, 1), high = castShade(ship, 4);
      expect(low.size * SHADE_ROOM).toBeCloseTo(shipLook(ship), 9);
      // The sun stands at (-16, 34, 24): shadows fall to +x and -z.
      expect(low.dx).toBeGreaterThan(0);
      expect(low.dz).toBeLessThan(0);
      expect(Math.hypot(high.dx, high.dz)).toBeGreaterThan(Math.hypot(low.dx, low.dz));
      expect(Math.hypot(high.dx, high.dz), 'the true spot still reads').toBeLessThan(shipLook(ship));
      // A shape with thin wings needs more ink than the solid ellipse to be seen, and is lighter the higher the ship.
      expect(high.alpha).toBeGreaterThan(groundShadow(ship, 4).alpha);
      expect(low.alpha).toBeGreaterThan(high.alpha);
      expect(low.alpha).toBeLessThan(0.7);
    }
    expect(castShade('SWARM', 0)).toMatchObject({ dx: 0, dz: 0 });
  });
});
