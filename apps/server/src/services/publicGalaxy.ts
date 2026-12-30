import { accountCosmeticEquipment } from './cosmeticEquipment.js';
import { and, asc, eq, inArray, isNull, ne } from 'drizzle-orm';
import {
  SATELLITE_IDS,
  alloyRate,
  coreTier,
  crystalRate,
  neutralReserve,
  neutralThreat,
  storageCap,
  planetSkinById,
  planetSkinStatus,
  type PlanetSkinId,
  type PlanetSkinStatus,
  type NeutralReserve,
  type NeutralThreat,
  type SatelliteId,
  type Vec3,
  type CountryCode,
  clanTagTier,
  type ClanTagTier,
} from '@astera/rules';
import { asBaseNeutralTier, neutralKm } from '@astera/rules/base2d';
import type { Queryable } from '../db/client.js';
import {
  accounts,
  buildings,
  clanMemberships,
  clans,
  neutralPlanetState,
  v2Bases,
  planetFaults,
  planets,
  players,
  satellites,
} from '../db/schema.js';
import { protectionFrom } from './attackProtection.js';
import {
  compareDominionScoresDescending,
  dominionPodium,
  playerDominionSql,
} from './dominion.js';

/**
 * EVERY WORLD IN A SEASON, AT THE DETAIL EVERYBODY IS ENTITLED TO.
 *
 * THIS IS THE FOG'S FLOOR, AND IT LIVES IN ONE PLACE ON PURPOSE. Two surfaces read
 * it now — `/api/galaxy`, which adds what the caller has EARNED on top (their own
 * world, and a fleet reading for anything they are watching), and `/api/preview`,
 * which is public and adds nothing at all. A second copy of this projection is a
 * second place a private column can be added by accident, and the one that is
 * unauthenticated is the copy nobody would think to check.
 *
 * CORE LEVEL IS PUBLIC AS OF THE DYSON RINGS, and it did not used to be. This
 * projection published only a coarse TIER, on the argument that knowing a world's
 * exact development is what a probe is for and that giving it away undercuts the
 * cheapest tier of intel. That argument still stands on its own terms — what
 * changed is the owner's decision that the disc should SHOW development at every
 * Core level rather than every third one: the ring count steps every three levels
 * and the colour steps every one, and there is no way to draw that from a tier.
 *
 * WHAT IT COSTS, stated rather than glossed: a probe's development reading is now
 * confirmation rather than news. What a probe still sells alone — and what decides
 * whether a raid pays — is the fleet, the ground defence, the shield strength and
 * the stores, none of which are here or anywhere near here.
 *
 * The tier stays, and is still what D49's ±2 attack band is defined on, so the
 * combat rule is unchanged and remains readable off the map before a fleet is
 * packed.
 *
 * TWO QUERIES FOR EVERY CORE LEVEL AND EVERY SATELLITE, never one per planet, and
 * both SCOPED TO THE SEASON. With multiple galaxies live in one database (D21/D100) an
 * unscoped read is ten times the rows to fetch and discard on the most frequent
 * read in the game.
 */
export interface PublicWorld {
  id: string;
  ringId?: string;
  /** Equipped cosmetic only; no ownership rights or payment data. */
  skin?: { id: PlanetSkinId; status: PlanetSkinStatus };
  name: string;
  owner: string;
  /** Public commander identity; omitted for neutral worlds. */
  country?: CountryCode;
  kind: 'CAPITAL' | 'COLONY' | 'NEUTRAL';
  controller:
    | { kind: 'PLAYER'; playerId: string; displayName: string }
    | { kind: 'NEUTRAL'; tier: 1 | 2 | 3 };
  position: Vec3;
  coreTier: number;
  /**
   * The exact Command Core level. Public since the dyson rings — see the note
   * above for what that trades away. `coreTier` is derived from this and kept
   * because D49's attack band is defined on the tier, not on the level.
   */
  coreLevel: number;
  /** Types only. Never levels — see the note on `publicOrbit`. */
  satellites: SatelliteId[];
  /** Is there a dome. Never how strong it is. */
  shielded: boolean;
  /** Independent of EMP: a protected world still refuses attack launches. */
  attackProtectedUntil: Date | null;
  vacation: boolean;
  state:
    | { kind: 'NORMAL' }
    | { kind: 'EMP'; until: Date; hits?: number }
    | { kind: 'RECOVERY'; until: Date }
    | { kind: 'PROTECTED'; until: Date };
  neutral?: {
    tier: 1 | 2 | 3;
    threat: NeutralThreat;
    reserve: NeutralReserve;
    claimUntil: Date | null;
    /**
     * When the raider's first hour ends (owner, 2026-10-07) — the clock only. WHO holds it
     * is never in this shared projection: the galaxy route tells the raider alone.
     */
    claimPriorityUntil: Date | null;
    nextReinforcementAt: Date | null;
  };
  /** An abandoned base's Command Center on a base server; the galaxy route sends it as `neutralBase.km`. */
  neutralKm?: number;
  /** `tier` (F2): the tag's colour by clan level — public as the tag is; never the level itself. */
  clan?: { id: string; name: string; tag: string; tier: ClanTagTier | null };
  /** Only the public podium; lower exact ranks stay on the leaderboard surface. */
  dominionRank?: 1 | 2 | 3;
}

