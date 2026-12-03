import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SceneItem } from './baseView.js';
import { wallLinks, type WallLink } from './wallModel.js';

/**
 * THE ENERGY WALL'S FIELD (owner 2026-12-03: "elektromanyetik neonlu duvar"). VFX brief:
 * - In the world: two posts hold a magnetic field between them; current runs along its beams from post to post.
 * - Library: the post is Sci-Fi Worlds `sm-bld-platform-barrier-pillar-01` (base kit); the beams follow
 *   Cyber City `sm-bld-wall-laser-01` / `sm-prop-laser-beam-01`: thin, hard-edged neon bars, no halo.
 * - Why: a line of walls reads as one live fence, and a fallen post leaves a dark gap the eye finds at once.
 * A low steel kerb gives the line its weight; one short bright stretch runs along each beam now and then.
 */
const KERB = { height: 0.18, width: 0.26, color: '#3a3f49' };
const BEAM_HEIGHTS = [0.32, 0.5, 0.68] as const;
const BEAM_THICK = 0.045;
const NEON = '#1bb8f0';

const VERTEX = /* glsl */`
  varying float vU;
  varying float vPhase;
  void main() {
    vU = position.x + 0.5;
    vec2 at = instanceMatrix[3].xz;
    vPhase = fract(sin(dot(at, vec2(12.9898, 78.233))) * 43758.5453);
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const FRAGMENT = /* glsl */`
  uniform vec3 uColor;
  uniform float uTime;
  varying float vU;
  varying float vPhase;
  void main() {
    // Every few seconds a short, hard-edged run of current crosses the beam (no fade, no halo).
    float head = fract(uTime * 0.3 + vPhase) * 1.6 - 0.3;
    float run = step(head, vU) * step(vU, head + 0.12);
    gl_FragColor = vec4(uColor * (0.8 + 0.55 * run), 1.0);
    #include <colorspace_fragment>
  }
`;

/** One link's three beams, one unit long along x, centred on the link. */
function beamGeometry(): THREE.BufferGeometry {
  const bars = BEAM_HEIGHTS.map((y) => new THREE.BoxGeometry(1, BEAM_THICK, BEAM_THICK).translate(0, y, 0));
  const merged = mergeGeometries(bars);
  for (const b of bars) b.dispose();
  return merged;
}

function place(mesh: THREE.InstancedMesh, links: readonly WallLink[], y: number) {
  const m = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  links.forEach((l, i) => { mesh.setMatrixAt(i, m.makeTranslation(l.wx, y, l.wz).multiply(turn.makeRotationY(l.along === 'x' ? 0 : Math.PI / 2))); });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

export function WallField({ items }: { items: readonly SceneItem[] }) {
  const links = useMemo(() => wallLinks(items), [items]);
  const kerbs = useRef<THREE.InstancedMesh>(null);
  const beams = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => ({ kerb: new THREE.BoxGeometry(1, KERB.height, KERB.width), beam: beamGeometry() }), []);
  const neon = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, toneMapped: false,
    uniforms: { uColor: { value: new THREE.Color(NEON) }, uTime: { value: 0 } },
  }), []);
  useLayoutEffect(() => () => { geometry.kerb.dispose(); geometry.beam.dispose(); neon.dispose(); }, [geometry, neon]);
  useLayoutEffect(() => {
    if (kerbs.current) place(kerbs.current, links, KERB.height / 2);
    if (beams.current) place(beams.current, links, 0);
  }, [links]);
  useFrame(({ clock }) => { neon.uniforms.uTime!.value = clock.elapsedTime; });
  if (links.length === 0) return null;
  return (
    <>
      <instancedMesh key={`k${String(links.length)}`} ref={kerbs} args={[geometry.kerb, undefined, links.length]} castShadow receiveShadow raycast={() => undefined}>
        <meshStandardMaterial color={KERB.color} roughness={0.7} metalness={0.3} />
      </instancedMesh>
      <instancedMesh key={`b${String(links.length)}`} ref={beams} args={[geometry.beam, neon, links.length]} raycast={() => undefined} />
    </>
  );
}
