import { and, eq, isNotNull, or } from 'drizzle-orm';
import { normalizeHpDamage, type HpDamageLot } from '@astera/rules';
import { LAB_CAPSULES, SHIP_TYPES, econWithTech, researchLevel, shipMaxHp, type ArmyShip, type BaseDoc, type CapsuleCounts, type ShipType, type StoredResource } from '@astera/rules/base2d';
import type { Queryable, Tx } from '../../db/client.js';
import { missions, planets, units } from '../../db/schema.js';
import { PLANET_LOCATION, isAway } from '../unitLocation.js';

/**
 * WHAT THE BASE KEEPS IN THE GALAXY (owner 2026-12-03: "eski galaksiye bağla"; notebook §11 G1). Resources stand on
 * the planet and ships in `units`, where every flight, radar, probe and trader already reads and writes them; the
 * base document holds neither. A base is read with them poured in (`hydrate`) and saved with them poured out
 * (`writeHome`), under the planet's row lock.
 */
export interface Home {
  planetId: string;
  playerId: string;
  seasonId: string;
  /** A Death Star's EMP holds the base until then. */
  empUntil: Date | null;
  /** Exact: a planet may hold a fraction; the base is told whole units. */
  stock: Record<StoredResource, number>;
  ships: { ship: ShipType; count: number; damage: HpDamageLot[] }[];
  away: Partial<Record<ShipType, number>>;
  /** Battle capsules on a raid, out or on its way home. */
  capsulesAway: CapsuleCounts;
  /** True when the Commander Ship is currently riding an in-flight attack or return mission. */
  commanderAway: boolean;
  commanderHurt: boolean;
}

const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;
const EMPTY: Record<StoredResource, number> = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const isShip = (hull: string): hull is ShipType => (SHIP_TYPES as readonly string[]).includes(hull);

export async function readHome(q: Queryable, planetId: string): Promise<Home> {
  const [planet] = await q.select({ playerId: planets.controllerPlayerId, seasonId: planets.seasonId, empUntil: planets.empUntil, alloy: planets.alloy, crystal: planets.crystal, deuterium: planets.deuterium })
    .from(planets).where(eq(planets.id, planetId));
  if (!planet?.playerId) throw new Error(`base world ${planetId} has no commander`);
  const rows = await q.select({ hull: units.hull, location: units.location, count: units.count, damage: units.damage }).from(units).where(eq(units.planetId, planetId));
  const ships: Home['ships'] = [];
  const away: Home['away'] = {};
  for (const { hull, location, count, damage } of rows) {
    if (count <= 0 || !isShip(hull)) continue;
    if (location === PLANET_LOCATION) ships.push({ ship: hull, count, damage });
    else if (isAway(location)) away[hull] = (away[hull] ?? 0) + count;
  }
  const capsulesAway: CapsuleCounts = {};
  let commanderAway = false, commanderHurt = false;
  // A raid keeps its flight till it turns home, its orbit and battle included; the flight home then carries what is left.
  const carried = await q.select({ capsules: missions.battleCapsules, commander: missions.commander }).from(missions).where(and(
    or(eq(missions.originPlanetId, planetId), eq(missions.targetPlanetId, planetId)), eq(missions.status, 'in_flight'),
    eq(missions.ownerPlayerId, planet.playerId), or(isNotNull(missions.battleCapsules), isNotNull(missions.commander))));
  for (const { capsules, commander } of carried) {
    if (commander !== null) commanderAway = true;
    if (commander?.hurt) commanderHurt = true;
    for (const type of LAB_CAPSULES) {
      const n = capsules?.[type] ?? 0;
      if (n > 0) capsulesAway[type] = (capsulesAway[type] ?? 0) + n;
    }
  }
  return { planetId, playerId: planet.playerId, seasonId: planet.seasonId, empUntil: planet.empUntil, ships, away, capsulesAway, commanderAway, commanderHurt,
    stock: { ALLOY: planet.alloy, CRYSTAL: planet.crystal, DEUTERIUM: planet.deuterium } };
}

