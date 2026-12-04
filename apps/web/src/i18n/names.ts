import {
  ALL_HULLS,
  BUILDING_IDS,
  SALVAGE,
  SATELLITE_IDS,
  type BuildingId,
  type HullClass,
  type HullId,
  type InstrumentId,
  type ResearchProjectId,
  type SatelliteId,
} from '@astera/rules';
import { SHIP_TYPES, type ShipType } from '@astera/rules/base2d';
import { compact } from '../lib/format.js';
import i18n from './index.js';

/**
 * EVERY NAME A PLAYER READS, RESOLVED FROM AN ID.
 *
 * `packages/rules` owns the ids and the numbers and stays language-free — it is
 * the shared source of truth for the server and the simulator, and a translation
 * table in there would be I/O by another name (and would put the same string in
 * three places that cannot all be right at once). So the client owns the names,
 * keyed by the rules' own ids, and every surface asks for them here.
 *
 * These are functions rather than the `Record` tables they replace, because a
 * table is built once at module load and a name has to change when the language
 * does. Every caller is inside a component that renders translated text, so it is
 * already re-rendering when `languageChanged` fires.
 */

export const buildingName = (id: BuildingId): string => i18n.t(`vocabulary.building.${id}.name`);

const MONUMENT_NAME_KEYS = [
  'monument.names.one', 'monument.names.two', 'monument.names.three', 'monument.names.four', 'monument.names.five',
  'monument.names.six', 'monument.names.seven', 'monument.names.eight',
] as const;

/**
 * LAST SEASON'S EIGHT, ONE PER MONUMENT. Owner decision, 2026-10-10: "Vantasia • Kadim Yıldız
 * Geçidi" wherever a monument is named. Index N − 1 is monument N; `/api/season` states them
 * (`useSeason` hands them here as the payload arrives, before React reads it), and a rank
 * nobody finished leaves its monument plain.
 */
let honorees: readonly (string | null)[] = [];
export function setMonumentHonorees(names: readonly (string | null)[]): void {
  honorees = names;
}

/** The commander monument N is named for, or null while that rank stands unclaimed. */
export function monumentHonoree(ordinal: number | undefined): string | null {
  if (ordinal === undefined || !Number.isInteger(ordinal) || ordinal < 1 || ordinal > MONUMENT_NAME_KEYS.length) return null;
  const name = honorees[ordinal - 1]?.trim() ?? '';
  return name === '' ? null : name;
}

/** Public ordinals identify the eight landmarks; missing legacy identities stay readable. */
export function monumentName(ordinal: number | undefined): string {
  if (ordinal === undefined || !Number.isInteger(ordinal)) {
    return i18n.t('monument.genericTitle');
  }
  const key = MONUMENT_NAME_KEYS[ordinal - 1];
  if (key === undefined) return i18n.t('monument.genericTitle');
  const name = monumentHonoree(ordinal);
  return name === null ? i18n.t(key) : i18n.t('monument.honoured', { name, monument: i18n.t(key) });
}
export const buildingTag = (id: BuildingId): string => i18n.t(`vocabulary.building.${id}.tag`);
export const buildingRole = (id: BuildingId): string => i18n.t(`vocabulary.building.${id}.role`);
export const buildingDetail = (id: BuildingId): string => i18n.t(`vocabulary.building.${id}.detail`);

export const instrumentLabel = (id: InstrumentId): string =>
  i18n.t(`vocabulary.instrument.${id}.name`);
export const instrumentTag = (id: InstrumentId): string =>
  i18n.t(`vocabulary.instrument.${id}.tag`);
export const instrumentRole = (id: InstrumentId): string =>
  i18n.t(`vocabulary.instrument.${id}.role`);
export const instrumentDetail = (id: InstrumentId): string =>
  i18n.t(`vocabulary.instrument.${id}.detail`);

/**
 * The longer line on the planet screen, which differs by whether you own one.
 *
 * An instrument you do not have is sold on what it would let you do and on what
 * it costs you (an Uplink overhead); one you have is described by what it is
 * doing now. Two sentences, two keys, and the level picks between them.
 */
export const instrumentPitch = (id: InstrumentId, level: number): string =>
  i18n.t(level === 0 ? `vocabulary.instrument.${id}.roleNone` : `vocabulary.instrument.${id}.roleOwned`);

export const satelliteLabel = (id: SatelliteId): string => i18n.t(`vocabulary.satellite.${id}.name`);
export const satelliteTag = (id: SatelliteId): string => i18n.t(`vocabulary.satellite.${id}.tag`);
export const satelliteRole = (id: SatelliteId): string => i18n.t(`vocabulary.satellite.${id}.role`);
export const satelliteDetail = (id: SatelliteId): string => i18n.t(`vocabulary.satellite.${id}.detail`);
export const satelliteBlurb = (id: SatelliteId): string =>
  i18n.t(`vocabulary.satellite.${id}.blurb`);

/**
 * THE ROLE A HULL FIGHTS AS — not the family it is sold under.
 *
 * Two different taxonomies over the same ships, and the interface conflated them
 * for most of this project's life. `hullTag` and the shipyard bands answer "where
 * do I find this"; these answer "what happens when it meets that", which is the
 * only question a battle asks.
 */
export const combatClassLabel = (cls: HullClass): string =>
  i18n.t(`vocabulary.combatClass.${cls}.name`);
export const combatClassTag = (cls: HullClass): string =>
  i18n.t(`vocabulary.combatClass.${cls}.tag`);

