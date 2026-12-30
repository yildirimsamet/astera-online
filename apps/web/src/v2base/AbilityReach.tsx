import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { abilityReach } from './battleView.js';
import { ABILITY_ACCENT } from './commanderRunway.js';
import type { LiveRaid } from './liveRaid.js';
import { FIELD } from './terrain.js';

/*
  VFX brief (the shut ability key is pressed, design audit A7, 2026-12-30):
  - What happens: nothing is fired. The ship's sight lays its reach on the ground, a thin dashed line at the edge itself, and
    takes it away two seconds later. It does not grow, pulse or shine.
  - From the library: none; the dashes of the field's own border line (`FieldFrames`), bent round the ship.
  - Why it tells this event: the foes stand beyond the line, so the player sees both why the key is shut and how far to go.
*/
const DASHES = 60;
const WIDE = 0.17;
const FADE_S = 0.14;

function dashed(radius: number): THREE.BufferGeometry {
  const step = (Math.PI * 2) / DASHES;
  const parts = Array.from({ length: DASHES }, (_, i) => new THREE.RingGeometry(radius - WIDE, radius, 4, 1, i * step, step * 0.62));
  const line = mergeGeometries(parts).rotateX(-Math.PI / 2);
  for (const p of parts) p.dispose();
  return line;
}

export function AbilityReach({ live }: { live: LiveRaid }) {
  const mesh = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(null);
  const drawn = useRef(0);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), []);
  useLayoutEffect(() => {
    const own = mesh.current;
    return () => { material.dispose(); own?.geometry.dispose(); };
  }, [material]);
  useFrame((_, dt) => {
    const line = mesh.current;
    if (!line) return;
    const reach = abilityReach(live);
    material.opacity = Math.min(0.95, Math.max(0, material.opacity + (reach ? dt : -dt) / FADE_S));
    line.visible = material.opacity > 0;
    if (!reach) return;
    if (drawn.current !== reach.radius) { line.geometry.dispose(); line.geometry = dashed(reach.radius); drawn.current = reach.radius; }
    material.color.set(ABILITY_ACCENT[reach.hull]);
    line.position.set(reach.x - FIELD, 0.12, reach.y - FIELD);
  });
  return <mesh ref={mesh} material={material} visible={false} frustumCulled={false} renderOrder={3} raycast={() => undefined}><bufferGeometry /></mesh>;
}
