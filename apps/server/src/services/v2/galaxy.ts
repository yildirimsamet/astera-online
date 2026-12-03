import { and, asc, eq, inArray } from 'drizzle-orm';
import type { ShipType } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db } from '../../db/client.js';
import { accounts, v2Bases, v2Raids } from '../../db/schema.js';
import { galaxiesOf, openBase } from './base.js';
import { myProbes, type ProbeView } from './probes.js';
import { OPEN, flightSeconds, raidBlock, settleMyRaids, type RaidBlock } from './raids.js';

/**
 * THE GALAXY (owner 2026-12-03, item 5): every base of the commander's galaxy as a planet, every fleet in flight
 * between them, and the commander's own probes. A planet says how far a fleet flies to it and why it cannot be
 * raided now; a fleet says what flies only to its own commander.
 */
export interface GalaxyWorld {
  id: string; name: string; country: string; km: number; trophies: number; sector: { x: number; y: number };
  flightSec: number;
  block: RaidBlock | null;
}
export interface GalaxyFlight {
  id: string; home: string; target: string;
  /** Out to the target (and over it, until the fight is over), or home from where it turned. */
  leg: 'OUT' | 'HOME';
  /** How far along the way it turned for home: 1 from the target. */
  share: number;
  startAt: string; endAt: string;
  fleet: Partial<Record<ShipType, number>> | null;
}
export interface GalaxyView {
  serverNow: number; me: string; ordinal: number;
  worlds: GalaxyWorld[]; flights: GalaxyFlight[]; probes: ProbeView[];
  galaxies: { ordinal: number; bases: number }[];
}

const tally = (ships: readonly { ship: ShipType }[]): Partial<Record<ShipType, number>> => {
  const out: Partial<Record<ShipType, number>> = {};
  for (const s of ships) out[s.ship] = (out[s.ship] ?? 0) + 1;
  return out;
};

export async function galaxyView(db: Db, accountId: string, clock: Clock): Promise<GalaxyView> {
  const me = await openBase(db, accountId, clock);
  await settleMyRaids(db, accountId, clock);
  const now = clock.now();
  const probes = await myProbes(db, accountId, clock);
  const rows = await db.select({
    accountId: v2Bases.accountId, name: accounts.displayName, country: accounts.countryCode, km: v2Bases.km, trophies: v2Bases.trophies,
    sectorX: v2Bases.sectorX, sectorY: v2Bases.sectorY, shieldUntil: v2Bases.shieldUntil, guardUntil: v2Bases.guardUntil, underAttackRaidId: v2Bases.underAttackRaidId,
  }).from(v2Bases).innerJoin(accounts, eq(accounts.id, v2Bases.accountId)).where(eq(v2Bases.galaxy, me.galaxy)).orderBy(asc(v2Bases.accountId));
  const raids = await db.select({
    id: v2Raids.id, home: v2Raids.attackerAccountId, target: v2Raids.defenderAccountId, status: v2Raids.status, flightSec: v2Raids.flightSec,
    launchedAt: v2Raids.launchedAt, arrivesAt: v2Raids.arrivesAt, returnArrivesAt: v2Raids.returnArrivesAt, fleet: v2Raids.fleet, result: v2Raids.result,
  }).from(v2Raids).innerJoin(v2Bases, eq(v2Bases.accountId, v2Raids.attackerAccountId))
    .where(and(eq(v2Bases.galaxy, me.galaxy), inArray(v2Raids.status, OPEN))).orderBy(asc(v2Raids.launchedAt));
  return {
    serverNow: now.getTime(), me: accountId, ordinal: me.galaxy,
    worlds: rows.map((r) => ({
      id: r.accountId, name: r.name, country: r.country, km: r.km, trophies: r.trophies, sector: { x: r.sectorX, y: r.sectorY },
      flightSec: flightSeconds(me, r), block: raidBlock(me, r, now),
    })),
    flights: raids.map((r): GalaxyFlight => {
      const own = r.home === accountId;
      const base = { id: r.id, home: r.home, target: r.target };
      if (r.status !== 'RETURNING' || !r.returnArrivesAt) {
        return { ...base, leg: 'OUT', share: 1, startAt: r.launchedAt.toISOString(), endAt: r.arrivesAt.toISOString(), fleet: own ? tally(r.fleet) : null };
      }
      // It flies back as long as it flew: the whole way from the target, or from where an order turned it round.
      const flightMs = r.flightSec * 1000;
      const flew = Math.min(flightMs, (r.returnArrivesAt.getTime() - r.launchedAt.getTime()) / 2);
      return {
        ...base, leg: 'HOME', share: flew / flightMs,
        startAt: new Date(r.returnArrivesAt.getTime() - flew).toISOString(), endAt: r.returnArrivesAt.toISOString(),
        fleet: own ? tally(r.result?.survivors ?? r.fleet) : null,
      };
    }),
    probes,
    galaxies: await galaxiesOf(db),
  };
}
