import { useFrame } from '@react-three/fiber';
import { useImperativeHandle, useLayoutEffect, useMemo, type Ref } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRID } from '@astera/rules/base2d';
import { FOE_RIM } from './kitModels.js';
import type { TauntRing } from './battleView.js';

/**
 * A SHIELD'S LURE ON THE GROUND (meydan plan 2026-12-06; owner: "taktiğim işe yarıyor mu" must read by eye). VFX brief:
 * - What happens: each Kalkan throws a lure round itself; enemy fire aimed at a ship inside it bends onto the Kalkan.
 * - Library: none on purpose: a hard, thin dashed line on the ground, the lab's taunt ring; nothing glows or grows.
 * - Why: the player sees which of his ships a Kalkan covers, and the enemy's, before and while the fleets fight.
 */
const HALF = GRID.size / 2;
const MOST = 48;
const DASHES = 22;
const OURS = new THREE.Color('#5fd0ff');
const THEIRS = new THREE.Color(FOE_RIM);
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const M = new THREE.Matrix4();
const AT = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const SIZE = new THREE.Vector3();
const TINT = new THREE.Color();

export interface TauntRingsHandle { draw: (rings: readonly TauntRing[], at: (idx: number) => { x: number; y: number } | undefined) => void }

/**
 * A SHIELD'S BARRIER FRONT (K1b / X4, owner 2026-12-07; VFX brief). What happens: the Kalkan's energy barrier stands on its
 * 200° front, a hard rim on the ground just past its hull, turned to its mark; worn, it thins; broken, it is gone. Asset:
 * none (a flat hard-edged band; the hex cells light only when struck, `BARRIER` in siege-fx). Why: a player sees which way
 * the wall faces and how much it has left — where to send the flankers, when to focus it.
 */
const FRONT = (200 / 180) * Math.PI;

export function TauntRings({ ref }: { ref: Ref<TauntRingsHandle> }) {
  const fronts = useMemo(() => {
    const geometry = new THREE.RingGeometry(0.9, 1, 40, 1, -FRONT / 2, FRONT);
    const material = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const m = new THREE.InstancedMesh(geometry, material, MOST);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 1;
    return { mesh: m, geometry, material };
  }, []);
  useLayoutEffect(() => () => { fronts.geometry.dispose(); fronts.material.dispose(); }, [fronts]);
  const { mesh, geometry, material } = useMemo(() => {
    // A unit ring of dashes, a hair thick, lying flat.
    const step = (Math.PI * 2) / DASHES;
    const dashes = Array.from({ length: DASHES }, (_, i) => new THREE.RingGeometry(0.965, 1, 6, 1, i * step, step * 0.6));
    const geometry = mergeGeometries(dashes);
    for (const d of dashes) d.dispose();
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
    const m = new THREE.InstancedMesh(geometry, material, MOST);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 1;
    return { mesh: m, geometry, material };
  }, []);
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const clock = useMemo(() => ({ t: 0 }), []);
  useFrame((_, delta) => { clock.t += delta; });
  useImperativeHandle(ref, () => ({
    draw: (rings, at) => {
      let n = 0, f = 0;
      for (const r of rings.slice(0, MOST)) {
        const p = at(r.idx) ?? r;
        if (r.lure) {
          // The dashes creep round, slowly: it is working.
          TURN.setFromAxisAngle(UP, clock.t * (r.team === 'ATTACK' ? 0.35 : -0.35)).multiply(FLAT);
          M.compose(AT.set(p.x - HALF, 0.07, p.y - HALF), TURN, SIZE.set(r.radius, r.radius, r.radius));
          mesh.setMatrixAt(n, M);
          mesh.setColorAt(n, r.team === 'ATTACK' ? OURS : THEIRS);
          n++;
        }
        if (r.guard > 0) {
          // The barrier: its width is what is left of it; it does not creep, it faces.
          TURN.setFromAxisAngle(UP, r.face).multiply(FLAT);
          const reach = 1.45, thick = 0.35 + 0.65 * r.guard;
          M.compose(AT.set(p.x - HALF, 0.09, p.y - HALF), TURN, SIZE.set(reach, reach, reach));
          fronts.mesh.setMatrixAt(f, M);
          fronts.mesh.setColorAt(f, TINT.copy(r.team === 'ATTACK' ? OURS : THEIRS).multiplyScalar(thick));
          f++;
        }
      }
      fronts.mesh.count = f;
      fronts.mesh.instanceMatrix.needsUpdate = true;
      if (fronts.mesh.instanceColor) fronts.mesh.instanceColor.needsUpdate = true;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  }), [mesh, clock, fronts]);
  return <><primitive object={mesh} /><primitive object={fronts.mesh} /></>;
}
