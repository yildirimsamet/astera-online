import type { BaseItemType } from '@astera/rules/base2d';

/**
 * WHICH MODEL STANDS FOR WHAT ON THE v2 BASE (owner 2026-12-02: 3D, tilted orthographic camera,
 * Synty POLYGON Sci-Fi Worlds / Space from the shared asset library). Each entry is a node in
 * `/assets/v2base/base-kit.glb`, built by `tools/v2-base-assets.mjs`; `from` is the first level
 * that wears it, so the higher levels read in the model itself (a single gun becomes a double).
 * `source` is `<pack folder>::<file stem>` under `game-assets/library/models/`.
 */
export interface KitModel { node: string; from: number; source: string }
const W = (stem: string) => `buildings/polygon-scifi-worlds::polygonscifiworlds--models--sm-${stem}`;
const S = (stem: string) => `space-props/polygon-scifi-space::models--sm-${stem}`;
const one = (node: string, source: string): KitModel[] => [{ node, from: 0, source }];

export const KIT_MODELS: Readonly<Record<BaseItemType, readonly KitModel[]>> = {
  COMMAND_CENTER: one('COMMAND_CENTER', W('bld-pod-hub-02')),
  ALLOY_REFINERY: one('ALLOY_REFINERY', W('bld-scav-refinery-01')),
  CRYSTAL_EXTRACTOR: one('CRYSTAL_EXTRACTOR', W('bld-corp-containment-01')),
  DEUTERIUM_DRILL: one('DEUTERIUM_DRILL', W('bld-scav-refinery-pump-01')),
  ALLOY_STORAGE: one('ALLOY_STORAGE', W('bld-scav-refinery-silo-01')),
  CRYSTAL_STORAGE: one('CRYSTAL_STORAGE', W('bld-pod-silo-01')),
  DEUTERIUM_STORAGE: one('DEUTERIUM_STORAGE', W('bld-watertank-01')),
  SHIPYARD: one('SHIPYARD', W('bld-scav-garage-02')),
  FLEET_HANGAR: one('FLEET_HANGAR', W('bld-pod-pad-01')),
  CLAN_HANGAR: one('CLAN_HANGAR', W('bld-corp-landingpad-02')),
  RESEARCH_LAB: one('RESEARCH_LAB', W('bld-pod-research-05')),
  BUILDER_DOCK: one('BUILDER_DOCK', W('bld-pod-hab-small-01')),
  GARRISON_BAY: one('GARRISON_BAY', W('bld-corp-barracks-01')),
  ENERGY_WALL: one('ENERGY_WALL', W('bld-corp-wall-01-half-01')),
  BASTION: [
    { node: 'BASTION_1', from: 0, source: S('prop-turret-base-single-01') },
    { node: 'BASTION_4', from: 4, source: S('prop-turret-base-single-03') },
    { node: 'BASTION_7', from: 7, source: S('prop-turret-base-double-01') },
    { node: 'BASTION_10', from: 10, source: S('prop-turret-base-double-05') },
  ],
  HARPOON: one('HARPOON', W('bld-corp-wall-tower-01')),
  MORTAR: one('MORTAR', W('bld-planetary-cannon-01')),
  THORN: one('THORN', W('bld-corp-radar-01')),
  ARC_PYLON: one('ARC_PYLON', W('bld-tower-monitors-01')),
  PLASMA_MINE: one('PLASMA_MINE', S('prop-missile-01')),
  PULSE_SPRING: one('PULSE_SPRING', S('veh-beacon-01')),
  EMP_TRAP: one('EMP_TRAP', W('bld-corp-generator-01')),
};

/** Debris kinds (`OBSTACLES` in rules). */
export const KIT_OBSTACLES: Readonly<Record<string, KitModel>> = {
  DEBRIS: { node: 'OB_DEBRIS', from: 0, source: S('env-rubble-pile-01') },
  WRECK: { node: 'OB_WRECK', from: 0, source: W('bld-scav-wreckage-01') },
  ICE_SHARD: { node: 'OB_ICE_SHARD', from: 0, source: S('env-debris-shell-01') },
  SPORE: { node: 'OB_SPORE', from: 0, source: W('bld-scav-scrap-01') },
  ASTEROID: { node: 'OB_ASTEROID', from: 0, source: S('env-astroid-02') },
};

/**
 * Construction (VFX brief, notebook 4.13): a frame around the site and a builder drone over it.
 * Both are built one tile wide; the scene scales the frame to the footprint.
 */
const P = (stem: string) => `ships/polygon-scifi-space::models--sm-${stem}`;
export const KIT_FX = {
  FRAME: { node: 'FX_FRAME', from: 0, source: W('bld-crate-building-frame-01') },
  DRONE: { node: 'FX_DRONE', from: 0, source: P('veh-drone-repair-01') },
} as const satisfies Record<string, KitModel>;

/**
 * THE LAND ROUND THE FIELD (notebook 5.4): Synty POLYGON Sci-Fi Worlds' alien plants, stones, rocks
 * and cliffs, one node per variant (`<KIND>_<n>`, kinds in `terrain.ts`), each built one tile
 * wide; the scene scales it to the prop's footprint. Kept in `env-kit.glb`, apart from the base kit.
 */
const E = (stem: string) => `environment/polygon-scifi-worlds::polygonscifiworlds--models--sm-${stem}`;
const ENV_SOURCES: Readonly<Record<string, readonly string[]>> = {
  GRASS: ['env-grass-01', 'env-grass-02', 'env-grass-03', 'env-grass-04', 'env-grass-05'],
  PLANT: ['env-plant-small-01', 'env-plant-small-02', 'env-plant-small-03'],
  STONES: ['generic-small-rocks-01', 'generic-small-rocks-02', 'generic-small-rocks-03', 'generic-small-rocks-04', 'generic-small-rocks-05'],
  FLOWER: ['env-plant-flower-01', 'env-plant-flower-02', 'env-plant-flower-03'],
  ROCK: ['env-rock-01', 'env-rock-02', 'env-rock-03', 'env-rock-04', 'env-rock-05', 'env-rock-06', 'env-rock-07', 'env-rock-08'],
  TREE: ['generic-tree-01', 'generic-tree-02', 'generic-tree-03', 'generic-tree-04'],
  BALLOON: ['env-plant-balloon-group-01', 'env-plant-balloon-group-02', 'env-plant-balloon-group-03'],
  BOULDER: ['env-rock-large-01', 'env-rock-large-02', 'env-rock-large-03', 'env-rock-large-04'],
  CLIFF: ['env-cliff-rough-01', 'env-cliff-rough-02', 'env-cliff-flat-01', 'env-cliff-curved-01', 'env-cliff-curved-large-01'],
};
export const envNode = (kind: string, variant: number): string => `ENV_${kind}_${String(variant)}`;
export const KIT_ENV: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(ENV_SOURCES).flatMap(([kind, stems]) => stems.map((stem, i) => [envNode(kind, i), E(stem)])),
);

/** The node a thing at `level` wears (a level-0 site wears its level-1 look). */
export function modelNode(type: BaseItemType, level: number): string {
  let pick = KIT_MODELS[type][0]!.node;
  for (const m of KIT_MODELS[type]) if (level >= m.from) pick = m.node;
  return pick;
}
