import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID, type ShipType } from '@astera/rules/base2d';
import { SHADOW_DISC } from './rocketLook.js';
import { groundShadow } from './shipLook.js';
import { MOST } from './Fleet.js';
import { uploadFirst } from './instanceUpload.js';

/**
 * THE SHADOWS UNDER SHIPS (owner 2026-12-06; the numbers are `groundShadow`). VFX brief:
 * - What happens: the ship blocks the light, so a hard dark ellipse lies on the deck right under its engine point.
 * - Library: none; the rocket's contact-shadow shader (`SHADOW_DISC`), one instanced draw for every ship.
 * - Why: on an isometric view a flying ship's true spot is its shadow (CoC does the same).
 */
const HALF = GRID.size / 2;
/** Just above the ground, under every hull. */
const ON_GROUND = 0.06;

export interface ShadowItem { ship: ShipType; x: number; y: number; h: number; yaw: number; /** Instead of the height's own. */ alpha?: number }
export interface ShadowHandle { draw: (items: readonly ShadowItem[]) => void }

export function GroundShadows({ ref }: { ref: Ref<ShadowHandle> }) {
  const built = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const alpha = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1);
    alpha.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aAlpha', alpha);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */`
        attribute float aAlpha;
        varying vec2 vUv;
        varying float vAlpha;
        void main() { vUv = uv; vAlpha = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlpha;
        void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, vAlpha * ${SHADOW_DISC}); }`,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, MOST);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.count = 0;
    mesh.raycast = () => undefined;
    return { mesh, geometry, material, alpha, matrix: new THREE.Matrix4(), at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  }, []);
  useLayoutEffect(() => () => { built.geometry.dispose(); built.material.dispose(); built.mesh.dispose(); }, [built]);
  useImperativeHandle(ref, () => ({
    draw: (items) => {
      const n = Math.min(items.length, MOST);
      for (let i = 0; i < n; i++) {
        const it = items[i]!;
        const shadow = groundShadow(it.ship, it.h);
        // Its long side lies along the nose: yaw runs from +z towards +x.
        built.turn.setFromAxisAngle(built.up, it.yaw);
        built.matrix.compose(built.at.set(it.x - HALF, ON_GROUND, it.y - HALF), built.turn, built.size.set(shadow.width, 1, shadow.length));
        built.mesh.setMatrixAt(i, built.matrix);
        built.alpha.setX(i, it.alpha ?? shadow.alpha);
      }
      built.mesh.count = n;
      uploadFirst(built.mesh.instanceMatrix, n);
      uploadFirst(built.alpha, n);
    },
  }), [built]);
  return <primitive object={built.mesh} />;
}