/**
 * HARDWARE IS PUBLIC; READINGS ARE NOT. D15.
 *
 * Which satellites a planet carries is visible to everyone — they are physical
 * objects in orbit and the 3D galaxy draws them. Their LEVELS never leave the
 * owner's own planet payload: an Aegis is visible, its shield strength is not, and
 * shield strength is what decides whether a raid pays.
 *
 * Only SATELLITES are published. The four ground instruments — Telescope, Radar,
 * Aegis, Veil — are on the surface and are nobody else's business (D25): whether a
 * world can see you, and whether it can tell you are looking, is exactly what the
 * information game is about.
 */
const publicOrbit = (rows: readonly { planetId: string; type: string }[]) => {
  const known = new Set<string>(SATELLITE_IDS);
  const map = new Map<string, SatelliteId[]>();
  for (const row of rows) {
    if (!known.has(row.type)) continue;
    const list = map.get(row.planetId);
    if (list) list.push(row.type as SatelliteId);
    else map.set(row.planetId, [row.type as SatelliteId]);
  }
  return map;
};

/**
 * Who has a dome up. The one instrument fact that is public, and only as a boolean.
 *
 * A shielded world must read as shielded: a dome is a physical object like any
 * other, deterrence is meant to be legible, and a raider who cannot tell an
 * armoured world from a bare one is not making a decision. What stays private is
 * the LEVEL behind it, which is what actually decides the raid.
 */
const publicShields = (rows: readonly { planetId: string; type: string }[]) =>
  new Set(rows.filter((r) => r.type === 'AEGIS').map((r) => r.planetId));

/**
 * ONE WORLD'S OUTSIDE, AS A PROBE RECORDS IT. D127.
 *
 * Derived from the SAME `PublicWorld` the galaxy is built from rather than from a
 * second query of its own, because the two would drift the first time one of them
 * was edited — the failure `packages/rules/src/view.ts` exists to prevent, in a
 * different place. What a probe brings home and what a Telescope shows live have
 * to be the same shape or the interface tells two stories about one world.
 */
export const silhouetteOf = (world: PublicWorld): {
  skin?: { id: PlanetSkinId; status: PlanetSkinStatus };
  owner: string;
  country?: CountryCode;
  controllerPlayerId: string | null;
  clan: { id: string; name: string; tag: string; tier: ClanTagTier | null } | null;
  kind: 'CAPITAL' | 'COLONY' | 'NEUTRAL';
  coreLevel: number;
  satellites: string[];
  shielded: boolean;
} => ({
  ...(world.skin ? { skin: world.skin } : {}),
  owner: world.owner,
  ...(world.country ? { country: world.country } : {}),
  controllerPlayerId:
    world.controller.kind === 'PLAYER' ? world.controller.playerId : null,
  clan: world.clan ?? null,
  kind: world.kind,
  coreLevel: world.coreLevel,
  satellites: [...world.satellites],
  shielded: world.shielded,
});