/**
 * THE RULES' NUMBERS A HULL'S COPY MAY QUOTE, filled in here rather than typed into
 * a locale file, so the sentence and the constant cannot part company. Every hull
 * gets the same map; a sentence that does not name a figure simply ignores it.
 */
const hullFigures = () => ({ salvage: compact(SALVAGE.perCollector) });

const BASE_SHIPS = new Set<string>(SHIP_TYPES);
let baseSeason = false;
export function setBaseSeason(active: boolean): void {
  baseSeason = active;
}
const isBaseShip = (id: string): id is ShipType => BASE_SHIPS.has(id);

export const hullLabelFor = (id: HullId, base = baseSeason): string =>
  (base && isBaseShip(id) ? i18n.t(`base2.ships.${id}`) : i18n.t(`vocabulary.hull.${id}.name`));
export const hullLabel = (id: HullId): string => hullLabelFor(id);
export const hullTag = (id: HullId): string => i18n.t(`vocabulary.hull.${id}.tag`, hullFigures());
export const hullRole = (id: HullId): string => i18n.t(`vocabulary.hull.${id}.role`, hullFigures());
export const hullPitch = (id: HullId): string => i18n.t(`vocabulary.hull.${id}.pitch`, hullFigures());
export const hullDetail = (id: HullId): string =>
  i18n.t(`vocabulary.hull.${id}.detail`, hullFigures());

const HULL_IDS = new Set<string>(ALL_HULLS);
const INSTRUMENT_IDS = new Set<string>(['TELESCOPE', 'RADAR', 'AEGIS', 'VEIL']);

/**
 * The same lookups, for a string that MIGHT be an id.
 *
 * Used where the id came off the wire rather than out of a typed table — an error
 * payload, a notification payload — so an unrecognised value has to fall through
 * rather than throw. Returning null lets the caller keep whatever it was given,
 * which is the honest thing to print for a hull a newer server knows about.
 */
export const hullNameFor = (id: string, base = baseSeason): string | null =>
  (HULL_IDS.has(id) ? hullLabelFor(id as HullId, base) : null);
export const hullName = (id: string): string | null => hullNameFor(id);

export const instrumentName = (id: string): string | null =>
  INSTRUMENT_IDS.has(id) ? instrumentLabel(id as InstrumentId) : null;

/** A building or a satellite off the wire (a strategic report's losses, C17). */
export const buildingNameOf = (id: string): string | null => {
  const known = BUILDING_IDS.find((building) => building === id);
  return known === undefined ? null : buildingName(known);
};
export const satelliteNameOf = (id: string): string | null => {
  const known = SATELLITE_IDS.find((satellite) => satellite === id);
  return known === undefined ? null : satelliteLabel(known);
};

/** The four things a season can hand you, announced the moment they open. */
export type Unlockable = 'TELESCOPE' | 'RADAR' | 'EXPLORER' | 'VEIL';

const UNLOCKABLE = new Set<string>(['TELESCOPE', 'RADAR', 'EXPLORER', 'VEIL']);

/**
 * An unlock's headline and body.
 *
 * The notification payload carries the server's own English pair as well, and it
 * is used verbatim when the `unlock` field names something this build has never
 * heard of — the same fallback the error catalogue uses, for the same reason.
 */
export function unlockCopy(
  unlock: string | undefined,
  fallback: { title: string; body: string },
): { title: string; body: string } {
  if (unlock === undefined || !UNLOCKABLE.has(unlock)) return fallback;
  const id = unlock as Unlockable;
  return {
    title: i18n.t(`vocabulary.unlock.${id}.title`),
    body: i18n.t(`vocabulary.unlock.${id}.body`),
  };
}

/**
 * WHAT A RESEARCH PROJECT IS CALLED, IN ONE PLACE. T12 · D141.
 *
 * `buildOrderName` had its own list of four, written when four was all there was,
 * so a queued Cargo Holds order printed the raw id `CARGO_HOLDS` on the build
 * queue. The research panel had a fifteen-entry copy table of its own. Two lists
 * for one question is how the first one falls behind.
 *
 * The key is derived from the id, so a sixteenth project is a locale entry and
 * nothing else — and a missing one is a COMPILE error, because `t()` is bound to
 * the English tree.
 */
const RESEARCH_NAME_KEY = {
  ISOTOPE_SPECTROMETRY: 'research.isotopeName',
  DENSE_FUEL_CELLS: 'research.denseName',
  GRAVITIC_CHARGES: 'research.graviticName',
  DEUTERIUM_SYNTHESIS: 'research.synthesisName',
  YARD_AUTOMATION: 'research.yardName',
  AI_ROBOTS: 'research.robotsName',
  PROSPECTOR_HOLDS: 'research.holdsName',
  CARGO_HOLDS: 'research.cargoName',
  STARSHIP_ENGINEERING: 'research.engineeringName',
  SHIP_POWER: 'research.powerName',
  SHIP_ARMOR: 'research.armorName',
  SHIP_SHIELDS: 'research.shipShieldsName',
  SHIP_PROPULSION: 'research.propulsionName',
  EMPLACEMENT_DOCTRINE: 'research.groundDoctrineName',
  INTERCEPTION_GRID: 'research.gridName',
  STRATEGIC_STOCKPILE: 'research.stockpileName',
  INDUSTRIAL: 'research.industrialName',
  RADIATION_SHIELDING: 'research.shieldingName',
  LUNAR_CAPTURE: 'research.lunarCaptureName',
} as const satisfies Record<ResearchProjectId, string>;

export const researchName = (id: ResearchProjectId): string =>
  i18n.t(RESEARCH_NAME_KEY[id]);
