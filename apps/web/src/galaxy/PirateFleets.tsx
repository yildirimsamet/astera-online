import type { ThreeEvent } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import type { Contact, PendingThread, PirateFleet } from '../api/schemas.js';
import { countdown, useNow } from '../lib/time.js';
import { raiseMother, useMotherShipLook } from '../v2base/motherShipLook.js';
import { FormationHulls, FormationLightField, HullBatchLayer } from './Fleets.js';
import { screenDisc, standInFront, stepAside } from './inFront.js';
import { useModelScale } from './modelScale.js';
import { MOTHER_SHIP_LENGTH } from './pirateArt.js';
import { MOTHER_HULLS, PIRATE_AIM, PIRATE_HULL, TAG_HEIGHT, centred, extentBelow, foeOf, pirateFormation, pirateYaw, tagLook, type PirateFormation } from './pirateFormation.js';
import { PirateTag } from './PirateTag.js';
import { toWorld, type Vec3Tuple } from './scene.js';
import { SkinAssetBoundary } from './SkinAssetBoundary.js';
import { markHit, wasTap } from './tap.js';
import { useVisualFrame } from './visualFrame.js';

/** The hulls of a flight draw at this render order (`CargoRocket.tsx`); the battle's own 5 is moved up to stand among them. */
const LIFT = 999 - 5;
/** How fast they turn their noses to whoever comes (rad/s). */
const TURN_RATE = 0.9;
/** Air between the lowest ship and the tag, in the tag's own height. */
const TAG_AIR = 0;
const MOTHER_HALF = (MOTHER_HULLS * PIRATE_HULL) / 2;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * THE PIRATE FLEETS IN THE GALAXY (owner 2026-12-26: "Galakside 2–4 saat duran filo ve ana gemisi"). They stand still with
 * their engines idling: the escort in front, each ship its own hull with its count, and behind it one large crimson ship.
 */
export function PirateFleets({ fleets, focusedId, pending, contacts, onSelect }: {
  fleets: readonly PirateFleet[]; focusedId: string | null;
  /** Who is on the way to them: they turn to face it. */
  pending: readonly PendingThread[]; contacts: readonly Contact[];
  onSelect: (id: string) => void;
}) {
  if (fleets.length === 0) return null;
  return (
    <HullBatchLayer>
      {fleets.map((fleet) => <PirateFleetBody key={fleet.id} fleet={fleet} focused={fleet.id === focusedId} foe={foeOf(fleet, pending, contacts)} onSelect={() => { onSelect(fleet.id); }} />)}
    </HullBatchLayer>
  );
}

/** Every part of the drawn fleet, for the lowest point of its picture: each hull, and the mother ship from bow to bells. */
function drawnParts({ layout, mother }: PirateFormation): { at: THREE.Vector3; r: number }[] {
  return [
    ...layout.slots.map((slot) => ({ at: new THREE.Vector3(...slot), r: layout.scale / 2 })),
    ...[-0.8, 0, 0.8].map((k) => ({ at: new THREE.Vector3(0, 0, mother + MOTHER_HALF * k), r: MOTHER_HALF * 0.4 })),
  ];
}

