import planetVersions from './planet-assets.json';
import {
  HANGAR,
  cosmeticById,
  INSTRUMENT_MAX_LEVEL,
  type BuildingId,
  type GroundHullId,
  type HullId,
  type InstrumentId,
  type ResearchProjectId,
  type SatelliteId,
} from '@astera/rules';
import { noseVector, type CraftPose, type Facing } from '../galaxy/craftMetadata.js';
import { FLEET_V2_ASSET_MANIFEST } from './fleet-v2-assets.js';
export { FLEET_V2_ASSET_MANIFEST } from './fleet-v2-assets.js';

/**
 * The art, mapped to the game.
 *
 * Two rules govern this file.
 *
 * ONE: installations come in tiers, and the tier is chosen by LEVEL — so raising a
 * Telescope visibly replaces the dish with a bigger one. A player should be able to
 * see their planet get stronger without reading a number, and should be able to see
 * what the NEXT level looks like before paying for it.
 *
 * TWO: nothing is ever borrowed. A render that means one thing must not be used to
 * stand for another, however convenient — a Bastion drawn as a ship would state the
 * one thing about it that is false.
 */

const BASE = '/assets/images';

/** L1–2 → tier 1, L3–4 → tier 2, L5+ → tier 3. */
export const tierOf = (level: number): 1 | 2 | 3 => (level >= 5 ? 3 : level >= 3 ? 2 : 1);

/**
 * WHERE A LADDER'S THREE RENDERS CHANGE. Owner, 2026-09-24: "ortalama bir şekilde
 * dağıtmalıyız".
 *
 * They changed at L3 and L5 (`tierOf`) and never again, on ladders that climb past
 * twenty — a Refinery at 18 wore the picture it had at 5. A ladder with a top splits
 * it in thirds, so its last picture is where its last rungs are (a Hangar of 10:
 * 1–3, 4–6, 7–10); one without uses the owner's breakpoints, 1–8, 9–14, 15 and up.
 * `tierOf` stays for the ground guns, whose tier is a COUNT of guns standing.
 */
export const artTier = (level: number, max: number | null): 1 | 2 | 3 => {
  if (max === null) return level >= 15 ? 3 : level >= 9 ? 2 : 1;
  const tier = Math.ceil((Math.max(1, level) * 3) / max);
  return tier >= 3 ? 3 : tier === 2 ? 2 : 1;
};

export const RESOURCE_ART = {
  // The owner's semi-cosy set (2026-12-03, 1.2; agy, cut by `tools/v2-ui-icons.py`).
  alloy: '/assets/v2base/ui/alloy.webp',
  crystal: '/assets/v2base/ui/crystal.webp',
  deuterium: '/assets/v2base/ui/deuterium.webp',
  /** Asteryum (owner 2026-11-25): the fourth resource's picture, in the same render language (agy, a lavender geode). */
  asterium: `${BASE}/resources/asterium.webp`,
} as const;

const ui = (name: string): string => `/assets/v2base/ui/${name}.webp`;
const house = (name: string): string => `/assets/ui/icons/${name}.webp`;
/** The v2 interface's painted icons: what a press does, what a battle earned, where to go. A place the galaxy already draws wears its icon (K5). */
export const V2_ART = {
  gem: ui('gem'), trophy: ui('trophy'),
  info: ui('info'), upgrade: ui('upgrade'), finish: ui('finish'), clear: ui('clear'), row: ui('row'),
  army: house('cos-ship'), research: house('nav-research'), repair: ui('repair'), weapons: ui('weapons'), ramp: ui('ramp'),
  build: ui('build'), log: ui('log'), layout: ui('layout'),
  universe: ui('universe'),
  challenge: ui('challenge'), champion1: ui('champion-1'), champion2: ui('champion-2'), champion3: ui('champion-3'),
  star: ui('star'), starEmpty: ui('star-empty'), victory: ui('victory'), defeat: ui('defeat'),
} as const;

/** Each figure's painted icon, in its own colour (owner 2026-12-04, D1; `icons3/raw/STATS.jpeg`). */
export const STAT_ART = {
  hp: ui('stat-hp'), dps: ui('stat-dps'), range: ui('stat-range'), speed: ui('stat-speed'), housing: ui('stat-housing'),
  time: ui('stat-time'), splash: ui('stat-splash'), heal: ui('stat-heal'), storage: ui('stat-storage'),
} as const;

