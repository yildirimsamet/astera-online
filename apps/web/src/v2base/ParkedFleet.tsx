import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { GRID } from '@astera/rules/base2d';
import type { Parked } from './parkedModel.js';
import { Fleet, type FleetHandle } from './Fleet.js';
import { Hulls } from './Hulls.js';

const HALF = GRID.size / 2;
/** Parked ships sit on their circles, smaller than in flight, nose to the viewer's left so their shapes read. */
const LIFT = 0.35;
const SCALE = 0.8;
/** No parked ship spans more: twice the landing circle it stood in, a quarter more (owner 2026-12-05). */
const LARGEST = 3.375;
const FACING = { yaw: () => 0 };
/** Past their own pad's painted plane (a pad's back circle is about one unit behind it), never past the next building. */
const NEARER = 2;

/** The trained army on its hangars' landing circles (`parkedShips`), idling on their engines, in 3D as in the galaxy. */
export function ParkedFleet({ parked }: { parked: readonly Parked[] }) {
  const fleet = useRef<FleetHandle>(null);
  const hulls = useRef<FleetHandle>(null);
  const units = useMemo(() => parked.map((p, idx) => ({ idx, ship: p.ship, team: 'ATTACK' as const, x: p.wx + HALF, y: p.wz + HALF, health: 1, faded: false })), [parked]);
  useFrame(({ clock }) => {
    fleet.current?.draw(units, FACING, clock.elapsedTime);
    hulls.current?.draw(units, FACING, clock.elapsedTime);
  });
  return (
    <>
      <Fleet ref={fleet} lift={LIFT} scale={SCALE} largest={LARGEST} nearer={NEARER} flying={false} bodies={false} />
      <Hulls ref={hulls} lift={LIFT} scale={SCALE} largest={LARGEST} nearer={NEARER} flying={false} />
    </>
  );
}
