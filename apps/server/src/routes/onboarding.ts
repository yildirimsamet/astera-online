import type { EngineMode } from '@astera/rules';
import { isBaseItemType, SHIP_TYPES, type BaseCommand } from '@astera/rules/base2d';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ACADEMY_STEPS, PLANET_START, VESSEL_HULLS, type ChatLanguage } from '@astera/rules';
import { registerBody } from '../auth/credentials.js';
import type { Tx } from '../db/client.js';
import { buildOrders, missions, planets, units } from '../db/schema.js';
import { authenticate, registerAccount } from '../services/account.js';
import { queueServerAnalytics } from '../services/analyticsServerFacts.js';
import { placeBuildingUpgrade, placeUnitBuild } from '../services/build.js';
import { GameError, withPlanetLock, type LockedPlanet } from '../services/planet.js';
import { loadPlanetViewData, buildPlanetView } from '../services/planetView.js';
import { joinSeason } from '../services/player.js';
import { currentPlacement, listServers, resolveJoinTarget } from '../services/servers.js';
import { onboardingIntentSchema } from '../schemas/fleet.js';
import { enlistVessel, starterStanding } from '../services/starter/enlist.js';
import { readVessel } from '../services/starter/vessel.js';
import { replayV2Sandbox, type SandboxReplayStep } from '../services/v2/base.js';
import { openSession } from './auth.js';

/**
 * CLAIMING THE WORLD YOU HAVE ALREADY BEEN PLAYING. D56.
 *
 * The rehearsal ends with four staged queue commitments, and this is the one call
 * that turns all of it into a season: an account, a seat in the frontier galaxy,
 * and every decision the visitor made, replayed. One request, because the
 * alternative is a player who has just committed watching four round trips before
 * their world appears — and the moment the wall is crossed is the moment the game
 * has the least credit to spend.
 *
 * THE REHEARSAL DECIDED NOTHING. Every intent below goes through the ordinary
 * service — `upgradeBuilding` and `buildUnits` — with the ordinary
 * locks, the ordinary rules and the ordinary refusals. The client computed the
 * same answers locally out of `@astera/rules` so the screen could keep up with a
 * finger, and that is a PREDICTION; this is the outcome. Principle 1 is intact.
 *
 * A REFUSED INTENT NEVER COSTS THE PLAYER THEIR ACCOUNT. The account and the
 * planet commit first and separately; the opening is replayed afterwards, step by
 * step, and each step reports for itself. A target that crossed out of the tier
 * refusal while the visitor was typing a password is one line in `applied`, not a
 * claim that fails and a person who leaves. `launch` remains accepted only so a
 * cached pre-queue rehearsal can fail that obsolete final intent cleanly.
 */

/** What the visitor did during the rehearsal, in the order they did it. */
const intent = onboardingIntentSchema;

/**
 * A CAP, BECAUSE THIS LIST ARRIVES FROM A CLIENT THAT IS NOT SIGNED IN.
 *
 * The scripted opening is four steps — three upgrades and one two-Dart build —
 * with room to spare. Twelve is generous for anything a rehearsal can produce and
 * small enough that nobody can hand an unauthenticated endpoint a thousand
 * transactions to run.
 */
const tileCoord = z.number().int().min(0).max(41);
const itemIdStr = z.string().min(1).max(64);
const sandboxCmdSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('PLACE'), type: z.string().refine(isBaseItemType), x: tileCoord, y: tileCoord, turned: z.boolean().optional() }).strict(),
  z.object({ kind: z.literal('MOVE'), id: itemIdStr, x: tileCoord, y: tileCoord, turned: z.boolean().optional() }).strict(),
  z.object({
    kind: z.literal('LAYOUT'),
    moves: z.array(z.object({ id: itemIdStr, x: tileCoord, y: tileCoord, turned: z.boolean().optional() }).strict()).min(1).max(60),
  }).strict(),
  z.object({ kind: z.literal('FINISH'), id: itemIdStr }).strict(),
  z.object({ kind: z.literal('COLLECT'), id: itemIdStr }).strict(),
  z.object({ kind: z.literal('BUY_DOCK'), x: tileCoord, y: tileCoord }).strict(),
  z.object({ kind: z.literal('TRAIN'), ship: z.enum(SHIP_TYPES), count: z.number().int().min(1).max(20) }).strict(),
  z.object({ kind: z.literal('CANCEL_TRAIN'), index: z.number().int().min(0).max(50) }).strict(),
  z.object({ kind: z.literal('CLEAR'), id: itemIdStr }).strict(),
]);
const v2SandboxStepSchema = z.object({
  elapsedMs: z.number().int().min(0).max(600_000),
  cmd: sandboxCmdSchema,
}).strict();

