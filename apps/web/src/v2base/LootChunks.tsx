import { useLoader } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { StoredResource } from '@astera/rules/base2d';
import { configureOpaqueTransparentBody } from '../galaxy/model.js';
import { ORDER } from './Hulls.js';
import { SIEGE_FX_SHEET } from './siegeFx.js';
import { FX_ART, FX_SIZE } from './siegeFxArt.generated.js';
import { CHUNK_LOOK, CHUNK_POOL, CHUNK_TILES, Cargo, VEIN_GLOW, GHOSTS, chunkAt, chunkGeometry, ringFlash, type Landing } from './lootCargo.js';
import { NEON, type RocketLook } from './rocketLook.js';

const KINDS: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

/** A number in [0, 1) from a chunk's seed: the same for the same chunk, so a ghost leans as its chunk does. */
const lean = (seed: number, k: number): number => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

/** The streak behind a chunk (`trailOf`): one instanced quad per chunk in the lob, tail to head, the `COMET` frame of the effects sheet in the ore's colour. Never longer than 1.4 tiles. */
const [LX, LY, LW, LH] = FX_ART.COMET[0];
const TRAIL_WIDTH = 0.34;
const TRAIL_VERTEX = /* glsl */`
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec4 aLook; // colour, strength
  varying vec2 vUv;
  varying vec4 vLook;
  void main() {
    vec4 a = viewMatrix * vec4(aFrom, 1.0);
    vec4 b = viewMatrix * vec4(aTo, 1.0);
    vec2 d = b.xy - a.xy;
    vec2 dir = length(d) > 1e-4 ? normalize(d) : vec2(1.0, 0.0);
    vec4 p = mix(a, b, position.x + 0.5);
    p.xy += vec2(-dir.y, dir.x) * position.y * ${TRAIL_WIDTH.toFixed(3)};
    vUv = vec2(${(LX / FX_SIZE[0]).toFixed(6)}, ${(1 - (LY + LH) / FX_SIZE[1]).toFixed(6)}) + (position.xy + 0.5) * vec2(${(LW / FX_SIZE[0]).toFixed(6)}, ${(LH / FX_SIZE[1]).toFixed(6)});
    vLook = aLook;
    gl_Position = projectionMatrix * p;
  }`;
const TRAIL_FRAGMENT = /* glsl */`
  uniform sampler2D uSheet;
  varying vec2 vUv;
  varying vec4 vLook;
  void main() {
    float a = texture2D(uSheet, vUv).a * vLook.a;
    if (a < 0.01) discard;
    gl_FragColor = vec4(mix(vLook.rgb, vec3(1.0), smoothstep(0.6, 1.0, a) * 0.5) * a, 0.0);
    #include <colorspace_fragment>
  }`;

function makeTrails(sheet: THREE.Texture) {
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.setIndex(quad.getIndex());
  g.setAttribute('position', quad.getAttribute('position'));
  const of = (name: string, size: number): THREE.InstancedBufferAttribute => {
    const attribute = new THREE.InstancedBufferAttribute(new Float32Array(CHUNK_POOL * KINDS.length * size), size);
    attribute.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, attribute);
    return attribute;
  };
  const from = of('aFrom', 3), to = of('aTo', 3), look = of('aLook', 4);
  g.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    vertexShader: TRAIL_VERTEX, fragmentShader: TRAIL_FRAGMENT, uniforms: { uSheet: { value: sheet } }, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  mesh.renderOrder = ORDER + 0.3;
  return { g, material, mesh, from, to, look };
}

const TRAIL_TONE = new THREE.Color();

interface Drawn { mesh: THREE.InstancedMesh; ghosts: THREE.InstancedMesh; geometry: THREE.BufferGeometry }

/**
 * THE LOOT CHUNKS, DRAWN (`lootCargo.ts` is the motion and the brief): per ore one instanced mesh of rock-and-vein, lit by the
 * rocket's sky, and one for the two fainter ghosts that trail each chunk. They live in the rocket's group, so they hide with it.
 * `update` moves them to `now` and hands back what has landed so the caller can sound it; the hatch ring flashes the ore's colour.
 */
export function useLootChunks(look: RocketLook): { cargo: Cargo; update: (now: number, landed: (landing: Landing) => void) => void } {
  const sheet = useLoader(THREE.TextureLoader, SIEGE_FX_SHEET);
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
    const trails = makeTrails(sheet);
    look.group.add(trails.mesh);
    owned.push(trails.g, trails.material);
    const flash: { at: number; kind: StoredResource } = { at: -10, kind: 'ALLOY' };
    return { drawn, owned, cargo: new Cargo(), flash, trails };
  }, [look, sheet]);
  // Disposing only frees the GPU copies (they upload again on the next draw), so a development double-mount is harmless; the meshes stay in the rocket's group, which goes with the rocket.
  useLayoutEffect(() => () => {
    for (const o of built.owned) o.dispose();
  }, [built]);

  const place = (target: THREE.InstancedMesh, at: number, x: number, h: number, z: number, scale: number, spin: number, seed: number) => {
    const axis = new THREE.Vector3(lean(seed, 1) - 0.5, lean(seed, 2) + 0.4, lean(seed, 3) - 0.5).normalize();
    const q = new THREE.Quaternion().setFromAxisAngle(axis, spin);
    target.setMatrixAt(at, new THREE.Matrix4().compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3().setScalar(CHUNK_TILES * scale)));
  };

  const update = (now: number, landed: (landing: Landing) => void): void => {
    const { cargo, drawn, flash, trails } = built;
    const step = cargo.step(now);
    for (const l of step.landed) { flash.at = now; flash.kind = l.kind; landed(l); }
    let b = 0;
    for (const kind of KINDS) {
      const d = drawn.get(kind)!;
      let n = 0, g = 0;
      for (const p of step.posed) {
        if (p.kind !== kind) continue;
        place(d.mesh, n++, p.pose.x, p.pose.h, p.pose.z, p.pose.scale, p.pose.spin, p.seed);
        if (p.trail.alpha > 0) {
          trails.from.setXYZ(b, p.trail.tail.x, p.trail.tail.h, p.trail.tail.z);
          trails.to.setXYZ(b, p.trail.head.x, p.trail.head.h, p.trail.head.z);
          TRAIL_TONE.set(CHUNK_LOOK.vein[kind]);
          trails.look.setXYZW(b, TRAIL_TONE.r, TRAIL_TONE.g, TRAIL_TONE.b, p.trail.alpha);
          b++;
        }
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
    trails.g.instanceCount = b;
    trails.mesh.visible = b > 0;
    for (const a of [trails.from, trails.to, trails.look]) a.needsUpdate = true;
    look.neon.color.set(NEON).lerp(new THREE.Color(CHUNK_LOOK.vein[flash.kind]), ringFlash(now - flash.at));
  };

  return { cargo: built.cargo, update };
}
