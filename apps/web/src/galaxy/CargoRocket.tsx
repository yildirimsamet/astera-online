import { useFrame } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import type * as THREE from 'three';
import { FLAME_TOP, ROCKET_H, setLegs } from '../v2base/rocket.js';
import { burnFlame, useRocketLook } from '../v2base/rocketLook.js';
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
    // Never a group's own order: three sorts a group's children by it first, over everything else in the galaxy.
    const order = (by: number) => { look.group.traverse((o: THREE.Object3D) => { if (o.type !== 'Group') o.renderOrder += by; }); };
    order(SHIP_ORDER - BATTLE_ORDER);
    setLegs(look.rocket, 0);
    look.rocket.root.visible = true;
    look.rocket.root.position.set(0, -ROCKET_H / 2, 0);
    look.rocket.flame.visible = true;
    look.rocket.flame.position.set(0, FLAME_TOP - ROCKET_H / 2, 0);
    look.shadow.visible = false;
    // Put back, so a second run does not lift it over the signs above the fleets.
    return () => { order(BATTLE_ORDER - SHIP_ORDER); };
  }, [look]);
  useFrame(({ clock }) => {
    burnFlame(look, 3.2, clock.elapsedTime);
  });
  // Built nose up (+Y, flame down); turned a quarter turn so the nose leads along +Z.
  return <group name="flight-cargo-rocket" position={at} scale={length / ROCKET_H} rotation={[Math.PI / 2, 0, 0]}>
    <primitive object={look.group} />
  </group>;
}
