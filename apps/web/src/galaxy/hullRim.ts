import type { HullId } from '@astera/rules';
import * as THREE from 'three';
import { smoothNormals } from '../v2base/hullModel.js';
import { KIT_SHIPS } from '../v2base/kitModels.js';
import { OUTLINE_PX, outlineOf } from '../v2base/shipLook.js';
import { HULL_LIGHT } from './flightVisual.js';

/**
 * THE BORDER ROUND A FLYING HULL, the same as in a battle (owner 2026-12-08: "Galaksi ekranındaki modellerin de
 * outline'ı savaş ekranındaki gibi, üs'deki gibi olmalı. Aynı yöntemle"): the hull's back faces pushed out across the
 * screen along its corner normals by the same few pixels at every zoom, solid, in the hull's own colour a tone lighter.
 * The hull drawn over it covers everything inside its silhouette, so only the outer edge shows.
 *
 * It writes depth (owner 2026-12-06, 72.png): only the nearest back face is drawn, one layer whatever the mesh.
 */

/** A focused hull's border is this much lighter again (sRGB lightness). */
const FOCUS_LIFT = 0.12;

const BY_HULL: ReadonlyMap<HullId, string> = new Map(
  Object.entries(KIT_SHIPS).map(([ship, hull]) => [hull, `#${outlineOf(ship as keyof typeof KIT_SHIPS, 'ATTACK', false, 0).getHexString()}`]),
);

/** A v2 ship's border is its battle border; any other hull's is its glow a tone lighter. */
export function hullBorderColour(hull: HullId): string {
  const own = BY_HULL.get(hull);
  if (own) return own;
  return `#${lighter(new THREE.Color(HULL_LIGHT[hull].glow), 0.14).getHexString()}`;
}

function lighter(colour: THREE.Color, by: number): THREE.Color {
  const hsl = colour.getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
  return new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(0.88, hsl.l + by), THREE.SRGBColorSpace);
}

/** Gives a hull its corner normals once (`smoothNormals`), so the pushed-out border stays closed at hard edges. */
export function withSmoothNormals(geometry: THREE.BufferGeometry): void {
  if (geometry.getAttribute('aSmooth') as THREE.BufferAttribute | undefined) return;
  if (!(geometry.getAttribute('normal') as THREE.BufferAttribute | undefined)) geometry.computeVertexNormals();
  geometry.setAttribute('aSmooth', new THREE.BufferAttribute(smoothNormals(geometry), 3));
}

interface Screen { getDrawingBufferSize: (target: THREE.Vector2) => THREE.Vector2; getPixelRatio: () => number }
/** The screen the border is measured on: the drawing buffer, and the border's width in its pixels. */
export function rimScreen(rim: THREE.ShaderMaterial, renderer: Screen): void {
  const screen: unknown = rim.uniforms.uScreen?.value;
  if (screen instanceof THREE.Vector2) renderer.getDrawingBufferSize(screen);
  const px = rim.uniforms.uPx;
  if (px) px.value = OUTLINE_PX * renderer.getPixelRatio();
}

/** How far behind the hull its border sits, × the hull's own radius (the battle's `OUTLINE_BACK`). */
const BACK = 0.7;
/** Sets the border's push-back for the geometry about to be drawn: most of its radius, in its own units. */
export function rimDepth(rim: THREE.ShaderMaterial, geometry: THREE.BufferGeometry): void {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const back = rim.uniforms.uBack;
  if (back) back.value = BACK * (geometry.boundingSphere?.radius ?? 0);
}

export function hullRimMaterial(colour: string, focused: boolean): THREE.ShaderMaterial {
  const ink = new THREE.Color(colour);
  const rim = new THREE.ShaderMaterial({
    uniforms: {
      uColour: { value: focused ? lighter(ink, FOCUS_LIFT) : ink },
      uScreen: { value: new THREE.Vector2(1, 1) },
      uPx: { value: OUTLINE_PX },
      uBack: { value: 0 },
    },
    // Transparent only to keep its place in the drawing order (just before its hull); it is solid ink.
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.BackSide,
    blending: THREE.NormalBlending,
    vertexShader: `
      attribute vec3 aSmooth;
      uniform vec2 uScreen;
      uniform float uPx;
      uniform float uBack;
      void main() {
        vec4 local = vec4(position, 1.0);
        vec3 n = aSmooth;
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 seen = modelViewMatrix * local;
        // Behind the hull by most of its size (its radius, scaled as the hull is), so the hull covers it everywhere
        // inside the silhouette.
        #ifdef USE_INSTANCING
          float unit = length((modelViewMatrix * instanceMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        #else
          float unit = length((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        #endif
        seen.xyz += normalize(seen.xyz) * uBack * unit;
        vec4 clip = projectionMatrix * seen;
        vec2 way = (projectionMatrix * vec4(normalize(normalMatrix * n), 0.0)).xy;
        float len = length(way);
        if (len > 1e-5) clip.xy += way / len * uPx * 2.0 / uScreen * clip.w;
        gl_Position = clip;
      }
    `,
    fragmentShader: `
      uniform vec3 uColour;
      void main() { gl_FragColor = vec4(uColour, 1.0); }
    `,
    toneMapped: false,
  });
  rim.onBeforeRender = (renderer, _scene, _camera, geometry) => { rimScreen(rim, renderer); rimDepth(rim, geometry); };
  return rim;
}
