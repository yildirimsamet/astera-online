import type { BaseSide } from '@astera/rules/siege2d';

/**
 * THE BASE'S CAMERA AS NUMBERS (owner 2026-12-09: a true 3D camera, "normal 3 boyutlu oyunlarda nasılsa öyle"). A
 * perspective eye at a `Pose`: turned `yaw` round the up axis (the screen's right runs (cos yaw, −sin yaw) over the
 * ground) and `pitch` down from the horizon, looking at a point of the ground (`View` x, z) from as far back as makes a
 * tile there `zoom` pixels across. The flat ground recedes to the horizon as in any 3D game; a finger's pixel and the
 * ground under it are one ray apart. The base opens isometric (`ISO`); a battle's field is seen from its own tactical
 * pose (savaş kalbi §10.3 A).
 */
export interface Pose { yaw: number; pitch: number }
export interface View { x: number; z: number; zoom: number; pose: Pose }
interface Size { width: number; height: number }

/** Isometric: 45° round, the true-isometric 35.26° down. */
export const ISO: Pose = { yaw: Math.PI / 4, pitch: Math.atan(1 / Math.SQRT2) };
/** How steeply a field is looked down on: the fleets' rows read, the 3D hulls still show their sides (prototype 2026-12-08). */
const TACTICAL_PITCH = Math.PI / 3;
const TACTICAL: Record<BaseSide, Pose> = {
  S: { yaw: 0, pitch: TACTICAL_PITCH }, E: { yaw: Math.PI / 2, pitch: TACTICAL_PITCH },
  N: { yaw: Math.PI, pitch: TACTICAL_PITCH }, W: { yaw: -Math.PI / 2, pitch: TACTICAL_PITCH },
};

/**
 * A field seen square on: its depth runs up the screen with the attacker's strip at the bottom and the home strip at the
 * top, its width left to right (savaş kalbi §10.3 A; Clash Royale's portrait arena).
 */
export const tacticalPose = (side: BaseSide): Pose => TACTICAL[side];

/** `k` of the way from one pose to another, turning the short way round. */
export function turnedToward(from: Pose, to: Pose, k: number): Pose {
  if (k >= 1) return to;
  const turn = to.yaw - from.yaw;
  const short = turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));
  return { yaw: from.yaw + short * k, pitch: from.pitch + (to.pitch - from.pitch) * k };
}

/** How long the camera takes to turn to a new pose. */
export const TURN_MS = 700;

/** Where a turn from one pose to another stands `ms` after it began: eased out of the old angle and into the new. */
export function turning(from: Pose, to: Pose, ms: number): Pose {
  const t = Math.min(1, Math.max(0, ms / TURN_MS));
  return t >= 1 ? to : turnedToward(from, to, t * t * (3 - 2 * t));
}

/** From the ground's point under the camera back towards the camera: its eye sits along this. */
export const backOf = (pose: Pose): { x: number; y: number; z: number } =>
  ({ x: Math.sin(pose.yaw) * Math.cos(pose.pitch), y: Math.sin(pose.pitch), z: Math.cos(pose.yaw) * Math.cos(pose.pitch) });

const ISO_BACK = backOf(ISO);
/**
 * How much of the painted base shows right now (`paintedSeen` of the camera's pose), kept by the camera each time it
 * moves and read by the painted art's shaders as a uniform, so a turn fades it without a render.
 */
export const PAINTED_SEEN = { value: 1 };
/**
 * How much of the painted base (pictures drawn for the isometric angle: buildings, rocks) is shown, seen from `back`
 * (the camera's back direction): whole at `ISO`, fading out over the first part of a turn, gone on every field.
 */
export function paintedSeen(back: { x: number; y: number; z: number }): number {
  const near = back.x * ISO_BACK.x + back.y * ISO_BACK.y + back.z * ISO_BACK.z;
  const t = Math.min(1, Math.max(0, (near - 0.82) / 0.17));
  return t * t * (3 - 2 * t);
}

/** The base and its siege turn under two fingers; a field seen square on (`tacticalPose`) never does (owner 2026-12-08). */
export const turnable = (pose: Pose): boolean => Math.abs(pose.pitch - ISO.pitch) < 1e-6;