/** Owner-supplied renders for the two strategic decisions. */
export const STRATEGIC_ART = {
  interceptor: `${BASE}/general/anti-strategic-battery.png`,
  /** The weapon itself. It wore the Death Star Protocol's row until that retired (2026-10-01). */
  deathStar: `${BASE}/ships/death_star.png`,
} as const;

/** The Repair Station (Kalıcı gemi hasarı): owner-supplied, one render, no ladder. */
export const REPAIR_STATION_ART = `${BASE}/general/repair_station_1.png`;

/** The shared square artwork; derived from assets/branding/app-icon-master.png. */
export const LOGO = {
  /** The square app artwork the web front page shows. */
  lockup: `${BASE}/logos/53c4b783a434/logo-lockup.png`,
  /** The flat turquoise mark every in-app surface draws; the app icon keeps the square artwork. */
  mark: `${BASE}/logos/a4607a0fdbc3/logo-mark.svg`,
} as const;

/** The drone that films a battle to share (owner 2026-12-25). */
export const SHARE_ART = { drone: '/assets/v2base/share/camera-drone-v1.webp' } as const;

/** The painted key art behind the app's front door, in layers: the world, three hulls and their exhaust. */
export const FRONT_DOOR_ART = {
  world: `${BASE}/frontdoor/world-v1.webp`,
  flagship: `${BASE}/frontdoor/flagship-v1.webp`,
  flagshipFire: `${BASE}/frontdoor/flagship-fire-v1.webp`,
  escortLeft: `${BASE}/frontdoor/escort-left-v1.webp`,
  escortLeftFire: `${BASE}/frontdoor/escort-left-fire-v1.webp`,
  escortRight: `${BASE}/frontdoor/escort-right-v1.webp`,
  escortRightFire: `${BASE}/frontdoor/escort-right-fire-v1.webp`,
} as const;

/* ── planets ────────────────────────────────────────────────── */

const PLANET_COUNT = 16;

const hash = (seed: string): number => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};

/**
 * Which world a planet is, forever.
 *
 * Derived from the id, so a planet looks the same to its owner and to everyone
 * watching it — a planet whose appearance drifted between screens would be a
 * different planet as far as the player's memory is concerned, and this game is
 * built on remembering who is who.
 */
export const planetArt = (planetId: string): string =>
  planetFile(`images/planets/planet_${String(planetLook(planetId))}.png`);

/** Which of the sixteen looks a world is, 1-based: the card and the models share it. */
export const planetLook = (planetId: string): number => (hash(planetId) % PLANET_COUNT) + 1;

/**
 * A PLANET FILE, ASKED FOR BY ITS CONTENT (F9). Production serves `/assets/` immutable
 * for a year, and these names never change — so each URL carries the file's hash from
 * `planet-assets.json` (written by the tools that make the files): a browser keeps a
 * world's card and models for a year, and a replaced file is a new URL it fetches once.
 */
const PLANET_VERSIONS: Readonly<Record<string, string>> = planetVersions;
function planetFile(path: string): string {
  return `/assets/${path}?v=${PLANET_VERSIONS[path] ?? '0'}`;
}

const TIER_SUFFIX = { far: '-far', lite: '-lod', full: '' } as const;

/**
 * THE SAME WORLD IN 3D (F9 · K7): the look's model at a tier — `far` for a speck, `lite`
 * for most worlds in view, `full` for one the camera is close to (`tools/models.mjs`).
 * Same look as `planetArt`, whose card is rendered from the full model.
 */
export const planetModel = (planetId: string, tier: keyof typeof TIER_SUFFIX): string =>
  planetFile(`models/planets/defaults/planet_${String(planetLook(planetId))}${TIER_SUFFIX[tier]}.glb`);

/** A close battlefield uses the full rocky surface, rather than a distant galaxy LOD. */
export const BATTLEFIELD_PLANET_MODEL = planetFile('models/planets/defaults/planet_4.glb');

/**
 * Every world render there is.
 *
 * Which planet gets which is decided from its id, so a 351-world galaxy reuses
 * all of these and there is no way to know which until the payload arrives.
 * Derived from `PLANET_COUNT` rather than listed, so a seventeenth render is
 * picked up by whatever preloads them.
 */
export const PLANET_ART: readonly string[] = Array.from(
  { length: PLANET_COUNT },
  (_, i) => planetFile(`images/planets/planet_${String(i + 1)}.png`),
);

/* ── hulls ──────────────────────────────────────────────────── */

/** Each monument's own portrait, rendered from its galaxy model; by ordinal, in the galaxy's model order (four Hard, four Easy). */
const MONUMENT_PORTRAITS = ['abandoned-space-wreckage', 'abandoned-station', 'ancient-observatory', 'ancient-stargate',
  'shattered-world-ship', 'fragmented-dyson-sphere', 'sleeping-guard', 'ancient-war-cemetery'] as const;
