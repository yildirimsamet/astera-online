import * as THREE from 'three';
import { GRID, type ResourceAmounts, type StoredResource } from '@astera/rules/base2d';
import { MEYDAN, fieldToWorld, type BaseSide } from '@astera/rules/siege2d';
import type { EngineFlameOptions, EngineFlameVariant } from '../vfx/engineFlames.js';
import type { LiveRaid } from './liveRaid.js';

/**
 * THE CARGO ROCKET IN THE RAID (owner 2026-12-04 L10 / C4; looks 2026-12-05). VFX brief:
 * - What happens: a dark cargo rocket drops out of the sky tail-first, lights its engine to brake, unfolds four legs and
 *   touches down in a dust blast; resource icons arc into it as buildings are looted; at the end it lights up and climbs away.
 * - Library: agy's heavy-lift lander (`ROCKET_MODEL`, B2f/B2h: weathered gunmetal, soot, heat tiles, grid fins, hazard
 *   hatch; owner 2026-12-08: the code-built one was "çok basit ve çirkin"), lit by the hulls' own sky (`spaceSkyCube`)
 *   with the hulls' cyan rim; dust/smoke/flash are the siege sheet's `DUST`, `SMOKE`, `SPIKES`.
 * - Why: the vertical burn and legs read "it landed to carry the loot home"; the icons make every hit's loot visible.
 * Pure numbers and the model; nothing here is read by the battle.
 */
/** Model units: the rocket is built `ROCKET_H` tall; it is drawn `SCALE` times that, to stand over the hulls (a Shield is 2.7 wide). */
export const ROCKET_H = 6;
export const SCALE = 0.9;
/** agy's model (`tools/v2-rocket.mjs`): its tail at y = 0, the `hatch` empty and four `leg_pivot_N` it animates. */
export const ROCKET_MODEL = '/assets/v2base/rocket/cargo_rocket.glb';
/** The cargo hatch (model units, the model's `hatch` empty), where the loot is pulled in. */
export const HATCH_H = 2.94;
/** The engine exit, where the flame starts (model units, the model's `flame` empty). */
export const FLAME_TOP = 0;
/**
 * Its exhaust (owner 2026-12-16: the cone was "çok amatörce"): the studio's volume flame the Yarık ships burn
 * (`src/vfx/engineFlames.ts`), in one of its recipes, as wide as the engine bell (model units).
 */
export const ROCKET_FLAME: { variant: EngineFlameVariant; radius: number } = { variant: 'cryo', radius: 0.22 };
/** The flame laid in the rocket's frame (nose +Y): at the engine exit, its exhaust (the flame's −Z) straight down. */
const FLAME_DOWN = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
/** Its one flame slot at `length` model units, full on (`seed` keeps two rockets' flames apart). */
export function rocketFlame(length: number, seed: number): EngineFlameOptions {
  return { variant: ROCKET_FLAME.variant, matrix: FLAME_DOWN, length, nozzleRadius: ROCKET_FLAME.radius, throttle: 1, seed };
}
/** The body's radius across its middle (model units). */
const BODY_R = 0.6;
export const DROP_H = 28;
export const DESCENT_S = 2.4;
export const IGNITION_S = 0.6;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (u: number): number => u * u * (3 - 2 * u);

/** How far in from the grid's edge it stands (tiles): its body on the deck, clear of the sunken road and of the build box. */
const INSET = 2.4;
/** Where it lands: in the strip of the edge nearest the first drop. */
export function rocketSpot(drop: { x: number; y: number }): { x: number; y: number } {
  const far = GRID.size - INSET;
  const edges = [drop.x, drop.y, GRID.size - drop.x, GRID.size - drop.y];
  const nearest = edges.indexOf(Math.min(...edges));
  if (nearest === 0) return { x: INSET, y: clamp(drop.y, 4, 38) };
  if (nearest === 1) return { x: clamp(drop.x, 4, 38), y: INSET };
  if (nearest === 2) return { x: far, y: clamp(drop.y, 4, 38) };
  return { x: clamp(drop.x, 4, 38), y: far };
}

/** How far to the attacker's left of the bridge it stands (tiles): the bridge is in the middle of the side, and the whole fleet comes over it. */
const BESIDE_BRIDGE = 6;
/** Where it lands in a raid: on the side the fleet came from (meydan plan 2026-12-06), to the left of its bridge, never in front of it (owner 2026-12-27). */
export const rocketSpotOf = (side: BaseSide): { x: number; y: number } => rocketSpot(fieldToWorld(side, MEYDAN.width / 2 - BESIDE_BRIDGE, 0));