const FULL_BP = 10_000;
/** A wound as the galaxy keeps it (a share of the hull) and as the base counts it (hit points lost). */
export const woundOf = (s: ArmyShip): HpDamageLot => {
  const bp = (s.hpLost * FULL_BP) / shipMaxHp(s.ship, s.level);
  return { hull: s.ship, count: 1, damageBp: Math.floor(bp), remainderBp: bp - Math.floor(bp) };
};
/** In whole hit points, never all of them: a ship that is kept is alive, and a whole wound could not be saved again (2026-12-22). */
export const hpLostOf = (ship: ShipType, level: number, lot: Pick<HpDamageLot, 'damageBp' | 'remainderBp'>): number => {
  const max = shipMaxHp(ship, level);
  return Math.min(Math.ceil(max) - 1, Math.round(((lot.damageBp + (lot.remainderBp ?? 0)) * max) / FULL_BP));
};

/** Ships as the galaxy counts them, as the base's own: one by one, each at its type's research level. */
export function armyOf(doc: BaseDoc, ships: Home['ships']): ArmyShip[] {
  return SHIP_TYPES.flatMap((ship) => {
    const row = ships.find((r) => r.ship === ship);
    if (!row) return [];
    const level = researchLevel(doc, ship);
    const hurt = row.damage.flatMap((lot) => Array.from({ length: lot.count }, () => hpLostOf(ship, level, lot)));
    return Array.from({ length: row.count }, (_, i): ArmyShip => ({ ship, level, hpLost: hurt[i - (row.count - hurt.length)] ?? 0 }));
  });
}

export function hydrate(doc: BaseDoc, home: Home): BaseDoc {
  const econ = econWithTech(doc);
  const { commanderAway: _away, commanderHurt: _hurt, ...clean } = doc;
  return {
    ...clean,
    econ: { ...econ, resources: { ALLOY: Math.floor(home.stock.ALLOY), CRYSTAL: Math.floor(home.stock.CRYSTAL), DEUTERIUM: Math.floor(home.stock.DEUTERIUM) } },
    army: armyOf(doc, home.ships),
    away: home.away,
    capsulesAway: home.capsulesAway,
    ...(home.commanderAway ? { commanderAway: true } : {}),
    ...(home.commanderHurt ? { commanderHurt: true } : {}),
  };
}

/** The document as it is stored: without what the galaxy keeps. */
export function storedDoc(doc: BaseDoc): BaseDoc {
  const { away: _away, capsulesAway: _capsulesAway, commanderAway: _commanderAway, commanderHurt: _commanderHurt, ...rest } = doc;
  const { tech: _tech, ...econ } = doc.econ;
  return { ...rest, army: [], econ: { ...econ, resources: EMPTY } };
}

/** Ships one by one, as `units` rows: how many of each, and their wounds. */
export function tallyShips(army: readonly ArmyShip[]): Map<ShipType, { count: number; damage: HpDamageLot[] }> {
  const out = new Map<ShipType, { count: number; damage: HpDamageLot[] }>();
  for (const ship of SHIP_TYPES) {
    const mine = army.filter((s) => s.ship === ship);
    if (mine.length === 0) continue;
    const damage = normalizeHpDamage({ [ship]: mine.length }, mine.filter((s) => s.hpLost > 0).map(woundOf));
    out.set(ship, { count: mine.length, damage });
  }
  return out;
}

/** Write what a base order changed out to its world, whose row the caller has locked. */
export async function writeHome(tx: Tx, home: Home, doc: BaseDoc): Promise<void> {
  const [alloy, crystal, deuterium] = RESOURCES.map((r) => home.stock[r] + doc.econ.resources[r] - Math.floor(home.stock[r]));
  if (alloy !== home.stock.ALLOY || crystal !== home.stock.CRYSTAL || deuterium !== home.stock.DEUTERIUM) {
    await tx.update(planets).set({ alloy, crystal, deuterium }).where(eq(planets.id, home.planetId));
  }
  const now = tallyShips(doc.army);
  for (const ship of SHIP_TYPES) {
    const before = home.ships.find((r) => r.ship === ship) ?? { count: 0, damage: [] };
    const after = now.get(ship) ?? { count: 0, damage: [] };
    if (before.count === after.count && JSON.stringify(before.damage) === JSON.stringify(after.damage)) continue;
    await tx.insert(units).values({ planetId: home.planetId, ownerPlayerId: home.playerId, hull: ship, location: PLANET_LOCATION, ...after })
      .onConflictDoUpdate({ target: [units.planetId, units.hull, units.location], set: { ownerPlayerId: home.playerId, ...after } });
  }
}
