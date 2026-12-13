import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OUTLINE_VERTEX } from '../src/v2base/Hulls.js';
import { TAUNT_VERTEX } from '../src/v2base/TauntRings.js';

/**
 * Owner 2026-12-09 (M11): "gemilerin outline'ları kayıyor. Bakış açımıza göre dış çevresinde outline olmalı, kayıp bir
 * yere toplanmamalı." The border sits behind its hull so the hull covers it inside the silhouette. Pushed back along
 * the view's depth axis, a ship off the middle of the screen sees its border slide towards the middle (nearer the
 * vanishing point the farther back); pushed back along its own line of sight it stays exactly round the hull.
 */
describe('a ship\'s border round its hull', () => {
  const camera = new THREE.PerspectiveCamera(40, 350 / 740, 0.5, 5000);
  camera.updateProjectionMatrix();
  const screen = (view: THREE.Vector3) => view.clone().applyMatrix4(camera.projectionMatrix);

  it('pushed back along the line of sight, a point off the middle stays where the hull has it on screen', () => {
    const seen = new THREE.Vector3(9, -6, -40);
    const back = seen.clone().add(seen.clone().normalize().multiplyScalar(0.7 * 1.2));
    expect(screen(back).x).toBeCloseTo(screen(seen).x, 9);
    expect(screen(back).y).toBeCloseTo(screen(seen).y, 9);
    // Pushed straight back instead, it slides towards the middle: the border gathered on one side.
    const straight = seen.clone().setZ(seen.z - 0.7 * 1.2);
    expect(Math.abs(screen(straight).x)).toBeLessThan(Math.abs(screen(seen).x) - 1e-3);
  });

  it('the battle\'s border is pushed back along the line of sight, as the galaxy\'s is', () => {
    expect(OUTLINE_VERTEX).toMatch(/seen\.xyz \+= normalize\(seen\.xyz\) \* [\d.]+ \* size;/);
    expect(OUTLINE_VERTEX).not.toMatch(/seen\.z \+= uNearer - /);
  });

  // T-16 (review 2026-12-11, GF-15): InstancedMesh has no instanceColor before setColorAt; unguarded use breaks shader compile.
  it('guards instanceColor in the shield lure and barrier vertex shader', () => {
    expect(TAUNT_VERTEX).toMatch(/#ifdef\s+USE_INSTANCING_COLOR[\s\S]*instanceColor[\s\S]*#else[\s\S]*#endif/);
    expect(TAUNT_VERTEX).toMatch(/#ifdef\s+USE_INSTANCING[\s\S]*instanceMatrix[\s\S]*#endif/);
  });
});
