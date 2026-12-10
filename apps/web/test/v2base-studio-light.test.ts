import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { STUDIO, studioScene } from '../src/v2base/studioLight.js';

/**
 * Owner 2026-12-10 "parlak titanyum": metal shows what it mirrors, so the studio the pipeline buildings mirror is a dark
 * room with a few hard bright strips (bright streaks, dark sides), the ground lighter than the sky (the 55° game camera
 * sees walls mirror the ground).
 */
describe('the studio the buildings mirror', () => {
  it('is a dark room with a few hard bright strips', () => {
    const scene = studioScene();
    const shades = scene.children.flatMap((o) => (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial ? [o.material.color.r] : []));
    expect(Math.min(...shades)).toBeLessThan(0.1);
    // The strips stand far above the room: what gives the metal its streaks and its dark sides.
    for (const strip of STUDIO.strips) expect(strip.light).toBeGreaterThan(10 * STUDIO.surround);
    expect(Math.max(...STUDIO.strips.map((s) => s.light))).toBeGreaterThan(2.5);
    // The key (upper left, toward the sun) outshines the rest: faces turned to it bright, the others darker.
    const [key, ...rest] = STUDIO.strips;
    for (const strip of rest) expect(strip.light).toBeLessThan(key?.light ?? 0);
    expect(STUDIO.ground).toBeGreaterThan(STUDIO.surround);
    expect(STUDIO.horizon).toBeGreaterThan(STUDIO.ground);
  });
});
