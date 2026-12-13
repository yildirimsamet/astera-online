import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { probeCostFor } from '@astera/rules';
import { buildings, planets, players, seasons } from '../db/schema.js';
import { GameError } from '../services/planet.js';
import {
  assignWatch,
  launchProbe,
  readProbeCooldowns,
  readProbeReports,
  readRadarLog,
  readTelescopes,
} from '../services/intel.js';
import { requireAuth } from './auth.js';
import { ownedPlanet } from '../services/ownership.js';
import { probePostureFields } from '../services/defencePosture.js';
import { readProbeLosses, readProbeShotsFired } from '../services/probeDefence.js';

const watchBody = z.object({
  observerPlanetId: z.string().uuid().optional(),
  targetPlanetId: z.string().uuid(),
  slot: z.number().int().min(0).max(15).default(0),
});

const probeBody = z.object({ originPlanetId: z.string().uuid().optional(), targetPlanetId: z.string().uuid() });

export function registerIntelRoutes(app: FastifyInstance): void {
  const me = async (accountId: string): Promise<{ playerId: string; planetId: string }> => {
    const rows = await app.db
      .select({ playerId: players.id, planetId: planets.id })
      .from(players)
      .innerJoin(planets, and(eq(planets.controllerPlayerId, players.id), eq(planets.kind, 'CAPITAL')))
      .where(eq(players.accountId, accountId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
    return row;
  };

  /**
   * The intel screen — the return moment's payload.
   *
   * Everything here is already filtered by the player's own clarity and radar
   * level. There is no "full" version of this response that a modified client
   * could ask for instead.
   */
  app.get('/api/intel', { preHandler: requireAuth }, async (req) => {
    /**
     * THE WHOLE COMMANDER, NOT THE CAPITAL. D97/D134.
     *
     * `me()` resolves the capital, which is right for the two POST routes below —
     * they need a default origin. It was wrong here: the radar log was read for
     * the capital alone, so every probe against a colony wrote its row and no
     * surface in the game ever read it. The telescope watches were already
     * commander-wide, so one payload was answering at two different scopes.
     */
    const self = await app.projections.commander(req.accountId!);
    const [watching, radarLog, reports, cooldowns, losses, fired, seasonRows, coreRows] = await Promise.all([
      readTelescopes(app.db, self.playerId, app.clock),
      readRadarLog(app.db, self.planetIds),
      readProbeReports(app.db, self.playerId),
      readProbeCooldowns(app.db, self.playerId, app.clock.now()),
      readProbeLosses(app.db, self.playerId, app.clock.now()),
      readProbeShotsFired(app.db, self.playerId, app.clock.now()),
      app.db.select({ rulesetVersion: seasons.rulesetVersion }).from(seasons).where(eq(seasons.id, self.seasonId)).limit(1),
      app.db.select({ level: buildings.level }).from(buildings)
        .where(and(eq(buildings.planetId, self.capitalPlanetId), eq(buildings.type, 'CORE'))).limit(1),
    ]);
    const probeCost = probeCostFor(seasonRows[0]?.rulesetVersion ?? 0, coreRows[0]?.level ?? 1);

    return {
      watching,
      radarLog,
      // Which worlds this commander may not look at again yet, and until when.
      probeCooldowns: cooldowns,
      probeReports: reports.map((r) => ({
        missionId: r.report.missionId,
        targetPlanetId: r.report.targetPlanetId,
        spatiallyCurrent: r.spatiallyCurrent,
        targetName: r.targetName,
        targetUsername: r.targetUsername,
        at: r.report.createdAt,
        // Rounded so the UI cannot imply more precision than the probe bought.
        accuracy: Math.round(r.report.accuracy * 100) / 100,
        stock: r.report.stock,
        deuteriumStock: r.report.deuteriumStock,
        defence: r.report.defence,
        fleetSize: r.report.fleetSize,
        fleetHome: r.report.fleetHome,
        deathStar: r.report.strategicStatus ?? 'UNKNOWN',
        /**
         * THE TWO READINGS THE PROBE HAS ALWAYS TAKEN AND NEVER DELIVERED. T9 · T10.
         *
         * `resolveProbe` has written both into the report's silhouette since they
         * shipped, and no route ever put them on the wire — so a commander paid
         * alloy, a flight bay, a round trip and the risk of being caught, and
         * could not read either one anywhere in the game.
         *
         *   · `doctrines` is what the target has researched into their hulls. It is
         *     worth up to a 56% combat multiplier (D169), and `CLAUDE.md` requires in as
         *     many words that combat-relevant doctrine be PROBE-VISIBLE (D137). It
         *     was probe-collected and invisible, which is the opposite.
         *   · `interceptors` is how many strategic weapons that world can shoot
         *     down (T10; a count since 2026-10-01). Without it a Death Star is spent
         *     blind — the feature's whole argument is that scouting turns the strike
         *     into an intelligence decision, and there was nothing to scout WITH.
         *   · `loyalty` is a colony's, because a Death Star takes twenty of it and a
         *     colony at twenty or less goes NEUTRAL (owner, 2026-10-01).
         *
         * Both are frozen at the look, like everything else in the silhouette, and
         * the client prints their age beside them for exactly that reason.
         *
         * ABSENT rather than defaulted when the report predates them or the target
         * is a caretaker world: an empty object would read as "they have researched
         * nothing", which is a claim this reading cannot make.
         */
        ...(r.report.silhouette?.doctrines
          ? { doctrines: r.report.silhouette.doctrines }
          : {}),
        // Combat v3: windows holding each level. A report carries one reading or the other.
        ...(r.report.silhouette?.research
          ? { research: r.report.silhouette.research }
          : {}),
        ...(r.report.silhouette?.interceptors === undefined
          ? {}
          : { interceptors: r.report.silhouette.interceptors }),
        ...(r.report.silhouette?.loyalty === undefined
          ? {}
          : { loyalty: r.report.silhouette.loyalty }),
        // The probe battery at the look, exact (2026-11-24); null when none stood there.
        ...(r.report.silhouette?.probeBattery === undefined
          ? {}
          : { probeBattery: r.report.silhouette.probeBattery }),
        // Bildirim Merkezi as read at the look (decision 8); absent on older reports and caretaker worlds.
        // A base read as a base (G6b): the loot this sender would find, the guns, the fleet at home.
        ...(r.report.silhouette?.base === undefined ? {} : { base: r.report.silhouette.base }),
        ...(r.report.silhouette?.notificationCenter === undefined
          ? {}
          : { notificationCenter: r.report.silhouette.notificationCenter }),
        ...(r.report.silhouette?.moon === undefined
          ? {}
          : { moon: r.report.silhouette.moon }),
        /*
          THE THREE READINGS D199 ADDED — the shape of what fires, the Aegis charge
          and the unarmed hulls in the line. ABSENT on a report written before them,
          never defaulted: `{ low: 0, high: 0 }` means "measured, and empty", and a
          launch sheet must not draw an undefended world out of a missing field.
        */
        ...(r.report.classReading ? { classReading: r.report.classReading } : {}),
        ...(r.report.shield ? { shield: r.report.shield } : {}),
        ...(r.report.unarmed ? { unarmed: r.report.unarmed } : {}),
        // KLAN SAVUNMA DESTEĞİ (owner K9): the door and the guests, read at the look.
        ...probePostureFields(r.report),
        // F2 E5: what the target's clan has bought; absent outside a clan and on older reports.
        ...(r.report.clanLevel === null ? {} : { clanLevel: r.report.clanLevel }),
        detected: r.report.detected,
      })),
      // Probes a battery shot down in the last day: no report came, so the loss stands in its place.
      probeLosses: losses,
      // This commander's own batteries' shots, with the point on the approach, for the galaxy's moment.
      probeShotsFired: fired,
      probeCost,
    };
  });

  /** Point a telescope slot at a planet. Silent — the target is never told. */
  app.post('/api/intel/watch', { preHandler: requireAuth }, async (req) => {
    const body = watchBody.parse(req.body);
    const { planetId, playerId } = await me(req.accountId!);
    const observerPlanetId = body.observerPlanetId ?? planetId;
    const owner = body.observerPlanetId
      ? await ownedPlanet(app.db, req.accountId!, observerPlanetId)
      : { playerId };
    return assignWatch(
      app.db,
      observerPlanetId,
      body.targetPlanetId,
      body.slot,
      app.clock,
      owner.playerId,
    );
  });

  /**
   * Send a probe. Costs alloy and time, and may trip the target's radar.
   *
   * The response deliberately does NOT say whether it was detected — that is only
   * known when the probe lands, and telling the player early would remove the
   * risk the decision is built on.
   */
  app.post('/api/intel/probe', { preHandler: requireAuth }, async (req) => {
    const body = probeBody.parse(req.body);
    const { planetId, playerId } = await me(req.accountId!);
    const originPlanetId = body.originPlanetId ?? planetId;
    const owner = body.originPlanetId
      ? await ownedPlanet(app.db, req.accountId!, originPlanetId)
      : { playerId };
    return launchProbe(
      app.db,
      originPlanetId,
      body.targetPlanetId,
      app.clock,
      owner.playerId,
    );
  });
}