function PirateFleetBody({ fleet, focused, foe, onSelect }: { fleet: PirateFleet; focused: boolean; foe: Vec3Tuple | null; onSelect: () => void }) {
  const { t } = useTranslation();
  const now = useNow();
  const scale = useModelScale();
  const formed = useMemo(() => pirateFormation(fleet), [fleet]);
  const parts = useMemo(() => drawnParts(formed), [formed]);
  const aim = useRef(PIRATE_AIM);
  const heading = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const ships = useRef<THREE.Group>(null);
  const tag = useRef<THREE.Sprite>(null);
  const at = toWorld(fleet.position);
  const yaw = pirateYaw(fleet.id);
  const nose = useMemo(() => {
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
    if (foe) turn.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...foe), new THREE.Vector3(...at), UP));
    return turn;
  }, [yaw, ...(foe ?? [null, null, null]), ...at]);
  // As it is found: only what changes while somebody looks is a turn.
  useLayoutEffect(() => { heading.current?.quaternion.copy(nose); }, []);
  useLayoutEffect(() => () => { stepAside(fleet.id); }, [fleet.id]);
  const point = useMemo(() => new THREE.Vector3(), []);
  useVisualFrame(({ clock, camera, size }, delta) => {
    heading.current?.quaternion.rotateTowards(nose, Math.min(delta, 0.1) * TURN_RATE);
    if (body.current) body.current.position.y = Math.sin(clock.elapsedTime * 0.6 + yaw) * 0.03;
    if (!ships.current || !(camera instanceof THREE.PerspectiveCamera)) return;
    ships.current.updateWorldMatrix(true, false);
    const lens = size.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const drawn = parts.map((part) => screenDisc(point.copy(part.at).applyMatrix4(ships.current!.matrixWorld).applyMatrix4(camera.matrixWorldInverse), part.r * scale, lens, size));
    standInFront(fleet.id, drawn);
    if (!tag.current) return;
    // The tag hangs under what is drawn, at every zoom (coordinator 2026-12-29: it lay on the escort from near).
    const middle = screenDisc(point.set(...at).applyMatrix4(camera.matrixWorldInverse), 0, lens, size);
    const low = extentBelow(drawn.map(({ y, radius }) => ({ y, r: radius })), middle.y);
    const unit = Math.max(0.1, middle.depth) / lens;
    const { px, alpha } = tagLook((TAG_HEIGHT * scale) / unit);
    tag.current.visible = alpha > 0 && middle.depth > 0;
    tag.current.material.opacity = alpha;
    tag.current.scale.set(px * unit * (tag.current.material.userData.aspect as number), px * unit, 1);
    tag.current.position.set(0, -(low + px * (0.5 + TAG_AIR)) * unit, 0).applyQuaternion(camera.quaternion);
  });
  const pick = (event: ThreeEvent<PointerEvent>): void => {
    if (!wasTap()) return;
    markHit();
    event.stopPropagation();
    onSelect();
  };
  const left = fleet.leavesAt.getTime() - now;
  const time = left > 0 ? countdown(left) : t('base2.pirate.leavesAfter');
  return (
    <group position={at} name="pirate-fleet">
      <group ref={heading} scale={scale}>
        <group ref={body}>
          <group ref={ships} position={[0, 0, centred(formed)]}>
            <FormationLightField markers={formed.markers} slots={formed.layout.slots} scale={PIRATE_HULL} aimDistance={aim} focused={focused} intensity={0.55} plume={0.5} showPips />
            <FormationHulls markers={formed.markers} slots={formed.layout.slots} scale={PIRATE_HULL} aimDistance={aim} focused={focused} onPointerUp={pick} hitboxKind="contact" />
            <SkinAssetBoundary fallback={null}><Suspense fallback={null}><Mother at={formed.mother} onPointerUp={pick} /></Suspense></SkinAssetBoundary>
          </group>
        </group>
      </group>
      {/* Selected, its card says all of this and the tag would only cover the ships. */}
      {!focused && <PirateTag sprite={tag} name={fleet.name} time={time} onPointerUp={pick} />}
    </group>
  );
}

function Mother({ at, onPointerUp }: { at: number; onPointerUp: (event: ThreeEvent<PointerEvent>) => void }) {
  const { ship, burn } = useMotherShipLook();
  useLayoutEffect(() => {
    raiseMother(ship, LIFT);
    return () => { raiseMother(ship, -LIFT); };
  }, [ship]);
  useVisualFrame(({ clock }) => { burn(0.18, clock.elapsedTime); });
  return <group position={[0, 0, at]} scale={(MOTHER_HULLS * PIRATE_HULL) / MOTHER_SHIP_LENGTH} onPointerUp={onPointerUp}><primitive object={ship} /></group>;
}
