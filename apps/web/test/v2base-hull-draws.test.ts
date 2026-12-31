import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { BATTLE_LIGHT } from '../src/v2base/battleLight.js';
import { coverInstances } from '../src/v2base/buildingModels.js';
import { battlePaint } from '../src/v2base/battlePaint.js';
import { HullSlots } from '../src/v2base/hullModel.js';
import { battleOutline, outlineOf } from '../src/v2base/shipLook.js';

/** Owner 2026-12-31: the battle's look, paid for by what was drawn and never seen. */
describe('a ship takes a place only in the draws that show it', () => {
  it('a plain ship in its hull and border, one in stealth in the cloak alone', () => {
    const slots = new HullSlots();
    expect(slots.take('a', false, 10)).toBe(0);
    expect(slots.take('a', true, 10)).toBe(0);
    expect(slots.take('a', false, 10)).toBe(1);
    expect(slots.take('b', true, 10)).toBe(0);
    expect(slots.taken('a', false)).toBe(2);
    expect(slots.taken('a', true)).toBe(1);
    expect(slots.taken('b', false)).toBe(0);
    slots.clear();
    expect(slots.taken('a', false)).toBe(0);
    expect(slots.taken('a', true)).toBe(0);
  });
  it('a full draw takes no more', () => {
    const slots = new HullSlots();
    slots.take('a', false, 2);
    slots.take('a', false, 2);
    expect(slots.take('a', false, 2)).toBeNull();
    expect(slots.taken('a', false)).toBe(2);
    expect(slots.take('a', true, 2)).toBe(0);
  });
});

describe('a building kind out of the picture is not drawn', () => {
  it('its bounds hold every copy that stands now, with room for a turning gun, and no farther', () => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial(), 8);
    mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-10, 0, 0));
    mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(10, 0, 0));
    // A slot not in use, far away: it must not count.
    mesh.setMatrixAt(2, new THREE.Matrix4().makeTranslation(500, 0, 0));
    mesh.count = 2;
    coverInstances(mesh);
    const ball = mesh.boundingSphere!;
    for (const x of [-11, 11]) expect(ball.containsPoint(new THREE.Vector3(x, 1, 1))).toBe(true);
    expect(ball.radius).toBeLessThan(16);
    expect(mesh.frustumCulled).toBe(true);
    // Moved: the bounds follow.
    mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(30, 0, 0));
    coverInstances(mesh);
    expect(mesh.boundingSphere!.containsPoint(new THREE.Vector3(31, 0, 0))).toBe(true);
  });
});

describe('the hulls\' paint in a battle (owner 2026-12-31: "karttaki gibi")', () => {
  it('shows the hull\'s own picture where the model lays it, and is lit by the battle\'s bursts', () => {
    const map = new THREE.Texture();
    map.repeat.set(0.5, 0.5);
    const paint = battlePaint(new THREE.MeshStandardMaterial({ map }));
    expect(paint.uniforms.uPaint!.value).toBe(map);
    const laid = new THREE.Vector3(1, 1, 1).applyMatrix3(paint.uniforms.uLay!.value as THREE.Matrix3);
    expect([laid.x, laid.y]).toEqual([0.5, 0.5]);
    expect(paint.uniforms.uLightAt).toBe(BATTLE_LIGHT.at);
    expect(paint.uniforms.uLights).toBe(BATTLE_LIGHT.count);
    // Solid, drawn in order, over its own depth: as the hulls were.
    expect([paint.transparent, paint.depthWrite, paint.toneMapped]).toEqual([true, true, true]);
  });

  it('its border keeps the hull\'s hue, darker than at the base; a white hull keeps its black one', () => {
    const hsl = (c: THREE.Color) => c.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    for (const ship of SHIP_TYPES) {
      const base = hsl(outlineOf(ship)), war = hsl(battleOutline(ship));
      if (ship === 'SWARM' || ship === 'GUARDIAN') { expect(war).toEqual(base); continue; }
      expect(war.l, ship).toBeLessThan(base.l * 0.7);
      expect(Math.abs(war.h - base.h), ship).toBeLessThan(0.02);
    }
  });
});

describe('a skin whose model has no shade picture (three of the shop\'s)', () => {
  it('is not taken for one deep in its own shade', () => {
    const rough = new THREE.Texture();
    const bare = battlePaint(new THREE.MeshStandardMaterial({ map: new THREE.Texture(), roughnessMap: rough }));
    expect(bare.uniforms.uWear!.value).toBe(rough);
    expect(bare.uniforms.uShaded!.value).toBe(0);
    expect(battlePaint(new THREE.MeshStandardMaterial({ map: new THREE.Texture(), aoMap: rough })).uniforms.uShaded!.value).toBe(1);
  });
});
