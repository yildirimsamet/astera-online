import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GALAXY_HULL_TONE, finishGalaxyHull } from '../src/galaxy/hullFinish.js';

/** Owner 2026-12-08 (chat, C8): "Galaksi ekranında ilerleyen gemi modelleri çok parlak. Galaksi daha karanlık bir ortam." */
describe('a hull\'s finish in the galaxy', () => {
  it('is toned down, by about a quarter: dimmer than the model as it comes, still well lit', () => {
    expect(GALAXY_HULL_TONE).toBeGreaterThanOrEqual(0.65);
    expect(GALAXY_HULL_TONE).toBeLessThanOrEqual(0.8);
  });

  it('scales the model\'s own colour by the tone and keeps its roughness in 0.38…0.86', () => {
    const shiny = new THREE.MeshStandardMaterial({ color: new THREE.Color(1, 0.5, 0.25), roughness: 0.1 });
    finishGalaxyHull(shiny);
    expect(shiny.color.toArray()).toEqual([GALAXY_HULL_TONE, 0.5 * GALAXY_HULL_TONE, 0.25 * GALAXY_HULL_TONE]);
    expect(shiny.roughness).toBe(0.38);
    const matte = new THREE.MeshStandardMaterial({ roughness: 1 });
    finishGalaxyHull(matte);
    expect(matte.roughness).toBe(0.86);
  });

  it('leaves a material that is not a lit standard one alone', () => {
    const basic = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    finishGalaxyHull(basic);
    expect(basic.color.getHex()).toBe(0xffffff);
  });
});
