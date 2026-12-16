import { useFrame } from '@react-three/fiber';
import { useContext, useEffect, useMemo, useRef } from 'react';
import { GRID, spanOf } from '@astera/rules/base2d';
import { ARRIVAL_S, ARRIVAL_STAGGER_S, PARK_SCALE, arrivalAt, arrivalOrigins, newArrivals, parkedLimit, trainedSince, type ArmyCounts, type Origin, type Parked, type Yard } from './parkedModel.js';
import type { UnitSprite } from './siegeView.js';
import type { FleetHandle } from './Fleet.js';
import { GroundShadows, type ShadowHandle } from './GroundShadows.js';
import { Hulls } from './Hulls.js';
import { OwnSkins } from './shipSkin.js';

const HALF = GRID.size / 2;
/** Parked ships sit on their circles, smaller than in flight, nose to the viewer's left so their shapes read. */
const LIFT = 0.35;
const PARKED_SHADOW = 0.5;
/** No parked ship spans more than 0.92 of the landing circle it stands in (owner 2026-12-06; was twice the circle, 2026-12-05). */
const LARGEST = parkedLimit(Math.max(spanOf('FLEET_HANGAR').w, spanOf('FLEET_HANGAR').h));
/** Past their own pad's painted plane (a pad's back circle is about one unit behind it), never past the next building. */
const NEARER = 2;

/**
 * The trained army on its hangars' landing circles (`parkedShips`), idling on their engines, in 3D as in the galaxy.
 * A ship that joins when training finishes (`counts`: queue and army) lifts off the nearest of `yards`; one that
 * comes home from a raid flies in from the sky.
 */
export function ParkedFleet({ parked, counts, yards }: { parked: readonly Parked[]; counts: ArmyCounts; yards: readonly Yard[] }) {
  const hulls = useRef<FleetHandle>(null);
  // The commander's own ships in the skins they wear (owner 2026-12-16).
  const own = useContext(OwnSkins);
  const skins = useMemo(() => ({ ATTACK: own }), [own]);
  const shadows = useRef<ShadowHandle>(null);
  const units = useMemo(() => parked.map((p, idx): UnitSprite => ({ idx, ship: p.ship, team: 'ATTACK', x: p.wx + HALF, y: p.wz + HALF, health: 1, faded: false })), [parked]);
  // A ship not seen here before flies in from the sky (the first look just shows them standing).
  const clock = useRef(0);
  const seen = useRef<Set<string> | null>(null);
  const coming = useRef(new Map<string, { start: number; from: Origin }>());
  const before = useRef<ArmyCounts | null>(null);
  useEffect(() => {
    const fresh = newArrivals(seen.current, parked);
    const from = arrivalOrigins(fresh, trainedSince(before.current, counts), yards);
    fresh.forEach((p, i) => { coming.current.set(p.key, { start: clock.current + i * ARRIVAL_STAGGER_S, from: from[i]! }); });
    seen.current = new Set(parked.map((p) => p.key));
    before.current = counts;
  }, [parked, counts, yards]);
  const yaws = useRef(new Map<number, number>());
  const heading = useRef({ yaw: (idx: number): number => yaws.current.get(idx) ?? 0 }).current;
  useFrame(({ clock: three }, delta) => {
    clock.current += Math.min(delta, 0.1);
    yaws.current.clear();
    const drawn = parked.length === 0 || coming.current.size === 0 ? units : units.flatMap((u, idx) => {
      const p = parked[idx]!;
      const flight = coming.current.get(p.key);
      if (flight === undefined) return [u];
      const t = (clock.current - flight.start) / ARRIVAL_S;
      if (t >= 1) { coming.current.delete(p.key); return [u]; }
      if (t < 0) return [];
      const a = arrivalAt(flight.from, { x: p.wx, z: p.wz }, t, flight.from.roof);
      yaws.current.set(idx, a.yaw);
      return [{ ...u, x: a.x + HALF, y: a.z + HALF, h: a.up }];
    });
    hulls.current?.draw(drawn, heading, three.elapsedTime);
    // A parked ship's shadow lies on its pad: lighter than a flying ship's.
    shadows.current?.draw(drawn.map((u) => ({ ship: u.ship, x: u.x, y: u.y, h: 0, yaw: heading.yaw(u.idx), alpha: PARKED_SHADOW })));
  });
  return (
    <>
      <GroundShadows ref={shadows} />
      <Hulls ref={hulls} lift={LIFT} scale={PARK_SCALE} largest={LARGEST} nearer={NEARER} flying={false} skins={skins} />
    </>
  );
}
