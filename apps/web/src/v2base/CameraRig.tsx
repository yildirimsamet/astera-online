import { PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { findSceneTap } from '../lib/sceneTap.js';
import { BASE_GRADE, FOV_Y, ISO, PAINTED_SEEN, backOf, eyeAxes, eyeOf, gradeStep, groundAt, paintedSeen, panned, pinched, steady, turnable, turnedAway, turning, twisted, type Pose, type View } from './cameraView.js';
import { Gestures, type Gesture } from './gestures.js';
import { CAMERA_FAR, FIELD, glide, nameScale, tagScale, viewClamp, zoomRange } from './terrain.js';

/** The first frame's place, before `show` puts the eye where the view says. */
const ISO_BACK = backOf(ISO);
const OFFSET = new THREE.Vector3(ISO_BACK.x, ISO_BACK.y, ISO_BACK.z).multiplyScalar(80);
/** A flung base keeps going and slows like something heavy on ice (per second). */
const FRICTION = 4.2;
const STILL_PX_S = 24;
/** The camera's way down as the base comes on screen. */
const LANDING_MS = 620;
/** A right-button drag on a desktop turns the base this much a pixel across (a phone twists two fingers). */
const MOUSE_TURN = 0.006;
const BASIS = new THREE.Matrix4();
const AXIS = { right: new THREE.Vector3(), up: new THREE.Vector3(), back: new THREE.Vector3() };

const samePose = (a: Pose, b: Pose): boolean => Math.abs(a.yaw - b.yaw) < 1e-6 && Math.abs(a.pitch - b.pitch) < 1e-6;

/** The box drei's `Html` mounts the roof marks in (the connected event box, else the canvas's own), so they inherit the camera's mark scale. */
export function marksHost(connected: unknown, canvas: HTMLCanvasElement): HTMLElement | null {
  return connected instanceof HTMLElement ? connected : canvas.parentElement;
}

/** Where to glide; with `zoom`, how near to come there too (a battle frames both fleets, plan 2026-12-06). */
export interface Focus { x: number; z: number; zoom?: number }
/** A place on the ground, where on the screen the finger is, and the camera's pose then (a hull's height reads by it). */
/** A finger on the ground: where (wx, wz), its screen pixel (sx, sy) and the eye it was seen from. */
export interface Point { wx: number; wz: number; sx: number; sy: number; eye: { x: number; y: number; z: number } }
/** What the fingers do to the base (`gestures.ts`); the camera's own moves are kept here. */
export interface Hands {
  /** A finger has come down; what it means is not known yet. */
  press?: (at: Point) => void;
  tap?: (at: Point) => void;
  /** The chosen thing is under the finger: a drag moves it. */
  grip?: (at: Point) => boolean;
  grab?: (at: Point) => void;
  /** Something a long press picks up is under the finger; true once it is in hand. */
  liftable?: (at: Point) => boolean;
  lift?: (at: Point) => void;
  drag?: (at: Point) => void;
  drop?: (at: Point) => void;
  /** Ships are dropped here: each call is one more, while the finger is held. */
  stream?: ((at: Point) => void) | undefined;
  /** Whether a finger held here streams (without it, any held finger does when `stream` is given). */
  canStream?: (at: Point) => boolean;
  /** Called when the camera begins or stops panning/pinching/flinging. */
  panning?: (active: boolean) => void;
}

/**
 * THE BASE'S CAMERA AND THE FINGERS ON IT. One finger pans from anywhere (the field, the land past it, a mark over
 * a roof), two pinch about their middle, a flung base glides on; what it shows never leaves the land. One reader
 * owns every pointer (`Gestures`), so a second finger can never make the view leap.
 */
export const CameraRig = memo(function CameraRig({ focus = null, pose = ISO, hands, awake = true, still = false, reach = FIELD, turned, home = 0 }: {
  /** Glide there once (a new object, a new glide); a finger on the base ends it. */
  focus?: Focus | null;
  /** The angle to look from: the base's isometric one, or a field's tactical one in a battle; the camera turns to it (fingers never stop a turn). */
  pose?: Pose;
  hands: { current: Hands };
  /** On screen. Coming there, the camera comes down from its furthest view. */
  awake?: boolean;
  /** A clip's camera: it stands at `focus` and `pose` from the first frame, with no landing. */
  still?: boolean;
  /** How far from the base's centre the view may go (out over the battlefields in a battle). */
  reach?: number;
  /** Told, when a turn is let go, whether the base is turned away from its first facing. */
  turned?: (away: boolean) => void;
  /** A new number turns the base back round to its first facing (the compass). */
  home?: number;
}) {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const [opening] = useState(() => zoomRange(size.width, size.height, reach).start);
  const camera = useRef<THREE.PerspectiveCamera>(null);
  const view = useRef<View>({ x: 0, z: 0, zoom: opening, pose: ISO, ...(still ? { ...focus, pose } : {}) });
  const toPose = useRef(pose);
  toPose.current = pose;
  /**
   * How far the player has turned the base round from `pose` (owner 2026-12-08); it stays where let go and its angle
   * never changes (owner 2026-12-09 night). A field's square look drops it.
   */
  const spin = useRef(0);
  if (!turnable(pose)) spin.current = 0;
  const want = useRef(pose);
  const wanted = turnable(pose) ? { yaw: pose.yaw + spin.current, pitch: pose.pitch } : pose;
  if (!samePose(want.current, wanted)) want.current = wanted;
  const told = useRef(turned);
  told.current = turned;
  /** A desktop's right-button drag: where the pointer was. */
  const mouseTurn = useRef<{ x: number; y: number } | null>(null);
  /** The turn under way: where it set out from, to what, and when. */
  const turn_ = useRef<{ from: Pose; to: Pose; at: number } | null>(null);
  const goal = useRef<Focus | null>(null);
  const fling = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  const landing = useRef<{ to: number; from: number; at: number } | null>(null);
  const panning = useRef(false);

  /** How near the camera may come; over the base the same however it is turned (measured at its first facing). */
  const rangeOf = useCallback((at: Pose) => {
    const { width, height } = get().size;
    return zoomRange(width, height, reach, turnable(toPose.current) ? ISO : at);
  }, [get, reach]);
  /** The view put on the camera, held over the base and inside its tilt; false when the base's edge stopped it. */
  const show = useCallback((next: View): boolean => {
    const size = get().size;
    const range = rangeOf(next.pose);
    const zoom = Math.min(range.max, Math.max(range.min, next.zoom));
    const { x, z } = viewClamp(next.x, next.z, reach);
    const held = steady({ x, z, zoom, pose: next.pose }, size);
    view.current = held;
    const cam = camera.current;
    if (cam) {
      // Placed by its own axes (never `lookAt`): upright whatever the turn, straight down included.
      const eye = eyeOf(held, size), axes = eyeAxes(held.pose);
      cam.position.set(eye.x, eye.y, eye.z);
      BASIS.makeBasis(AXIS.right.set(axes.right.x, axes.right.y, axes.right.z), AXIS.up.set(axes.up.x, axes.up.y, axes.up.z), AXIS.back.set(axes.back.x, axes.back.y, axes.back.z));
      cam.quaternion.setFromRotationMatrix(BASIS);
      cam.updateMatrixWorld();
      PAINTED_SEEN.value = paintedSeen(axes.back);
      const marks = marksHost(get().events.connected, get().gl.domElement)?.style;
      marks?.setProperty('--v2-tag', String(tagScale(zoom, range.start)));
      marks?.setProperty('--v2-name', String(nameScale(zoom, range)));
    }
    return Math.hypot(next.x - x, next.z - z) < 1e-6;
  }, [get, reach, rangeOf]);

  useLayoutEffect(() => { show(view.current); }, [show, size]);
  useLayoutEffect(() => {
    if (!awake || still) return;
    const { min, start } = rangeOf(view.current.pose);
    const to = Math.max(view.current.zoom, start);
    landing.current = { from: min, to, at: performance.now() };
    show({ ...view.current, zoom: min });
    return () => { if (landing.current) { show({ ...view.current, zoom: landing.current.to }); landing.current = null; } };
  }, [awake, still, show, rangeOf]);
  useEffect(() => { goal.current = focus; fling.current = { x: 0, y: 0, vx: 0, vy: 0 }; }, [focus]);

  const local = useCallback((x: number, y: number) => {
    const r = get().gl.domElement.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  }, [get]);
  const ground = useCallback((x: number, y: number): Point => {
    const p = local(x, y);
    return { ...groundAt(view.current, get().size, p.x, p.y), sx: x, sy: y, eye: eyeOf(view.current, get().size) };
  }, [get, local]);

  const badgeScope = useCallback((): ParentNode | null => {
    const pane = get().gl.domElement.parentElement;
    return pane?.closest('.v2-base') ?? pane;
  }, [get]);

  const gestures = useMemo(() => new Gestures({
    press: (x, y) => { hands.current.press?.(ground(x, y)); },
    grip: (x, y) => hands.current.grip?.(ground(x, y)) ?? false,
    stream: (x, y) => hands.current.canStream?.(ground(x, y)) ?? hands.current.stream !== undefined,
    lift: (x, y) => hands.current.liftable?.(ground(x, y)) ?? false,
    badge: (x, y) => {
      const root = badgeScope();
      return root !== null && findSceneTap(root, x, y) !== null;
    },
  }), [hands, ground, badgeScope]);

  /** The player's own look, kept on top of `pose`; a field seen square on, or a turn to it under way, takes none. */
  const own = useCallback((next: View) => {
    if (!turnable(toPose.current) || turn_.current !== null) return;
    show(next);
    spin.current = view.current.pose.yaw - toPose.current.yaw;
    want.current = view.current.pose;
  }, [show]);
  /** Let go: the base stays where it was turned; the shell hears whether that is away from its first facing. */
  const settle = useCallback(() => {
    if (turnable(toPose.current)) told.current?.(turnedAway(spin.current));
  }, []);
  /** The compass: the base turns back round to its first facing. */
  const homeSeen = useRef(home);
  useEffect(() => {
    if (home === homeSeen.current || !turnable(toPose.current)) return;
    homeSeen.current = home;
    spin.current = 0;
    want.current = toPose.current;
    told.current?.(false);
  }, [home]);
  /** The player turns the base round the screen point (x, y). */
  const turnBy = useCallback((turn: number, x: number, y: number) => {
    own(twisted(view.current, get().size, turn, x, y));
  }, [get, own]);

  const act = useCallback((list: readonly Gesture[]) => {
    const h = hands.current;
    for (const g of list) {
      switch (g.kind) {
        case 'tap': h.tap?.(ground(g.x, g.y)); break;
        case 'badgeTap': {
          const root = badgeScope();
          if (root) findSceneTap(root, g.x, g.y)?.click();
          break;
        }
        case 'pan': {
          const p = local(g.x, g.y);
          show(panned(view.current, get().size, p.x, p.y, g.dx, g.dy));
          break;
        }
        case 'fling': fling.current = { ...local(g.x, g.y), vx: g.vx, vy: g.vy }; break;
        case 'pinch': {
          const p = local(g.x, g.y);
          if (g.turn !== 0) turnBy(g.turn, p.x, p.y);
          show(pinched(view.current, get().size, rangeOf(view.current.pose), { ...g, ...p }));
          break;
        }
        case 'grab': h.grab?.(ground(g.x, g.y)); break;
        case 'lift': h.lift?.(ground(g.x, g.y)); break;
        case 'drag': h.drag?.(ground(g.x, g.y)); break;
        case 'drop': h.drop?.(ground(g.x, g.y)); break;
        case 'stream': h.stream?.(ground(g.x, g.y)); break;
        case 'streamEnd': break;
      }
    }
    const moving = gestures.panning || Math.hypot(fling.current.vx, fling.current.vy) > STILL_PX_S;
    if (moving !== panning.current) { panning.current = moving; h.panning?.(moving); }
    if (!gestures.panning && mouseTurn.current === null) settle();
  }, [hands, ground, show, local, get, badgeScope, gestures, turnBy, rangeOf, settle]);

  useEffect(() => {
    const pane = get().gl.domElement.parentElement;
    if (!pane) return;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 2) { mouseTurn.current = { x: e.clientX, y: e.clientY }; return; }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      goal.current = null;
      fling.current = { x: 0, y: 0, vx: 0, vy: 0 };
      landing.current = null;
      act(gestures.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, e.target instanceof Element && e.target.closest('button') !== null));
    };
    const move = (e: PointerEvent) => {
      if (mouseTurn.current !== null && e.pointerType === 'mouse') {
        const { width, height } = get().size;
        turnBy((e.clientX - mouseTurn.current.x) * MOUSE_TURN, width / 2, height / 2);
        mouseTurn.current = { x: e.clientX, y: e.clientY };
        return;
      }
      act(gestures.move(e.pointerId, e.clientX, e.clientY, e.timeStamp));
    };
    const up = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 2) { mouseTurn.current = null; settle(); return; }
      act(gestures.up(e.pointerId, e.clientX, e.clientY, e.timeStamp));
    };
    const lost = (e: PointerEvent) => { act(gestures.cancel(e.pointerId)); };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      goal.current = null;
      landing.current = null;
      act([{ kind: 'pinch', factor: Math.exp(-e.deltaY * 0.0016), x: e.clientX, y: e.clientY, dx: 0, dy: 0, turn: 0 }]);
    };
    const menu = (e: Event) => { e.preventDefault(); };
    pane.addEventListener('pointerdown', down);
    pane.addEventListener('wheel', wheel, { passive: false });
    pane.addEventListener('contextmenu', menu);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', lost);
    return () => {
      pane.removeEventListener('pointerdown', down);
      pane.removeEventListener('wheel', wheel);
      pane.removeEventListener('contextmenu', menu);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', lost);
    };
  }, [get, gestures, act, turnBy, settle]);

  useFrame((_, dt) => {
    act(gestures.tick(performance.now()));
    const seconds = Math.max(0, Math.min(dt, 0.1));
    const down = landing.current;
    if (down) {
      const t = Math.min(1, (performance.now() - down.at) / LANDING_MS);
      show({ ...view.current, zoom: down.from + (down.to - down.from) * (1 - (1 - t) ** 3) });
      if (t === 1) landing.current = null;
    }
    const { x: fx, y: fy, vx, vy } = fling.current;
    if (Math.hypot(vx, vy) > STILL_PX_S) {
      const slow = Math.exp(-FRICTION * seconds);
      // The ground under where the finger let go keeps going its way, slowing.
      fling.current = show(panned(view.current, get().size, fx, fy, vx * seconds, vy * seconds)) ? { x: fx, y: fy, vx: vx * slow, vy: vy * slow } : { x: 0, y: 0, vx: 0, vy: 0 };
    }
    BASE_GRADE.value = gradeStep(BASE_GRADE.value, turnable(toPose.current), seconds * 1000);
    const moving = gestures.panning || Math.hypot(fling.current.vx, fling.current.vy) > STILL_PX_S;
    if (moving !== panning.current) { panning.current = moving; hands.current.panning?.(moving); }
    // Where the look is going, inside the tilt allowed this near.
    const to = steady({ ...view.current, pose: want.current }, get().size).pose;
    if (!samePose(view.current.pose, to)) {
      if (!turn_.current || !samePose(turn_.current.to, to)) turn_.current = { from: view.current.pose, to, at: performance.now() };
      show({ ...view.current, pose: turning(turn_.current.from, to, performance.now() - turn_.current.at) });
    } else turn_.current = null;
    if (!goal.current) return;
    const g = goal.current;
    const at = glide({ x: view.current.x, z: view.current.z }, g, seconds);
    const zoom = g.zoom === undefined ? view.current.zoom : view.current.zoom + (g.zoom - view.current.zoom) * (1 - Math.exp(-7 * seconds));
    if (!at) {
      if (g.zoom !== undefined && Math.abs(g.zoom - view.current.zoom) > 0.01) { show({ ...view.current, zoom }); return; }
      goal.current = null;
      return;
    }
    view.current = { ...view.current, zoom };
    // Held at the land's edge: as near as it may go.
    if (!show({ ...view.current, ...at })) goal.current = null;
  });

  return <PerspectiveCamera ref={camera} makeDefault position={OFFSET} rotation={LOOK} fov={FOV_Y} near={0.5} far={CAMERA_FAR} />;
});

/** The first frame's look, isometric (`show` turns it from then on). */
const LOOK = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().lookAt(OFFSET, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