export const monumentPortrait = (ordinal: number): string | null => {
  const name = MONUMENT_PORTRAITS[ordinal - 1];
  return name === undefined ? null : `/assets/images/monuments/${name}-v1.webp`;
};

export const HULL_ART: Record<HullId, string | null> = {
  ...Object.fromEntries(
    Object.entries(FLEET_V2_ASSET_MANIFEST).map(([id, entry]) => [id, entry.card]),
  ) as Pick<Record<HullId, string>, keyof typeof FLEET_V2_ASSET_MANIFEST>,
  /**
   * THE TURRET ITSELF, AT ITS FIRST TIER. No longer a borrow and no longer blank.
   *
   * Both guns were `null` because the only art in the repo was a ship, and a
   * Bastion drawn as a ship states the one thing about it that is false: that it
   * can leave. The owner has now supplied a gun on a base plate for each of them,
   * so the reason has gone and the render is the honest picture.
   *
   * This entry is the tier-1 render, for callers that know a hull and not a count.
   * A surface that knows how many are STANDING should use `groundArt` instead —
   * a battery's only ladder is how many guns are in it.
   */
  BASTION: `${BASE}/general/bastion_1.png`,
  HARPOON: `${BASE}/general/harpoon_1.png`,
  THORN: `${BASE}/general/thorn_1.png`,
  /**
   * The craft's own render, at its first tier.
   *
   * A hull card shows what you are buying, and what you are buying is the craft
   * rather than a level of it — the ladder of three lives on the Drill's own detail
   * sheet, where the level is the thing being sold.
   */
  PROSPECTOR: `${BASE}/drills/drill_1.png`,
};

/** The moon's two instruments (Ay F9b): the Gate ring and the Gözcü dish. */
export const MOON_ART = {
  gate: `${BASE}/premium/moon/moon-gate-v1.webp`,
  gozcu: `${BASE}/premium/moon/moon-gozcu-v1.webp`,
} as const;

/** Original cinematic hardware renders. Lossless masters and prompts: assets/source/premium/research. */
const RESEARCH_BASE = `${BASE}/premium/research`;
export const RESEARCH_ART: Record<ResearchProjectId, string> = {
  ISOTOPE_SPECTROMETRY: `${RESEARCH_BASE}/isotope-spectrometry-v1.webp`,
  DENSE_FUEL_CELLS: `${RESEARCH_BASE}/dense-fuel-cells-v1.webp`,
  GRAVITIC_CHARGES: `${RESEARCH_BASE}/gravitic-charges-v1.webp`,
  DEUTERIUM_SYNTHESIS: `${RESEARCH_BASE}/deuterium-synthesis-v1.webp`,
  YARD_AUTOMATION: `${RESEARCH_BASE}/yard-automation-v1.webp`,
  AI_ROBOTS: `${RESEARCH_BASE}/ai-robots-v1.webp`,
  PROSPECTOR_HOLDS: `${RESEARCH_BASE}/prospector-holds-v1.webp`,
  CARGO_HOLDS: `${RESEARCH_BASE}/cargo-holds-v1.webp`,
  STARSHIP_ENGINEERING: `${RESEARCH_BASE}/starship-engineering-v1.webp`,
  SHIP_POWER: `${RESEARCH_BASE}/ship-power-v1.webp`,
  SHIP_ARMOR: `${RESEARCH_BASE}/ship-armor-v1.webp`,
  SHIP_SHIELDS: `${RESEARCH_BASE}/ship-shields-v1.webp`,
  SHIP_PROPULSION: `${RESEARCH_BASE}/ship-propulsion-v1.webp`,
  EMPLACEMENT_DOCTRINE: `${RESEARCH_BASE}/emplacement-doctrine-v1.webp`,
  INTERCEPTION_GRID: `${RESEARCH_BASE}/interception-grid-v1.webp`,
  STRATEGIC_STOCKPILE: `${RESEARCH_BASE}/strategic-stockpile-v1.webp`,
  INDUSTRIAL: `${RESEARCH_BASE}/industrial-v1.webp`,
  RADIATION_SHIELDING: `${RESEARCH_BASE}/radiation-shielding-v1.webp`,
  LUNAR_CAPTURE: `${RESEARCH_BASE}/lunar-capture-v1.webp`,
};

export const PROBE_ART = `${BASE}/ships/explorer_ship.png`;

