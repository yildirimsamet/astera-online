import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { StoredResource } from '@astera/rules/base2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { ORDER } from './Hulls.js';
import { CHUNK_LOOK, CHUNK_POOL, CHUNK_TILES, Cargo, VEIN_GLOW, GHOSTS, chunkAt, chunkGeometry, ringFlash } from './lootCargo.js';
import { NEON, type RocketLook } from './rocketLook.js';

const KINDS: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

/** A number in [0, 1) from a chunk's seed: the same for the same chunk, so a ghost leans as its chunk does. */
const lean = (seed: number, k: number): number => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

interface Drawn { mesh: THREE.InstancedMesh; ghosts: THREE.InstancedMesh; geometry: THREE.BufferGeometry }

/**
 * THE LOOT CHUNKS, DRAWN (`lootCargo.ts` is the motion and the brief): per ore one instanced mesh of rock-and-vein, lit by the
 * rocket's sky, and one for the two fainter ghosts that trail each chunk. They live in the rocket's group, so they hide with it.
 * `update` moves them to `now` and hands back what has landed so the caller can sound it; the hatch ring flashes the ore's colour.
 */
export function useLootChunks(look: RocketLook): { cargo: Cargo; update: (now: number, landed: (kind: StoredResource) => void) => void } {
  const built = useMemo(() => {
    const owned: { dispose: () => void }[] = [];
    const drawn = new Map<StoredResource, Drawn>();
    for (const kind of KINDS) {
      const geometry = chunkGeometry(kind);
      const rock = new THREE.MeshStandardMaterial({ color: CHUNK_LOOK.rock, flatShading: true, metalness: 0.35, roughness: 0.6, envMap: look.sky, envMapIntensity: 1.4 });
      const vein = new THREE.MeshStandardMaterial({
        color: CHUNK_LOOK.vein[kind], emissive: CHUNK_LOOK.vein[kind], emissiveIntensity: VEIN_GLOW[kind], flatShading: true, metalness: kind === 'CRYSTAL' ? 0.35 : 0.1, roughness: kind === 'CRYSTAL' ? 0.3 : 0.25, envMap: look.sky, envMapIntensity: kind === 'CRYSTAL' ? 0.8 : 1.2,
      });
      const faint = [rock.clone(), vein.clone()];
      for (const m of [rock, vein]) configureOpaqueTransparentBody(m);
      for (const m of faint) { m.transparent = true; m.opacity = GHOSTS[0].opacity; m.depthWrite = false; m.forceSinglePass = true; }
      const mesh = new THREE.InstancedMesh(geometry, [rock, vein], CHUNK_POOL);
      const ghosts = new THREE.InstancedMesh(geometry, faint, CHUNK_POOL * GHOSTS.length);
      for (const m of [mesh, ghosts]) { m.count = 0; m.frustumCulled = false; m.raycast = () => undefined; m.renderOrder = ORDER + 0.2; look.group.add(m); }
      owned.push(geometry, rock, vein, ...faint, mesh, ghosts);
      drawn.set(kind, { mesh, ghosts, geometry });
    }
    const flash: { at: number; kind: StoredResource } = { at: -10, kind: 'ALLOY' };
    return { drawn, owned, cargo: new Cargo(), flash };
  }, [look]);
  // Disposing only frees the GPU copies (they upload again on the next draw), so a development double-mount is harmless; the meshes stay in the rocket's group, which goes with the rocket.
  useLayoutEffect(() => () => {
    for (const o of built.owned) o.dispose();
  }, [built]);

  const place = (target: THREE.InstancedMesh, at: number, x: number, h: number, z: number, scale: number, spin: number, seed: number) => {
    const axis = new THREE.Vector3(lean(seed, 1) - 0.5, lean(seed, 2) + 0.4, lean(seed, 3) - 0.5).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(axis, spin);
    target.setMatrixAt(at, new THREE.Matrix4().compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3().setScalar(CHUNK_TILES * scale)));
  };

  const update = (now: number, landed: (kind: StoredResource) => void): void => {
    const { cargo, drawn, flash } = built;
    const step = cargo.step(now);
    for (const kind of step.landed) { flash.at = now; flash.kind = kind; landed(kind); }
    for (const kind of KINDS) {
      const d = drawn.get(kind)!;
      let n = 0, g = 0;
      for (const p of step.posed) {
        if (p.kind !== kind) continue;
        place(d.mesh, n++, p.pose.x, p.pose.h, p.pose.z, p.pose.scale, p.pose.spin, p.seed);
        for (const ghost of GHOSTS) {
          if (p.t - ghost.lag < 0) continue;
          const back = chunkAt(p.t - ghost.lag, p.from, p.hatch, p.seed);
          place(d.ghosts, g++, back.x, back.h, back.z, back.scale * ghost.scale, back.spin, p.seed);
        }
      }
      d.mesh.count = n;
      d.ghosts.count = g;
      d.mesh.instanceMatrix.needsUpdate = true;
      d.ghosts.instanceMatrix.needsUpdate = true;
    }
    look.neon.color.set(NEON).lerp(new THREE.Color(CHUNK_LOOK.vein[flash.kind]), ringFlash(now - flash.at));
  };

  return { cargo: built.cargo, update };
}