function toSandboxCommand(raw: z.infer<typeof sandboxCmdSchema>): BaseCommand {
  switch (raw.kind) {
    case 'PLACE':
      return raw.turned === undefined
        ? { kind: 'PLACE', type: raw.type, x: raw.x, y: raw.y }
        : { kind: 'PLACE', type: raw.type, x: raw.x, y: raw.y, turned: raw.turned };
    case 'MOVE':
      return raw.turned === undefined
        ? { kind: 'MOVE', id: raw.id, x: raw.x, y: raw.y }
        : { kind: 'MOVE', id: raw.id, x: raw.x, y: raw.y, turned: raw.turned };
    case 'LAYOUT':
      return {
        kind: 'LAYOUT',
        moves: raw.moves.map((m) => (m.turned === undefined ? { id: m.id, x: m.x, y: m.y } : { id: m.id, x: m.x, y: m.y, turned: m.turned })),
      };
    case 'FINISH': return { kind: 'FINISH', id: raw.id };
    case 'COLLECT': return { kind: 'COLLECT', id: raw.id };
    case 'BUY_DOCK': return { kind: 'BUY_DOCK', x: raw.x, y: raw.y };
    case 'TRAIN': return { kind: 'TRAIN', ship: raw.ship, count: raw.count };
    case 'CANCEL_TRAIN': return { kind: 'CANCEL_TRAIN', index: raw.index };
    case 'CLEAR': return { kind: 'CLEAR', id: raw.id };
  }
}

const claimBody = registerBody.extend({
  intents: z.array(intent).max(12).default([]),
  /** The hull the prologue flew to and offered (owner 2026-11-06): the ship shown is the ship given. */
  vesselHull: z.enum(VESSEL_HULLS).optional(),
  step: z.number().int().min(0).max(ACADEMY_STEPS.length).optional(),
  /** Ordered commands played on the v2 guest sandbox base before registration (owner 2026-12-20). */
  v2Commands: z.array(v2SandboxStepSchema).max(30).optional(),
}).strict().refine((body) => body.step === undefined || body.intents.length === 0, {
  message: 'Choose Academy or legacy intents, never both',
});

type Intent = z.infer<typeof intent>;

/** What became of one replayed decision. */
type Applied =
  | { kind: Intent['kind']; ok: true }
  | { kind: Intent['kind']; ok: false; error: string; params?: Record<string, string | number> };

