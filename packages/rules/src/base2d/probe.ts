import { COC_BUILDINGS } from './cocData.generated.js';
import { COMMAND_PAD_SPEC, type CommanderHull } from './commander.js';
import { econWithTech, type BaseDoc, type LayoutItem } from './doc.js';
import { isTrap, type BaseItemType } from './grid.js';
import { SHIP_TYPES, type ShipType } from './ships.js';
import { lootTable } from './loot.js';
import { commandCenterLevel, type StoredResource } from './settle.js';

/**
 * PROBES (owner 2026-12-03, item 5). A look at another base before a fleet is sent: what CoC's scouting
 * shows, the loot and the guns, as they stood when the probe arrived, and the fleet at home. Traps
 * and the clan hangar stay hidden.
 */
export interface ProbeReport {
  km: number;
  /** What this sender would find to take. */
  loot: Record<StoredResource, number>;
  guns: { type: BaseItemType; level: number; count: number }[];
  /** The ships at home, which all defend (G4); those away are not counted. */
  fleet: Partial<Record<ShipType, number>>;
  /** Commander Ship currently parked at home and defending the base (KM >= 4); omitted if unlocked/away. */
  commander?: { hull: CommanderHull; level: number };
  /** Never set by the rules now (FOG and KEEN_EYE left the tree); kept for the stored reports and the screens that read them. */
  blurred?: boolean;
  traps?: number;
  gates?: number;
}
const GUNS: ReadonlySet<string> = new Set(Object.entries(COC_BUILDINGS).flatMap(([type, b]) => (b.combat && !b.combat.hidden ? [type] : [])));
const HIDDEN: ReadonlySet<string> = new Set(Object.entries(COC_BUILDINGS).flatMap(([type, b]) => (b.combat?.hidden ? [type] : [])));

export function probeReport(doc: BaseDoc, senderKm: number): ProbeReport {
  const guns = new Map<BaseItemType, { type: BaseItemType; level: number; count: number }>();
  for (const b of doc.econ.buildings) {
    if (b.level < 1 || !GUNS.has(b.type)) continue;
    const was = guns.get(b.type);
    guns.set(b.type, { type: b.type, level: Math.max(b.level, was?.level ?? 0), count: (was?.count ?? 0) + 1 });
  }
  const fleet: Partial<Record<ShipType, number>> = {};
  for (const s of doc.army) fleet[s.ship] = (fleet[s.ship] ?? 0) + 1;
  const km = commandCenterLevel(doc.econ);
  const loot = lootTable(econWithTech(doc), senderKm).total;
  const commander = km >= COMMAND_PAD_SPEC.km && doc.commander && !doc.commanderAway
    ? { hull: doc.commander.hull, level: doc.commander.level }
    : undefined;
  return { km, loot, guns: [...guns.values()], fleet, ...(commander ? { commander } : {}) };
}

/** A count a probe read: the true one lies in [low, high]. */
export interface CountBand { low: number; high: number }

/**
 * What a probe report keeps of a base (owner 2026-12-16): the fleet at home as a band per ship type (`fleetReading`), as
 * uncertain as the probe's other readings; `scouted` when the base's layout was kept with it for the scout view. Reports
 * written before hold exact counts and no layout. `raid` when a raid took the look, not a probe (owner 2026-12-26): its
 * fleet is counted, not read.
 */
export type BaseReading = Omit<ProbeReport, 'fleet'> & { fleet: Partial<Record<ShipType, number | CountBand>>; scouted?: true; raid?: true };

/** The fleet at home read as one band per ship type present; `band` reads one count (the probe's accuracy and its noise). */
export function fleetReading(fleet: Partial<Record<ShipType, number>>, band: (count: number, ship: ShipType) => CountBand): Partial<Record<ShipType, CountBand>> {
  const out: Partial<Record<ShipType, CountBand>> = {};
  for (const ship of SHIP_TYPES) {
    const count = fleet[ship] ?? 0;
    if (count > 0) out[ship] = band(count, ship);
  }
  return out;
}

/**
 * The base as a probe sees it (owner 2026-12-16, CoC's scouting): every building, wall and obstacle where it stands at
 * its level; traps and hidden guns (the Arc Pylon) stay out, as the report's gun list leaves them out.
 */
export function scoutLayout(layout: readonly LayoutItem[]): LayoutItem[] {
  return layout.filter((item) => item.kind !== 'TRAP' && !HIDDEN.has(item.type));
}

/**
 * A clan mate's base as its visitor sees it (owner 2026-12-26: "üssünü, filosunu, kaynaklarını, araştırmalarını"): the
 * buildings, the ships, the stores and the research as they stand. Traps and hidden guns stay out, as for a probe (a mate
 * may be a rival tomorrow), and so does what only its commander needs: gems, wrecks, capsules, parts and the line-up.
 */
export function visitDoc(doc: BaseDoc): BaseDoc {
  const { econ, placed, obstacles, army, away, repair, research, researching, tree, gates, commander, commanderAway } = doc;
  const { resources, boostUntil, settledAt, collectedAt, tech } = econ;
  const buildings = econ.buildings.filter((b) => !isTrap(b.type) && !HIDDEN.has(b.type));
  return {
    econ: { buildings, resources, gems: 0, boostUntil, settledAt, ...(collectedAt === undefined ? {} : { collectedAt }), ...(tech ? { tech } : {}) },
    placed: Object.fromEntries(buildings.flatMap((b) => { const spot = placed[b.id]; return spot ? [[b.id, spot]] : []; })),
    obstacles, army, repair, research, researching, ...(away ? { away } : {}), ...(tree ? { tree } : {}), ...(gates ? { gates } : {}),
    ...(commander ? { commander: { hull: commander.hull, level: commander.level, xp: 0 } } : {}),
    ...(commanderAway ? { commanderAway: true } : {}),
    nextId: 0, obstaclesCleared: 0, training: [], clanHangar: [],
  };
}
