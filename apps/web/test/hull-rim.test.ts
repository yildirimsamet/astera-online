import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { HULL_LIGHT } from '../src/galaxy/flightVisual.js';
import { RIM_OPACITY, hullRimMaterial } from '../src/galaxy/hullRim.js';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';

/**
 * EVERY HULL GLOWS THE SAME (owner 2026-12-06, 72.png: the Dart had no neon rim). The rim is a shell of back faces; drawn
 * additively it added up once for every back face along the view, so a flat one-layer hull (the Dart) came out half as
 * bright as a hull with stacked pods and wings. It now writes depth, so only the nearest back face is drawn: one layer
 * everywhere, whatever the mesh.
 */
describe('the hull rim', () => {
  it('gives every hull in the manifest a glow colour and a flame colour', () => {
    for (const hull of Object.keys(FLEET_V2_ASSET_MANIFEST)) {
      const light = (HULL_LIGHT as Record<string, { glow: string; flame: string } | undefined>)[hull];
      expect(light?.glow, hull).toMatch(/^#[0-9a-f]{6}$/i);
      expect(light?.flame, hull).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('draws one layer: back faces only, depth written so stacked faces do not add up', () => {
    const rim = hullRimMaterial('#35d9e5', false);
    expect(rim.side).toBe(THREE.BackSide);
    expect(rim.blending).toBe(THREE.AdditiveBlending);
    expect(rim.depthWrite).toBe(true);
    expect(rim.depthTest).toBe(true);
    expect(rim.transparent).toBe(true);
  });

  it('is as bright for every colour at rest, and brighter when focused', () => {
    expect(RIM_OPACITY.focused).toBeGreaterThan(RIM_OPACITY.rest);
    expect(hullRimMaterial('#35d9e5', false).uniforms.uOpacity!.value).toBe(RIM_OPACITY.rest);
    expect(hullRimMaterial('#ff3f52', true).uniforms.uOpacity!.value).toBe(RIM_OPACITY.focused);
    expect((hullRimMaterial('#ff3f52', false).uniforms.uColour!.value as THREE.Color).getHexString()).toBe(new THREE.Color('#ff3f52').getHexString());
  });

  it('swells every vertex by 0.004 along its normal, through the instance matrix when there is one', () => {
    const rim = hullRimMaterial('#35d9e5', false);
    expect(rim.vertexShader).toContain('position + normal * 0.004');
    expect(rim.vertexShader).toContain('instanceMatrix');
  });
});
