import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import type { CommanderHull } from '@astera/rules/base2d';
import { bodiesOf, inDeployZone } from '@astera/rules/siege2d';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { COMMANDER_PORTRAIT } from './commanderRunway.js';
import { onChosenField } from './battleTouch.js';
import { COMMANDER_CARD, chooseType, holdOver, placeAt, unplacedOf, type LiveRaid, type TrayCard } from './liveRaid.js';
import { useShipArt } from './shipSkin.js';
import { FIELD } from './terrain.js';

export type ScreenToTile = (clientX: number, clientY: number) => { x: number; y: number } | null;

export interface FormationDragState {
  ship: TrayCard;
  /** Which Commander Ship its card carries. */
  hull?: CommanderHull;
  x: number;
  y: number;
  valid: boolean;
  /** Over the field: the ship itself flies there (`LiveRaid.held`), so the card's picture is not drawn. */
  held: boolean;
}

const RAYCASTER = new THREE.Raycaster();
const NDC = new THREE.Vector2();
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const HIT = new THREE.Vector3();

/**
 * R3F helper mounted inside `<BaseScene>` during formation: exposes a live raycast projector
 * from viewport pixels `(clientX, clientY)` to base ground tiles `{ x, y }` using the active camera.
 */
export function BattleDropProjector({ projectorRef }: { projectorRef: RefObject<ScreenToTile | null> }) {
  const { camera, gl } = useThree();

  useEffect(() => {
    projectorRef.current = (clientX: number, clientY: number) => {
      const rect = gl.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      NDC.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      RAYCASTER.setFromCamera(NDC, camera);
      if (!RAYCASTER.ray.intersectPlane(GROUND, HIT)) return null;
      return { x: HIT.x + FIELD, y: HIT.z + FIELD };
    };
    return () => {
      projectorRef.current = null;
    };
  }, [camera, gl, projectorRef]);

  return null;
}

/** Places are kept to a tenth of a tile. */
const tenth = (v: number): number => Math.round(v * 10) / 10;

/** Drag start distance threshold (px) before switching from tap to card drag. */
const DRAG_START_PX = 8;
/** Vertical lift (px) on touch pointers so the ship silhouette stays visible above the player's thumb. */
const TOUCH_LIFT_PX = 24;

/**
 * Drag-and-drop placement from the bottom ship cards onto the 3D deployment strip during Formation.
 * Preserves tap-to-select + tap-to-place and horizontal tray scrolling while safely handling
 * multi-touch, pointer cancellation, phase transitions, and out-of-bounds drops.
 */
