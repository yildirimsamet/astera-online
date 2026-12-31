import * as THREE from 'three';
import { BATTLE_LIGHT, LIGHT_SLOTS } from './battleLight.js';
import { BATTLE_HULL } from './shipLook.js';

/**
 * A HULL'S PAINT IN A BATTLE (owner 2026-12-31: the cards' ships, not grey metal; it takes over from the bare titanium of
 * 2026-12-08 in a fight alone). A battle's ship is about 40 pixels long: a mirror of the sky turned its paint grey and
 * its panel lines to grain. So its own paint is shown, from its corners while it is small (`cornerPaint`, `painted`) and
 * from its picture as the camera comes near, lit from the scene's sun side with the far
 * side in shade, a small glint on what faces the light and a cold edge opposite; what bursts near it lights it
 * (`BATTLE_LIGHT`, the deck's own). Far cheaper than the metal it replaces: two pictures read, no sky.
 */
/** The way to the light, lower than the scene's sun (`Sun`) so a hull seen from above still has a lit and a dark side. */
const TO_LIGHT = 'normalize(vec3(-0.62, 0.55, 0.56))';
/** Between that light and the eye over the field: what faces this way glints. */
const GLINT_WAY = 'normalize(vec3(-0.42, 0.86, 0.30))';
/** Picture dots a screen pixel: under the first the ship shows its picture, over the second its corners' plain paint. */
const NEAR = 0.8, FAR = 1.7;
/** How far a small ship's faces turn to their neighbours' shared way, so its light falls in broad shapes, not specks. */
const BROAD = 0.65;

export function battlePaint(source: THREE.Material, painted = false): THREE.ShaderMaterial {
  const map = source instanceof THREE.MeshStandardMaterial ? source.map : null;
  const wear = source instanceof THREE.MeshStandardMaterial ? source.aoMap ?? source.roughnessMap : null;
  const shaded = source instanceof THREE.MeshStandardMaterial && source.aoMap !== null;
  const lay = new THREE.Matrix3();
  if (map) { map.updateMatrix(); lay.copy(map.matrix); }
  return new THREE.ShaderMaterial({
    // Transparent only so it is drawn in order, over the depth cleared for the ships; it is solid.
    transparent: true, depthWrite: true,
    defines: painted ? { PAINTED: '' } : {},
    uniforms: { uPaint: { value: map }, uWear: { value: wear }, uShaded: { value: shaded ? 1 : 0 }, uLay: { value: lay }, uLightAt: BATTLE_LIGHT.at, uLightColor: BATTLE_LIGHT.color, uLights: BATTLE_LIGHT.count },
    vertexShader: /* glsl */`
      uniform mat3 uLay;
      varying vec2 vUv;
      varying vec3 vN, vAt, vTone;
      #ifdef PAINTED
        attribute vec4 aFace;
        attribute vec3 aSmooth;
        varying vec4 vFace;
        varying vec3 vBroad;
      #endif
      void main() {
        vUv = (uLay * vec3(uv, 1.0)).xy;
        mat4 placed = modelMatrix * instanceMatrix;
        vec4 at = placed * vec4(position, 1.0);
        vAt = at.xyz;
        vN = mat3(placed) * normal;
        vTone = instanceColor;
        #ifdef PAINTED
          vFace = vec4(pow(aFace.rgb, vec3(2.2)), aFace.a);
          vBroad = mat3(placed) * aSmooth;
        #endif
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uPaint;
      uniform sampler2D uWear;
      uniform float uShaded;
      uniform vec4 uLightAt[${String(LIGHT_SLOTS)}];
      uniform vec3 uLightColor[${String(LIGHT_SLOTS)}];
      uniform int uLights;
      varying vec2 vUv;
      varying vec3 vN, vAt, vTone;
      #ifdef PAINTED
        varying vec4 vFace;
        varying vec3 vBroad;
      #endif
      void main() {
        vec3 paint = texture2D(uPaint, vUv).rgb;
        // Occlusion, roughness, metal.
        vec3 wear = texture2D(uWear, vUv).rgb;
        float open = mix(1.0, wear.r, uShaded);
        vec3 n = normalize(vN);
        #ifdef PAINTED
          float far = smoothstep(${NEAR.toFixed(1)}, ${FAR.toFixed(1)}, length(fwidth(vUv)) * float(textureSize(uPaint, 0).x));
          paint = mix(paint, vFace.rgb, far);
          open = mix(open, vFace.a, far);
          n = normalize(mix(n, normalize(vBroad), far * ${BROAD.toFixed(2)}));
        #endif
        paint = max(mix(vec3(dot(paint, vec3(0.2126, 0.7152, 0.0722))), paint, ${BATTLE_HULL.saturation.toFixed(3)}), 0.0) * vTone;
        float key = dot(n, ${TO_LIGHT});
        vec3 col = paint * mix(0.42, 1.85, smoothstep(-0.30, 0.95, key)) * mix(0.55, 1.0, open);
        col += vec3(0.85, 0.93, 1.0) * pow(max(dot(n, ${GLINT_WAY}), 0.0), 26.0) * 0.18 * (1.0 - wear.g);
        vec3 toEye = normalize(cameraPosition - vAt);
        col += vec3(0.34, 0.52, 0.80) * pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 2.6) * 0.2 * smoothstep(-0.3, 0.6, 0.35 - key);
        for (int i = 0; i < ${String(LIGHT_SLOTS)}; i++) {
          if (i >= uLights) break;
          vec3 toLight = uLightAt[i].xyz - vAt;
          float fall = 1.0 - smoothstep(0.0, uLightAt[i].w * 1.15, length(toLight));
          col += (paint * 1.6 + 0.05) * uLightColor[i] * fall * fall * (0.25 + 0.75 * max(dot(n, normalize(toLight)), 0.0));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
