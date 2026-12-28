import { and, eq, gt, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import type { AdmiralSnapshot, ShipClass } from '@astera/rules/arena';
import { COMMAND_PAD_SPEC, commandCenterLevel, type CommanderHull } from '@astera/rules/base2d';
import type { Queryable } from '../db/client.js';
import { arenaAdmirals, arenaAdmiralLegs, arenaShips, clanSupportWaves, missions, planets, v2Bases } from '../db/schema.js';
import type { Contact } from './traffic.js';

const V2_HULL_GALAXY_CLASS: Readonly<Record<CommanderHull, ShipClass>> = {
  AKINCI: 'akinci',
  HISAR: 'muhafiz',
  KILAVUZ: 'kilavuz',
};

/** Only physical appearance; repair clocks, resources and arena state stay private. */
export async function visibleParkedShips(db: Queryable, capitalIds: string[], now: Date) {
  if (!capitalIds.length) return new Map<string, AdmiralSnapshot & { docked: boolean }>();
  const rows = await db.select({ planetId: planets.id, ship: arenaShips.ship, level: arenaShips.level, readyAt: arenaShips.readyAt })
    .from(planets).innerJoin(arenaShips, eq(arenaShips.playerId, planets.controllerPlayerId))
    .leftJoin(arenaAdmirals, and(eq(arenaAdmirals.playerId, arenaShips.playerId), eq(arenaAdmirals.status, 'returned'),
      isNotNull(arenaAdmirals.homeDepartAt), gt(arenaAdmirals.finishedAt, now)))
    .where(and(inArray(planets.id, capitalIds), eq(planets.kind, 'CAPITAL'), isNull(arenaShips.sortieId),
      isNull(arenaShips.admiralId), isNull(arenaAdmirals.id)));
  const parked = new Map(rows.map(row => [row.planetId, { ship: row.ship, level: row.level, docked: row.readyAt !== null && row.readyAt > now }]));

  // v2 Commander Ships parked on homeworlds (owner 2026-12-28: visible over planets & with fleets on galaxy map)
  const v2Rows = await db.select({ planetId: v2Bases.planetId, km: v2Bases.km, doc: v2Bases.doc })
    .from(v2Bases)
    .where(inArray(v2Bases.planetId, capitalIds));
  const candidates = v2Rows.filter((r) => !parked.has(r.planetId) && commandCenterLevel(r.doc.econ) >= COMMAND_PAD_SPEC.km && r.doc.commander !== undefined);
  if (candidates.length > 0) {
    const ids = candidates.map((c) => c.planetId);
    const awayMissions = await db.select({ kind: missions.kind, originPlanetId: missions.originPlanetId, targetPlanetId: missions.targetPlanetId })
      .from(missions)
      .where(and(
        eq(missions.status, 'in_flight'),
        isNotNull(missions.commander),
        or(inArray(missions.originPlanetId, ids), inArray(missions.targetPlanetId, ids)),
      ));
    const awaySet = new Set<string>();
    for (const m of awayMissions) awaySet.add(m.kind === 'return' ? m.targetPlanetId : m.originPlanetId);
    for (const c of candidates) {
      if (awaySet.has(c.planetId) || !c.doc.commander) continue;
      parked.set(c.planetId, { ship: V2_HULL_GALAXY_CLASS[c.doc.commander.hull], level: c.doc.commander.level, docked: false });
    }
  }
  return parked;
}

/** Once per shared galaxy snapshot. Read the departure snapshot, never the mutable hangar level. */
export async function loadTrafficEscorts(db: Queryable, seasonId: string): Promise<ReadonlyMap<string, AdmiralSnapshot>> {
  const legs = await db.select({ kind: arenaAdmiralLegs.kind, refId: arenaAdmiralLegs.refId, ship: arenaAdmirals.ship, level: arenaAdmirals.level })
    .from(arenaAdmiralLegs).innerJoin(arenaAdmirals, eq(arenaAdmirals.id, arenaAdmiralLegs.admiralId))
    .where(and(eq(arenaAdmirals.seasonId, seasonId), eq(arenaAdmirals.status, 'active'), isNull(arenaAdmiralLegs.finishedAt)));
  const escorts = new Map<string, AdmiralSnapshot>();
  for (const leg of legs) if (leg.kind !== 'defence') escorts.set(leg.refId, { ship: leg.ship, level: leg.level });
  const support = legs.filter(leg => leg.kind === 'defence');
  if (support.length) {
    const waves = await db.select({ id: clanSupportWaves.id, out: clanSupportWaves.outboundMissionId, back: clanSupportWaves.returnMissionId })
      .from(clanSupportWaves).where(inArray(clanSupportWaves.id, support.map(leg => leg.refId)));
    const byWave = new Map(support.map(leg => [leg.refId, { ship: leg.ship, level: leg.level }]));
    for (const wave of waves) {
      const escort = byWave.get(wave.id);
      if (escort) for (const id of [wave.out, wave.back]) if (id) escorts.set(id, escort);
    }
  }
  // v2 Commander Ships escorting attack and return missions (including lone wipe returns)
  const v2Escorts = await db.select({ id: missions.id, commander: missions.commander })
    .from(missions)
    .where(and(eq(missions.seasonId, seasonId), eq(missions.status, 'in_flight'), isNotNull(missions.commander)));
  for (const m of v2Escorts) {
    if (m.commander && !escorts.has(m.id)) {
      escorts.set(m.id, { ship: V2_HULL_GALAXY_CLASS[m.commander.hull], level: m.commander.level });
    }
  }
  return escorts;
}

/** Identification is earned before this projection: Radar and public battle effects carry no escort. */
export function decorateTrafficEscorts(contacts: Contact[], escorts?: ReadonlyMap<string, AdmiralSnapshot>): Contact[] {
  if (!escorts?.size) return contacts;
  return contacts.map(contact => {
    const admiral = contact.kind === 'fleet' && !contact.effectOnly ? escorts.get(contact.id) : undefined;
    return admiral ? { ...contact, admiral } : contact;
  });
}
