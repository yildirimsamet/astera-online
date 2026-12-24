import type { BaseExtraHullId, MobileHullId, PhysicalHullId } from '@astera/rules';
import type { CraftPose, Facing } from '../galaxy/model.js';
import shipVersions from './ship-model-versions.json';

export interface FleetV2Asset {
  readonly card: string;
  readonly icon: string;
  readonly model: string;
  readonly lodModel: string;
  /** Measured in the six-side development viewer, never inferred from bounds. */
  readonly facing: Facing;
  /** Relative world-space presence; geometry is still normalised by orientedCraft. */
  readonly scale: number;
  /** Owner-approved additive pose after the authored nose is normalised onto +Z. */
  readonly pose: CraftPose;
  readonly light: {
    readonly color: string;
    readonly intensity: number;
    readonly distance: number;
  };
  readonly trail: { readonly color: string; readonly width: number };
}

type Presentation = Pick<FleetV2Asset, 'facing' | 'scale' | 'light' | 'trail'>;

/**
 * A replaced hull's or picture's content version (`tools/models.mjs`, `tools/v2-ship-cards.py`), so its new bytes beat
 * the immutable /assets cache. Models are keyed by file name, pictures by their path under /assets.
 */
const stamp = (url: string, key: string): string => {
  const v = (shipVersions as Readonly<Record<string, string>>)[key];
  return v === undefined ? url : `${url}?v=${v}`;
};
const versioned = (file: string): string => stamp(`/assets/models/ships/${file}`, file);
/** A ship picture under /assets with its content version (also a skin's v2 card, `v2base/shipSkin.ts`). */
export const picture = (path: string): string => stamp(`/assets/${path}`, path);

const asset = (id: string, presentation: Presentation, pose: CraftPose): FleetV2Asset => ({
  card: picture(`images/ships/${id}.webp`),
  icon: picture(`images/ships/icons/${id}.webp`),
  model: versioned(`${id}.glb`),
  lodModel: versioned(`${id}_lod.glb`),
  ...presentation,
  pose,
});

const calibrated = (x: number, y: number, z: number, height: number): CraftPose => ({
  rotation: [x, y, z],
  height,
});

const offensive = (facing: Facing, scale: number, color: string, width: number): Presentation => ({
  facing,
  scale,
  light: { color, intensity: 1.55, distance: 2.8 * scale },
  trail: { color, width },
});

const defensive = (facing: Facing, scale: number, color: string, width: number): Presentation => ({
  facing,
  scale,
  light: { color, intensity: 1.35, distance: 2.6 * scale },
  trail: { color, width },
});

const cargo = (facing: Facing, scale: number, width: number): Presentation => ({
  facing,
  scale,
  light: { color: '#0bc089', intensity: 1.25, distance: 2.5 * scale },
  trail: { color: '#0bc089', width },
});

/**
 * The web's one exhaustive Fleet V2 asset contract.
 *
 * Stable rule IDs are translated to canonical URLs here, not at call sites. The
 * staging folder and its provisional/misspelled names therefore cannot leak into
 * network requests. Presentation metadata sits beside the model it describes so
 * a later scene cannot silently give every silhouette the same visual weight.
 */