/**
 * A GROUND BATTERY, TIERED BY HOW MANY GUNS ARE STANDING.
 *
 * The three ground guns are the only hardware in the game with three renders and no
 * level, so rule ONE at the top of this file needed one restatement to apply: a
 * battery's ladder is its COUNT. One gun is a gun; six is an emplacement, and the
 * renders say exactly that — a single barrel, then a heavier one, then a bank of
 * three on the same plate.
 *
 * The thresholds are `tierOf`'s, read off the number standing rather than off a
 * level, so there is one ladder rule in this file and not two. `Math.max(1, …)` at
 * the call site keeps a planet with nothing on the ground showing what it would be
 * buying instead of an empty well.
 */
export const groundArt = (id: GroundHullId, standing: number): string =>
  `${BASE}/general/${id.toLowerCase()}_${String(tierOf(standing))}.png`;

/**
 * What the battery becomes with one more gun — or null when it looks the same.
 *
 * The anticipation hook, in the one place a player can act on it: the row that
 * sells the gun. "Build one more and the plate carries three barrels."
 */
export function nextGroundArt(id: GroundHullId, standing: number): string | null {
  if (tierOf(standing) === tierOf(standing + 1)) return null;
  return groundArt(id, standing + 1);
}

/**
 * Real geometry, where it exists.
 *
 * The 2D renders stay: they are what the shipyard and the panels use, and they are
 * better at panel size than a model would be. This is only for the galaxy, where a
 * craft is seen from every angle as the camera moves and a billboard starts to
 * give itself away.
 */
export const MODEL = {
  probe: '/assets/models/ships/explorer_ship.glb',
  probeUfo: '/assets/models/probes/probe_ufo.glb',
  /**
   * The ground guns, one low-poly turret each after its 2D render (owner 2026-10-26). They never
   * travel; they are drawn instanced on the planet's face, barrel along +Z toward the attacker.
   */
  bastion: '/assets/models/ground/bastion.glb',
  harpoon: '/assets/models/ground/harpoon.glb',
  thorn: '/assets/models/ground/thorn.glb',
  dart: FLEET_V2_ASSET_MANIFEST.DART.model,
  pike: FLEET_V2_ASSET_MANIFEST.PIKE.model,
  rampart: FLEET_V2_ASSET_MANIFEST.RAMPART.model,
  warden: FLEET_V2_ASSET_MANIFEST.WARDEN.model,
  courier: FLEET_V2_ASSET_MANIFEST.COURIER.model,
  viper: FLEET_V2_ASSET_MANIFEST.VIPER.model,
  talon: FLEET_V2_ASSET_MANIFEST.TALON.model,
  stronghold: FLEET_V2_ASSET_MANIFEST.STRONGHOLD.model,
  sentinel: FLEET_V2_ASSET_MANIFEST.SENTINEL.model,
  wayfarer: FLEET_V2_ASSET_MANIFEST.WAYFARER.model,
  tempest: FLEET_V2_ASSET_MANIFEST.TEMPEST.model,
  ballista: FLEET_V2_ASSET_MANIFEST.BALLISTA.model,
  leviathan: FLEET_V2_ASSET_MANIFEST.LEVIATHAN.model,
  praetorian: FLEET_V2_ASSET_MANIFEST.PRAETORIAN.model,
  atlas: FLEET_V2_ASSET_MANIFEST.ATLAS.model,
  nullifier: FLEET_V2_ASSET_MANIFEST.NULLIFIER.model,
  garbageCollector: FLEET_V2_ASSET_MANIFEST.GARBAGE_COLLECTOR.model,
  cataclysm: FLEET_V2_ASSET_MANIFEST.CATACLYSM.model,
  corsair: FLEET_V2_ASSET_MANIFEST.CORSAIR.model,
  citadel: FLEET_V2_ASSET_MANIFEST.CITADEL.model,
  paladin: FLEET_V2_ASSET_MANIFEST.PALADIN.model,
  argosy: FLEET_V2_ASSET_MANIFEST.ARGOSY.model,
  deathStar: '/assets/models/ships/death_star.glb',
  /** The Trade Ship NPC. A craft, not a building — it flies, so it is aimed. */
  tradeShip: '/assets/models/ships/trade_ship.glb',
  /** The mining craft, and the Drill's own body. Owner-supplied; no longer a borrow. */
  drill: '/assets/models/drills/drill.glb',
  /**
   * WHAT A RAID LOOKS LIKE FROM ORBIT. D44.
   *
   * Fired by the squadron over the ten seconds a landing takes, at a quarter to a
   * half the size of the ship that launched it. It is a craft rather than a prop —
   * it is aimed, it flies nose-first, and it has a facing like anything else that
   * is pointed somewhere.
   */
  missile: '/assets/models/missiles/rocket-premium-v2.glb',
  radiationBombL1: '/assets/models/missiles/radiation-bomb-l1.glb',
  radiationBombL2: '/assets/models/missiles/radiation-bomb-l2.glb',
  radiationBombL3: '/assets/models/missiles/radiation-bomb-l3.glb',
  /**
   * One chunk of wreckage. D32.
   *
   * Not a craft: it is never oriented, so it has no `MODEL_FACING` entry and wants
   * none. It is drawn instanced and tumbling in a ring around a planet that has
   * just been fought over.
   */
  debris: '/assets/models/debris/debris.glb',
} as const;

