import {
  planetSkinAppearance,
  planetSkinById,
  type PlanetBaseModelId,
  type LegendWorldId,
  type PlanetPaletteId,
  type PlanetSkinStatus,
  type SkinAttachment,
} from '@astera/rules';
import { PLANET_SKIN_CATALOG } from './skinCatalog.js';
import { skinAsset } from './skinAssets.js';

type Rgb = readonly [number, number, number];

type LegendBaseId = `legend-${LegendWorldId}`;
type ModelledBaseId = Exclude<PlanetBaseModelId, LegendBaseId>;
const isLegend = (id: PlanetBaseModelId): id is LegendBaseId => id.startsWith('legend-');
const worldOf = (id: LegendBaseId): LegendWorldId => id.slice('legend-'.length) as LegendWorldId;

/** Numeric colours are linear RGB, matching the palette shader in the POC. */
export interface PlanetPalette {
  readonly ramp: readonly [Rgb, Rgb, Rgb];
  readonly recolor: number;
  readonly crustDark: Rgb;
  readonly crustLight: Rgb;
  readonly crackShade: number;
  readonly rimColor: Rgb;
  readonly roughness: number;
  /** A gentler remap for authored props: texture detail survives, hue joins the crust. */
  readonly attachment: {
    readonly tint: Rgb;
    readonly strength: number;
    readonly roughness: number;
  };
}

export interface PlanetModelTuning {
  readonly heat: number;
  readonly threshold: number;
  readonly spread: number;
  readonly rimStrength: number;
}

const MODEL_URLS: Record<ModelledBaseId, string> = {
  'intact-planet': '/assets/models/test_planet_modal.glb',
  'fractured-planet': '/assets/models/patlamis_gezegen_2.glb',
  'country-turkey': skinAsset('models/planets/country/planet_turkey.glb'),
  'country-germany': skinAsset('models/planets/country/planet_germany.glb'),
  'country-france': skinAsset('models/planets/country/planet_france.glb'),
  'country-spain': skinAsset('models/planets/country/planet_spain.glb'),
  'country-japan': skinAsset('models/planets/country/planet_japan.glb'),
};

const LOW_MODEL_URLS: Record<ModelledBaseId, string> = {
  'intact-planet': '/assets/models/test_planet_modal_lod.glb',
  'fractured-planet': '/assets/models/patlamis_gezegen_2_lod.glb',
  'country-turkey': skinAsset('models/planets/country/planet_turkey-lod.glb'),
  'country-germany': skinAsset('models/planets/country/planet_germany-lod.glb'),
  'country-france': skinAsset('models/planets/country/planet_france-lod.glb'),
  'country-spain': skinAsset('models/planets/country/planet_spain-lod.glb'),
  'country-japan': skinAsset('models/planets/country/planet_japan-lod.glb'),
};

/** Lift emission at map scale without widening the crack mask or losing the crust. */
const MODEL_TUNING: Record<'intact-planet' | 'fractured-planet', PlanetModelTuning> = {
  'intact-planet': { heat: 3, threshold: 0.28, spread: 3, rimStrength: 1.1 },
  'fractured-planet': { heat: 2, threshold: 0.5, spread: 1.5, rimStrength: 0.8 },
};

/** First-release looks, measured and tuned in stash@{2}'s planet test page. */
const PALETTES: Record<PlanetPaletteId, PlanetPalette> = {
  lava: {
    ramp: [[0.42, 0.03, 0], [1, 0.3, 0.02], [1, 0.78, 0.34]],
    recolor: 0, crustDark: [0, 0, 0], crustLight: [0, 0, 0],
    crackShade: 0.2, rimColor: [1, 0.32, 0.06], roughness: 1.7,
    attachment: {
      tint: [1, 0.46, 0.23], strength: 0.22, roughness: 0.92,
    },
  },
  ice: {
    ramp: [[0, 0.06, 0.22], [0.08, 0.5, 1], [0.7, 0.95, 1]],
    recolor: 1, crustDark: [0.1, 0.16, 0.26], crustLight: [0.62, 0.74, 0.9],
    crackShade: 0.35, rimColor: [0.35, 0.7, 1], roughness: 0.7,
    attachment: {
      tint: [0.63, 0.84, 1], strength: 0.32, roughness: 0.7,
    },
  },
  toxic: {
    ramp: [[0.02, 0.16, 0], [0.28, 1, 0.04], [0.82, 1, 0.45]],
    recolor: 0.85, crustDark: [0.03, 0.02, 0.05], crustLight: [0.2, 0.16, 0.26],
    crackShade: 0.2, rimColor: [0.35, 1, 0.2], roughness: 1.4,
    attachment: {
      tint: [0.62, 1, 0.46], strength: 0.3, roughness: 0.9,
    },
  },
  desert: {
    ramp: [[0.25, 0.08, 0.01], [0.7, 0.3, 0.06], [1, 0.7, 0.35]],
    recolor: 1, crustDark: [0.3, 0.14, 0.05], crustLight: [0.9, 0.6, 0.3],
    crackShade: 0.55, rimColor: [0.95, 0.55, 0.25], roughness: 1.8,
    attachment: {
      tint: [1, 0.7, 0.38], strength: 0.28, roughness: 0.96,
    },
  },
};

