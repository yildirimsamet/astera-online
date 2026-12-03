import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { farGalaxies, spiralStars } from './spiral.js';
import type { UniverseBall } from './universe.js';

/**
 * THE GALAXIES, SEEN FROM OUTSIDE (owner 2026-12-03, 5). VFX brief:
 * - In the world: each galaxy is a disc of stars turning about its core; the more commanders live there, the wider.
 * - Library: none (`find.py` galaxy / nebula / spiral: no match), so they are star points, as the game's own sky is.
 * - Why: past the galaxy's edge the player sees that their planets were one disc among others.
 * Points only: no halo is drawn round any of them.
 */
const STARS = 9000;
const FAR_STARS = 900;
/** The disc the planets stand on, in world units, with the thin rim past the last of them. */
const MAIN_RADIUS = 104;
const FADE_S = 1.2;

const VERTEX = /* glsl */`
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uPixels;
  varying vec3 vColor;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uPixels / -mv.z, 1.2, 34.0);
    vColor = aColor;
    gl_Position = projectionMatrix * mv;
  }`;
const FRAGMENT = /* glsl */`
  uniform float uFade;
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = 1.0 - smoothstep(0.25, 1.0, d);
    gl_FragColor = vec4(vColor * a * uFade, 1.0);
    #include <colorspace_fragment>
  }`;

function useStars(count: number, seed: number): THREE.BufferGeometry {
  const geometry = useMemo(() => {
    const s = spiralStars(count, seed);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(s.position, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(s.color, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(s.size, 1));
    g.computeBoundingSphere();
    return g;
  }, [count, seed]);
  useLayoutEffect(() => () => { geometry.dispose(); }, [geometry]);
  return geometry;
}

export function Spirals({ balls, main }: { balls: readonly UniverseBall[]; main: readonly [number, number, number] }) {
  const near = useStars(STARS, 1);
  const other = useStars(STARS, 2);
  const far = useStars(FAR_STARS, 3);
  const shown = useRef(0);
  const group = useRef<THREE.Group>(null);
  const material = useMemo(() => [1, 0.6].map((strength) => new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { uFade: { value: 0 }, uPixels: { value: 900 }, uStrength: { value: strength } },
  })), []);
  useLayoutEffect(() => () => { for (const m of material) m.dispose(); }, [material]);
  const sky = useMemo(farGalaxies, []);
  useFrame(({ invalidate, gl, size }, dt) => {
    if (shown.current < 1) { shown.current = Math.min(1, shown.current + dt / FADE_S); invalidate(); }
    for (const m of material) {
      m.uniforms.uFade!.value = shown.current * Number(m.uniforms.uStrength!.value);
      m.uniforms.uPixels!.value = size.height * gl.getPixelRatio() * 0.95;
    }
    for (const disc of group.current?.children ?? []) disc.rotateY(-dt * 0.02);
  });
  return (
    <group ref={group} name="spirals">
      <points geometry={near} material={material[0]} position={[main[0], main[1], main[2]]} scale={MAIN_RADIUS} frustumCulled={false} renderOrder={-70} raycast={() => null} />
      {balls.map((b) => (
        <points key={b.ordinal} geometry={other} material={material[0]} position={[b.position[0], b.position[1], b.position[2]]}
          rotation={[0.5, b.ordinal * 1.7, 0.35]} scale={b.size * 1.5} frustumCulled={false} renderOrder={-69} raycast={() => null} />
      ))}
      {sky.map((g, i) => (
        <points key={`far${String(i)}`} geometry={far} material={material[1]} position={[main[0] + g.position[0], main[1] + g.position[1], main[2] + g.position[2]]}
          rotation={[g.tilt, g.turn, 0]} scale={g.radius} frustumCulled={false} renderOrder={-72} raycast={() => null} />
      ))}
    </group>
  );
}