/**
 * Which way each hull's nose points inside its own file.
 *
 * Measured, not guessed — every model was rendered from six sides and read off
 * the engine bells. `orientedCraft` turns each onto +Z so `lookAt` aims the nose
 * and not the exhaust. A new hull MUST get an entry here: without one it will fly
 * backwards or sideways, and that is the sort of thing nobody notices in review
 * and everybody notices in play.
 */
export const MODEL_FACING: Record<string, Facing> = {
  [MODEL.radiationBombL1]: '+z',
  [MODEL.radiationBombL2]: '+z',
  [MODEL.radiationBombL3]: '+z',
  [MODEL.probeUfo]: '+z',
  // Keyed by the catalogue's own URLs (a renewed one carries its `?v=`); the 2026-12-16 dragon is polished nose on -z.
  ...Object.fromEntries(Object.entries({ 'ship-red-dragon': '-z', 'ship-scorpion': '+z', 'ship-shark': '-x', 'ship-stingray': '+z', 'ship-skull': '-z' } as const)
    .flatMap(([id, facing]) => { const item = cosmeticById(id); return [item?.model, item?.lodModel, item?.previewModel].flatMap(url => (url ? [[url, facing]] : [])); })),
  ...Object.fromEntries(
    Object.values(FLEET_V2_ASSET_MANIFEST).map(({ model, facing }) => [model, facing]),
  ),
  [MODEL.probe]: '-x',
  [MODEL.bastion]: '+z',
  [MODEL.harpoon]: '+z',
  [MODEL.thorn]: '+z',
  /**
   * The drill bit leads, but its authored body is pitched rather than lying on X.
   * A principal-component fit over all 2,189 vertices gives the body axis below;
   * the positive end is the bit (the six-side view settles the sign). Declaring
   * only `+x` preserved the native −30° pitch, so a horizontal route visibly had
   * the bit pointing below its destination. The full vector lets `orientedCraft`
   * level that pitch before the parent aims its canonical +Z at the route.
   */
  [MODEL.drill]: noseVector(0.8652, -0.5010, 0.0208),
  /** GD Rocket_1 is exported nose-first onto +Z; its fins and nozzle face aft. */
  [MODEL.missile]: '+z',
  /**
   * The strategic hull is diagonal too. A fit over its 12,490 vertices gives the
   * long axis (0.710, 0.408, -0.574); the pointed end in the six-side render is
   * the positive-X/positive-Y/negative-Z end. Keeping only its XZ projection
   * corrected the sideways crab but left the 24° source pitch intact, so the
   * weapon visibly travelled nose-up. The full vector is levelled onto +Z.
   */
  [MODEL.deathStar]: noseVector(0.7101, 0.408, -0.5736),
  /**
   * THE TRADE SHIP. Measured off `assets/source/models/ships/trade_ship.glb`:
   * the loader was pointed at the SOURCE file rather than the served one,
   * because `tools/models.mjs` only resizes textures, simplifies meshes and
   * meshopt-compresses — it never rotates or re-orients geometry, so source
   * and served agree on facing.
   *
   * The scene graph gave no naming hint (one mesh, named `mesh_0`, on node
   * `mesh_node`, one material named `material`), so this was read off six
   * rasterised silhouettes: a bridge/canopy carrying a window and a sensor
   * mast sits at the −X end, and a stepped, layered nozzle cluster sits at
   * +X. A principal-component fit over all 15,643 vertices gives an axis of
   * (0.997, −0.012, 0.081) — 4.7° off pure X, well inside named-compass
   * territory next to the missile's 56.5° or the Death Star's 24° diagonal —
   * so this is declared as a named facing rather than a `noseVector`.
   */
  [MODEL.tradeShip]: '-x',
};

