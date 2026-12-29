/**
 * COMMANDER 3×6 RUNWAY KINEMATICS (Faz 1.4 — owner 2026-12-28).
 *
 * Pure deterministic animation math for the Commander Ship on its 3×6 (`6×3`, rotatable) runway pad:
 *   - Takeoff: IGNITION (0..0.5s) -> ROLL along the 6-tile strip (0.5..1.9s, nose rotates up) -> CLIMB (1.9..3.6s).
 *   - Landing (exact reverse): APPROACH glide (0..1.5s, flare) -> TOUCHDOWN (1.5..1.8s) -> DECEL along strip (1.8..2.6s) -> ALIGN turntable (2.6..3.2s).
 *
 * Zero Three.js runtime allocations, 100% pure & unit-tested; `PadCommander.tsx` will bind the real GLB mesh to these poses
 * once the owner's 4 models (`command_pad.glb`, `commander_{akinci,hisar,kilavuz}.glb`) land.
 */

import type { CommanderHull } from '@astera/rules/base2d';

export const RUNWAY_LENGTH = 6;
export const RUNWAY_WIDTH = 3;

export const COMMANDER_PORTRAIT: Readonly<Record<CommanderHull, string>> = {
  AKINCI: '/assets/v2base/commander/commander_akinci.webp',
  HISAR: '/assets/v2base/commander/commander_hisar.webp',
  KILAVUZ: '/assets/v2base/commander/commander_kilavuz.webp',
};
/** Height of the armored runway deck above terrain y = 0. */
export const RUNWAY_DECK_Y = 0.16;
/** Tail parking point along the 6-tile strip (localX ∈ [-3, +3], nose facing +X, stern & idling flames clear of blast deflector). */
export const PARK_LOCAL_X = -0.55;
const LIFTOFF_LOCAL_X = 2.4;

const IGNITION_END = 0.5;
const ROLL_END = 1.9;
export const TAKEOFF_TOTAL_S = 3.6;

const APPROACH_END = 1.5;
const TOUCHDOWN_END = 1.8;
const DECEL_END = 2.6;
export const LANDING_TOTAL_S = 3.2;

const MAX_SHADOW_H = 26;
const DEG = Math.PI / 180;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (u: number): number => u * u * (3 - 2 * u);

export type TakeoffPhase = 'PARKED' | 'IGNITION' | 'ROLL' | 'CLIMB' | 'GONE';
export type LandingPhase = 'APPROACH' | 'TOUCHDOWN' | 'DECEL' | 'ALIGN' | 'PARKED';

export interface RunwayPose {
  /** Position along the 6-tile runway axis (-3 = tail, +3 = departure end). */
  localX: number;
  /** Altitude above the runway deck (tiles). */
  y: number;
  /** Nose pitch in radians (+ = nose up, - = nose down). */
  pitch: number;
  /** Heading relative to runway +X axis in radians (0 = +X, π = -X). */
  yaw: number;
  /** Engine throttle 0..1 (drives volume engine flame). */
  throttle: number;
  /** Reverse thruster burn flag during braking roll. */
  reverseBurn: boolean;
  /** Landing gear extension 0 (stowed) .. 1 (deployed). */
  gear: number;
  /** True once takeoff has cleared the scene. */
  gone: boolean;
  /** True once landing wheels have touched the runway. */
  touched: boolean;
  /** True once landing & turntable align are complete. */
  landed: boolean;
}

export interface TakeoffSample extends RunwayPose {
  phase: TakeoffPhase;
}

export interface LandingSample extends RunwayPose {
  phase: LandingPhase;
}

export function parkedPose(): TakeoffSample {
  return {
    phase: 'PARKED',
    localX: PARK_LOCAL_X,
    y: 0,
    pitch: 0,
    yaw: 0,
    throttle: 0,
    reverseBurn: false,
    gear: 1,
    gone: false,
    touched: true,
    landed: true,
  };
}

/** `t` seconds since takeoff began on raid launch. */
export function takeoffAt(t: number): TakeoffSample {
  if (t <= 0) return parkedPose();
  if (t < IGNITION_END) {
    const u = clamp(t / IGNITION_END, 0, 1);
    return {
      phase: 'IGNITION',
      localX: PARK_LOCAL_X,
      y: 0,
      pitch: 0,
      yaw: 0,
      throttle: 0.85 * smooth(u),
      reverseBurn: false,
      gear: 1,
      gone: false,
      touched: true,
      landed: false,
    };
  }
  if (t < ROLL_END) {
    const u = clamp((t - IGNITION_END) / (ROLL_END - IGNITION_END), 0, 1);
    // Constant acceleration down the runway: s = d * u^2
    const localX = PARK_LOCAL_X + (LIFTOFF_LOCAL_X - PARK_LOCAL_X) * u * u;
    // Nose rotation starts smoothly in the last 25% of the roll
    const rotU = clamp((u - 0.75) / 0.25, 0, 1);
    return {
      phase: 'ROLL',
      localX,
      y: 0,
      pitch: 16 * DEG * smooth(rotU),
      yaw: 0,
      throttle: 1,
      reverseBurn: false,
      gear: 1,
      gone: false,
      touched: true,
      landed: false,
    };
  }
  const dt = t - ROLL_END;
  const climbSpan = TAKEOFF_TOTAL_S - ROLL_END;
  const u = clamp(dt / climbSpan, 0, 1);
  // Continuous horizontal velocity from roll end: v_end = 2 * (LIFTOFF - PARK) / (ROLL_END - IGNITION_END)
  const vEnd = (2 * (LIFTOFF_LOCAL_X - PARK_LOCAL_X)) / (ROLL_END - IGNITION_END);
  const localX = LIFTOFF_LOCAL_X + vEnd * dt + 4.5 * dt * dt;
  const y = 32 * Math.pow(u, 1.85);
  const pitch = (16 + 12 * smooth(clamp(u / 0.5, 0, 1))) * DEG;
  const gear = 1 - smooth(clamp(dt / 0.6, 0, 1));
  const gone = t >= TAKEOFF_TOTAL_S;
  return {
    phase: gone ? 'GONE' : 'CLIMB',
    localX,
    y,
    pitch,
    yaw: 0,
    throttle: 1,
    reverseBurn: false,
    gear,
    gone,
    touched: false,
    landed: false,
  };
}