export function useFormationCardDrag({
  getLive,
  enabled,
  projectorRef,
  onRedraw,
  onBarred,
}: {
  getLive: () => LiveRaid | null;
  enabled: boolean;
  projectorRef: RefObject<ScreenToTile | null>;
  onRedraw: () => void;
  /** The card's ship was let go over the ground where none may stand. */
  onBarred: () => void;
}): {
  drag: FormationDragState | null;
  onCardPointerDown: (ship: TrayCard, event: ReactPointerEvent<HTMLButtonElement>) => void;
  wasDragClick: () => boolean;
} {
  const [drag, setDrag] = useState<FormationDragState | null>(null);
  const activeRef = useRef<{
    pointerId: number;
    pointerType: string;
    ship: TrayCard;
    startX: number;
    startY: number;
    started: boolean;
  } | null>(null);
  const lastDragEndAt = useRef(0);
  const getLiveRef = useRef(getLive);
  getLiveRef.current = getLive;
  const onRedrawRef = useRef(onRedraw);
  onRedrawRef.current = onRedraw;
  const onBarredRef = useRef(onBarred);
  onBarredRef.current = onBarred;

  /** Over the cards or a key. The words over them lie on the field and take no finger (owner 2026-12-31). */
  const isOverFoot = (clientX: number, clientY: number): boolean =>
    [...document.querySelectorAll('.v2-battle__foot .gk-deckband, .v2-battle__row > button')].some((el) => {
      const r = el.getBoundingClientRect();
      return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    });

  const evaluateDrop = useCallback((clientX: number, clientY: number, pointerType: string) => {
    const live = getLiveRef.current();
    const liftY = pointerType === 'touch' ? clientY - TOUCH_LIFT_PX : clientY;
    if (live?.phase !== 'SCOUT' || live.step !== 'FORM') {
      return { x: clientX, y: liftY, valid: false, field: null as { x: number; y: number } | null };
    }
    if (isOverFoot(clientX, clientY)) {
      return { x: clientX, y: liftY, valid: false, field: null as { x: number; y: number } | null };
    }
    const tile = projectorRef.current?.(clientX, liftY);
    if (!tile) {
      return { x: clientX, y: liftY, valid: false, field: null as { x: number; y: number } | null };
    }
    const field = onChosenField(live, tile.x, tile.y);
    const valid = inDeployZone('ATTACK', field.x, field.y);
    return { x: clientX, y: liftY, valid, field };
  }, [projectorRef]);

  const cancel = useCallback(() => {
    activeRef.current = null;
    const live = getLiveRef.current();
    if (live) live.held = null;
    setDrag(null);
  }, []);

  // Cancel cleanly if formation phase ends (e.g. scout timer expired or battle started) while dragging.
  useEffect(() => {
    if (!enabled) cancel();
  }, [enabled, cancel]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const a = activeRef.current;
      if (a?.pointerId !== e.pointerId) return;
      const live = getLiveRef.current();
      if (live?.phase !== 'SCOUT' || live.step !== 'FORM' || unplacedOf(live, a.ship) <= 0) {
        cancel();
        return;
      }
      const dx = e.clientX - a.startX;
      const dy = e.clientY - a.startY;
      if (!a.started) {
        const dist = Math.hypot(dx, dy);
        if (dist < DRAG_START_PX) return;
        // Let predominantly horizontal swipes scroll the deck band instead of starting a drag.
        if (Math.abs(dx) > Math.abs(dy) * 1.4 && dy > -10) {
          cancel();
          return;
        }
        a.started = true;
        chooseType(live, a.ship);
        haptic('tap');
        onRedrawRef.current();
      }
      const res = evaluateDrop(e.clientX, e.clientY, a.pointerType);
      holdOver(live, a.ship, res.field && { x: tenth(res.field.x), y: tenth(res.field.y) });
      setDrag({ ship: a.ship, x: res.x, y: res.y, valid: res.valid, held: live.held !== null, ...(live.commander ? { hull: live.commander.hull } : {}) });
    };

    const onTouchMove = (e: TouchEvent) => {
      if (activeRef.current?.started) e.preventDefault();
    };

    const onUp = (e: PointerEvent) => {
      const a = activeRef.current;
      if (a?.pointerId !== e.pointerId) return;
      const wasStarted = a.started;
      const ship = a.ship;
      const pointerType = a.pointerType;
      activeRef.current = null;
      setDrag(null);
      if (!wasStarted) return;

      lastDragEndAt.current = performance.now();
      const live = getLiveRef.current();
      if (live) live.held = null;
      if (live?.phase !== 'SCOUT' || live.step !== 'FORM' || unplacedOf(live, ship) <= 0) return;

      const res = evaluateDrop(e.clientX, e.clientY, pointerType);
      const at = res.field && { x: tenth(res.field.x), y: tenth(res.field.y) };
      holdOver(live, ship, at);
      const stands = live.held?.ok === true;
      live.held = null;
      if (at && stands) {
        live.chosenType = ship;
        placeAt(live, at.x, at.y);
        playSound('tick');
        haptic('tap');
        onRedrawRef.current();
        return;
      }
      // Let go where it showed red, or off the field: it goes back to its card, none lost.
      if (res.field && !res.valid) onBarredRef.current();
      else playSound('tap');
      onRedrawRef.current();
    };

    const onCancel = (e: PointerEvent) => {
      if (activeRef.current?.pointerId === e.pointerId) cancel();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', cancel);
    };
  }, [cancel, evaluateDrop]);

  const onCardPointerDown = useCallback((ship: TrayCard, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!enabled || !event.isPrimary || event.button !== 0) return;
    const live = getLiveRef.current();
    if (live?.phase !== 'SCOUT' || live.step !== 'FORM' || unplacedOf(live, ship) <= 0) return;
    activeRef.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      ship,
      startX: event.clientX,
      startY: event.clientY,
      started: false,
    };
  }, [enabled]);

  const wasDragClick = useCallback(() => performance.now() - lastDragEndAt.current < 160, []);

  return { drag, onCardPointerDown, wasDragClick };
}

/** Upright offsets for a SWARM silhouette: the triangle its drones stand in on the field, one ahead. */
export const SWARM_OFFSETS: readonly [number, number][] = [
  [0, -15],
  [13, 8],
  [-13, 8],
];
/**
 * Ship card icons are rendered at camera yaw 180-28 deg and pitch 58 deg (`tools/v2-base-fleet-render.py`),
 * pointing ~32 deg counter-clockwise; rotating +32 deg aligns every ship silhouette straight ahead (12 o'clock).
 */
const UPRIGHT_DEG = 32;

/**
 * Translucent ship silhouette shadow rendered directly under the player's finger while dragging
 * a ship card onto the deployment strip.
 */
export function FormationDragGhost({ drag }: { drag: FormationDragState | null }) {
  const shipArt = useShipArt();
  if (!drag || drag.held) return null;
  const art = drag.ship === COMMANDER_CARD ? drag.hull && COMMANDER_PORTRAIT[drag.hull] : shipArt(drag.ship);
  const count = drag.ship === COMMANDER_CARD ? 1 : bodiesOf(drag.ship);

  return createPortal(
    <div
      className={`v2-drag-ghost ${drag.valid ? 'v2-drag-ghost--valid' : 'v2-drag-ghost--invalid'}`}
      data-testid="v2-formation-drag-ghost"
      data-valid={drag.valid ? 'true' : 'false'}
      aria-hidden="true"
      style={{ transform: `translate3d(${String(Math.round(drag.x))}px, ${String(Math.round(drag.y))}px, 0)` }}
    >
      <span className="v2-drag-ghost__ring" />
      {count > 1 ? (
        <div className="v2-drag-ghost__swarm">
          {SWARM_OFFSETS.map(([ox, oy], idx) => (
            <img
              key={idx}
              src={art}
              alt=""
              draggable={false}
              className="v2-drag-ghost__hull v2-drag-ghost__hull--drone"
              style={{ transform: `translate(${String(ox)}px, ${String(oy)}px) rotate(${String(UPRIGHT_DEG)}deg)` }}
            />
          ))}
        </div>
      ) : (
        <img
          src={art}
          alt=""
          draggable={false}
          className="v2-drag-ghost__hull"
          style={{ transform: `rotate(${String(UPRIGHT_DEG)}deg)` }}
        />
      )}
    </div>,
    document.body,
  );
}