export function registerOnboardingRoutes(app: FastifyInstance, firstGameShieldEnabled = true, sessionOpener: typeof openSession = openSession, path = '/api/onboarding/claim', engineMode: EngineMode = 'v1'): void {
  /**
   * THE ONE UNAUTHENTICATED ROUTE THAT SPENDS A SCARCE THING.
   *
   * Everything else a stranger can reach either writes nothing (`/api/preview`)
   * or creates a row that costs the world nothing. This takes a SEAT: a galaxy
   * holds three hundred commanders, galaxies open strictly in order, and that ordering is the
   * only mitigation the empty-shard risk has. Left open, a script fills the
   * frontier in the time it takes to write the loop, and every real player who
   * arrives afterwards lands in a galaxy of ghosts.
   */
  app.post(path, { config: { rateLimit: app.limits.signup } }, async (req, reply) => {
    const body = claimBody.parse(req.body ?? {});
    const policyVersion = requireCurrentCommunityPolicy(body.communityPolicyVersion);

    const { account, created } = await claimAccount(app, body.username, body.password, body.countryCode, firstGameShieldEnabled,
      { version: policyVersion, locale: body.communityPolicyLocale ?? 'en' }, engineMode !== 'v2');
    queueServerAnalytics(app, req, { accountId: account.id, name: created ? 'account_created' : 'authenticated_existing' });

    /**
     * A v2 SERVER HAS NO STARTER SHIP (notebook 5.3): if the visitor played the pre-register 3D
     * sandbox base (`v2Commands`), replay their exact placements, gem finishes, and trained fleet
     * onto their newly seated galaxy planet right here so they continue without losing a tile.
     */
    if (engineMode === 'v2') {
      if (body.v2Commands && body.v2Commands.length > 0) {
        const steps: SandboxReplayStep[] = body.v2Commands.map((s) => ({ elapsedMs: s.elapsedMs, cmd: toSandboxCommand(s.cmd) }));
        await replayV2Sandbox(app.db, account.id, app.clock, steps);
      }
      return { ...await sessionOpener(app, reply, account), starterGuideOff: account.starterGuideOff, placement: null, applied: [], planet: null, vessel: null };
    }

    /**
     * A NEW ACCOUNT CLAIMS A SHIP, built from the constant. Nothing the browser says about its own
     * prologue is read: `intents` is the old rehearsal's, and a ship cannot be argued into being
     * further along than it is (§6).
     */
    const starter = await starterStanding(app.db, account.id, app.starterGalaxyEnabled, app.adminUsernames);
    if (starter.vessel || starter.eligible) {
      await enlistVessel(app.db, account.id, app.clock, app.adminUsernames, undefined, body.vesselHull);
      const vessel = await readVessel(app.db, account.id, app.clock);
      return { ...await sessionOpener(app, reply, account), starterGuideOff: account.starterGuideOff, placement: null, applied: [], planet: null, vessel };
    }

    /**
     * The frontier, resolved at CLAIM TIME rather than taken from the client.
     *
     * The rehearsal ran against whichever galaxy was open when it started, and a
     * galaxy can fill in the two minutes a person spends on it. Re-deriving here
     * means the worst case is a world in the next galaxy along — which is the
     * correct answer — instead of a refusal.
     */
    const placement = await currentPlacement(app.db, account.id);
    const seated = await (placement
      ? seatIn(app, account.id, placement.shardCode)
      : seatOnFrontier(app, account.id, body.step)).catch((error: unknown) => {
        queueServerAnalytics(app, req, { accountId: account.id, name: 'placement_failed',
          properties: { code: error instanceof GameError ? error.code : 'unavailable' } });
        throw error;
      });
    const { target, joined } = seated;
    queueServerAnalytics(app, req, { accountId: account.id, name: 'placement_completed', refId: joined.playerId });

    const applied = body.step !== undefined ? [] : await withPlanetLock(
      app.db,
      joined.planetId,
      app.clock,
      async (tx, planet) => (await untouched(tx, planet))
        ? replay(tx, planet, body.intents)
        : /**
         * A RETRY, AND THE PLANET HAS ALREADY LIVED. Idempotency without a key.
         *
         * The one thing a repeated claim must never do is raise the Core twice or
         * launch a second fleet, and the honest test for "has this opening already
         * been applied" is the planet itself: a world nobody has acted on holds
         * exactly the opening grant, no queued work, no ships and no missions.
         * `request_log` is the wrong tool here — it exists for the launch path,
         * where one player legitimately makes many similar calls and only a key can
         * tell them apart. A claim happens once per account, ever, and deriving
         * the answer from state cannot go stale the way a stored key can (A5).
         */
          body.intents.map((i) => ({ kind: i.kind, ok: false as const, error: 'ALREADY_OPENED' })),
      joined.playerId,
    );

    const session = await sessionOpener(app, reply, account);

    return {
      ...session,
      starterGuideOff: account.starterGuideOff,
      placement: {
        shard: target.shardCode,
        shardName: target.shardName,
        planetId: joined.planetId,
        planetName: await nameOf(app, joined.planetId),
      },
      applied,
      /**
       * The whole planet, built in the same request that made it.
       *
       * Every mutation in this game answers with the planet view (D53) so the
       * interface never has to ask a second time for the consequence of a tap. The
       * one call that creates a planet is the last place that should make an
       * exception.
       */
      planet: await app.db.transaction(async (tx) =>
        loadPlanetViewData(tx, joined.planetId, app.clock),
      ).then(buildPlanetView),
    };
  });
}

