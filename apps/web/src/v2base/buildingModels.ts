import type { SceneItem } from './baseView.js';
import { BUILDING_MODELS } from './buildingModels.generated.js';
import type { Live } from './spriteModel.js';

/**
 * THE BASE IN 3D (savaş kalbi §12 Z2; owner 2026-12-08: "üs 3 boyutlu, ekranı döndürebilmeliyim"): which things stand
 * as agy's Blender models (`tools/v2-buildings.mjs`), and how. 1 tile = 1 m, centred on the footprint, a gun's front +z.
 */
export interface BuildingModel { url: string; half: number; top: number; below: number; clips: readonly string[] }

const MODELS: Readonly<Record<string, BuildingModel>> = Object.fromEntries(
  Object.entries(BUILDING_MODELS).map(([type, m]) => [type, { url: `/assets/v2base/buildings/${m.file}.glb`, half: m.half, top: m.top, below: m.below, clips: m.clips }]),
);

export const modelOf = (type: string): BuildingModel | null => (Object.hasOwn(MODELS, type) ? MODELS[type] ?? null : null);

/** Buildings and traps stand as models; walls keep their own line, debris its painting, a building site its scaffold. */
export const modelShown = (item: Pick<SceneItem, 'kind' | 'type'>, live: Live = {}): boolean =>
  (item.kind === 'BUILDING' || item.kind === 'TRAP') && live.site === undefined && modelOf(item.type) !== null;

/** The loop a model plays: its work while it works, else its idle, else none (it stands still). */
export function clipOf(type: string, working: boolean): string | null {
  const clips = modelOf(type)?.clips ?? [];
  if (working && clips.includes('work')) return 'work';
  return clips.includes('idle') ? 'idle' : null;
}
