import type * as THREE from 'three';
import type { SceneItem } from './baseView.js';
import { BUILDING_MODELS, BUILDING_TIER_MODELS, CONSTRUCTION_SITE_MODELS, type BuildingModelEntry } from './buildingModels.generated.js';
import type { Live } from './spriteModel.js';

/**
 * THE BASE IN 3D (savaş kalbi §12 Z2; owner 2026-12-08: "üs 3 boyutlu, ekranı döndürebilmeliyim"): which things stand
 * as agy's Blender models (`tools/v2-buildings.mjs`), and how. 1 tile = 1 m, centred on the footprint, a gun's front +z.
 */
export interface BuildingModel { url: string; half: number; deep: number; top: number; below: number; clips: readonly string[]; ink: string | null }
export type SiteStage = 'START' | 'FRAME';

const toModel = (m: BuildingModelEntry): BuildingModel => ({
  url: `/assets/v2base/buildings/${m.file}.glb`, half: m.half, deep: m.deep, top: m.top, below: m.below, clips: m.clips, ink: m.ink,
});

const MODELS: Readonly<Record<string, BuildingModel>> = Object.fromEntries(
  Object.entries(BUILDING_MODELS).map(([type, m]) => [type, toModel(m)]),
);
const TIER_MODELS: Readonly<Record<string, BuildingModel>> = Object.fromEntries(
  Object.entries(BUILDING_TIER_MODELS).map(([key, m]) => [key, toModel(m)]),
);
const SITE_MODELS: Readonly<Record<SiteStage, BuildingModel>> = {
  START: toModel(CONSTRUCTION_SITE_MODELS.START),
  FRAME: toModel(CONSTRUCTION_SITE_MODELS.FRAME),
};
/** Width/depth (metres) of the 3×3-tile construction site base pad (`2 * half = 2.80 m`). */
const SITE_MODEL_BASE = CONSTRUCTION_SITE_MODELS.START.half * 2;
/** Footprint margin (metres) kept inside every building's tile border (`polish_building.py` `EDGE_MARGIN`). */
const SITE_EDGE_MARGIN = 0.2;

/** Scales the 3×3 construction site model to fill any building footprint (`2×2`, `3×3`, `4×3`, `4×4`) cleanly. */
export function siteScaleOf(item: Pick<SceneItem, 'w' | 'h'>): { sx: number; sy: number; sz: number } {
  const sx = Math.max(0.8, item.w - SITE_EDGE_MARGIN) / SITE_MODEL_BASE;
  const sz = Math.max(0.8, item.h - SITE_EDGE_MARGIN) / SITE_MODEL_BASE;
  return { sx, sy: Math.min(sx, sz), sz };
}

/** Visual tier thresholds for 3D building models (4–5 level buildings advance at 2/4, CC at 3/6, longer ladders at 4/8). */
const MODEL_TIER_FROM: Readonly<Record<string, readonly [number, number]>> = {
  COMMAND_CENTER: [3, 6], SHIPYARD: [3, 6],
  BUILDER_DOCK: [2, 4],
  CAPSULE_LAB: [2, 4],
  INTERCEPT_RAMP: [2, 4],
  MINING_DOCK: [2, 4],
  PROBE_BATTERY: [2, 4],
  WEAPONS_WORKSHOP: [2, 4],
  MODULE_WORKSHOP: [2, 3],
};

/** Buildings wearing another's models until their own arrive (K7: the Module Workshop wears the Weapons Workshop's). */
const MODEL_ALIAS: Readonly<Partial<Record<string, string>>> = { MODULE_WORKSHOP: 'WEAPONS_WORKSHOP' };
const modelSource = (type: string): string => MODEL_ALIAS[type] ?? type;

export function modelTier(type: string, level: number): 1 | 2 | 3 {
  const [second, third] = MODEL_TIER_FROM[type] ?? [4, 8];
  return level >= third ? 3 : level >= second ? 2 : 1;
}

/** How far a model turns where it stands: a turned rectangle a quarter (`sceneItems`); a wall's line turn is its kit post's. */
export const modelTurn = (item: Pick<SceneItem, 'kind' | 'yaw'>): number => (item.kind === 'BUILDING' ? item.yaw : 0);

const DIRECTIONAL_DEFENSES: ReadonlySet<string> = new Set([
  'BASTION', 'HARPOON', 'MORTAR', 'THORN', 'PROBE_BATTERY', 'INTERCEPT_RAMP',
]);

/**
 * Nearest cardinal base-edge heading for static defense weapons (whose models face `+Z` at `yaw = 0`).
 * Snapping to 90° steps keeps square base pads flush with the tile grid while aiming barrels toward the closest edge.
 */
export function defenseEdgeYaw(item: Pick<SceneItem, 'type' | 'wx' | 'wz'>): number {
  if (!DIRECTIONAL_DEFENSES.has(item.type)) return 0;
  if (Math.abs(item.wx) < 1e-3 && Math.abs(item.wz) < 1e-3) return 0;
  if (Math.abs(item.wz) >= Math.abs(item.wx)) return item.wz >= 0 ? 0 : Math.PI;
  return item.wx >= 0 ? Math.PI / 2 : -Math.PI / 2;
}

export function modelOf(type: string, level = 1, site?: SiteStage): BuildingModel | null {
  if (site) return SITE_MODELS[site];
  const src = modelSource(type);
  if (!Object.hasOwn(MODELS, src)) return null;
  const tier = modelTier(type, level);
  if (tier > 1) {
    const key = `${src}_${String(tier)}`;
    if (Object.hasOwn(TIER_MODELS, key)) return TIER_MODELS[key] ?? null;
  }
  return MODELS[src] ?? null;
}