/* ── identity ───────────────────────────────────────────────── */

/**
 * Register, or recognise a caller who already registered and never heard back.
 *
 * A CLAIM IS RETRIED BY PHONES, and the naive version answers the retry with
 * USERNAME_TAKEN — telling a player that the name they just successfully created
 * belongs to somebody else. Falling through to `authenticate` makes the second
 * attempt land on the account the first one made.
 *
 * IT IS NOT A WAY IN. The fallback verifies the password, so a name that is taken
 * by somebody else still refuses exactly as before; what it costs an attacker is
 * nothing they did not already have at `/api/auth/login`.
 */
async function claimAccount(
  app: FastifyInstance,
  username: string,
  password: string,
  countryCode: z.infer<typeof registerBody>['countryCode'],
  firstGameShieldEnabled: boolean,
  policy: { version: string; locale: ChatLanguage },
  enrollBrandRecall: boolean,
): Promise<{ account: Awaited<ReturnType<typeof registerAccount>>; created: boolean }> {
  try {
    return { account: await registerAccount(app.db, { username, password, countryCode, communityPolicyVersion: policy.version, communityPolicyLocale: policy.locale }, firstGameShieldEnabled, app.clock.now(), enrollBrandRecall), created: true };
  } catch (err) {
    if (err instanceof GameError && err.code === 'USERNAME_TAKEN') {
      let account;
      try {
        account = await authenticate(app.db, { username, password });
      } catch {
        throw err;
      }
      // The fallback authenticates the existing owner before recording explicit acceptance.
      await acceptCommunityPolicy(app.db, app.clock, account.id, policy.version, policy.locale);
      return { account, created: false };
    }
    throw err;
  }
}

interface Seated {
  target: Awaited<ReturnType<typeof resolveJoinTarget>>;
  joined: Awaited<ReturnType<typeof joinSeason>>;
}

const seatIn = async (
  app: FastifyInstance,
  accountId: string,
  shardCode: string,
  step?: number,
): Promise<Seated> => {
  const target = await resolveJoinTarget(app.db, shardCode, app.clock);
  return { target, joined: await joinSeason(app.db, accountId, target.seasonId, app.clock, step, 'COMMANDER', app.adminUsernames) };
};

/**
 * TAKE A SEAT IN WHICHEVER GALAXY IS OPEN WHEN THE CLAIM LANDS.
 *
 * RE-DERIVED AND RETRIED, because the frontier is a fact about the whole world and
 * two strangers can finish their rehearsals on the same second. The first attempt
 * reads `open`, both callers get the same galaxy, and the database — which is what
 * actually enforces the rule (D21) — hands the last slot to one of them. The loser
 * used to get a 409 and lose two minutes of play on the last press. They belong in
 * the next galaxy along, which is exactly what the frontier rule says.
 *
 * Bounded, because "every galaxy is full" is a real state and not something to spin
 * on: `SERVERS` tops out at two, and a claim that cannot find a seat in three goes
 * has met a world at capacity rather than a race.
 */
async function seatOnFrontier(app: FastifyInstance, accountId: string, step?: number): Promise<Seated> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const open = (await listServers(app.db, app.clock)).find((s) => s.status === 'open');
    if (!open) throw new GameError('NO_FRONTIER', 'Every galaxy is full right now', 409);
    try {
      return await seatIn(app, accountId, open.code, step);
    } catch (err) {
      const raced =
        err instanceof GameError && (err.code === 'SHARD_FULL' || err.code === 'SERVER_LOCKED');
      if (!raced) throw err;
    }
  }
  throw new GameError('NO_FRONTIER', 'Every galaxy is full right now', 409);
}

/* ── replaying the opening ──────────────────────────────────── */

