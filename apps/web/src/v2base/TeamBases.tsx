import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { GRID } from '@astera/rules/base2d';
import { uploadFirst } from './instanceUpload.js';
import { TEAM_MARK, teamBase } from './shipLook.js';
import type { UnitSprite } from './siegeView.js';

/**
 * WHOSE SHIP IT IS, ON THE GROUND UNDER IT (owner 2026-12-22, visual audit G-02; UI-01 a second channel beside colour).
 * The hull's paint says the type; this says the side. VFX brief:
 * - What happens: each ship's landing lights paint its own pad on the deck right under it, round its shadow: mine an open
 *   arc behind the ship, theirs a square with its corners cut off.
 * - Library: none; two hard-edged outlines drawn by the shader over a dark rim, in one instanced draw (`GroundShadows`'
 *   way). The pack's hex and target rings all read as "chosen" or "locked", which `BattleMarks` already says.
 * - Why: in a melee the eye reads the largest colour first, and a red hull of mine read as theirs. Line, not light: no
 *   glow, so the shots stay the brightest thing.
 */
const HALF = GRID.size / 2;
const MOST = 400;
/** Between the shadow (0.06) and a chosen ship's ring (0.07). */
const ON_GROUND = 0.065;
/** The dark rim each side of the line, tiles: the line reads on a lit deck too. */
const RIM = 0.07;
const MINE = new THREE.Color(TEAM_MARK.ATTACK);
const THEIRS = new THREE.Color(TEAM_MARK.DEFENSE);

export interface TeamBasesHandle { draw: (units: readonly UnitSprite[], headings: { yaw: (idx: number) => number }) => void }

export function TeamBases({ ref }: { ref: Ref<TeamBasesHandle> }) {
  const built = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    // Theirs (1) or mine (0), the outline's reach and its line, in tiles.
    const look = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 3), 3);
    look.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aLook', look);
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, toneMapped: false,
      uniforms: { uMine: { value: MINE }, uTheirs: { value: THEIRS } },
      vertexShader: /* glsl */`
        attribute vec3 aLook;
        varying vec2 vAt;
        varying vec3 vLook;
        void main() {
          vLook = aLook;
          vAt = position.xz * (aLook.y + ${RIM.toFixed(3)});
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uMine;
        uniform vec3 uTheirs;
        varying vec2 vAt;
        varying vec3 vLook;
        void main() {
          vec2 a = abs(vAt);
          // How far out this point is, as the outline measures it: a circle, or a square with its corners cut.
          float out_ = vLook.x > 0.5 ? max(max(a.x, a.y), (a.x + a.y) * 0.74) : length(vAt);
          float off = abs(out_ - (vLook.y - vLook.z * 0.5)) - vLook.z * 0.5;
          float soft = fwidth(out_);
          // Mine is open toward the nose (+z): the arc lies behind the ship.
          float open = vLook.x > 0.5 ? 1.0 : 1.0 - smoothstep(-soft, soft, vAt.y - vLook.y * 0.35);
          float line = (1.0 - smoothstep(-soft, 0.0, off)) * open;
          float rim = (1.0 - smoothstep(${RIM.toFixed(3)} - soft, ${RIM.toFixed(3)}, off)) * open * 0.5;
          float alpha = max(line * 0.9, rim);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4((vLook.x > 0.5 ? uTheirs : uMine) * line, alpha);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.InstancedMesh(geometry, material, MOST);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.count = 0;
    mesh.raycast = () => undefined;
    return { mesh, geometry, material, look, matrix: new THREE.Matrix4(), at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  }, []);
  useLayoutEffect(() => () => { built.geometry.dispose(); built.material.dispose(); built.mesh.dispose(); }, [built]);
  useImperativeHandle(ref, () => ({
    draw: (units, headings) => {
      const n = Math.min(units.length, MOST);
      for (let i = 0; i < n; i++) {
        const u = units[i]!;
        const { radius, line } = teamBase(u.ship);
        const theirs = u.team === 'DEFENSE';
        built.turn.setFromAxisAngle(built.up, theirs ? 0 : headings.yaw(u.idx));
        built.matrix.compose(built.at.set(u.x - HALF, ON_GROUND, u.y - HALF), built.turn, built.size.set(radius + RIM, 1, radius + RIM));
        built.mesh.setMatrixAt(i, built.matrix);
        built.look.setXYZ(i, theirs ? 1 : 0, radius, line);
      }
      built.mesh.count = n;
      uploadFirst(built.mesh.instanceMatrix, n);
      uploadFirst(built.look, n);
    },
  }), [built]);
  return <primitive object={built.mesh} />;
}
