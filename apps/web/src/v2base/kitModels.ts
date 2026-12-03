import type { BaseItemType, ShipType } from '@astera/rules/base2d';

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
  ENERGY_WALL: one('ENERGY_WALL', W('bld-platform-barrier-pillar-01')),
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
  // What moves on a working machine (notebook 5.5): the extractor's crystal, the drill's bit.
  CRYSTAL: { node: 'FX_CRYSTAL', from: 0, source: 'environment/polygon-scifi-worlds::polygonscifiworlds--models--sm-env-floating-crystal-01' },
  DRILL: { node: 'FX_DRILL', from: 0, source: 'props/polygon-scifi-worlds::polygonscifiworlds--models--sm-prop-drill-02' },
} as const satisfies Record<string, KitModel>;

/**
 * THE FLEET (notebook 5.7): one Synty POLYGON Sci-Fi Space ship for each type, noses down +z, one
 * tile wide, in `fleet-kit.glb`; the battle scales them by `SHIP_SIZE`. Their pictures are
 * rendered from the same models (`shipArt`).
 */
const F = (type: ShipType, stem: string): KitModel => ({ node: `SHIP_${type}`, from: 0, source: P(stem) });
export const KIT_SHIPS: Readonly<Record<ShipType, KitModel>> = {
  SWARM: F('SWARM', 'veh-drone-attach-01'),
  SNIPER: F('SNIPER', 'ship-fighter-03'),
  SHIELD: F('SHIELD', 'ship-fighter-heavy-04'),
  BOMBER: F('BOMBER', 'ship-bomber-02'),
  REPAIR: F('REPAIR', 'ship-transport-01'),
  ASSASSIN: F('ASSASSIN', 'ship-stealth-05'),
  VORTEX: F('VORTEX', 'ship-fighter-heavy-02'),
  EMP: F('EMP', 'ship-stealth-04'),
};
export const shipArt = (type: ShipType): string => `/assets/v2base/icons/SHIP_${type}.webp`;

/** The node a thing at `level` wears (a level-0 site wears its level-1 look). */
export function modelNode(type: BaseItemType, level: number): string {
  let pick = KIT_MODELS[type][0]!.node;
  for (const m of KIT_MODELS[type]) if (level >= m.from) pick = m.node;
  return pick;
}