/** How far towards its new look (the base's own, 1, or a field's battle grade, 0) the ground's grade goes in `ms`. */
export function gradeStep(value: number, base: boolean, ms: number): number {
  const step = ms / TURN_MS;
  return base ? Math.min(1, value + step) : Math.max(0, value - step);
}
/** The ground's grade now (`gradeStep`), kept by the camera and read by the ground's shader as a uniform. */
export const BASE_GRADE = { value: 1 };

/**
 * The view turned by `turn` (radians, clockwise on screen, as `Gestures` measures a twist) round the screen point
 * (x, y): the ground there stays under it and the rest goes round with the fingers.
 */
export function twisted(view: View, size: Size, turn: number, x: number, y: number): View {
  const held = groundAt(view, size, x, y);
  const next: View = { ...view, pose: { yaw: view.pose.yaw + turn, pitch: view.pose.pitch } };
  const now = groundAt(next, size, x, y);
  return { ...next, x: next.x + held.wx - now.wx, z: next.z + held.wz - now.wz };
}

/** The eye's field of view, top to bottom (degrees): a strategy game's narrow lens, the ground flat and receding. */
export const FOV_Y = 40;
const TAN = Math.tan(((FOV_Y / 2) * Math.PI) / 180);
/** The lowest look over the ground and the steepest (straight down), owner 2026-12-09. */
export const MIN_PITCH = (8 * Math.PI) / 180;
export const MAX_PITCH = Math.PI / 2;
/** Close in, the eye stays this high (tiles), above the roofs: the lowest tilt rises as the camera comes in. */
export const MIN_EYE = 6;
/** A finger above the horizon reads the ground as if its ray dipped this little (a far point ahead, never behind). */
const SKY_DIP = Math.tan((1.5 * Math.PI) / 180);

interface Vec { x: number; y: number; z: number }
const dot = (a: Vec, b: Vec): number => a.x * b.x + a.y * b.y + a.z * b.z;

/** How far the eye is from the point it looks at: a tile there is `zoom` pixels across. */
export const distanceOf = (view: View, size: Size): number => size.height / (2 * view.zoom * TAN);

/** The eye's place. */
export function eyeOf(view: View, size: Size): Vec {
  const back = backOf(view.pose), d = distanceOf(view, size);
  return { x: view.x + back.x * d, y: back.y * d, z: view.z + back.z * d };
}

/** The eye's own axes: right and up on the screen, and back out of it. Well made straight down too (no lookAt). */
export function eyeAxes(pose: Pose): { right: Vec; up: Vec; back: Vec } {
  const back = backOf(pose);
  const right = { x: Math.cos(pose.yaw), y: 0, z: -Math.sin(pose.yaw) };
  const up = { x: back.y * right.z - back.z * right.y, y: back.z * right.x - back.x * right.z, z: back.x * right.y - back.y * right.x };
  return { right, up, back };
}

/** The ground under a point of the screen (pixels from its top left); above the horizon, a far point in that direction. */
export function groundAt(view: View, size: Size, x: number, y: number): { wx: number; wz: number } {
  const { right, up, back } = eyeAxes(view.pose);
  const half = size.height / 2;
  const a = ((x - size.width / 2) / half) * TAN, b = ((size.height / 2 - y) / half) * TAN;
  const ray = { x: right.x * a + up.x * b - back.x, y: right.y * a + up.y * b - back.y, z: right.z * a + up.z * b - back.z };
  const flat = Math.hypot(ray.x, ray.z);
  const fall = Math.min(ray.y, -SKY_DIP * flat);
  const eye = eyeOf(view, size);
  const k = eye.y / -fall;
  return { wx: eye.x + ray.x * k, wz: eye.z + ray.z * k };
}

/** Where a point of the world is on the screen (pixels from its top left). */
export function screenOf(view: View, size: Size, at: Vec): { x: number; y: number } {
  const { right, up, back } = eyeAxes(view.pose);
  const eye = eyeOf(view, size);
  const v = { x: at.x - eye.x, y: at.y - eye.y, z: at.z - eye.z };
  const deep = -dot(v, back);
  const half = size.height / 2;
  return { x: size.width / 2 + (dot(v, right) / (deep * TAN)) * half, y: half - (dot(v, up) / (deep * TAN)) * half };
}

/**
 * The point `height` tiles up on the same ray as a ground reading: where a flying hull is when its picture is under
 * the finger. The ground reading of that finger lies beyond it, away from the eye.
 */
