import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRID, type ResourceAmounts, type StoredResource } from '@astera/rules/base2d';
import { splitCommands } from '@astera/rules/siege2d';
import type { CrowdBlock } from './crowd.js';
import type { LiveRaid } from './liveRaid.js';

/**
 * THE CARGO ROCKET IN THE RAID (owner 2026-12-04 L10 / C4; looks 2026-12-05). VFX brief:
 * - What happens: a dark cargo rocket drops out of the sky tail-first, lights its engine to brake, unfolds four legs and
 *   touches down in a dust blast; resource icons arc into it as buildings are looted; at the end it lights up and climbs away.
 * - Library: no rocket model fits (Synty's are toy-like), so the hull is built from simple shapes in code, lit by the
 *   hulls' own sky (`spaceSkyCube`) with the hulls' cyan rim; dust/smoke/flash are the siege sheet's `DUST`, `SMOKE`, `SPIKES`.
 * - Why: the vertical burn and legs read "it landed to carry the loot home"; the icons make every hit's loot visible.
 * Pure numbers and the model; nothing here is read by the battle.
 */
/** Model units: the rocket is built `ROCKET_H` tall; it is drawn `SCALE` times that, to stand over the doubled hulls (a Shield is 5.5 wide). */
export const ROCKET_H = 6;
export const SCALE = 1.5;
export const SKIRT_H = 0.4;
export const DROP_H = 28;
export const DESCENT_S = 2.4;
export const IGNITION_S = 0.6;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const smooth = (u: number): number => u * u * (3 - 2 * u);

/** Where it lands: the middle of the 3-tile strip of the edge nearest the first drop. */
export function rocketSpot(drop: { x: number; y: number }): { x: number; y: number } {
  const far = GRID.size - 1.5;
  const edges = [drop.x, drop.y, GRID.size - drop.x, GRID.size - drop.y];
  const nearest = edges.indexOf(Math.min(...edges));
  if (nearest === 0) return { x: 1.5, y: clamp(drop.y, 4, 38) };
  if (nearest === 1) return { x: clamp(drop.x, 4, 38), y: 1.5 };
  if (nearest === 2) return { x: far, y: clamp(drop.y, 4, 38) };
  return { x: clamp(drop.x, 4, 38), y: far };
}

/** The ground it stands on, as the crowd must keep clear of it: a square as wide as the rocket's legs, centred on the spot. */
export function rocketBlock(live: Pick<LiveRaid, 'drops'>): CrowdBlock | null {
  const first = splitCommands(live.drops).ships[0];
  if (!first) return null;
  const spot = rocketSpot(first);
  const size = 2 * SCALE;
  return { x: spot.x - size / 2, y: spot.y - size / 2, size };
}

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

/** `t` seconds since the liftoff began. */
export function liftoffAt(t: number): { h: number; burn: boolean; legs: number; gone: boolean } {
  const h = t < IGNITION_S ? 0 : 0.5 * 10 * (t - IGNITION_S) * (t - IGNITION_S);
  return { h, burn: true, legs: 1 - smooth(clamp((t - IGNITION_S) / 0.5, 0, 1)), gone: h > 45 };
}

interface Spot { x: number; y: number; h: number }
/** One loot icon on its flight, `t` 0..1: it gathers speed and arcs over the straight way. */
export function iconAt(from: Spot, to: Spot, t: number): Spot {
  const k = t * t;
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, h: from.h + (to.h - from.h) * k + 2.5 * 4 * t * (1 - t) };
}

/** Which building's which resource has grown since `prev`. */
export function lootGrowth(prev: Record<string, ResourceAmounts>, next: Record<string, ResourceAmounts>): { id: string; resource: StoredResource }[] {
  const out: { id: string; resource: StoredResource }[] = [];
  for (const [id, amounts] of Object.entries(next)) {
    for (const resource of Object.keys(amounts) as StoredResource[]) {
      if ((amounts[resource] ?? 0) > (prev[id]?.[resource] ?? 0)) out.push({ id, resource });
    }
  }
  return out;
}

export interface Rocket { root: THREE.Group; body: THREE.BufferGeometry; legs: THREE.Object3D[]; flame: THREE.Mesh }

const SEGMENTS = 24;
const tube = (rTop: number, rBottom: number, from: number, to: number, open = false): THREE.BufferGeometry =>
  new THREE.CylinderGeometry(rTop, rBottom, to - from, SEGMENTS, 1, open).translate(0, (from + to) / 2, 0);

const FLAME_TOP = SKIRT_H - 0.22;
/** Dark gunmetal rocket, y up, tiles, nose up, legs stowed. Its parts are one geometry in three material groups: 0 gunmetal, 1 black, 2 cyan neon. */
export function buildRocket(): Rocket {
  const ogive = Array.from({ length: 10 }, (_, i) => {
    const u = i / 9;
    return new THREE.Vector2(0.42 * Math.sqrt(1 - u * u), 5.25 + 0.75 * u);
  });
  const metal = [tube(0.42, 0.42, 0.7, 4.9), new THREE.LatheGeometry(ogive, SEGMENTS)];
  const black: THREE.BufferGeometry[] = [tube(0.42, 0.46, SKIRT_H, 0.7), tube(0.43, 0.43, 4.9, 5.25)];
  for (const a of [45, 135, 225, 315]) {
    const rad = THREE.MathUtils.degToRad(a);
    black.push(new THREE.BoxGeometry(0.32, 0.03, 0.26).translate(0.42 + 0.16, 0, 0).rotateY(-rad).translate(0, 4.7, 0));
  }
  for (let i = 0; i < 3; i++) {
    const rad = (i * 2 * Math.PI) / 3;
    black.push(new THREE.CylinderGeometry(0.07, 0.12, 0.22, 12, 1, true).translate(Math.cos(rad) * 0.17, SKIRT_H - 0.11, Math.sin(rad) * 0.17));
  }
  const neon = [tube(0.425, 0.425, 1.0 - 0.015, 1.0 + 0.015), tube(0.425, 0.425, 4.88 - 0.015, 4.88 + 0.015)];
  // One geometry, one group per material: 0 gunmetal, 1 black, 2 cyan neon.
  const body = mergeGeometries([metal, black, neon].map((set) => mergeGeometries(set, false)), true);

  const root = new THREE.Group();
  root.add(new THREE.Mesh(body));
  const legs = [0, 90, 180, 270].map((deg) => {
    const pivot = new THREE.Object3D();
    const rad = THREE.MathUtils.degToRad(deg);
    pivot.position.set(Math.cos(rad) * 0.42, 0.9, Math.sin(rad) * 0.42);
    pivot.rotation.y = -rad;
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.1, 0.05).translate(0, -0.55, 0)));
    root.add(pivot);
    return pivot;
  });
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.32, 1, 16, 1, true).translate(0, -0.5, 0));
  flame.visible = false;
  const rocket = { root, body, legs, flame };
  setLegs(rocket, 0);
  return rocket;
}

/** `k` 0 stowed up along the body, 1 deployed 35° out from straight down. */
export function setLegs(r: Pick<Rocket, 'legs'>, k: number): void {
  const tilt = THREE.MathUtils.degToRad(180 + (35 - 180) * k);
  for (const leg of r.legs) leg.rotation.z = tilt;
}

export { FLAME_TOP };
