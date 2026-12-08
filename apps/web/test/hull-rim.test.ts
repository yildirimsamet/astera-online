import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HULL_LIGHT } from '../src/galaxy/flightVisual.js';
import { hullBorderColour, hullRimMaterial, rimDepth, rimScreen, withSmoothNormals } from '../src/galaxy/hullRim.js';
import { OUTLINE_PX, outlineOf } from '../src/v2base/shipLook.js';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';

/**
 * THE HULL'S BORDER IN THE GALAXY. Depth is written (owner 2026-12-06, 72.png): only the nearest back face is drawn, one
 * layer for every hull whatever its mesh.
 */
describe('the hull rim', () => {
  it('gives every hull in the manifest a glow colour and a flame colour', () => {
    for (const hull of Object.keys(FLEET_V2_ASSET_MANIFEST)) {
      const light = (HULL_LIGHT as Record<string, { glow: string; flame: string } | undefined>)[hull];
      expect(light?.glow, hull).toMatch(/^#[0-9a-f]{6}$/i);
      expect(light?.flame, hull).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  /**
   * Owner 2026-12-08: "Galaksi ekranındaki modellerin de outline'ı savaş ekranındaki gibi, üsteki gibi olmalı. Aynı
   * yöntemle". The rim is now the battle's border: back faces pushed out across the screen the same few pixels at every
   * zoom, solid, in the hull's own colour a tone lighter.
   */
  it('draws the battle\'s border: back faces, solid, depth written, pushed out across the screen', () => {
    const rim = hullRimMaterial('#35d9e5', false);
    expect(rim.side).toBe(THREE.BackSide);
    expect(rim.blending).toBe(THREE.NormalBlending);
    expect(rim.depthWrite).toBe(true);
    expect(rim.depthTest).toBe(true);
    expect(rim.vertexShader).toContain('aSmooth');
    expect(rim.vertexShader).toContain('uScreen');
    expect(rim.vertexShader).toContain('instanceMatrix');
  });

  it('sits behind its own hull by most of the hull\'s size, so only the outer edge shows, never a crease inside', () => {
    const rim = hullRimMaterial('#35d9e5', false);
    expect(rim.vertexShader).toContain('uBack');
    const geometry = new THREE.SphereGeometry(2);
    rimDepth(rim, geometry);
    expect(rim.uniforms.uBack!.value).toBeCloseTo(2 * 0.7, 5);
  });

  it('is the battle border\'s width in device pixels, whatever the screen', () => {
    const rim = hullRimMaterial('#35d9e5', false);
    const renderer = { getDrawingBufferSize: (v: THREE.Vector2) => v.set(700, 1500), getPixelRatio: () => 2 };
    rimScreen(rim, renderer);
    expect((rim.uniforms.uScreen!.value as THREE.Vector2).toArray()).toEqual([700, 1500]);
    expect(rim.uniforms.uPx!.value).toBeCloseTo(OUTLINE_PX * 2, 6);
  });

  it('a v2 ship\'s border is its own colour a tone lighter, the same as in a battle; any other hull its glow a tone lighter', () => {
    expect(hullBorderColour('CITADEL')).toBe(`#${outlineOf('SHIELD', 'ATTACK', false, 0).getHexString()}`);
    expect(hullBorderColour('DART')).toBe(`#${outlineOf('SWARM', 'ATTACK', false, 0).getHexString()}`);
    const glow = new THREE.Color(HULL_LIGHT.TEMPEST.glow).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    const border = new THREE.Color(hullBorderColour('TEMPEST')).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    expect(border.l).toBeGreaterThan(glow.l);
  });

  it('a focused hull\'s border is lighter still', () => {
    const rest = (hullRimMaterial('#3366aa', false).uniforms.uColour!.value as THREE.Color).getHSL({ h: 0, s: 0, l: 0 });
    const focused = (hullRimMaterial('#3366aa', true).uniforms.uColour!.value as THREE.Color).getHSL({ h: 0, s: 0, l: 0 });
    expect(focused.l).toBeGreaterThan(rest.l);
  });

  it('gives a hull its corner normals once, so the border stays closed', () => {
    const box = new THREE.BoxGeometry(1, 1, 1);
    withSmoothNormals(box);
    const first = box.getAttribute('aSmooth');
    withSmoothNormals(box);
    expect(box.getAttribute('aSmooth')).toBe(first);
    expect(first.count).toBe(box.getAttribute('position').count);
  });
});
