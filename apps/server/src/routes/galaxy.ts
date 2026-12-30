import { visibleParkedShips } from '../services/commanderSight.js';
import { and, asc, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { applyHonorPodium } from '../services/honorPodium.js';
import { readHonorBenefits } from '../services/honorBenefits.js';
import { baseApplies, honorSoloCredit, isSupportedHonorVersion, coreTier, distance, planetSkinById, honorRankRewards, honorResourceValue, clanTagTier, sensorZone, sightIsPublic } from '@astera/rules';
import type { FastifyInstance } from 'fastify';
import {
  accounts,
  botProfiles,
  clanMemberships,
  clans,
  honorSeasons,
  honorQuestTotals,
  honorTotals,
  neutralPlanetState,
  planetFaults,
  planets,
  players,
  seasons,
  v2Bases,
  v2NeutralBases,
} from '../db/schema.js';
import { fleetTruthFor, readTelescopes } from '../services/intel.js';
import { adminPlayerIdsInSeason } from '../services/admin.js';
import { locationIsKnown } from '../services/locationSight.js';
import {
  applyDominionPodium,
  playerDominionSql,
} from '../services/dominion.js';
import { readTrafficView } from '../stream/trafficWake.js';
import { requireAuth } from './auth.js';
import { galaxyFactsAt } from '../services/galaxyFacts.js';
import { activeClanMembership } from '../services/clanCombat.js';
import { GameError } from '../services/planet.js';
import { moonsSeenBy, seasonHasMoons } from '../services/moon.js';
import { piratesHere } from '../services/v2/pirates.js';

/**
 * THE GALAXY, AS EVERYBODY SEES IT PLUS WHAT YOU HAVE EARNED.
 *
 * The public half — every world, its tier, its orbit and whether it has a dome —
 * is `services/publicGalaxy.ts`, because `/api/preview` serves the same projection
 * to a visitor who has no account. What is added here is the half that is yours:
 * which world is yours, and a fleet reading for anything your telescopes are
 * actually watching.
 */

export function registerGalaxyRoutes(app: FastifyInstance): void {
  /**
   * Every planet in the season, at the tier of detail this player has earned.
   *
   * THE FOG IS ENFORCED HERE. Fleet status is attached only for planets the caller
   * is actually watching, and only when their clarity permits it. A planet the
   * caller does not watch has no `fleet` key at all — there is nothing in the
   * payload for a modified client to reveal.
   */
  app.get('/api/galaxy', { preHandler: requireAuth }, async (req) => {
    const self = await app.projections.commander(req.accountId!);
    const now = app.clock.now();
    // F1.8: the galaxy's shared part is read once per galaxy, then projected to `now`.
    const facts = await app.projections.galaxyFactsFor(self.seasonId, app.adminUsernames, now);
    if (!facts) throw new GameError('SEASON_NOT_FOUND', 'No such season', 404);
    const { radiation, radiationModel, monuments, hpRadiation } = galaxyFactsAt(facts, now);
    const { adminPlayerIds } = facts;

    const [allWorlds, watching, sensors, remembered, membership, ownFaultRows] = await Promise.all([
      app.projections.worlds(self.seasonId, now),
      readTelescopes(app.db, self.playerId, app.clock),
      app.projections.sensorsFor(self.playerId, self.seasonId, self.planetIds),
      app.projections.rememberedFor(self.playerId, self.seasonId),
      activeClanMembership(app.db, self.playerId),
      self.planetIds.length === 0
        ? Promise.resolve([])
        : app.db.select({ planetId: planetFaults.planetId }).from(planetFaults)
          .where(inArray(planetFaults.planetId, self.planetIds)),
    ]);
    const clanPresence = membership ? (await app.projections.clanPresenceFor(membership.clanId)).presence : null;
    // An operator still needs their own world to enter and test the game, but no
    // other admin-owned world is part of a commander's public galaxy.
    const hiddenAdminPlayerIds = new Set(
      [...adminPlayerIds].filter((playerId) => playerId !== self.playerId),
    );
    const rankedWorlds = applyDominionPodium(allWorlds, facts.dominionPodium);
    const primaryWorlds = applyHonorPodium(rankedWorlds, facts.honorPodium);
    const worlds = primaryWorlds.filter((world) =>
      world.controller.kind !== 'PLAYER'
      || !hiddenAdminPlayerIds.has(world.controller.playerId));
    const mineSet = new Set(self.planetIds);
    const faultyMine = new Set(ownFaultRows.map((row) => row.planetId));
    const byTarget = new Map(watching.map((w) => [w.targetPlanetId, w]));
    /*
      THE TELESCOPE IS CLOSED IN A BASE SEASON (owner 2026-12-03): whether a world's fleet is home is public, read
      true for every commander, as a watch at full clarity read it.
    */
    const onBase = baseApplies(facts.season.rulesetVersion);
    const neutralIds = onBase ? worlds.filter((w) => w.kind === 'NEUTRAL').map((w) => w.id) : [];
    const neutralRests = neutralIds.length > 0
      ? new Map((await app.db.select({ planetId: v2NeutralBases.planetId, restUntil: v2NeutralBases.restUntil })
        .from(v2NeutralBases).where(inArray(v2NeutralBases.planetId, neutralIds)))
        .map((row) => [row.planetId, row.restUntil && row.restUntil > now ? row.restUntil.toISOString() : null]))
      : null;
    const publicSight = sightIsPublic(facts.season.rulesetVersion);
    const publicFleets = publicSight
      ? await fleetTruthFor(app.db, worlds.filter((world) => !mineSet.has(world.id) && world.controller.kind === 'PLAYER').map((world) => world.id), now)
      : null;
    const fleetReading = (id: string) => {
      const watch = byTarget.get(id);
      if (watch) {
        return { status: watch.reading.status, staleMinutes: Math.round(watch.reading.staleMinutes), etaMinutes: watch.reading.etaMinutes, clarity: watch.reading.state };
      }
      const truth = publicFleets?.get(id);
      return truth ? {
        status: truth.status, staleMinutes: 0, clarity: 'FULL' as const,
        etaMinutes: truth.expectedHomeAt ? Math.max(0, Math.round((truth.expectedHomeAt.getTime() - now.getTime()) / 60_000)) : null,
      } : null;
    };
    /**
     * THE RAIDER'S FIRST HOUR, TOLD TO THE RAIDER ALONE. Owner decision, 2026-10-07.
     *
     * Every commander gets the hour's END on the claim (`neutral.claimPriorityUntil`): it is
     * when they may land, and a race whose rules are hidden is not a race. WHO holds it stays
     * out of the shared projection — the Chronicle never named the raider either — so the
     * one commander it belongs to is told here, per request, and only while some hour is
     * running anywhere, which is almost never.
     */
    const priorityLive = worlds.some((world) =>
      (world.neutral?.claimPriorityUntil?.getTime() ?? 0) > now.getTime());
    const myPriority = new Set(priorityLive
      ? (await app.db.select({ planetId: neutralPlanetState.planetId }).from(neutralPlanetState)
        .where(and(
          eq(neutralPlanetState.claimPriorityPlayerId, self.playerId),
          gt(neutralPlanetState.claimPriorityUntil, now),
        ))).map((row) => row.planetId)
      : []);
    const priorityFlag = (id: string) => (myPriority.has(id) ? { claimPriorityMine: true as const } : {});

    /**
     * THREE STATES, AND THE REDACTION HAPPENS HERE. D127.
     *
     * `publicWorlds` is a SHARED projection cached across every commander on the
     * shard, so it holds the whole truth and always will — narrowing it per caller
     * would serve one player's fog to another. The gate is applied on the way out,
     * which is still server-side enforcement: the unredacted rows never leave this
     * process. Same shape as `sensors` and the telescope overlay beside it.
     *
     * Your own worlds are RESOLVED by construction — they are the centres of your
     * reach. Clanmates' are NOT: D114 excludes shared radar in as many words, and
     * a clan that could see through each other's instruments is that by another
     * name.
     */
    const resolves = (world: (typeof worlds)[number]): boolean =>
      mineSet.has(world.id)
      || sensors.some((post) => distance(post.at, world.position) <= post.identify);

    const parked = await visibleParkedShips(app.db, worlds.filter(world =>
      !mineSet.has(world.id) && world.kind === 'CAPITAL'
      && sensors.some(post => post.telescope && distance(post.at, world.position) <= post.identify),
    ).map(world => world.id), now);

    // Absent, not empty, in a galaxy without moons (E13).
    const worldById = new Map(worlds.map((world) => [world.id, world]));
    const moonView = await seasonHasMoons(app.db, self.seasonId)
      ? await moonsSeenBy(app.db, self.seasonId, new Set(worldById.keys()), (id) => {
        const world = worldById.get(id);
        return world !== undefined && resolves(world);
      }, (id) => remembered.get(id)?.silhouette.moonRarity, (id) => {
        if (mineSet.has(id)) return 'IDENTIFIED';
        const world = worldById.get(id);
        return world ? sensorZone(sensors, world.position) : 'NONE';
      }, now)
      : null;

    return {
      ...(moonView ? { moons: moonView } : {}),
      /** The pirate fleets standing in a base season's galaxy, never among the worlds. */
      ...(onBase ? { pirates: await piratesHere(app.db, self.seasonId) } : {}),
      /** Radyasyon (plan F9): public, like the worlds — every commander flies through the same sky. */
      radiation,
      radiationModel,
      monuments,
      hpRadiation,
      you: {
        planetId: self.capitalPlanetId,
        playerId: self.playerId,
        capitalPlanetId: self.capitalPlanetId,
        planetIds: self.planetIds,
      },
      /**
       * WHERE THE CALLER'S OWN EYES ARE. D125.
       *
       * The same posts `/api/galaxy/traffic` filters with, published so the client
       * can do two things it otherwise cannot: DRAW the boundary, and work out for
       * itself the instant a contact will cross it.
       *
       * That second one is what makes the crossing watchable. Traffic arrives as a
       * bearing window a few minutes long and the client interpolates inside it, so
       * a craft that enters reach mid-window would stay "unknown" on screen until
       * the next scheduled read and then pop. Holding the caller's own reach, the
       * client can solve for the crossing instant and ask again exactly then — and
       * the server has still not sent one byte of identity early, because it
       * decides identity per request as it always did.
       *
       * IT DISCLOSES NOTHING. Every figure is the caller's own: their worlds'
       * coordinates, which they already have, and their own Telescope's reach.
       *
       * BOTH RADII ARE ALWAYS NUMBERS. `identify` used to be nullable for the top
       * of the ladder, where `telescopeRange` ended at `Infinity` and JSON has no
       * way to say so. The table states its own ceiling now, so there is no
       * unbounded case left and no null.
       */
      sensors: sensors.map((post) => ({
        /**
         * WHICH OF YOUR OWN WORLDS THESE EYES BELONG TO.
         *
         * The caller's own planet id, which they are holding already — it is in
         * `you.planetIds` in this same payload. Published because the client was
         * matching a post to a world by comparing three floats with `===`, and a
         * lookup that can fail silently in an interface is a feature that
         * disappears with no error anywhere.
         */
        planetId: post.planetId,
        at: post.at,
        /** Whether this post has a working Telescope rather than naked-eye reach. */
        telescope: post.telescope,
        /**
         * THE TWO RADII, UNDER THE NAMES THE MODEL USES. See `@astera/rules/sight`.
         *
         * They were `reach` / `sense` / `warn` on the wire while the same figures
         * were `identify` / `detect` inside the server, and a boundary where one
         * fact has two names is where the client and the server drift apart —
         * which is exactly what happened: `warn` was published for three releases
         * and never drawn by anything, because nothing on the client knew what it
         * was for.
         */
        identify: post.identify,
        detect: post.detect,
      })),
      clanPresence: clanPresence === null
        ? null
        : {
            ...clanPresence,
            members: clanPresence.members.filter((member) =>
              !hiddenAdminPlayerIds.has(member.playerId)),
          },
      planets: worlds.map((world) => {
        const fleet = fleetReading(world.id);

        /**
         * AN UNKNOWN WORLD IS A POINT, AND NOTHING ELSE IS IN THE PAYLOAD. D127.
         *
         * Not nulled fields — ABSENT ones. The fog in this project has always been
         * enforced by omission, because a nulled field is a field a modified client
         * can look for and a shape it can reason about. What is left is an id and
         * a position: something is there, and you have not looked at it.
         */
        if (!resolves(world)) {
          /**
           * TWO THINGS SURVIVE THE FOG, AND THEY ARE BOTH PUBLIC MOMENTS. D127.
           *
           * D52's pillar has never moved: fog hides what is known BEFORE a
           * decision, never a live public event. Two of those are attached to a
           * world rather than to a craft, and dropping them here would have
           * retired features nobody asked to retire.
           *
           *   · A CLAIM WINDOW. D112 makes it public in as many words — "each is
           *     public, begins only after a decisive raid, and goes to the first
           *     valid settlement". A race only the people who already probed the
           *     rock can see is not a race.
           *   · RECOVERY AND OCCUPATION PROTECTION. A Death Star impact is
           *     published to the whole galaxy at its instant (D106) and the
           *     Chronicle records it; the crater is that same event still burning.
           *     Hiding it would mean the galaxy watched a strike land on a world
           *     and then saw the world go back to looking untouched.
           *
           * Neither says anything about how developed the world is, who owns it or
           * what it runs — the facts D127 made private are all still absent.
           */
          const claimOpen =
            world.neutral?.claimUntil !== undefined
            && world.neutral.claimUntil !== null
            && world.neutral.claimUntil.getTime() > now.getTime();
          const publicMoments = {
            state: world.state,
            // EMP is the visible effect, but it must not hide simultaneous
            // launch protection. Both are public and affect this decision.
            ...(world.attackProtectedUntil
              ? { attackProtectedUntil: world.attackProtectedUntil }
              : {}),
            /**
             * A LIVE CLAIM WINDOW ONLY, AND ONLY ITS CLOCK.
             *
             * Three things were wrong with the first version of this and each one
             * is worth naming, because they are three different mistakes.
             *
             *   · IT SENT `tier`. Tier IS development, and hiding development is
             *     the whole of D127. A partial leak through the one field that was
             *     supposed to be the exception is exactly how a fog rule dies.
             *   · IT SENT EXPIRED WINDOWS. A closed race is not a public moment; it
             *     is a fact about a neutral world, which is a reading. The window
             *     is public while it is OPEN — that is what D112 says and all it
             *     says.
             *   · IT SENT A PARTIAL OBJECT the client could not parse. `neutral`
             *     carried five required fields and this gave two, so `z.coerce.date`
             *     turned a missing `nextReinforcementAt` into an Invalid Date and
             *     the WHOLE GALAXY payload failed to parse. Every world vanished,
             *     including the caller's own. See the contract test.
             */
            ...(claimOpen
              ? {
                  neutral: {
                    claimUntil: world.neutral!.claimUntil,
                    // The raider's hour, while it runs (owner, 2026-10-07) — absent otherwise,
                    // so a claim nobody holds crosses the fog exactly as it always did.
                    ...(world.neutral!.claimPriorityUntil
                      && world.neutral!.claimPriorityUntil.getTime() > now.getTime()
                      ? { claimPriorityUntil: world.neutral!.claimPriorityUntil }
                      : {}),
                  },
                }
              : {}),
            ...priorityFlag(world.id),
          };

          const record = remembered.get(world.id);
          if (!record) {
            return {
              id: world.id,
              position: world.position,
              intel: 'UNKNOWN' as const,
              isSelf: false,
              isOwned: false,
              ...publicMoments,
            };
          }
          /**
           * REMEMBERED: THE WORLD STAYS DARK AND GAINS WHAT THE PROBE SAW. D127.
           *
           * Every figure here comes from the SNAPSHOT, never from `world` — that
           * is the whole feature. The target may have built three satellites and
           * two Core levels since; the observer goes on seeing what they went and
           * looked at, until they look again. `seenAt` is published with it,
           * because a record presented as a reading would be the map asserting
           * something false, and the fog hides but never lies.
           */
          return {
            id: world.id,
            position: world.position,
            intel: 'REMEMBERED' as const,
            seenAt: record.seenAt,
            /**
             * The one live field, and it is safe: a world's name is fixed at
             * generation (`planetNameFor`) and never changes, so reading it now or
             * at the probe gives the same string. It is not in the silhouette for
             * that reason.
             */
            name: world.name,
            owner: record.silhouette.owner,
            ...(record.silhouette.country ? { country: record.silhouette.country } : {}),
            kind: record.silhouette.kind,
            coreLevel: record.silhouette.coreLevel,
            coreTier: coreTier(record.silhouette.coreLevel),
            satellites: record.silhouette.satellites,
            shielded: record.silhouette.shielded,
            ...(record.silhouette.skin ? { skin: record.silhouette.skin } : {}),
            ...(record.silhouette.clan ? { clan: record.silhouette.clan } : {}),
            ...(record.silhouette.controllerPlayerId
              ? {
                  controller: {
                    kind: 'PLAYER' as const,
                    playerId: record.silhouette.controllerPlayerId,
                    displayName: record.silhouette.owner,
                  },
                }
              : {}),
            isSelf: false,
            isOwned: false,
            isCapital: record.silhouette.kind === 'CAPITAL',
            // A known world's protection is actionable; an unseen world's
            // commander activity must not be revealed through this flag.
            vacation: world.vacation,
            ...publicMoments,
          };
        }

        const { neutralKm, ...seen } = world;
        return {
          ...seen,
          intel: 'RESOLVED' as const,
          ...(parked.has(world.id) ? { commanderShip: parked.get(world.id) } : {}),
          isSelf: world.id === self.capitalPlanetId,
          isOwned: mineSet.has(world.id),
          isCapital: world.kind === 'CAPITAL',
          // Private ownership state: never attach this bit to somebody else's row.
          ...(mineSet.has(world.id) && faultyMine.has(world.id) ? { faulty: true } : {}),
          ...priorityFlag(world.id),
          ...(onBase && neutralKm !== undefined
            ? { neutralBase: { km: neutralKm, restUntil: neutralRests?.get(world.id) ?? null } }
            : {}),
          // Present only where earned. Absent is not "unknown" — it is "you are
          // not looking at this planet".
          ...(fleet ? { fleet } : {}),
        };
      }),
    };
  });

  /**
   * Movement in the galaxy, deliberately unattributable.
   *
   * Exists so the 3D surface has life in it without handing away the intel layer:
   * contacts appear mid-flight only, offset by a seeded jitter wider than the
   * planets are spaced, and carry no id, owner, kind or destination. See
   * `services/traffic.ts` for why each of those three rules is load-bearing.
   */
  app.get('/api/galaxy/traffic', { preHandler: requireAuth }, async (req) => {
    return readTrafficView(app.projections, await app.projections.commander(req.accountId!), app.clock.now());
  });

  /** The Dominion / Honor / Trophy ladder. Public by design — competition needs a visible target. */
  app.get('/api/leaderboard', { preHandler: requireAuth }, async (req) => {
    const self = await app.projections.commander(req.accountId!);
    // An old client labels this field Dominion. Honor and Trophies are explicit on the wire.
    const requested = z.object({ ranking: z.enum(['HONOR', 'DOMINION', 'TROPHIES']).optional() }).parse(req.query).ranking;

    const [sensors, remembered, adminPlayerIds, botRows, configs, benefits, seasonRows] = await Promise.all([
      app.projections.sensorsFor(self.playerId, self.seasonId, self.planetIds),
      app.projections.rememberedFor(self.playerId, self.seasonId),
      adminPlayerIdsInSeason(app.db, self.seasonId, app.adminUsernames),
      app.db.select({ accountId: botProfiles.accountId }).from(botProfiles)
        .where(eq(botProfiles.accountId, req.accountId!)).limit(1),
      app.db.select({ mode: honorSeasons.mode, version: honorSeasons.version, rankedAt: honorSeasons.rankedAt }).from(honorSeasons).where(eq(honorSeasons.seasonId, self.seasonId)),
      readHonorBenefits(app.db, self.seasonId, self.playerId),
      app.db.select({ rulesetVersion: seasons.rulesetVersion }).from(seasons).where(eq(seasons.id, self.seasonId)).limit(1),
    ]);

    const onBase = baseApplies(seasonRows[0]?.rulesetVersion ?? 0);
    const honorEnabled = !onBase && configs[0]?.mode === 'ACTIVE';
    const ranking = onBase ? 'TROPHIES' : honorEnabled ? (requested === 'HONOR' ? 'HONOR' : 'DOMINION') : 'DOMINION';
    // The ledger's total plus what the daily quests paid the seat (owner 2026-11-24: ordinary Honor).
    const honor = honorEnabled ? sql<number>`coalesce(${honorTotals.score}, 0) + coalesce(${honorQuestTotals.micros}, 0)`.mapWith(Number) : sql<number>`0`.mapWith(Number);
    const score = ranking === 'HONOR' ? honor : playerDominionSql;
    const rows: {
      playerId: string;
      username: string;
      country: (typeof accounts.$inferSelect)['countryCode'];
      planetId: string;
      planetName: string;
      equippedSkinId: string | null;
      x: number;
      y: number;
      z: number;
      score: number;
      dominion: number;
      honor: number;
      km?: number;
      clanId: string | null;
      clanName: string | null;
      clanTag: string | null;
      clanLevel: number | null;
    }[] = ranking === 'TROPHIES'
      ? await app.db
          .select({
            playerId: players.id,
            username: accounts.displayName,
            country: accounts.countryCode,
            planetId: planets.id,
            planetName: planets.name,
            equippedSkinId: planets.equippedSkinId,
            x: planets.x,
            y: planets.y,
            z: planets.z,
            score: v2Bases.trophies,
            dominion: playerDominionSql,
            honor: sql<number>`0`.mapWith(Number),
            km: v2Bases.km,
            clanId: clans.id,
            clanName: clans.name,
            clanTag: clans.tag,
            clanLevel: clans.level,
          })
          .from(v2Bases)
          .innerJoin(planets, and(eq(planets.id, v2Bases.planetId), eq(planets.seasonId, self.seasonId)))
          .innerJoin(players, and(eq(players.id, planets.controllerPlayerId), eq(players.seasonId, self.seasonId)))
          .innerJoin(accounts, eq(players.accountId, accounts.id))
          .leftJoin(
            clanMemberships,
            and(eq(clanMemberships.playerId, players.id), isNull(clanMemberships.leftAt)),
          )
          .leftJoin(
            clans,
            and(eq(clans.id, clanMemberships.clanId), isNull(clans.disbandedAt)),
          )
          .orderBy(desc(v2Bases.trophies), desc(v2Bases.km), asc(accounts.displayName), asc(players.id))
          .limit(1000)
      : await app.db
          .select({
            playerId: players.id,
            username: accounts.displayName,
            country: accounts.countryCode,
            planetId: planets.id,
            planetName: planets.name,
            equippedSkinId: planets.equippedSkinId,
            x: planets.x,
            y: planets.y,
            z: planets.z,
            score,
            dominion: playerDominionSql,
            honor,
            clanId: clans.id,
            clanName: clans.name,
            clanTag: clans.tag,
            clanLevel: clans.level,
          })
          .from(players)
          .innerJoin(accounts, eq(players.accountId, accounts.id))
          .leftJoin(honorTotals, and(eq(honorTotals.seasonId, self.seasonId), eq(honorTotals.playerId, players.id)))
          .leftJoin(honorQuestTotals, and(eq(honorQuestTotals.seasonId, self.seasonId), eq(honorQuestTotals.playerId, players.id)))
          .innerJoin(
            planets,
            and(eq(planets.controllerPlayerId, players.id), eq(planets.kind, 'CAPITAL')),
          )
          .leftJoin(
            clanMemberships,
            and(eq(clanMemberships.playerId, players.id), isNull(clanMemberships.leftAt)),
          )
          .leftJoin(
            clans,
            and(eq(clans.id, clanMemberships.clanId), isNull(clans.disbandedAt)),
          )
          .where(eq(players.seasonId, self.seasonId))
          .orderBy(desc(score), asc(players.joinedAt), asc(players.id));

    // Bots are listed and ranked on Honor like everyone; leaving them off would let
    // anyone diff the two ladders to find them. A bot keeps its place in the prize
    // order too, so the prize shown always belongs to the rank shown.
    const visibleRows = rows.filter(entry => !adminPlayerIds.has(entry.playerId));
    let rank = 0;
    let previousScore: number | undefined;
    const ladder = visibleRows.map((entry, i) => {
      if (ranking !== 'HONOR' || entry.score !== previousScore) rank = i + 1;
      previousScore = entry.score;
      const isSelf = entry.playerId === self.playerId;
      const resolved = isSelf || sensors.some((post) => distance(
        post.at,
        { x: entry.x, y: entry.y, z: entry.z },
      ) <= post.identify);
      const memory = remembered.get(entry.planetId);
      const located = locationIsKnown(
        entry.planetId,
        { x: entry.x, y: entry.y, z: entry.z },
        isSelf,
        { sensors, remembered },
      );
      /*
        WHERE THE CAPITAL IS, NEVER HOW DEVELOPED. Owner, 2026-10-01.

        The row used to carry the capital's tier, and the raid band (D168) reads each
        commander's MOST developed world — so players set two capitals side by side
        and reported the band as lopsided. The comparison that decides a launch is
        drawn on the target dossier against the caller's real peak; the ladder ranks
        Dominion and points at a world the caller can already find.
      */
      const visibleWorld = resolved || (located && memory)
        ? { planetId: entry.planetId, planetName: entry.planetName }
        : {};
      return {
        rank,
        playerId: entry.playerId,
        username: entry.username,
        country: entry.country,
        skinId: entry.equippedSkinId ? planetSkinById(entry.equippedSkinId)?.id ?? null : null,
        ...visibleWorld,
        score: entry.score,
        dominion: entry.dominion,
        ...(ranking === 'TROPHIES' && entry.km !== undefined ? { km: entry.km } : {}),
        ...(honorEnabled ? { honor: entry.honor } : {}),
        clan: entry.clanId && entry.clanName && entry.clanTag
          ? { id: entry.clanId, name: entry.clanName, tag: entry.clanTag, tier: clanTagTier(entry.clanLevel) }
          : null,
      };
    });

    const you = ladder.find((entry) => entry.playerId === self.playerId);
    const prize = honorEnabled ? honorRankRewards(visibleRows
      .map(entry => ({ actor: entry.playerId, honor: entry.honor }))).find(entry => entry.actor === self.playerId) : undefined;
    const honorReward = prize ? { rank: prize.rank, honor: prize.honor, nominal: prize.nominal, reward: prize.reward,
      fullThreshold: Number((BigInt(honorResourceValue(prize.nominal)) * 1_000_000n + 199n) / 200n) } : null;
    return { ranking, honorEnabled, honorStartsAt: honorEnabled ? configs[0]?.rankedAt ?? null : null,
      honorSoloCredit: honorEnabled && configs[0] !== undefined && isSupportedHonorVersion(configs[0].version) && honorSoloCredit(configs[0].version),
      honorBenefits: benefits, honorReward, ladder, you: you ? { ...you, isBot: botRows.length > 0 } : null };
  });
}