/**
 * Fine owner-reviewed Fleet V2 pose after `MODEL_FACING` establishes +Z.
 * Height was calibrated at the manifest's authored preview scale, so divide it
 * back to normalised model space before the live `Hull` group reapplies that scale.
 */
export const MODEL_POSE: Record<string, CraftPose> = Object.fromEntries(
  Object.values(FLEET_V2_ASSET_MANIFEST).map(({ model, pose, scale }) => [
    model,
    { rotation: pose.rotation, height: pose.height / scale },
  ]),
);

/**
 * The hull a squadron is drawn as, in the galaxy.
 *
 * The Prospector's borrow is over: it flew as a Hauler for three phases because no
 * mining craft existed, and the owner has now supplied one. A drill bit leading a
 * hull says what the craft is before any label does, which is the whole reason this
 * file forbids borrowing in the first place.
 */
export const HULL_MODEL: Record<HullId, string> = {
  ...Object.fromEntries(
    Object.entries(FLEET_V2_ASSET_MANIFEST).map(([id, entry]) => [id, entry.model]),
  ) as Pick<Record<HullId, string>, keyof typeof FLEET_V2_ASSET_MANIFEST>,
  // Ground defence never travels, so it is never drawn in transit. Present only
  // so the map is total and nothing has to guard against a missing key.
  BASTION: MODEL.bastion,
  HARPOON: MODEL.harpoon,
  THORN: MODEL.thorn,
  PROSPECTOR: MODEL.drill,
};

/**
 * The cheaper geometry used once a formation hull is screen-small.
 *
 * Ground batteries do not travel, and the Prospector currently has no derived
 * LOD. Keeping the map total lets the formation renderer retain its hook order if
 * one nevertheless appears in an older payload; those entries simply reuse their
 * full model rather than disappearing.
 */
export const HULL_LOD_MODEL: Record<HullId, string> = {
  ...Object.fromEntries(
    Object.entries(FLEET_V2_ASSET_MANIFEST).map(([id, entry]) => [id, entry.lodModel]),
  ) as Pick<Record<HullId, string>, keyof typeof FLEET_V2_ASSET_MANIFEST>,
  BASTION: MODEL.bastion,
  HARPOON: MODEL.harpoon,
  THORN: MODEL.thorn,
  PROSPECTOR: MODEL.drill,
};

/**
 * HOW HIGH A HULL IS DRAWN ABOVE ITS OWN ORIGIN, in the units `Hull` is scaled in.
 *
 * THE FLAME HAS TO KNOW THIS, which is the whole reason it is a function rather
 * than a lookup at one call site. Several hulls carry a positive `pose.height`
 * because the models sit low in their own files; the plume, the drive glow and the
 * wake were all anchored at the group's origin, so on every lifted hull the
 * exhaust burned from a point under the tail instead of out of it. One number,
 * read by the hull and by its fire.
 *
 * Zero — never undefined — for anything with no authored pose: the probe, the
 * drill and the three ground guns, none of which are in the Fleet V2 manifest.
 */
export const hullPoseLift = (hull: HullId): number =>
  MODEL_POSE[HULL_MODEL[hull]]?.height ?? 0;

/**
 * WHICH MODELS FLY.
 *
 * `MODEL` used to hold craft and nothing else, so "every model declares a facing"
 * was a safe rule. D32 put a piece of wreckage in it — a prop, which tumbles, has
 * no nose, and would be actively wrong to orient. The distinction is stated here
 * rather than left implicit, because the rule that matters is not "everything has
 * a facing" but "everything that is AIMED has one", and a rule nobody can see is a
 * rule the next model quietly breaks.
 *
 * A new entry in `MODEL` belongs on one of these two lists. The tests check both
 * directions: a craft without a facing flies backwards, and a facing on a prop is
 * a claim about geometry that nothing honours.
 */
export const CRAFT_MODELS: readonly string[] = [
  MODEL.probeUfo,
  ...Object.values(FLEET_V2_ASSET_MANIFEST).map(({ model }) => model),
  MODEL.probe,
  MODEL.bastion,
  MODEL.harpoon,
  MODEL.thorn,
  MODEL.drill,
  MODEL.missile,
  MODEL.radiationBombL1,
  MODEL.radiationBombL2,
  MODEL.radiationBombL3,
  MODEL.deathStar,
  MODEL.tradeShip,
];

/** Drawn, never aimed. Scenery and wreckage. */
export const PROP_MODELS: readonly string[] = [MODEL.debris];