export async function publicWorlds(
  db: Queryable,
  seasonId: string,
  now = new Date(),
  /**
   * Narrow to specific worlds. Used by the probe, which needs exactly one and must
   * not pay for the whole disc — and must not compute it a second way either.
   */
  planetIds?: readonly string[],
): Promise<PublicWorld[]> {
  const rows = await db
    .select({
      planet: planets,
      ownerAccountId: accounts.id,
      ownerName: accounts.displayName,
      ownerCountry: accounts.countryCode,
      neutral: neutralPlanetState,
      clanId: clans.id,
      clanName: clans.name,
      clanTag: clans.tag,
      clanLevel: clans.level,
      // Left-joined, so a neutral world genuinely answers NULL here.
      playerScore: playerDominionSql,
      playerJoinedAt: players.joinedAt,
      /**
       * THE COMMANDER'S FIRST-DAY SHIELD, AS A PROPERTY OF EVERY WORLD THEY HOLD.
       * D183.
       *
       * PUBLIC ON PURPOSE, and it is the only way the rule can work: D124 —
       * "a rule the player cannot see is not a usable rule". A raider who cannot
       * tell a shielded commander from a reachable one discovers the rule by
       * committing a fleet and being refused, which is an error message rather
       * than a rule.
       *
       * IT REVEALS NOTHING ELSE. That a commander joined recently is already
       * readable from the ladder and from an undeveloped Core; what this adds is
       * the one fact a launch decision turns on, and it expires on its own.
       */
      playerShieldUntil: players.newcomerShieldUntil,
      /** The other half of the same fact since 2026-09-14. See `protectionFrom`. */
      playerRecoveryShieldUntil: players.recoveryShieldUntil,
      /** A v2 base's shield and post-defence guard: the raid launch refuses both (`v2/raidRules.protectedAt`). */
      baseShieldUntil: v2Bases.shieldUntil,
      baseGuardUntil: v2Bases.guardUntil,
    })
    .from(planets)
    .leftJoin(players, eq(planets.controllerPlayerId, players.id))
    .leftJoin(accounts, eq(players.accountId, accounts.id))
    .leftJoin(
      clanMemberships,
      and(eq(clanMemberships.playerId, players.id), isNull(clanMemberships.leftAt)),
    )
    .leftJoin(
      clans,
      and(eq(clans.id, clanMemberships.clanId), isNull(clans.disbandedAt)),
    )
    .leftJoin(neutralPlanetState, eq(neutralPlanetState.planetId, planets.id))
    .leftJoin(v2Bases, eq(v2Bases.planetId, planets.id))
    // The whole galaxy leaves out bases in Silent Space (owner 2026-12-09); a named world (a probe's look) still reads.
    // A pirate fleet's world is never in the list: an installed client that does not know its kind cannot read the galaxy (`piratesHere`).
    .where(planetIds === undefined
      ? and(eq(planets.seasonId, seasonId), isNull(v2Bases.silentSince), ne(planets.kind, 'PIRATE'))
      : and(eq(planets.seasonId, seasonId), inArray(planets.id, [...planetIds])))
    // One order on every replica and cache refill, wherever an update left the row.
    .orderBy(asc(planets.slotIndex), asc(planets.id));

  const ids = rows.map((r) => r.planet.id);
  if (ids.length === 0) return [];

  const [buildingRows, satelliteRows, coreOutageRows] = await Promise.all([
    db
      .select({ planetId: buildings.planetId, type: buildings.type, level: buildings.level })
      .from(buildings)
      .where(and(inArray(buildings.type, ['CORE', 'REFINERY', 'EXTRACTOR', 'VAULT']), inArray(buildings.planetId, ids))),
    db
      .select({ planetId: satellites.planetId, type: satellites.type })
      .from(satellites)
      .where(inArray(satellites.planetId, ids)),
    db
      .select({ planetId: planetFaults.planetId })
      .from(planetFaults)
      .where(and(
        inArray(planetFaults.planetId, ids),
        eq(planetFaults.kind, 'CORE_OUTAGE'),
      )),
  ]);

  const cosmeticEquipment = await accountCosmeticEquipment(db, [...new Set(rows.flatMap(row => row.ownerAccountId ? [row.ownerAccountId] : []))]);
  const levels = new Map(buildingRows.map((r) => [`${r.planetId}:${r.type}`, r.level]));
  const installed = publicOrbit(satelliteRows);
  const shielded = publicShields(satelliteRows);
  const darkCores = new Set(coreOutageRows.map((row) => row.planetId));
  const commanders = new Map<string, { score: number; joinedAt: Date }>();
  for (const row of rows) {
    const playerId = row.planet.controllerPlayerId;
    if (!playerId || !row.playerJoinedAt) continue;
    commanders.set(playerId, { score: row.playerScore, joinedAt: row.playerJoinedAt });
  }
  const dominionRanks = planetIds === undefined
    ? new Map(
        [...commanders]
          .sort(([leftId, left], [rightId, right]) =>
            compareDominionScoresDescending(left.score, right.score)
            || left.joinedAt.getTime() - right.joinedAt.getTime()
            || leftId.localeCompare(rightId))
          .slice(0, 3)
          .map(([playerId], index) => [playerId, (index + 1) as 1 | 2 | 3] as const),
      )
    : await dominionPodium(db, seasonId, new Set());

  return rows.flatMap((r) => {
    const { kind } = r.planet;
    if (kind === 'PIRATE') return [];
    const core = levels.get(`${r.planet.id}:CORE`) ?? 0;
    const refinery = levels.get(`${r.planet.id}:REFINERY`) ?? 0;
    const extractor = levels.get(`${r.planet.id}:EXTRACTOR`) ?? 0;
    const vault = levels.get(`${r.planet.id}:VAULT`) ?? 0;
    // Every client reads tiers 1–3 only: a KM 1 base (tier 0, owner 2026-12-26) goes out as 1, its real level in `neutralKm`.
    const tier = Math.max(1, r.neutral?.tier ?? 1) as 1 | 2 | 3;
    const controller = r.planet.kind === 'NEUTRAL'
      ? { kind: 'NEUTRAL' as const, tier }
      : {
          kind: 'PLAYER' as const,
          playerId: r.planet.controllerPlayerId!,
          displayName: r.ownerName ?? 'Unknown commander',
        };
    /*
      THE THREE STATES A WORLD CAN BE IN, AND THE ORDER IS THE SEVERITY.

      RECOVERY is a world that has been struck and is dark; PROTECTED is a world
      that cannot be raided. The second now has THREE sources — an occupation window
      on one captured world (`protectedUntil`), its commander's first-day shield
      (D183), and since 2026-09-14 their recovery shield — and all three mean the
      same thing to a raider, so they wear the same badge and the latest of them is
      the one that is drawn. The two commander shields are composed by
      `protectionFrom`, which is the only place either column is interpreted.
    */
    const commanderProtection = r.planet.kind === 'NEUTRAL'
      ? null
      : protectionFrom(r.playerShieldUntil, r.playerRecoveryShieldUntil, now);
    const shieldedUntil = [
      r.planet.protectedUntil,
      commanderProtection === null ? null : new Date(commanderProtection.until),
      r.baseShieldUntil,
      r.baseGuardUntil,
    ].filter((at): at is Date => at !== null && at > now)
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const empActive = r.planet.empUntil !== null && r.planet.empUntil > now;
    const state = empActive
      ? { kind: 'EMP' as const, until: r.planet.empUntil!, hits: Math.max(1, r.planet.empHits) }
      : r.planet.recoveryUntil && r.planet.recoveryUntil > now
        ? { kind: 'RECOVERY' as const, until: r.planet.recoveryUntil }
      : shieldedUntil
        ? { kind: 'PROTECTED' as const, until: shieldedUntil }
        : { kind: 'NORMAL' as const };
    const skin = r.planet.controllerPlayerId && r.planet.equippedSkinId
      ? planetSkinById(r.planet.equippedSkinId)
      : null;
    return [{
      id: r.planet.id,
      ...(r.ownerAccountId && cosmeticEquipment.get(r.ownerAccountId)?.RING
        ? { ringId: cosmeticEquipment.get(r.ownerAccountId)!.RING } : {}),
      ...(skin
        ? { skin: { id: skin.id, status: planetSkinStatus(r.planet.recoveryBoostUntil, now) } }
        : {}),
      name: r.planet.name,
      owner: r.ownerName ?? `Neutral T${String(tier)}`,
      ...(controller.kind === 'PLAYER' && r.ownerCountry ? { country: r.ownerCountry } : {}),
      kind,
      controller,
      position: { x: r.planet.x, y: r.planet.y, z: r.planet.z },
      coreTier: coreTier(core),
      coreLevel: core,
      satellites: installed.get(r.planet.id) ?? [],
      // A dome is public hardware, and a dark dome is a public physical state too.
      // Keep the fault itself private; publish only the observable consequence.
      shielded: shielded.has(r.planet.id) && !darkCores.has(r.planet.id) && !empActive,
      attackProtectedUntil: shieldedUntil,
      vacation: r.planet.vacationUntil !== null && r.planet.vacationUntil > now,
      state,
      ...(r.clanId && r.clanName && r.clanTag
        ? { clan: { id: r.clanId, name: r.clanName, tag: r.clanTag, tier: clanTagTier(r.clanLevel) } }
        : {}),
      ...(r.planet.controllerPlayerId && dominionRanks.has(r.planet.controllerPlayerId)
        ? { dominionRank: dominionRanks.get(r.planet.controllerPlayerId)! }
        : {}),
      ...(r.planet.kind === 'NEUTRAL' ? { neutralKm: neutralKm(asBaseNeutralTier(r.neutral?.tier)) } : {}),
      ...(r.planet.kind === 'NEUTRAL' && r.neutral
        ? {
            neutral: {
              tier,
              threat: neutralThreat(tier),
              reserve: neutralReserve(
                { alloy: r.planet.alloy, crystal: r.planet.crystal, deuterium: 0 },
                {
                  alloy: storageCap(alloyRate(refinery), vault),
                  crystal: storageCap(crystalRate(extractor), vault),
                  deuterium: 0,
                },
              ),
              claimUntil: r.neutral.claimUntil,
              // An hour nobody holds is no hour: a deleted raider's column is SET NULL and the
              // server refuses nobody, so the map must not say it does.
              claimPriorityUntil: r.neutral.claimPriorityPlayerId === null ? null : r.neutral.claimPriorityUntil,
              nextReinforcementAt: r.neutral.nextReinforcementAt,
            },
          }
        : {}),
    }];
  });
}
