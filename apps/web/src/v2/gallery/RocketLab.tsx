import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useRef, type ReactNode } from 'react';
import type * as THREE from 'three';
import CargoRocket from '../../galaxy/CargoRocket.js';
import { LAB } from '../../v2base/labLook.js';
import { ROCKET_FLAME } from '../../v2base/rocket.js';
import { ENGINE_FLAME_VARIANTS, type EngineFlameVariant } from '../../vfx/engineFlames.js';

/**
 * THE CARGO ROCKET UP CLOSE (`v2-gallery.html?view=rocket-lab`; owner 2026-12-16: titanium skin, premium exhaust): the
 * galaxy's own `CargoRocket` (skin, rim, flame) alone in black space, flying along +Z and turning slowly so its skin and
 * flame are seen from every side. `spin=0` holds it side-on; `flame=solar|cryo|…` tries another recipe, `r=0.2` another
 * width. Development only; nothing here is imported by the game.
 */
export function RocketLab() {
  const params = new URLSearchParams(window.location.search);
  const spin = params.get('spin') !== '0';
  const variant = ENGINE_FLAME_VARIANTS.find((v): v is EngineFlameVariant => v === params.get('flame'));
  if (variant) ROCKET_FLAME.variant = variant;
  const r = Number(params.get('r'));
  if (r > 0) ROCKET_FLAME.radius = r;
  return (
    <div style={{ position: 'fixed', inset: 0, background: LAB.space }}>
      <Canvas dpr={[1, 2]} gl={{ antialias: true }} camera={{ position: [7.5, 2.2, -1.2], fov: 35, near: 0.05, far: 100 }}
        onCreated={({ camera }) => { camera.lookAt(0, 0, -1.2); }}>
        <color attach="background" args={[LAB.space]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[3, 6, 2]} intensity={2.4} />
        <directionalLight position={[-4, 1, -3]} intensity={0.8} color={LAB.rim} />
        <Turn spin={spin}><Suspense fallback={null}><CargoRocket at={[0, 0, 0]} base={1.6} /></Suspense></Turn>
      </Canvas>
    </div>
  );
}

function Turn({ spin, children }: { spin: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => { if (spin && ref.current) ref.current.rotation.y += dt * 0.35; });
  return <group ref={ref}>{children}</group>;
}