/** Three bodies, so a field of fifty rocks does not look stamped from one mould. */
export const ASTEROID_MODELS = [
  '/assets/models/asteroids/atria-premium-v2.glb',
  '/assets/models/asteroids/stone-premium-v2.glb',
  '/assets/models/asteroids/atria-large-premium-v2.glb',
] as const;

export const ISOTOPE_MODEL = '/assets/models/asteroids/isotope-premium-v2.glb';

/**
 * THE FOUR SATELLITES, AS REAL GEOMETRY. D25.
 *
 * Only satellites are in this map now, because only satellites are in orbit. The
 * Telescope, Radar, Aegis and Veil moved to the ground where they always belonged,
 * and the Drill became a craft — this map used to carry all five and had to keep a
 * dead DRILL entry just to stay total. It is total by construction now.
 *
 * The pairing is by what each body plainly IS, not by file order: the dish is the
 * comms relay, the industrial hub is the works, the heavy rig is the mining
 * tender, the lens is the navigation mark. A player who has seen one in someone
 * else's orbit should be able to name it, because hardware is public (D15) and
 * that recognition is the only intel it hands over for free.
 */
export const SATELLITE_MODEL: Record<SatelliteId, string> = {
  FOUNDRY: '/assets/models/sattelites/sattelite_1.glb',
  BEACON: '/assets/models/sattelites/sattelite_2.glb',
  DERRICK: '/assets/models/sattelites/sattelite_3.glb',
  UPLINK: '/assets/models/sattelites/sattelite_4.glb',
};

/**
 * The rim light each satellite wears in the galaxy, at owner request.
 *
 * Bound to the BODY rather than to the job, and each one is the colour that body
 * already glows in its own render — blue hub, green lens, amber rig, violet dish.
 * A neon that fought its model would read as a bug rather than as a marker.
 */
export const SATELLITE_NEON: Record<SatelliteId, string> = {
  FOUNDRY: '#4ea8ff',
  BEACON: '#3ddc84',
  DERRICK: '#ff9c3d',
  UPLINK: '#a77bff',
};

/**
 * THE DYSON RING A DEVELOPED WORLD WEARS — ONE FILE, AND THE WHOLE LADDER.
 *
 * Owner decision: every stage of the structure is this same ring, drawn one, two,
 * three or four times at equal angles. One ring becoming two becoming three reads
 * as a project being EXTENDED, which is what raising a Core actually is; four
 * separate models read as the thing in a neighbour's orbit being replaced. It also
 * costs one download and one decode for the entire ladder.
 *
 * The composition, the colours and the sizes are rendering decisions and they live
 * with the renderer — see `galaxy/DysonShells`. Only the path belongs here.
 *
 * Three earlier exports — a woven cage, an open sphere and a spiked shell — were
 * tried as separate stages before the ring ladder replaced them, and have been
 * removed from the source tree so the pipeline no longer ships a megabyte of
 * geometry nothing references.
 */
export const DYSON_MODEL = ['/assets/models/dyson/dyson_1.glb'] as const;

/**
 * THE SAME RING, SIMPLIFIED, for a shell 22–70 px across (`dysonLod`). Owner report,
 * 2026-10-06: the procedural torus it replaced read as "a cylinder swollen like a
 * balloon". Built by `tools/models.mjs` (the `dyson` policy's `_lod` variant): same
 * bounds, band and spars at about a fifth of the triangles.
 */
export const DYSON_LOD_MODEL = '/assets/models/dyson/dyson_1_lod.glb';

export type DysonModel = (typeof DYSON_MODEL)[number];

/**
 * WHICH STAGE A WORLD IS AT — the ladder itself lives in `galaxy/DysonShells`.
 *
 * Only the file paths belong in this module. A stage is not a model: one of them
 * is the same ring drawn twice at right angles, so the composition, the colours
 * and the sizes are rendering decisions and they live with the renderer.
 */

/* ── satellites and buildings ───────────────────────────────── */

/**
 * INSTRUMENT ART, TIERED BY LEVEL. D25.
 *
 * All four now have three renders each, and raising one visibly replaces it — the
 * anticipation hook this file exists for. The Veil was the exception for two
 * phases: the render it used to wear became a real satellite under D25, and a Veil
 * drawn as somebody else's hardware would state the two things about it that are
 * false — that it is in orbit, and that it is the Beacon. It has its own dome now,
 * so the exception is over and every instrument shows the thing it actually is.
 *
 * The return type stays nullable because the callers are shared with `buildingArt`
 * and with `HULL_ART`, both of which still have honest nulls in them.
 */