export function atHeight(ground: { wx: number; wz: number }, height: number, eye: Vec): { wx: number; wz: number } {
  const k = height / eye.y;
  return { wx: ground.wx + (eye.x - ground.wx) * k, wz: ground.wz + (eye.z - ground.wz) * k };
}

/** The line of sight of a finger on the ground: from that point up to the eye, one unit long. */
export function sightOf(at: { wx: number; wz: number; eye: Vec }): Vec {
  const x = at.eye.x - at.wx, y = at.eye.y, z = at.eye.z - at.wz;
  const d = Math.hypot(x, y, z);
  return { x: x / d, y: y / d, z: z / d };
}

/** The view moved so the ground under (x, y) comes to (x + dx, y + dy). */
function carried(view: View, size: Size, held: { wx: number; wz: number }, x: number, y: number): View {
  const now = groundAt(view, size, x, y);
  return { ...view, x: view.x + held.wx - now.wx, z: view.z + held.wz - now.wz };
}

/** The ground under (x, y) carried (dx, dy) pixels with the finger. */
export function panned(view: View, size: Size, x: number, y: number, dx: number, dy: number): View {
  return carried(view, size, groundAt(view, size, x, y), x + dx, y + dy);
}

/** Two fingers: what was between them stays between them. */
export function pinched(view: View, size: Size, range: { min: number; max: number }, by: { factor: number; x: number; y: number; dx: number; dy: number }): View {
  const zoom = Math.min(range.max, Math.max(range.min, view.zoom * by.factor));
  return carried({ ...view, zoom }, size, groundAt(view, size, by.x, by.y), by.x + by.dx, by.y + by.dy);
}

/**
 * The nearest zoom in [lo, hi] at which every one of `points` is on the screen of a camera looking at (x, z) from
 * `pose` (only top to bottom when `across` is false); `lo` if none fits. Perspective makes near ground bigger than
 * far, so a fit is found by projection.
 */
export function fitZoom(at: { x: number; z: number }, pose: Pose, size: Size, points: readonly Vec[], lo: number, hi: number, across = true): number {
  const fits = (zoom: number) => points.every((p) => {
    const s = screenOf({ x: at.x, z: at.z, zoom, pose }, size, p);
    return (!across || (s.x >= 0 && s.x <= size.width)) && s.y >= 0 && s.y <= size.height;
  });
  if (fits(hi)) return hi;
  let best = lo, a = lo, c = hi;
  for (let step = 0; step < 40; step++) {
    const m = (a + c) / 2;
    if (fits(m)) { best = m; a = m; } else c = m;
  }
  return best;
}

/** The lowest tilt allowed this close in: `MIN_PITCH`, or higher so the eye keeps `MIN_EYE` above the ground. */
const lowest = (view: View, size: Size): number => Math.max(MIN_PITCH, Math.asin(Math.min(1, MIN_EYE / distanceOf(view, size))));

/** The view with its tilt held inside what is allowed at its nearness. */
export function steady(view: View, size: Size): View {
  const pitch = Math.min(MAX_PITCH, Math.max(lowest(view, size), view.pose.pitch));
  return pitch === view.pose.pitch ? view : { ...view, pose: { yaw: view.pose.yaw, pitch } };
}

/**
 * The base's tilt follows its zoom (owner 2026-12-09 evening, A; as Civilization and Anno): far out it looks steeply
 * down at the whole base, at the opening from the isometric angle, closest in low over the roofs. Even steps of
 * log-zoom, so it changes as smoothly as the pinch.
 */
export const FAR_PITCH = Math.PI / 3;
export const NEAR_PITCH = Math.PI / 9;
export function pitchAt(zoom: number, range: { min: number; start: number; max: number }): number {
  const part = (a: number, b: number) => Math.min(1, Math.max(0, (Math.log(zoom) - Math.log(a)) / (Math.log(b) - Math.log(a))));
  return zoom <= range.start
    ? FAR_PITCH + (ISO.pitch - FAR_PITCH) * part(range.min, range.start)
    : ISO.pitch + (NEAR_PITCH - ISO.pitch) * part(range.start, range.max);
}

/** A turn let go settles on the nearest of the base's four corners (owner 2026-12-09 evening, A). */
const QUARTER = Math.PI / 2;
export const quarterTurn = (spin: number): number => Math.round(spin / QUARTER) * QUARTER;
/** Which corner a turn faces, 0–3 round from the first. */
export const quarterOf = (spin: number): number => ((Math.round(spin / QUARTER) % 4) + 4) % 4;
