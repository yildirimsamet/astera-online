import { useFrame } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import type * as THREE from 'three';
import { FLAME_TOP, ROCKET_H, setLegs } from '../v2base/rocket.js';
import { useRocketLook } from '../v2base/rocketLook.js';
import { CARGO_ROCKET_LENGTH } from './cargoRocket.js';

/** The hulls of a flight draw at this render order; the rocket's own order (5) is moved up to stand among them. */
const SHIP_ORDER = 999;
const BATTLE_ORDER = 5;

/**
 * THE CARGO ROCKET, AS A CRAFT OF THE FLIGHT (`cargoRocket.ts` decides who carries one). Drawn inside the flight's own group,
 * whose +Z is the way it flies: the raid's own model (`useRocketLook`: gunmetal skin, cyan rings, the sky's light and the rim)
 * turned to lie nose-forward, its flame lit at the tail. Tapping it picks nothing: the hulls own the taps.
 */
export default function CargoRocket({ at, base }: { at: [number, number, number]; base: number }) {
  const look = useRocketLook(1);
  const length = CARGO_ROCKET_LENGTH * base;
  useLayoutEffect(() => {
    look.group.traverse((o: THREE.Object3D) => {
      if ('renderOrder' in o) o.renderOrder += SHIP_ORDER - BATTLE_ORDER;
    });
    setLegs(look.rocket, 0);
    look.rocket.root.visible = true;
    look.rocket.root.position.set(0, -ROCKET_H / 2, 0);
    look.rocket.flame.visible = true;
    look.rocket.flame.position.set(0, FLAME_TOP - ROCKET_H / 2, 0);
    look.shadow.visible = false;
  }, [look]);
  useFrame(({ clock }) => {
    look.flameMaterial.uniforms.uTime!.value = clock.elapsedTime;
    look.rocket.flame.scale.set(1, 3.2 * (0.88 + 0.12 * Math.sin(clock.elapsedTime * 47)), 1);
  });
  // Built nose up (+Y, flame down); turned a quarter turn so the nose leads along +Z.
  return <group name="flight-cargo-rocket" position={at} scale={length / ROCKET_H} rotation={[Math.PI / 2, 0, 0]}>
    <primitive object={look.group} />
  </group>;
}
