import { OrthographicCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { findSceneTap } from '../lib/sceneTap.js';
import { AWAY_AT, ISO, PAINTED_SEEN, backOf, groundAt, paintedSeen, panned, pinched, pullAway, turning, type Pose, type View } from './cameraView.js';
import { Gestures, type Gesture } from './gestures.js';
import { FIELD, glide, tagScale, viewClamp, viewHalf, zoomRange } from './terrain.js';

/** The camera's distance back from the ground point it looks at (orthographic: only near/far care). */
const EYE = 80;
const ISO_BACK = backOf(ISO);
const OFFSET = new THREE.Vector3(ISO_BACK.x, ISO_BACK.y, ISO_BACK.z).multiplyScalar(EYE);
/** A flung base keeps going and slows like something heavy on ice (per second). */
const FRICTION = 4.2;
const STILL_PX_S = 24;
/** The camera's way down as the base comes on screen. */
const LANDING_MS = 620;

/** Where to glide; with `zoom`, how near to come there too (a battle frames both fleets, plan 2026-12-06). */
export interface Focus { x: number; z: number; zoom?: number }
/** A place on the ground, where on the screen the finger is, and the camera's pose then (a hull's height reads by it). */
export interface Point { wx: number; wz: number; sx: number; sy: number; pose: Pose }
/** What the fingers do to the base (`gestures.ts`); the camera's own moves are kept here. */
export interface Hands {
  tap?: (at: Point) => void;
  /** The chosen thing is under the finger: a drag moves it. */
  grip?: (at: Point) => boolean;
  grab?: (at: Point) => void;
  /** Something a long press picks up is under the finger; true once it is in hand. */
  liftable?: (at: Point) => boolean;
  lift?: (at: Point) => void;
  drag?: (at: Point) => void;
  drop?: (at: Point) => void;
  /** Pulled out past the furthest view: somewhere else is out there. */
  away?: () => void;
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
export const CameraRig = memo(function CameraRig({ focus = null, pose = ISO, hands, awake = true, reach = FIELD }: {
  /** Glide there once (a new object, a new glide); a finger on the base ends it. */
  focus?: Focus | null;
  /** The angle to look from: the base's isometric one, or a field's tactical one in a battle; the camera turns to it (fingers never stop a turn). */
  pose?: Pose;
  hands: { current: Hands };
  /** On screen. Coming there, the camera comes down from its furthest view. */
  awake?: boolean;
  /** How far from the base's centre the view may go (out over the battlefields in a battle). */
  reach?: number;
}) {
  const size = useThree((s) => s.size);
  const get = useThree((s) => s.get);
  const [opening] = useState(() => zoomRange(size.width, size.height, reach).start);
  const camera = useRef<THREE.OrthographicCamera>(null);
  const view = useRef<View>({ x: 0, z: 0, zoom: opening, pose: ISO });
  const toPose = useRef(pose);
  toPose.current = pose;
  /** The turn under way: where it set out from, to what, and when. */
  const turn = useRef<{ from: Pose; to: Pose; at: number } | null>(null);
  const goal = useRef<Focus | null>(null);
  const fling = useRef({ vx: 0, vy: 0 });
  const pull = useRef(1);
  const landing = useRef<{ to: number; from: number; at: number } | null>(null);
  const panning = useRef(false);

  /** The view put on the camera, held to the land; false when the land's edge stopped it. */
  const show = useCallback((next: View): boolean => {
    const { width, height } = get().size;
    const range = zoomRange(width, height, reach, next.pose);
    const zoom = Math.min(range.max, Math.max(range.min, next.zoom));
    const { x, z } = viewClamp(next.x, next.z, viewHalf(width, height, zoom, next.pose), reach, next.pose);
    view.current = { x, z, zoom, pose: next.pose };
    const cam = camera.current;
    if (cam) {
      const back = backOf(next.pose);
      cam.position.set(x + back.x * EYE, back.y * EYE, z + back.z * EYE);
      cam.lookAt(x, 0, z);
      PAINTED_SEEN.value = paintedSeen(back);
      if (cam.zoom !== zoom) { cam.zoom = zoom; cam.updateProjectionMatrix(); }
      get().gl.domElement.parentElement?.style.setProperty('--v2-tag', String(tagScale(zoom, range.start)));
    }
    return Math.hypot(next.x - x, next.z - z) < 1e-6;
  }, [get, reach]);

  useLayoutEffect(() => { show(view.current); }, [show, size]);
  useLayoutEffect(() => {
    if (!awake) return;
    const { width, height } = get().size;
    const { min, start } = zoomRange(width, height, reach, view.current.pose);
    const to = Math.max(view.current.zoom, start);
    landing.current = { from: min, to, at: performance.now() };
    show({ ...view.current, zoom: min });
    return () => { if (landing.current) { show({ ...view.current, zoom: landing.current.to }); landing.current = null; } };
  }, [awake, get, show, reach]);
  useEffect(() => { goal.current = focus; fling.current = { vx: 0, vy: 0 }; }, [focus]);

  const local = useCallback((x: number, y: number) => {
    const r = get().gl.domElement.getBoundingClientRect();
    return { x: x - r.left, y: y - r.top };
  }, [get]);
  const ground = useCallback((x: number, y: number): Point => {
    const p = local(x, y);
    return { ...groundAt(view.current, get().size, p.x, p.y), sx: x, sy: y, pose: view.current.pose };
  }, [get, local]);

  const badgeScope = useCallback((): ParentNode | null => {
    const pane = get().gl.domElement.parentElement;
    return pane?.closest('.v2-base') ?? pane;
  }, [get]);

  const gestures = useMemo(() => new Gestures({
    grip: (x, y) => hands.current.grip?.(ground(x, y)) ?? false,
    stream: (x, y) => hands.current.canStream?.(ground(x, y)) ?? hands.current.stream !== undefined,
    lift: (x, y) => hands.current.liftable?.(ground(x, y)) ?? false,
    badge: (x, y) => {
      const root = badgeScope();
      return root !== null && findSceneTap(root, x, y) !== null;
    },
  }), [hands, ground, badgeScope]);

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
        case 'pan': show(panned(view.current, g.dx, g.dy)); break;
        case 'fling': fling.current = { vx: g.vx, vy: g.vy }; break;
        case 'pinch': {
          const p = local(g.x, g.y);
          const { width, height } = get().size;
          const range = zoomRange(width, height, reach, view.current.pose);
          pull.current = pullAway(pull.current, view.current.zoom <= range.min * 1.001, g.factor);
          if (pull.current <= AWAY_AT && h.away) { pull.current = 1; h.away(); break; }
          show(pinched(view.current, { width, height }, range, { ...g, ...p }));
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
  }, [hands, ground, show, local, get, badgeScope, gestures]);

  useEffect(() => {
    const pane = get().gl.domElement.parentElement;
    if (!pane) return;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      goal.current = null;
      fling.current = { vx: 0, vy: 0 };
      pull.current = 1;
      landing.current = null;
      act(gestures.down(e.pointerId, e.clientX, e.clientY, e.timeStamp, e.target instanceof Element && e.target.closest('button') !== null));
    };
    const move = (e: PointerEvent) => { act(gestures.move(e.pointerId, e.clientX, e.clientY, e.timeStamp)); };
    const up = (e: PointerEvent) => { act(gestures.up(e.pointerId, e.clientX, e.clientY, e.timeStamp)); };
    const lost = (e: PointerEvent) => { act(gestures.cancel(e.pointerId)); };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      goal.current = null;
      landing.current = null;
      act([{ kind: 'pinch', factor: Math.exp(-e.deltaY * 0.0016), x: e.clientX, y: e.clientY, dx: 0, dy: 0 }]);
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
  }, [get, gestures, act]);

  useFrame((_, dt) => {
    act(gestures.tick(performance.now()));
    const seconds = Math.min(dt, 0.1);
    const down = landing.current;
    if (down) {
      const t = Math.min(1, (performance.now() - down.at) / LANDING_MS);
      show({ ...view.current, zoom: down.from + (down.to - down.from) * (1 - (1 - t) ** 3) });
      if (t === 1) landing.current = null;
    }
    const { vx, vy } = fling.current;
    if (Math.hypot(vx, vy) > STILL_PX_S) {
      const slow = Math.exp(-FRICTION * seconds);
      fling.current = show(panned(view.current, vx * seconds, vy * seconds)) ? { vx: vx * slow, vy: vy * slow } : { vx: 0, vy: 0 };
    }
    const moving = gestures.panning || Math.hypot(fling.current.vx, fling.current.vy) > STILL_PX_S;
    if (moving !== panning.current) { panning.current = moving; hands.current.panning?.(moving); }
    const want = toPose.current;
    if (view.current.pose !== want) {
      if (turn.current?.to !== want) turn.current = { from: view.current.pose, to: want, at: performance.now() };
      show({ ...view.current, pose: turning(turn.current.from, want, performance.now() - turn.current.at) });
    } else turn.current = null;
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

  return <OrthographicCamera ref={camera} makeDefault position={OFFSET} rotation={LOOK} zoom={opening} near={-300} far={600} />;
});

/** The first frame's look, isometric (`show` turns it from then on). */
const LOOK = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().lookAt(OFFSET, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
