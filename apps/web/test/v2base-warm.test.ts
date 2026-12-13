import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { downgradePhysical, texturesOf } from '../src/v2base/warm.js';

/** v2 H4: the base's pictures go to the graphics chip one at a time before it is shown. */
describe('v2 base kept ready', () => {
  const picture = (image: object | null): THREE.Texture => { const t = new THREE.Texture(); t.image = image; return t; };

  it('finds each loaded picture of the scene once: maps, shader pictures, several materials', () => {
    const map = picture({ width: 4, height: 4 });
    const sheet = picture({ width: 8, height: 8 });
    const late = picture(null);
    const scene = new THREE.Scene();
    const box = new THREE.BoxGeometry();
    scene.add(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ map })));
    scene.add(new THREE.Mesh(box, [new THREE.MeshBasicMaterial({ map }), new THREE.MeshBasicMaterial({ map: late })]));
    const held = new THREE.Group();
    held.add(new THREE.Mesh(box, new THREE.ShaderMaterial({ uniforms: { uSheet: { value: sheet }, uTime: { value: 0 } } })));
    scene.add(held);
    expect(new Set(texturesOf(scene))).toEqual(new Set([map, sheet]));
    expect(texturesOf(scene)).toHaveLength(2);
  });

  // Review fix (V-07 & T-15): downgradePhysical preserves transparency/envMap/shading fields, and Warm cancels in-flight compileAsync on unmount.
  it('downgradePhysical preserves transparency, depth, envMapIntensity and flatShading flags', () => {
    const phys = new THREE.MeshPhysicalMaterial({
      transparent: true,
      opacity: 0.7,
      alphaTest: 0.25,
      depthWrite: false,
      envMapIntensity: 0.6,
      flatShading: true,
    });
    const out = downgradePhysical(phys);
    expect(out).toBeInstanceOf(THREE.MeshStandardMaterial);
    expect(out).not.toBeInstanceOf(THREE.MeshPhysicalMaterial);
    const std = out as THREE.MeshStandardMaterial;
    expect(std.transparent).toBe(true);
    expect(std.opacity).toBe(0.7);
    expect(std.alphaTest).toBe(0.25);
    expect(std.depthWrite).toBe(false);
    expect(std.envMapIntensity).toBe(0.6);
    expect(std.flatShading).toBe(true);
    phys.dispose();
    out.dispose();
  });

  it('guards Warm compileAsync completion against unmount cancellation', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/v2base/BaseScene.tsx'), 'utf8');
    expect(src).toMatch(/let cancelled = false;[\s\S]*compileAsync[\s\S]*if \(cancelled\) return;[\s\S]*cancelled = true;/);
  });
});
