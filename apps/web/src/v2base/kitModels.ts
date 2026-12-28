import type { MobileHullId } from '@astera/rules';
import type { BaseItemType, ShipType } from '@astera/rules/base2d';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';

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
  REPAIR_YARD: one('REPAIR_YARD', W('bld-corp-barracks-01')),
  RADAR_STATION: one('RADAR_STATION', W('bld-scav-dish-01')),
  PROBE_BATTERY: one('PROBE_BATTERY', S('prop-turret-base-double-08')),
  MINING_DOCK: one('MINING_DOCK', W('bld-corp-loading-bay-01')),
  INTERCEPT_RAMP: one('INTERCEPT_RAMP', S('prop-turret-large-01')),
  WEAPONS_WORKSHOP: one('WEAPONS_WORKSHOP', W('bld-pod-silo-08')),
  CAPSULE_LAB: one('WEAPONS_WORKSHOP', W('bld-pod-silo-08')),
  MODULE_WORKSHOP: one('WEAPONS_WORKSHOP', W('bld-pod-silo-08')),
  // Until its own painting lands (PROMPT_UI-style prompt given 2026-12-05): the Synty landing pad the Clan Hangar wears.
  LAUNCH_PAD: one('CLAN_HANGAR', W('bld-corp-landingpad-02')),
  COMMAND_PAD: one('CLAN_HANGAR', W('bld-corp-landingpad-02')),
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
 * THE FLEET (owner 2026-12-03, item 8: the game's own ships, not the kit's): one of Astera's hulls for each type,
 * picked by its shape and colour so a role reads at a glance (Talon's long barrel snipes, Citadel's lit plates
 * shield, Warden's rings pull, the collector's arms repair). Drawn as pictures like the base around them: each hull
 * rendered whole from its own model at every heading (`tools/v2-base-fleet.mjs` → `fleet-sheet.webp`).
 */
export const KIT_SHIPS: Readonly<Record<ShipType, MobileHullId>> = {
  SWARM: 'DART', BULWARK: 'STRONGHOLD', SNIPER: 'TALON', SHIELD: 'CITADEL', REPAIR: 'GARBAGE_COLLECTOR', SHREDDER: 'NULLIFIER',
  BOMBER: 'VIPER', HUNTER: 'CORSAIR', GUARDIAN: 'PALADIN', ASSASSIN: 'PIKE', LANCER: 'BALLISTA', VORTEX: 'WARDEN', EMP: 'SENTINEL',
  // 2026-12-24 (the owner's hulls): the claw on the long neck hooks, the broad glass sends shots back, the great gun sweeps.
  HOOK: 'CATACLYSM', MIRROR: 'PRAETORIAN', COLOSSUS: 'LEVIATHAN',
};
export const shipArt = (type: ShipType): string => FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[type]].icon;
/**
 * A ship's rim on the base as in the galaxy (owner 2026-12-04, night): one of the commander's own wears its hull's
 * galaxy neon; a defender the foe red, in the same thin glow, so the sides still read apart.
 */
export const FOE_RIM = '#ff4a3d';
/** In a battle all of mine wear one cold rim (owner 2026-12-06: "neler oluyor" must read by eye, as in the lab). */
export const OWN_RIM = '#5fd0ff';
export const rimOf = (type: ShipType, team: 'ATTACK' | 'DEFENSE', battle = false): string =>
  (team === 'DEFENSE' ? FOE_RIM : battle ? OWN_RIM : FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[type]].light.color);
/** The eight hulls baked into `fleet-sheet.webp` in row order; newer ships borrow a row with a tint until their own sheet is baked. */
export const FLEET_SHEET_SHIPS = ['SWARM', 'SNIPER', 'SHIELD', 'BOMBER', 'REPAIR', 'ASSASSIN', 'VORTEX', 'EMP'] as const satisfies readonly ShipType[];
type SheetShip = (typeof FLEET_SHEET_SHIPS)[number];
const FLEET_SHEET_ROW = new Map<SheetShip, number>(FLEET_SHEET_SHIPS.map((s, i) => [s, i] as const));
export const FLEET_SHEET_ALIAS: Readonly<Partial<Record<ShipType, SheetShip>>> = { BULWARK: 'SHIELD', SHREDDER: 'EMP', HUNTER: 'ASSASSIN', GUARDIAN: 'SHIELD', LANCER: 'SNIPER', HOOK: 'ASSASSIN', MIRROR: 'SHIELD', COLOSSUS: 'SHIELD' };
export const FLEET_SHIP_TINT: Readonly<Partial<Record<ShipType, readonly [number, number, number]>>> = {
  BULWARK: [1.15, 0.96, 0.68], SHREDDER: [1.28, 0.72, 0.65], HUNTER: [1.22, 0.9, 0.52], GUARDIAN: [0.62, 1.18, 1.05], LANCER: [0.88, 0.84, 1.28],
  HOOK: [0.6, 1.1, 0.4], MIRROR: [0.8, 1.05, 1.3], COLOSSUS: [1.3, 1, 0.5],
};
export const sheetRowOf = (ship: ShipType): number => FLEET_SHEET_ROW.get(FLEET_SHEET_ALIAS[ship] ?? (ship as SheetShip)) ?? 0;
/** Two rows for each baked ship: its headings, from nose-down-+z round. A ship's circle is this much of its cell. */
export const FLEET_SHEET = { turns: 24, across: 12, cell: 160, body: 1 / 1.06 } as const;
export const headingFrame = (yaw: number): number => {
  const n = Math.round((yaw / (Math.PI * 2)) * FLEET_SHEET.turns) % FLEET_SHEET.turns;
  return n < 0 ? n + FLEET_SHEET.turns : n;
};

/** The node a thing at `level` wears (a level-0 site wears its level-1 look). */
export function modelNode(type: BaseItemType, level: number): string {
  let pick = KIT_MODELS[type][0]!.node;
  for (const m of KIT_MODELS[type]) if (level >= m.from) pick = m.node;
  return pick;
}