/** `t` seconds since return approach began on raid homecoming (reverse down the runway + turntable align). */
export function landingAt(t: number): LandingSample {
  if (t <= 0) {
    return {
      phase: 'APPROACH',
      localX: 18,
      y: 24,
      pitch: -12 * DEG,
      yaw: Math.PI,
      throttle: 0.45,
      reverseBurn: false,
      gear: 0,
      gone: false,
      touched: false,
      landed: false,
    };
  }
  if (t < APPROACH_END) {
    const u = clamp(t / APPROACH_END, 0, 1);
    // Decelerating glide from +18 -> +2.6 heading -X (yaw = π)
    const localX = 18 - (18 - (LIFTOFF_LOCAL_X + 0.2)) * Math.pow(u, 0.88);
    const y = 24 * Math.pow(1 - u, 2) + 0.35 * (1 - smooth(clamp((u - 0.85) / 0.15, 0, 1)));
    // Nose-down glide (-12°), flaring to +6° in the final 0.4s before touchdown
    const flareU = clamp((u - 0.72) / 0.28, 0, 1);
    const pitch = (-12 + 18 * smooth(flareU)) * DEG;
    const gear = smooth(clamp((u - 0.45) / 0.35, 0, 1));
    return {
      phase: 'APPROACH',
      localX,
      y,
      pitch,
      yaw: Math.PI,
      throttle: 0.45 - 0.2 * u,
      reverseBurn: false,
      gear,
      gone: false,
      touched: false,
      landed: false,
    };
  }
  if (t < TOUCHDOWN_END) {
    const u = clamp((t - APPROACH_END) / (TOUCHDOWN_END - APPROACH_END), 0, 1);
    const localX = (LIFTOFF_LOCAL_X + 0.2) - 0.6 * u;
    const y = 0.2 * (1 - smooth(u));
    const pitch = 6 * DEG * (1 - smooth(u));
    return {
      phase: 'TOUCHDOWN',
      localX,
      y,
      pitch,
      yaw: Math.PI,
      throttle: 0.2,
      reverseBurn: true,
      gear: 1,
      gone: false,
      touched: true,
      landed: false,
    };
  }
  if (t < DECEL_END) {
    const u = clamp((t - TOUCHDOWN_END) / (DECEL_END - TOUCHDOWN_END), 0, 1);
    // Smooth quadratic deceleration from +2.0 -> PARK_LOCAL_X (-1.6)
    const startX = LIFTOFF_LOCAL_X - 0.4;
    const easeOut = 1 - (1 - u) * (1 - u);
    const localX = startX + (PARK_LOCAL_X - startX) * easeOut;
    return {
      phase: 'DECEL',
      localX,
      y: 0,
      pitch: 0,
      yaw: Math.PI,
      throttle: 0.1 * (1 - u),
      reverseBurn: u < 0.85,
      gear: 1,
      gone: false,
      touched: true,
      landed: false,
    };
  }
  if (t < LANDING_TOTAL_S) {
    const u = clamp((t - DECEL_END) / (LANDING_TOTAL_S - DECEL_END), 0, 1);
    // Crisp 180° turntable pivot back to takeoff-ready +X heading
    return {
      phase: 'ALIGN',
      localX: PARK_LOCAL_X,
      y: 0,
      pitch: 0,
      yaw: Math.PI * (1 - smooth(u)),
      throttle: 0,
      reverseBurn: false,
      gear: 1,
      gone: false,
      touched: true,
      landed: false,
    };
  }
  return { ...parkedPose(), phase: 'PARKED', landed: true };
}

/**
 * Transforms local runway pose into Three.js world space, respecting quarter-turn (`turned: true`).
 * Matches `BaseScene` (`makeRotationY(Math.PI / 2)`): turning rotates local `+X` (runway departure) onto world `-Z`.
 */
export function runwayWorldPose(
  pad: { wx: number; wz: number; turned?: boolean | undefined },
  pose: Pick<RunwayPose, 'localX' | 'y' | 'pitch' | 'yaw'>,
): { x: number; y: number; z: number; rotY: number; rotX: number } {
  const turned = pad.turned === true;
  const x = turned ? pad.wx : pad.wx + pose.localX;
  const z = turned ? pad.wz - pose.localX : pad.wz;
  const baseYaw = turned ? Math.PI / 2 : 0;
  return {
    x,
    y: RUNWAY_DECK_Y + pose.y,
    z,
    rotY: baseYaw + pose.yaw,
    rotX: pose.pitch,
  };
}

/** Crisp grounded contact shadow under the ship as it lifts off or flares in. */
export function runwayShadowAt(h: number): { alpha: number; scale: number } {
  const near = 1 - clamp(h / MAX_SHADOW_H, 0, 1);
  return { alpha: 0.42 * near, scale: 0.55 + 0.45 * near };
}
