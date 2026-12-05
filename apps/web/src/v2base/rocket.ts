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
/** Every radius is the first, pencil-thin build times this (manager review 2026-12-05). */
const R = 1.4;

/** The skin: steel panels with seams, an engine band, a hazard stripe, vents, a registry mark and soot. Null where there is no canvas. */
export function hullTexture(): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const W = 512, H = 1024;
  const y = (v: number): number => H * (1 - v); // v 0 is the bottom of the hull
  ctx.fillStyle = '#6f7a88';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#2b313a';
  for (let x = 0; x < W; x += 64) ctx.fillRect(x, 0, 1, H);
  for (let row = 0; row < H; row += 128) ctx.fillRect(0, row, W, 1);
  for (let row = 0; row < H; row += 256) ctx.fillRect(0, row, W, 2);
  ctx.fillStyle = '#15181d';
  ctx.fillRect(0, y(0.12), W, y(0.08) - y(0.12));
  ctx.fillRect(0, y(0.87), W, y(0.84) - y(0.87));
  // Hazard band, 45 degree stripes 14 px wide.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y(0.73), W, y(0.7) - y(0.73));
  ctx.clip();
  ctx.fillStyle = '#d8a21c';
  ctx.fillRect(0, y(0.73), W, y(0.7) - y(0.73));
  ctx.fillStyle = '#15181d';
  for (let x = -64; x < W + 64; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, y(0.7));
    ctx.lineTo(x + 14, y(0.7));
    ctx.lineTo(x + 14 + (y(0.7) - y(0.73)), y(0.73));
    ctx.lineTo(x + (y(0.7) - y(0.73)), y(0.73));
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#1d2229';
  for (let i = 0; i < 6; i++) ctx.fillRect((i + 0.5) * (W / 6) - 5, y(0.18) - 13, 10, 26);
  // Registry mark on one side: three bars and the text, turned a quarter.
  ctx.fillStyle = 'rgba(201, 209, 219, 0.7)';
  for (let i = 0; i < 3; i++) ctx.fillRect(W * 0.46 + i * 6, y(0.62), 4, 40);
  ctx.save();
  ctx.translate(W * 0.5, y(0.46));
  ctx.rotate(Math.PI / 2);
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AST-01', 0, 0);
  ctx.restore();
  // Soot and dirt, the same every time, thicker toward the engines.
  let seed = 20261205;
  const next = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 60; i++) {
    const near = next() * next();
    ctx.fillStyle = `rgba(10, 10, 12, ${String(0.06 + next() * 0.06)})`;
    const r = 4 + next() * 26;
    ctx.beginPath();
    ctx.ellipse(next() * W, y(near * 0.6), r, r * (0.6 + next() * 0.8), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The soft dark under it: darker and wider as it comes down (`h` its height above the ground). */
export function shadowAt(h: number): { alpha: number; scale: number } {
  const near = 1 - clamp(h / DROP_H, 0, 1);
  return { alpha: 0.38 * near, scale: 0.6 + 0.4 * near };
}

/** The shadow's radius at full size: 1.25 body radii of the rocket as drawn at `scale` (the body radius is 0.42 × 1.4). */
export const shadowRadius = (scale: number): number => 1.25 * 0.42 * R * scale;

/** The dark plate behind a loot icon: the icon's own shape, a little bigger, near-black, so it reads on the pale ground. */
export const PLATE = { scale: 1.18, color: '#0b0f14', opacity: 0.7 } as const;

/** The rocket leaves when the siege is finished or the raid is over (the way out button ends the raid first). */
export function liftoffDue(live: Pick<LiveRaid, 'siege' | 'phase'>): boolean {
  return live.siege?.finished === true || live.phase === 'OVER';
}

/** Dark gunmetal rocket, y up, tiles, nose up, legs stowed. Its parts are one geometry in three material groups: 0 gunmetal, 1 black, 2 cyan neon. */
export function buildRocket(): Rocket {
  const ogive = Array.from({ length: 10 }, (_, i) => {
    const u = i / 9;
    return new THREE.Vector2(0.42 * R * Math.sqrt(1 - u * u), 5.25 + 0.75 * u);
  });
  const metal = [tube(0.42 * R, 0.42 * R, 0.7, 4.9), new THREE.LatheGeometry(ogive, SEGMENTS)];
  const black: THREE.BufferGeometry[] = [tube(0.42 * R, 0.46 * R, SKIRT_H, 0.7), tube(0.43 * R, 0.43 * R, 4.9, 5.25)];
  for (const a of [45, 135, 225, 315]) {
    const rad = THREE.MathUtils.degToRad(a);
    black.push(new THREE.BoxGeometry(0.32, 0.03, 0.26).translate(0.42 * R + 0.16, 0, 0).rotateY(-rad).translate(0, 4.7, 0));
  }
  for (let i = 0; i < 3; i++) {
    const rad = (i * 2 * Math.PI) / 3;
    black.push(new THREE.CylinderGeometry(0.07 * R, 0.12 * R, 0.22, 12, 1, true).translate(Math.cos(rad) * 0.17 * R, SKIRT_H - 0.11, Math.sin(rad) * 0.17 * R));
  }
  const neon = [tube(0.425 * R, 0.425 * R, 1.0 - 0.015, 1.0 + 0.015), tube(0.425 * R, 0.425 * R, 4.88 - 0.015, 4.88 + 0.015)];
  // One geometry, one group per material: 0 gunmetal, 1 black, 2 cyan neon.
  const body = mergeGeometries([metal, black, neon].map((set) => mergeGeometries(set, false)), true);

  const root = new THREE.Group();
  root.add(new THREE.Mesh(body));
  const legs = [0, 90, 180, 270].map((deg) => {
    const pivot = new THREE.Object3D();
    const rad = THREE.MathUtils.degToRad(deg);
    pivot.position.set(Math.cos(rad) * 0.42 * R, 0.9, Math.sin(rad) * 0.42 * R);
    pivot.rotation.y = -rad;
    pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.1, 0.05).translate(0, -0.55, 0)));
    root.add(pivot);
    return pivot;
  });
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.32 * R, 1, 16, 1, true).translate(0, -0.5, 0));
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
