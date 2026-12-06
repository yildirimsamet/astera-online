import * as THREE from 'three';

/**
 * THE RIM ROUND A FLYING HULL: a copy of the hull swelled by 0.004 along its normals, back faces only, in the hull's neon
 * colour, drawn behind the hull itself (owner 2026-10-12: half the old width, a quarter less clear).
 *
 * It writes depth (owner 2026-12-06, 72.png). Added without depth, every back face along the view added its colour: a hull
 * with stacked pods and wings glowed two or three times as bright as a flat single-layer one, and the Dart looked unlit.
 * With depth written only the nearest back face is drawn, one layer for every hull whatever its mesh.
 */
export const RIM_OPACITY = { rest: 0.5, focused: 0.78 } as const;

export function hullRimMaterial(glow: string, focused: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColour: { value: new THREE.Color(glow) },
      uOpacity: { value: focused ? RIM_OPACITY.focused : RIM_OPACITY.rest },
    },
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      void main() {
        vec4 expanded = vec4(position + normal * 0.004, 1.0);
        #ifdef USE_INSTANCING
          expanded = instanceMatrix * expanded;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * expanded;
      }
    `,
    fragmentShader: `
      uniform vec3 uColour;
      uniform float uOpacity;
      void main() { gl_FragColor = vec4(uColour, uOpacity); }
    `,
    toneMapped: false,
  });
}