/** Instancing bucket key for `BuildingModels` so tiers and construction stages render with their own GLB. */
export function modelKey(type: string, level = 1, site?: SiteStage): string {
  if (site) return `__SITE_${site}`;
  const tier = modelTier(type, level);
  return tier > 1 && Object.hasOwn(TIER_MODELS, `${modelSource(type)}_${String(tier)}`) ? `${type}_${String(tier)}` : type;
}

/**
 * A model framed on an info stage (owner 2026-12-11, T-01: as the ships show). It turns, so what it sweeps is its footprint's
 * diagonal; that or its height, whichever binds first, fills the stage's box, so a Builder Dock and a Command Center fill it
 * alike and none swings past the stage's foot. Its foot stands on the plinth's face; a sunk one (the asteroid) is raised.
 */
export const FIGURE_BOX = { sweep: 2.2, height: 1.45, foot: 0 } as const;
/**
 * The stage's eye: 12° down and far, which lets the widest sweep stand on the plinth (its foot ~72 % down the stage) with
 * its near corner still above the stage's foot; worked out from the lens, not tried by eye.
 */
export const FIGURE_EYE = { position: [0, 1.36, 3.8] as [number, number, number], target: 0.55, fov: 34 } as const;

export function figureFrame(model: Pick<BuildingModel, 'half' | 'deep' | 'top' | 'below'>): { scale: number; lift: number } {
  const scale = Math.min(FIGURE_BOX.sweep / (2 * Math.hypot(model.half, model.deep)), FIGURE_BOX.height / model.top);
  return { scale, lift: model.below * scale + FIGURE_BOX.foot };
}

/** Buildings, traps, walls (posts), debris, and construction sites stand as 3D models. */
export const modelShown = (item: Pick<SceneItem, 'kind' | 'type'>, live: Live = {}): boolean =>
  live.site !== undefined || modelOf(item.type) !== null;

/** The loop a model plays: its work while it works, else its idle, else none (it stands still). */
export function clipOf(type: string, working: boolean): string | null {
  const clips = modelOf(type)?.clips ?? [];
  if (working && clips.includes('work')) return 'work';
  return clips.includes('idle') ? 'idle' : null;
}

/** How far an idle gun looks either way, its clock's beat, the most a look starts late in it, a turn's time (owner 2026-12-08, C3). */
const LOOK = { reach: (30 * Math.PI) / 180, beat: 2.5, late: 0.5, turn: 0.7 } as const;
/** A repeatable 0…1 for this gun and this beat. */
const roll = (seed: number, k: number): number => {
  const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/**
 * An idle gun looks about (owner 2026-12-08: "boştayken arada 2–3 sn'de bir sağa sola kafa çevirme"): on each beat of its
 * own clock, up to half a second late (so 2 to 3 s apart), it turns over 0.7 s to a new look up to 30° either side of where
 * it faces, and holds it. Radians to add to its heading.
 */
export function idleLook(item: { wx: number; wz: number }, seconds: number): number {
  const seed = item.wx * 7.31 + item.wz * 3.17;
  const t = Math.max(0, seconds) + roll(seed, -1) * LOOK.beat;
  const aim = (k: number): number => (roll(seed + 1.7, k) * 2 - 1) * LOOK.reach;
  const k = Math.floor(t / LOOK.beat);
  const start = k * LOOK.beat + roll(seed, k) * LOOK.late;
  if (t < start) return aim(k - 1);
  const into = Math.min(1, (t - start) / LOOK.turn);
  return aim(k - 1) + (aim(k) - aim(k - 1)) * into * into * (3 - 2 * into);
}

/** Less than this in a matrix moves no shadow's pixel. */
const STILL = 1e-5;
/**
 * Whether the parts drawn now (`now`, instance matrices) moved since `seen`, which is brought up to date. The base's
 * shadows are drawn again only on a change (BaseScene `Sun`); a gun turning or a dish spinning is one, the frame it
 * happens (owner 2026-12-09 M9: the shadows followed the turrets late).
 */
export function shadowMoved(seen: Float32Array, now: ArrayLike<number>): boolean {
  if (seen.length !== now.length) return true;
  let moved = false;
  for (let i = 0; i < now.length; i++) {
    const v = now[i]!;
    if (Math.abs(v - seen[i]!) > STILL) { moved = true; seen[i] = v; }
  }
  return moved;
}

/**
 * Lets a draw of many copies be left out while none of them is in the picture (owner 2026-12-31: over the field the base
 * behind the road cost a fifth of every frame, unseen): bounds round the copies standing now, with room for a part that turns.
 */
export function coverInstances(mesh: THREE.InstancedMesh): void {
  mesh.computeBoundingSphere();
  mesh.boundingSphere!.radius += TURN_ROOM;
  mesh.frustumCulled = true;
}
const TURN_ROOM = 1;

/** V-02 (review 2026-12-11, EN-19): cap continuous idle shadow map redraws at 8 Hz (every 125 ms); reset immediately if R3F rewinds clock on frameloop switch. */
export const SHADOW_MIN_GAP_S = 0.125;
export const shadowDue = (lastAt: number, now: number, minGapS = SHADOW_MIN_GAP_S): boolean =>
  now < lastAt || now - lastAt >= minGapS;