/**
 * Has anything at all happened to this world yet?
 *
 * All conditions together, because each alone has a way of being true on a planet
 * that has been played. Active work is explicit now; resource equality remains the
 * fast proof that no paid opening order was placed.
 */
async function untouched(tx: Tx, planet: LockedPlanet): Promise<boolean> {
  const [origin] = await tx.select({ step: planets.academyStep }).from(planets)
    .where(eq(planets.id, planet.planetId));
  // A seeded Academy checkpoint is already an opening, even if skipped at step 0.
  if (origin?.step !== null && origin?.step !== undefined) return false;
  /**
   * COMPARED AGAINST WHAT A PLANET IS CREATED WITH, not against `START`.
   *
   * These two stopped being the same number at D58: a new world now holds the
   * arithmetic grant plus the opening cushion. Left reading `START`, this guard
   * would find every fresh planet ALREADY TOUCHED, skip the replay, and answer
   * every rehearsal decision with `ALREADY_OPENED` — an onboarding that asks a
   * stranger to make five choices and then silently discards all of them.
   */
  if (
    Math.floor(planet.alloy) !== PLANET_START.alloy ||
    Math.floor(planet.crystal) !== PLANET_START.crystal
  ) {
    return false;
  }

  const [work] = await tx
    .select({ id: buildOrders.id })
    .from(buildOrders)
    .where(eq(buildOrders.planetId, planet.planetId))
    .limit(1);
  if (work) return false;

  const [ships] = await tx
    .select()
    .from(units)
    .where(eq(units.planetId, planet.planetId))
    .limit(1);
  if (ships) return false;

  const [flight] = await tx
    .select()
    .from(missions)
    .where(and(eq(missions.originPlanetId, planet.planetId)))
    .limit(1);
  return !flight;
}

/**
 * Run the opening, one decision at a time, reporting each for itself.
 *
 * SEQUENTIALLY AND IN ORDER, because the opening is a chain: the Core has to be
 * queued before the Refinery may use its projected ceiling.
 *
 * ALL STEPS SHARE THE ONE PLANET TRANSACTION. A phone may retry at any byte of the
 * response, and two identical claims may arrive together. The planet row lock
 * serialises only this one new world; atomic commit means a killed process leaves
 * either the whole replay or none of it, never a prefix that a retry mistakes for
 * a completed opening.
 *
 * A REFUSAL STOPS THE REST. Once one step in a chain is refused the ones after it
 * are asking for something that cannot be true, and reporting five failures for
 * one cause is how an interface says nothing at all.
 */
async function replay(
  tx: Tx,
  planet: LockedPlanet,
  intents: readonly Intent[],
): Promise<Applied[]> {
  const out: Applied[] = [];
  let stopped = false;

  for (const step of intents) {
    if (stopped) {
      out.push({ kind: step.kind, ok: false, error: 'SKIPPED' });
      continue;
    }
    try {
      if (step.kind === 'upgrade') {
        await placeBuildingUpgrade(tx, planet, step.building);
      } else if (step.kind === 'build') {
        await placeUnitBuild(tx, planet, step.hull, step.count);
      } else {
        // Backward compatibility for a cached pre-D4 rehearsal. New rehearsals do
        // not emit launch: a fresh planet has no completed hulls, and manufacturing
        // one here would be the instant-build exception the queue exists to remove.
        throw new GameError('NOT_ENOUGH_SHIPS', 'Not enough ships at home');
      }
      out.push({ kind: step.kind, ok: true });
    } catch (err) {
      stopped = true;
      if (err instanceof GameError) {
        out.push({
          kind: step.kind,
          ok: false,
          error: err.code,
          ...(err.params ? { params: err.params } : {}),
        });
        continue;
      }
      throw err;
    }
  }

  return out;
}

async function nameOf(app: FastifyInstance, planetId: string): Promise<string> {
  const [row] = await app.db
    .select({ name: planets.name })
    .from(planets)
    .where(eq(planets.id, planetId));
  return row?.name ?? '';
}
import { acceptCommunityPolicy, requireCurrentCommunityPolicy } from '../services/communityPolicy.js';