/** `t` seconds since the descent began. */
export function descentAt(t: number): { h: number; burn: boolean; legs: number; landed: boolean } {
  const k = clamp(t / DESCENT_S, 0, 1);
  return {
    h: DROP_H * (1 - k) * (1 - k),
    burn: t >= DESCENT_S - 1.4 && t < DESCENT_S,
    legs: smooth(clamp((t - (DESCENT_S - 0.7)) / 0.5, 0, 1)),
    landed: t >= DESCENT_S,
  };
}

/** The camera is over the base before it comes down (owner 2026-12-31: it had landed unseen). */
export const LANDING_WAIT_S = 1;
/** `t` seconds since the siege began: null while it is still on its way. */
export const arrivalAt = (t: number): ReturnType<typeof descentAt> | null => (t < LANDING_WAIT_S ? null : descentAt(t - LANDING_WAIT_S));

/** `t` seconds since the liftoff began. */
export function liftoffAt(t: number): { h: number; burn: boolean; legs: number; gone: boolean } {
  const h = t < IGNITION_S ? 0 : 0.5 * 10 * (t - IGNITION_S) * (t - IGNITION_S);
  return { h, burn: true, legs: 1 - smooth(clamp((t - IGNITION_S) / 0.5, 0, 1)), gone: h > 45 };
}

/** Which building's which resource has grown since `prev`. */
export function lootGrowth(prev: Record<string, ResourceAmounts>, next: Record<string, ResourceAmounts>): { id: string; resource: StoredResource; amount: number }[] {
  const out: { id: string; resource: StoredResource; amount: number }[] = [];
  for (const [id, amounts] of Object.entries(next)) {
    for (const resource of Object.keys(amounts) as StoredResource[]) {
      const gained = (amounts[resource] ?? 0) - (prev[id]?.[resource] ?? 0);
      if (gained > 0) out.push({ id, resource, amount: gained });
    }
  }
  return out;
}

/** The rocket as the game moves it: its model under `root`, the hull mesh, the four leg pivots and the flame (kept apart). */
export interface Rocket { root: THREE.Group; hull: THREE.Mesh; legs: THREE.Object3D[]; flame: THREE.Group }

/** The soft dark under it: darker and wider as it comes down (`h` its height above the ground). */
export function shadowAt(h: number): { alpha: number; scale: number } {
  const near = 1 - clamp(h / DROP_H, 0, 1);
  return { alpha: 0.38 * near, scale: 0.6 + 0.4 * near };
}

/** The shadow's radius at full size: 1.25 body radii of the rocket as drawn at `scale` (the body radius is 0.42 × 1.4). */

/** The shadow's radius at full size: 1.25 body radii of the rocket as drawn at `scale`. */
export const shadowRadius = (scale: number): number => 1.25 * BODY_R * scale;

/** The rocket leaves when the siege is finished or the raid is over (the way out button ends the raid first). */
export function liftoffDue(live: Pick<LiveRaid, 'siege' | 'phase'>): boolean {
  return live.siege?.finished === true || live.phase === 'OVER';
}

/** A copy of agy's model (`ROCKET_MODEL`) as the game moves it: its own legs, stowed as the model ships them; a flame. */
export function rocketFrom(model: THREE.Object3D): Rocket {
  const copy = model.clone(true);
  const hull = copy.getObjectByName('cargo_rocket');
  if (!(hull instanceof THREE.Mesh)) throw new Error('the cargo rocket model has no cargo_rocket mesh');
  const legs = [0, 1, 2, 3].map((i) => {
    const pivot = copy.getObjectByName(`leg_pivot_${String(i)}`);
    if (!pivot) throw new Error(`the cargo rocket model has no leg_pivot_${String(i)}`);
    // Facing out from the body (pivot i stands at i × 90° round it); `setLegs` swings it about its own z.
    pivot.rotation.set(0, (-i * Math.PI) / 2, 0);
    return pivot;
  });
  const root = new THREE.Group();
  root.add(copy);
  // The flame's place, kept apart from the hull; `useRocketLook` lights the volume flame in it.
  const flame = new THREE.Group();
  flame.visible = false;
  const rocket = { root, hull, legs, flame };
  setLegs(rocket, 0);
  return rocket;
}

/** `k` 0 stowed up along the body, 1 deployed 35° out from straight down. */
export function setLegs(r: Pick<Rocket, 'legs'>, k: number): void {
  const tilt = THREE.MathUtils.degToRad(180 + (35 - 180) * k);
  for (const leg of r.legs) leg.rotation.z = tilt;
}

