import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { GRID } from '@astera/rules/base2d';
import type { Parked } from './parkedModel.js';
import { Fleet, type FleetHandle } from './SiegeLayer.js';

const HALF = GRID.size / 2;
/** Parked ships sit just over the pad, smaller than in flight, side-on to the viewer so their shapes read. */
const LIFT = 0.45;
const SCALE = 0.7;
const FACING = { yaw: () => Math.PI / 2 };

/** The trained army on its hangars' landing circles (`parkedShips`), idling on their engines. */
export function ParkedFleet({ parked }: { parked: readonly Parked[] }) {
  const fleet = useRef<FleetHandle>(null);
  const units = useMemo(() => parked.map((p, idx) => ({ idx, ship: p.ship, team: 'ATTACK' as const, x: p.wx + HALF, y: p.wz + HALF, health: 1, faded: false })), [parked]);
  useFrame(({ clock }) => { fleet.current?.draw(units, FACING, clock.elapsedTime); });
  return <Fleet ref={fleet} lift={LIFT} scale={SCALE} />;
}
