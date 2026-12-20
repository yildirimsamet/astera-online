import type * as THREE from 'three';
import { modelOf, type SiteStage } from './buildingModels.js';
import { rimOf } from './shipLook.js';

/**
 * THE BORDER ROUND A BUILDING (owner 2026-12-10: "gemilerin dış outline'ı gibi... ince olacak, hafif fark edilecek,
 * modelin renginde"; then "1px'e düşür"): the ships' inverted-hull border (outlineShader.ts), `devicePx` screen
 * pixels outside the silhouette on every screen, pushed `back` metres behind the building along the line of sight so
 * it shows only at the outer edge. Its colour is the model's own paint (`ink`, measured by
 * assets/pipeline/intake.py) a tone lighter.
 */
export const BUILDING_OUTLINE = { devicePx: 0.5, back: 0.3 } as const;

/** The model's own paint (sRGB hex), or null for a model that carries none (agy's, still waiting for its take). */
export const inkOf = (type: string, level = 1, site?: SiteStage): string | null => modelOf(type, level, site)?.ink ?? null;

export function buildingRim(type: string, level = 1, site?: SiteStage): THREE.Color | null {
  const ink = inkOf(type, level, site);
  return ink === null ? null : rimOf(ink);
}
