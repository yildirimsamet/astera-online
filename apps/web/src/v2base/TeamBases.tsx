import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { MOST } from './Fleet.js';
import { uploadFirst } from './instanceUpload.js';
import { TEAM_MARK, TEAM_TINT, shipLook } from './shipLook.js';
import { SHIP_H } from './siegeFx.js';
import type { UnitSprite } from './siegeView.js';

/**
 * WHOSE SHIP IT IS, ON THE GROUND UNDER IT (visual audit G-02; owner 2026-12-22: "keskin olmayan, hafif smooth ve oldukça
 * şeffaf... gözü yormayacak, ilgi çekmeyecek"). The hull's paint says the type; this says the side. VFX brief:
 * - What happens: each ship's landing lights wash the deck right under it in its side's colour, and the wash fades out
 *   just past the hull.
 * - Library: none; one soft patch drawn by the shader in one instanced draw (`GroundShadows`' way). The pack's hex and
 *   target rings all read as "chosen" or "locked", which `BattleMarks` already says.
 * - Why: in a melee the eye reads the largest colour first, and a red hull of mine read as theirs. It is paint on the
 *   ground, not light: it adds nothing to the picture's brightness, so the shots stay the brightest thing. The side's
 *   shape (dot, diamond) stays with the mark over the ship.
 */
const HALF = GRID.size / 2;
const SIDE = { ATTACK: new THREE.Color(TEAM_MARK.ATTACK), DEFENSE: new THREE.Color(TEAM_MARK.DEFENSE) } as const;

export interface TeamBasesHandle { draw: (units: readonly UnitSprite[]) => void }

export function TeamBases({ ref }: { ref: Ref<TeamBasesHandle> }) {
  const built = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      vertexShader: /* glsl */`
        varying vec2 vAt;
        varying vec3 vSide;
        void main() {
          vAt = position.xz;
          vSide = instanceColor;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 vAt;
        varying vec3 vSide;
        void main() {
          float alpha = ${TEAM_TINT.strength.toFixed(2)} * (1.0 - smoothstep(0.35, 1.0, length(vAt)));
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(vSide, alpha);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, MOST);
    mesh.setColorAt(0, SIDE.ATTACK);
    mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.count = 0;
    mesh.raycast = () => undefined;
    return { mesh, geometry, material, matrix: new THREE.Matrix4() };
  }, []);
  useLayoutEffect(() => () => { built.geometry.dispose(); built.material.dispose(); built.mesh.dispose(); }, [built]);
  useImperativeHandle(ref, () => ({
    draw: (units) => {
      const n = Math.min(units.length, MOST);
      for (let i = 0; i < n; i++) {
        const u = units[i]!;
        const radius = shipLook(u.ship) * TEAM_TINT.reach;
        built.mesh.setMatrixAt(i, built.matrix.makeScale(radius, 1, radius).setPosition(u.x - HALF, (u.h ?? SHIP_H) - TEAM_TINT.under, u.y - HALF));
        built.mesh.setColorAt(i, SIDE[u.team]);
      }
      built.mesh.count = n;
      uploadFirst(built.mesh.instanceMatrix, n);
      if (built.mesh.instanceColor) uploadFirst(built.mesh.instanceColor, n);
    },
  }), [built]);
  return <primitive object={built.mesh} />;
}
