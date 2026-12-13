import type { SceneItem } from './baseView.js';
import { BUILDING_MODELS } from './buildingModels.generated.js';
import type { Live } from './spriteModel.js';

/**
 * THE BASE IN 3D (savaş kalbi §12 Z2; owner 2026-12-08: "üs 3 boyutlu, ekranı döndürebilmeliyim"): which things stand
 * as agy's Blender models (`tools/v2-buildings.mjs`), and how. 1 tile = 1 m, centred on the footprint, a gun's front +z.
 */
export interface BuildingModel { url: string; half: number; deep: number; top: number; below: number; clips: readonly string[]; ink: string | null }

const MODELS: Readonly<Record<string, BuildingModel>> = Object.fromEntries(
  Object.entries(BUILDING_MODELS).map(([type, m]) => [type, { url: `/assets/v2base/buildings/${m.file}.glb`, half: m.half, deep: m.deep, top: m.top, below: m.below, clips: m.clips, ink: m.ink }]),
);

/** How far a model turns where it stands: a turned rectangle a quarter (`sceneItems`); a wall's line turn is its kit post's. */
export const modelTurn = (item: Pick<SceneItem, 'kind' | 'yaw'>): number => (item.kind === 'BUILDING' ? item.yaw : 0);

export const modelOf = (type: string): BuildingModel | null => (Object.hasOwn(MODELS, type) ? MODELS[type] ?? null : null);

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

/** Buildings, traps and debris (owner 2026-12-11) stand as models; walls keep their own line, a building site its scaffold. */
export const modelShown = (item: Pick<SceneItem, 'kind' | 'type'>, live: Live = {}): boolean =>
  item.kind !== 'WALL' && live.site === undefined && modelOf(item.type) !== null;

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

/** V-02 (review 2026-12-11, EN-19): cap continuous idle shadow map redraws at 8 Hz (every 125 ms); reset immediately if R3F rewinds clock on frameloop switch. */
export const SHADOW_MIN_GAP_S = 0.125;
export const shadowDue = (lastAt: number, now: number, minGapS = SHADOW_MIN_GAP_S): boolean =>
  now < lastAt || now - lastAt >= minGapS;
