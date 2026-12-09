import type { BaseSide } from '@astera/rules/siege2d';

/**
 * THE BASE'S CAMERA AS NUMBERS. Orthographic, at a `Pose`: turned `yaw` round the up axis (the screen's right runs
 * (cos yaw, −sin yaw) over the ground, its "down" (sin yaw, cos yaw)) and `pitch` down from the horizon, so a finger's
 * place on the screen and the ground under it are two sums apart. The base is seen isometric (`ISO`, its painted art
 * is drawn for that angle); a battle's field is seen from its own tactical pose (savaş kalbi §10.3 A).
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

/**
 * How much the ground keeps the base's own colours (1) rather than the battle's grade (0): by the camera's tilt only, so
 * a base turned any way round keeps its look and only a field's steep look takes the grade.
 */
export function baseGrade(pose: Pose): number {
  const t = Math.min(1, Math.max(0, (TACTICAL_PITCH - pose.pitch) / (TACTICAL_PITCH - ISO.pitch)));
  return t * t * (3 - 2 * t);
}
/** `baseGrade` of the camera's pose now, kept by the camera and read by the ground's shader as a uniform. */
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

/** Where on the ground a screen step of (dx, dy) pixels leads, at `zoom` pixels a tile. */
function step(dx: number, dy: number, zoom: number, pose: Pose): { wx: number; wz: number } {
  const across = dx / zoom;
  const deep = dy / (zoom * Math.sin(pose.pitch));
  const c = Math.cos(pose.yaw), s = Math.sin(pose.yaw);
  return { wx: across * c + deep * s, wz: deep * c - across * s };
}

/** The ground under a point of the screen (pixels from its top left). */
export function groundAt(view: View, size: Size, x: number, y: number): { wx: number; wz: number } {
  const s = step(x - size.width / 2, y - size.height / 2, view.zoom, view.pose);
  return { wx: view.x + s.wx, wz: view.z + s.wz };
}

/**
 * The point of the plane `height` tiles up under the same finger: where a flying hull is when its picture is under it.
 * The ground reading of that finger is the hull's shadow, height / tan(pitch) short towards the camera.
 */
export function atHeight(ground: { wx: number; wz: number }, height: number, pose: Pose): { wx: number; wz: number } {
  const run = height / Math.tan(pose.pitch);
  return { wx: ground.wx + run * Math.sin(pose.yaw), wz: ground.wz + run * Math.cos(pose.yaw) };
}

/** The ground carried (dx, dy) pixels with the finger. */
export function panned(view: View, dx: number, dy: number): View {
  const s = step(dx, dy, view.zoom, view.pose);
  return { ...view, x: view.x - s.wx, z: view.z - s.wz };
}

/** Two fingers: what was between them stays between them. */
export function pinched(view: View, size: Size, range: { min: number; max: number }, by: { factor: number; x: number; y: number; dx: number; dy: number }): View {
  const zoom = Math.min(range.max, Math.max(range.min, view.zoom * by.factor));
  const held = groundAt(view, size, by.x, by.y);
  const now = groundAt({ ...view, zoom }, size, by.x + by.dx, by.y + by.dy);
  return { x: view.x + held.wx - now.wx, z: view.z + held.wz - now.wz, zoom, pose: view.pose };
}
