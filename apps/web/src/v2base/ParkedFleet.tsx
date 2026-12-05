import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { GRID } from '@astera/rules/base2d';
import { ARRIVAL_FROM, ARRIVAL_S, ARRIVAL_STAGGER_S, arrivalAt, newArrivals, type Parked } from './parkedModel.js';
import type { UnitSprite } from './siegeView.js';
import { Fleet, type FleetHandle } from './Fleet.js';
import { Hulls } from './Hulls.js';

const HALF = GRID.size / 2;
/** Parked ships sit on their circles, smaller than in flight, nose to the viewer's left so their shapes read. */
const LIFT = 0.35;
const SCALE = 0.8;
/** No parked ship spans more: twice the landing circle it stood in, a quarter more (owner 2026-12-05). */
const LARGEST = 3.375;
/** Past their own pad's painted plane (a pad's back circle is about one unit behind it), never past the next building. */
const NEARER = 2;

/** The trained army on its hangars' landing circles (`parkedShips`), idling on their engines, in 3D as in the galaxy. */
export function ParkedFleet({ parked }: { parked: readonly Parked[] }) {
  const fleet = useRef<FleetHandle>(null);
  const hulls = useRef<FleetHandle>(null);
  const units = useMemo(() => parked.map((p, idx): UnitSprite => ({ idx, ship: p.ship, team: 'ATTACK', x: p.wx + HALF, y: p.wz + HALF, health: 1, faded: false })), [parked]);
  // A ship not seen here before flies in from the sky (the first look just shows them standing).
  const clock = useRef(0);
  const seen = useRef<Set<string> | null>(null);
  const coming = useRef(new Map<string, number>());
  useEffect(() => {
    newArrivals(seen.current, parked).forEach((p, i) => { coming.current.set(p.key, clock.current + i * ARRIVAL_STAGGER_S); });
    seen.current = new Set(parked.map((p) => p.key));
  }, [parked]);
  const yaws = useRef(new Map<number, number>());
  const heading = useRef({ yaw: (idx: number): number => yaws.current.get(idx) ?? 0 }).current;
  useFrame(({ clock: three }, delta) => {
    clock.current += Math.min(delta, 0.1);
    yaws.current.clear();
    const drawn = parked.length === 0 || coming.current.size === 0 ? units : units.flatMap((u, idx) => {
      const p = parked[idx]!;
      const start = coming.current.get(p.key);
      if (start === undefined) return [u];
      const t = (clock.current - start) / ARRIVAL_S;
      if (t >= 1) { coming.current.delete(p.key); return [u]; }
      if (t < 0) return [];
      const a = arrivalAt({ x: p.wx + ARRIVAL_FROM.x, z: p.wz + ARRIVAL_FROM.z }, { x: p.wx, z: p.wz }, t);
      yaws.current.set(idx, a.yaw);
      return [{ ...u, x: a.x + HALF, y: a.z + HALF, h: a.up }];
    });
    fleet.current?.draw(drawn, heading, three.elapsedTime);
    hulls.current?.draw(drawn, heading, three.elapsedTime);
  });
  return (
    <>
      <Fleet ref={fleet} lift={LIFT} scale={SCALE} largest={LARGEST} nearer={NEARER} flying={false} bodies={false} />
      <Hulls ref={hulls} lift={LIFT} scale={SCALE} largest={LARGEST} nearer={NEARER} flying={false} />
    </>
  );
}