const LEGACY_FLEET_ASSETS = {
  // 2026-12-15 (owner pick): eleven hulls renewed from one polished set, every one nose on -z and level.
  DART: asset('dart', offensive('-z', 0.7, '#dfe6ee', 0.72), calibrated(0, 0, 0, 0.12)),
  PIKE: asset('pike', offensive('-z', 0.7, '#ff3f52', 0.78), calibrated(0, 0, 0, 0.14)),
  RAMPART: asset('rampart', defensive('+x', 0.7, '#35d9e5', 0.82), calibrated(0, 0, 0, 0.12)),
  // 2026-12-16 (owner): Girdap's own hull (bronze and black, amber drives), nose on -z and level like the renewed set.
  WARDEN: asset('warden', defensive('-z', 0.7, '#ffae4a', 0.76), calibrated(0, 0, 0, 0.06)),
  COURIER: asset('courier', cargo('+x', 0.7, 0.74), calibrated(0, 0, 0, 0.12)),

  VIPER: asset('viper', offensive('-z', 1.25, '#ff8a3d', 0.76), calibrated(0, 0, 0, 0.15)),
  TALON: asset('talon', offensive('-z', 1.25, '#a8e08f', 0.84), calibrated(0, 0, 0, 0.1)),
  STRONGHOLD: asset('stronghold', defensive('-z', 1.25, '#7fb4ff', 0.94), calibrated(0, 0, 0, 0.09)),
  // 2026-12-16 (owner): EMP's own hull (white and violet, violet drives).
  SENTINEL: asset('sentinel', defensive('-z', 1.25, '#b47bff', 0.86), calibrated(0, 0, 0, 0.1)),
  WAYFARER: asset('wayfarer', cargo('+x', 1.25, 0.86), calibrated(0, 0, 0, 0.12)),

  TEMPEST: asset('tempest', offensive('+x', 1.85, '#0A75BC', 0.8), calibrated(0, 0, 0, 0.15)),
  BALLISTA: asset('ballista', offensive('-z', 1.50, '#ff5a64', 0.92), calibrated(0, 0, 0, 0.09)),
  // 2026-12-24 (owner): the Hook's, Mirror's and Colossus's own hulls (CATACLYSM, PRAETORIAN, LEVIATHAN).
  LEVIATHAN: asset('leviathan', defensive('-z', 1.85, '#ffb52e', 1.02), calibrated(0, 0, 0, 0.15)),
  PRAETORIAN: asset('praetorian', defensive('-z', 1.85, '#7fdcff', 0.94), calibrated(0, 0, 0, 0.16)),
  ATLAS: asset('atlas', cargo('+z', 1.35, 1), calibrated(-15, 0, 0, 0.12)),
  NULLIFIER: asset('nullifier', {
    facing: '-z',
    scale: 2,
    light: { color: '#5fd8e0', intensity: 1.85, distance: 3.2 },
    trail: { color: '#5fd8e0', width: 0.9 },
  }, calibrated(0, 0, 0, 0)),
  /*
    D200. The claws lead (2026-12-15 hull, nose on -z like the other renewed ones). Tier-three size.
    It flies with a fleet and fires nothing, so it takes a support craft's gentle
    light rather than a warship's, in its own hull's yellow (owner 2026-12-15).
  */
  GARBAGE_COLLECTOR: asset('garbage-collector', {
    facing: '-z',
    scale: 1.85,
    light: { color: '#ffc94a', intensity: 1.25, distance: 2.5 * 1.85 },
    trail: { color: '#ffc94a', width: 0.96 },
  }, calibrated(0, 0, 0, 0.12)),

  CATACLYSM: asset('cataclysm', offensive('-z', 3, '#b6f03c', 1.12), calibrated(0, 0, 0, 0.13)),
  /*
    D196'S THREE. Scale sits inside the tier-4 band the two originals already set
    (Cataclysm 3.0, Citadel 2.5) rather than above it, so D165's "no hull is drawn
    smaller than one of a lower tier" holds and none of them out-masses the two
    hulls the tier was built around. Drive colours are COLD, which is what
    `visual-design.md` reserves for an ordinary combat hull — amber, red and
    strategic red are spoken for — and the Argosy takes the cargo green every hold
    in the game already flies.
  */
  CORSAIR: asset('corsair', offensive('-z', 2.7, '#ff4b4b', 1.06), calibrated(0, 0, 0, 0.14)),
  CITADEL: asset('citadel', defensive('-z', 2.5, '#46e0f0', 1.18), calibrated(0, 0, 0, 0.21)),
  PALADIN: asset('paladin', defensive('-z', 2.6, '#ece6dc', 1.1), calibrated(0, 0, 0, 0.13)),
  // The Argosy's supplied model has its visible nose on -X. Keeping the correction in `facing`
  // fixes every flight scene instead of layering a convoy-only rotation over the symptom.
  ARGOSY: asset('argosy', cargo('-x', 2.4, 1.14), calibrated(0, 0, 0, 0.12)),
} as const satisfies Record<Exclude<MobileHullId, PhysicalHullId | BaseExtraHullId>, FleetV2Asset>;

export const FLEET_V2_ASSET_MANIFEST = {
  ...LEGACY_FLEET_ASSETS,
  /*
    The physical season's warships fly the hull the base and the battle draw for them (`KIT_SHIPS`, v2base/kitModels.ts),
    so a fleet looks the same in the galaxy (owner 2026-12-06; `galaxy-flies-kit-hulls.test.ts` pins every one).
  */
  SHIELD: LEGACY_FLEET_ASSETS.CITADEL,
  BULWARK: LEGACY_FLEET_ASSETS.STRONGHOLD,
  SHREDDER: LEGACY_FLEET_ASSETS.NULLIFIER,
  SNIPER: LEGACY_FLEET_ASSETS.TALON,
  ASSASSIN: LEGACY_FLEET_ASSETS.PIKE,
  SWARM: LEGACY_FLEET_ASSETS.DART,
  BOMBER: LEGACY_FLEET_ASSETS.VIPER,
  REPAIR: LEGACY_FLEET_ASSETS.GARBAGE_COLLECTOR,
  VORTEX: LEGACY_FLEET_ASSETS.WARDEN,
  EMP: LEGACY_FLEET_ASSETS.SENTINEL,
  HUNTER: LEGACY_FLEET_ASSETS.CORSAIR,
  GUARDIAN: LEGACY_FLEET_ASSETS.PALADIN,
  LANCER: LEGACY_FLEET_ASSETS.BALLISTA,
  HOOK: LEGACY_FLEET_ASSETS.CATACLYSM,
  MIRROR: LEGACY_FLEET_ASSETS.PRAETORIAN,
  COLOSSUS: LEGACY_FLEET_ASSETS.LEVIATHAN,
} as const satisfies Record<MobileHullId, FleetV2Asset>;