interface ModelledSkinVisual {
  readonly modelUrl: string;
  readonly lowModelUrl: string;
  readonly billboardUrl: string;
  readonly finish:
    | { readonly kind: 'AUTHORED'; readonly damaged: boolean }
    | { readonly kind: 'PALETTE'; readonly palette: PlanetPalette; readonly tuning: PlanetModelTuning };
  readonly includedAttachments: readonly SkinAttachment[];
}
/** A legendary world has no model file: its shapes and shaders are the client's own (`galaxy/legend`). */
interface LivingSkinVisual {
  readonly modelUrl: null;
  readonly lowModelUrl: null;
  readonly billboardUrl: string;
  readonly finish: { readonly kind: 'LIVING'; readonly world: LegendWorldId; readonly damaged: boolean };
  readonly includedAttachments: readonly [];
}
export type PlanetSkinVisual = ModelledSkinVisual | LivingSkinVisual;

/** Null leaves the existing planet PNG as the safe fallback. */
export function planetSkinVisual(id: string, status: PlanetSkinStatus = 'NORMAL'): PlanetSkinVisual | null {
  const skin = planetSkinById(id);
  if (!skin) return null;
  const recipe = planetSkinAppearance(id, status);
  if (!recipe) return null;
  const billboardUrl = PLANET_SKIN_CATALOG[skin.id].image;
  const damaged = status === 'RECOVERY_SHIELD';
  if (isLegend(recipe.baseModelId)) {
    return { modelUrl: null, lowModelUrl: null, billboardUrl, finish: { kind: 'LIVING', world: worldOf(recipe.baseModelId), damaged }, includedAttachments: [] };
  }
  const tuned = recipe.baseModelId === 'fractured-planet'
    ? MODEL_TUNING['fractured-planet'] : MODEL_TUNING['intact-planet'];
  return {
    modelUrl: MODEL_URLS[recipe.baseModelId],
    lowModelUrl: LOW_MODEL_URLS[recipe.baseModelId],
    billboardUrl,
    finish: recipe.finish.kind !== 'PALETTE'
      ? { kind: 'AUTHORED', damaged }
      : {
          kind: 'PALETTE',
          palette: PALETTES[recipe.finish.paletteId],
          tuning: recipe.finish.paletteId === 'desert'
            ? { ...tuned, heat: 0, rimStrength: 0.75 }
            : tuned,
        },
    includedAttachments: recipe.includedAttachments,
  };
}

/** One mesh/material per product and condition; keep unknown ids on the PNG path. */
export function partitionPlanetSkins<T extends { id: string; skin?: { id: string; status: PlanetSkinStatus } }>(
  nodes: readonly T[],
): {
  png: T[];
  models: { skinId: string; status: PlanetSkinStatus; nodes: T[] }[];
} {
  const png: T[] = [];
  const byLook = new Map<string, { skinId: string; status: PlanetSkinStatus; nodes: T[] }>();
  for (const node of nodes) {
    const skin = node.skin;
    if (!skin || !planetSkinVisual(skin.id, skin.status)) {
      png.push(node);
      continue;
    }
    const key = `${skin.id}:${skin.status}`;
    const group = byLook.get(key);
    if (group) group.nodes.push(node);
    else byLook.set(key, { skinId: skin.id, status: skin.status, nodes: [node] });
  }
  return { png, models: [...byLook.values()] };
}