export function instrumentArt(type: InstrumentId, level: number): string | null {
  const tier = artTier(level, INSTRUMENT_MAX_LEVEL[type]);
  switch (type) {
    case 'TELESCOPE':
      return `${BASE}/general/telescope_${String(tier)}.png`;
    case 'RADAR':
      return `${BASE}/general/radar_${String(tier)}.png`;
    case 'AEGIS':
      return `${BASE}/general/shield_${String(tier)}.png`;
    case 'VEIL':
      return `${BASE}/general/veil_${String(tier)}.png`;
  }
}

/**
 * The art one level from now — or null when nothing visibly changes.
 *
 * This is the anticipation hook: "at L3 your telescope becomes THAT". A tech tree
 * that only ever shows what you already own is a list of receipts.
 */
export function nextInstrumentArt(type: InstrumentId, level: number): string | null {
  const next = instrumentArt(type, level + 1);
  return next === instrumentArt(type, level) ? null : next;
}

/**
 * SATELLITE ART, UNTIERED, BECAUSE A SATELLITE HAS NO LEVELS. D25.
 *
 * One render each, and it is the same render everywhere: the panel that sells it,
 * the sheet that describes it, and the body drawn in somebody else's orbit. There
 * is no ladder to anticipate here — the choice is whether to own it at all, and
 * which slot it costs you.
 */
export const SATELLITE_ART: Record<SatelliteId, string> = {
  FOUNDRY: `${BASE}/sattelites/sattelite_type_1.png`,
  BEACON: `${BASE}/sattelites/sattelite_type_2.png`,
  DERRICK: `${BASE}/sattelites/sattelite_type_3.png`,
  UPLINK: `${BASE}/sattelites/sattelite_type_4.png`,
};

/** The top of each building's ladder, where it has one: only the Hangar does. */
export const BUILDING_TOP: Readonly<Record<BuildingId, number | null>> = {
  CORE: null,
  REFINERY: null,
  EXTRACTOR: null,
  VAULT: null,
  SHIPYARD: null,
  DEUTERIUM_PLANT: null,
  HANGAR: HANGAR.maxLevel,
};

/**
 * Buildings, at the tier their level puts them in.
 *
 * Every building ships with three renders. The Core, the Vault and the Shipyard were
 * once wired to `null`, and the producers to the alloy rock, the crystal and the
 * deuterium they make — resources where the Production tab named buildings (owner,
 * 2026-09-24; the Deuterium Plant's renders came over from master on 2026-09-25). They
 * tier by level, so raising one visibly replaces the structure, which is the
 * anticipation hook this file exists for.
 */
export function buildingArt(id: BuildingId, level: number): string | null {
  const tier = artTier(level, BUILDING_TOP[id]);
  switch (id) {
    case 'CORE':
      return `${BASE}/general/command_core_${String(tier)}.png`;
    case 'VAULT':
      return `${BASE}/general/vault_${String(tier)}.png`;
    case 'REFINERY':
      return `${BASE}/resources/alloy_refinery_${String(tier)}.png`;
    case 'EXTRACTOR':
      return `${BASE}/resources/crystal_extractor_${String(tier)}.png`;
    case 'SHIPYARD':
      return `${BASE}/general/shipyard_${String(tier)}.png`;
    case 'HANGAR':
      return `${BASE}/general/hangar_${String(tier)}.png`;
    case 'DEUTERIUM_PLANT':
      return `${BASE}/resources/deuterium_refinery_${String(tier)}.webp`;
  }
}

/**
 * The art one level on, or null when nothing visibly changes.
 *
 * Compares the RENDERS rather than the tiers: the promise this function makes is
 * "something changes", and the ladder's next look reads it rather than keeping a list
 * of its own — so a building that ever wears one picture throughout stays honest.
 */
export function nextBuildingArt(id: BuildingId, level: number): string | null {
  const next = buildingArt(id, level + 1);
  return next === buildingArt(id, level) ? null : next;
}

/** Kept for callers that do not know a level. Prefer `buildingArt`. */
export const BUILDING_ART: Record<BuildingId, string | null> = {
  CORE: `${BASE}/general/command_core_1.png`,
  REFINERY: `${BASE}/resources/alloy_refinery_1.png`,
  EXTRACTOR: `${BASE}/resources/crystal_extractor_1.png`,
  VAULT: `${BASE}/general/vault_1.png`,
  SHIPYARD: `${BASE}/general/shipyard_1.png`,
  DEUTERIUM_PLANT: `${BASE}/resources/deuterium_refinery_1.webp`,
  HANGAR: `${BASE}/general/hangar_1.png`,
};
