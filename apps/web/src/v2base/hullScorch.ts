import type * as THREE from 'three';

/**
 * BURNT PLATES (owner 2026-12-29): soot in patches over a hull that fell in its battle, some with an ember at the rim.
 * Drawn from the hull's own place, so the patches stay on their plates as it turns; `amount` 0 leaves the hull as it was.
 */
export function scorchable(skin: THREE.MeshStandardMaterial, amount: { value: number }): void {
  skin.onBeforeCompile = (shader) => {
    shader.uniforms.uScorch = amount;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vScorchAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScorchAt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uScorch;
        varying vec3 vScorchAt;
        float scorchHash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
        float scorchNoise(vec3 p) {
          vec3 i = floor(p), f = smoothstep(0.0, 1.0, fract(p));
          vec4 a = vec4(scorchHash(i), scorchHash(i + vec3(1, 0, 0)), scorchHash(i + vec3(0, 1, 0)), scorchHash(i + vec3(1, 1, 0)));
          vec4 b = vec4(scorchHash(i + vec3(0, 0, 1)), scorchHash(i + vec3(1, 0, 1)), scorchHash(i + vec3(0, 1, 1)), scorchHash(i + vec3(1, 1, 1)));
          vec4 c = mix(a, b, f.z);
          vec2 d = mix(c.xz, c.yw, f.x);
          return mix(d.x, d.y, f.y);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float soot = scorchNoise(vScorchAt * 3.2) * 0.65 + scorchNoise(vScorchAt * 9.0) * 0.35;
        float burnt = smoothstep(0.42, 0.56, soot) * uScorch;
        diffuseColor.rgb *= 1.0 - 0.86 * burnt;
        totalEmissiveRadiance *= 1.0 - burnt;
        totalEmissiveRadiance += vec3(1.0, 0.24, 0.04) * smoothstep(0.74, 0.79, soot) * uScorch * 0.3;`);
  };
  skin.customProgramCacheKey = () => 'scorch';
}
