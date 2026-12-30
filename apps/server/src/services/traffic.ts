import { loadTrafficEscorts, decorateTrafficEscorts } from './commanderSight.js';
import type { AdmiralSnapshot } from '@astera/rules/arena';
import { rewardFlightFleet } from './fleetTowing.js';
import { loadCosmeticTraffic, decorateCosmeticContacts } from './cosmeticTraffic.js';
import { and, eq, gte, inArray, ne, or, sql } from 'drizzle-orm';
import {
  DEATH_STAR,
  PROBE_DEFENCE,
  PIRATE,
  TRAFFIC,
  asteroidBandForKm,
  distance,
  radarRange,
  radarRevealsComposition,
  radarRevealsSize,
  radarSensesIntent,
  engagementEndsAt,
  isConvoyEngaging,
  massClass,
  orbitStandoff,
  pirateActive,
  piratePosition,
  pirateSightZone,
  sensorSphere,
  sensorZone,
  surfaceStandoff,
  visualLeg,
  ENGAGEMENT_STANDOFF,
  worldRadius,
  type MassClass,
  type Fleet,
  type PirateLevel,
  type PirateSpec,
  type SensorSphere,
  type SensorZone,
  type ShipCosmeticEquipment,
  type Vec3,
} from '@astera/rules';
import type { Queryable } from '../db/client.js';
import {
  buildings,
  clanWarMissions,
  clanWarOperations,
  intergalacticConvoyRuns,
  unknownSignals,
  miningRuns,
  missions,
  pirateRaids,
  planetFaults,
  planets,
  strategicImpacts,
  probeShots,
  strategicInterceptions,
  radiationBombFlights,
  tradeRuns,
  units,
  seasons,
  v2Raids,
} from '../db/schema.js';
import { isHostileMission, legBelongsTo } from './flight.js';
import { TTL_MS } from './v2/battleClock.js';
import { hiddenByVeil, veiledViewers, type VeiledViewers } from './capsuleSight.js';
import { instrumentLevels, levelOf } from './intel.js';
import { loadMiningSnapshot } from './mining.js';
import { discoveredAsteroidIndexes } from './asteroidField.js';
import {
  discoveredPirateIndexes,
  livingRoster,
  loadPirateSnapshot,
  pirateId,
  type PirateSnapshot,
} from './pirateField.js';
import { personalPirateOf } from './newcomerScenario.js';
import { dockEndsAt, tradeReturnPoint, tradeReturnDepartAt, tradeReturnHome } from './trade.js';
import { minutesSince } from '../clock.js';
import { sensorHistoryForPlayer } from './sensorHistory.js';
import { loadMonumentTraffic, monumentTrafficFleet, type NativeMonumentTraffic } from './monumentTraffic.js';
import { baseApplies, fleetCount, missionSuppressesRadarWarning, sightIsPublic } from '@astera/rules';
import { liveRadiationFor, type FlightRadiation } from './radiation.js';
import { missionCohorts, missionFlightPath, physicalFleets, projectHpFlight, survivingFleet, type FlightCohort } from './flightProjection.js';
import { flightSegment } from './specialFlightRadiation.js';

/**
 * TRAFFIC — the galaxy is busy, and now you can see it.
 *
 * REWRITTEN ON THE OWNER'S DECISION (D24). The first version showed other people's
 * craft as anonymous motes: offset by more than the planets are spaced, visible
 * only through the middle 60% of a flight, carrying no kind and no direction. It
 * protected the fog completely and it made the disc feel empty — the one thing a
 * galaxy of two hundred real people should never feel.
 *
 * The current owner instruction is the three-zone model in `@astera/rules/sight`:
 * outside every owned sphere the craft is absent, Radar makes it an anonymous
 * moving contact, and Telescope sight resolves the craft itself — including an
 * exact fleet manifest — without exposing its route. A discovered mining target
 * gives away only its clock; its route stopped being published on 2026-09-19.
 *
 * What that means in the payload, and every line of it is deliberate:
 *
 *   · A BEARING WINDOW, NOT A ROUTE. A contact carries where it is now and where
 *     it will be a few minutes from now — enough for the client to animate it
 *     smoothly between polls, and nothing more. The endpoints never leave the
 *     server, so there is no field a modified client could read to find out which
 *     world a fleet left or which one it is about to land on. The window is also
 *     clamped short of arrival, so watching one to the end never marks the target.
 *   · THREE ZONES. Outside reach there is no payload row. Radar publishes a moving
 *     question mark and earns size/kind on its upper rungs. Telescope identifies
 *     the craft and, for a fleet, its exact hulls and counts.
 *   · RESOURCE CARGO IS NEVER PUBLIC. Ore and resource loot belong to the owner
 *     alone. A contact carries no resource figures — those live on `/api/mining`
 *     and the owner's battle report. Physical prize hulls are the deliberate
 *     exception: exact identification sees them in the manifest and its towing
 *     subset, because observers can see the ships being pulled home.
 *   · NO OWNER AND NO WORLD. There is no planet id, no player id and no name in
 *     here. You can see what is flying; you cannot see whose it is.
 *
 * WHAT IT COSTS, STATED RATHER THAN DISCOVERED LATER.
 *
 * A departure covered by a sensor is visible now and was not before. This is a real
 * concession by the intel ladder, while origin and destination remain withheld.
 * The Telescope still sells something the disc does not — it answers "is their
 * COMBAT FLEET home", where a craft leaving a world could be a probe, a
 * Prospector, or three Wasps out of forty — but the gap is narrower than it was.
 *
 * This is the first thing to re-read if a playtest says scouting stopped mattering
 * (`KNOWN RISKS`: "nobody scouts" is the third-highest risk in the project). The
 * dial is this file: narrow `BEARING_MINUTES`, drop `fleet` from the payload, or
 * put the old visible band back. See D24 for what was traded for what.
 */

/**
 * THE THREE FIGURES THAT SHAPE A PUBLISHED WINDOW LIVE IN `@astera/rules`.
 *
 * They were private to this file, and the floor among them referred to a number
 * that lives on the CLIENT — how often the contact list is asked for. When that
 * interval moved, the floor did not, and every probe in the game began publishing
 * the world it was flying to. See `TRAFFIC` for the whole account.
 *
 * `MIN_COAST_MS` IS THE REFETCH CADENCE, not a constant of its own. A window
 * shorter than the gap between reads is a craft that stops dead and waits; a
 * window exactly that long is the shortest one that cannot. Reading the cadence
 * itself means the two can never disagree again.
 */
const BEARING_MINUTES = TRAFFIC.bearingMinutes;
const BEARING_SHARE = TRAFFIC.bearingShare;
const MIN_COAST_MS = TRAFFIC.refreshMs;

/**
 * How much of the final approach an engaging contact publishes.
 *
 * Only after Radar/Telescope has actually seen the craft: the squadron is held off
 * the world along the line it came in on, and two points are the cheapest way to
 * say which line that is. An `effectOnly` observer never receives either point.
 */
const APPROACH_MS = 60_000;

/**
 * THERE IS NO ARRIVAL MARGIN ANY MORE, AND THAT IS THE POINT. D52.
 *
 * The window used to stop short of arrival — four fifths of the leg, then a fixed
 * 45 seconds (D50) — so that "the published window never points AT the
 * destination". Both were a freeze: the client interpolates along the window, and
 * a window whose end is in the past collapses to a point, so every craft in the
 * galaxy stood still for the last stretch of its flight and then blinked out.
 *
 * D50 already recorded that the margin cost the fog nothing, because the NEAR end
 * of the window has always been the craft's true position, refreshed on every read
 * until it lands. It withheld a few hundred metres of a flight anyone could
 * already watch, and charged a dead stop for it.
 *
 * What replaced it is the opposite decision, and the owner's: a raid landing is
 * the most watchable thing in the galaxy, so its BOMBARDMENT is public. The craft
 * window still answers to D123; outside every circle the event carries only its
 * public target and clock and never this final approach.
 */

/**
 * `harvest` is a craft flying to a wreck field. D32.
 *
 * The craft still obeys D123. Once Telescope identifies it, its route/clock may be
 * shown because the wreck field is already public; Radar sees only its own rung and
 * a commander outside every circle sees no Prospector at all.
 */
/**
 * `unknown` IS A CRAFT YOU CAN SEE AND CANNOT IDENTIFY. D125.
 *
 * D123 dropped out-of-reach craft from the payload entirely, and the owner found
 * the hole in it within the hour: a player cannot tell the difference between "the
 * galaxy is quiet" and "the galaxy is busy and my instruments are too weak", so
 * the Telescope ladder was invisible in a second, quieter way. Nothing on the disc
 * ever said there was something to buy.
 *
 * So the far contact comes back, stripped of everything the instrument sells. It
 * carries a bearing window and nothing else — no kind, so the neon cannot say
 * whether it is a warship, a scout or a drill; no mass, so its weight is unknown;
 * no origin and no destination. What it says, and all it says, is THERE IS
 * SOMETHING OUT THERE AND YOU CANNOT SEE WHAT IT IS. That is an advertisement for
 * the Telescope written in the only language this game trusts, the picture (D124).
 *
 * WHAT IT DOES GIVE AWAY, STATED RATHER THAN GLOSSED: its SPEED. A window is two
 * points and two instants, so `|to − from| / (endAt − startAt)` is exact, and a
 * probe flies thirty-six times faster than a fleet (D121). A patient observer can
 * therefore separate a scout from a raid out there without owning a Telescope.
 *
 * IT IS NOT FIXABLE AND IT IS NOT A DEFECT. Speed is what MOVEMENT IS: anything
 * drawn crossing the disc is drawn at the rate it crosses, and the only ways to
 * hide that are to publish a false position — which the fog may never do, it hides
 * and never lies — or to stop drawing the craft at all, which is the D123 version
 * the owner rejected for making the galaxy look dead. The disclosure is a rate,
 * never a roster: it cannot separate a Wasp swarm from a Bulwark wall, cannot say
 * how many, and cannot say where from or where to. Those are what the ladder
 * sells and none of them are here.
 */
export type ContactKind =
  | 'unknown' | 'fleet' | 'probe' | 'death_star' | 'radiation_bomb' | 'mining' | 'harvest'
  /** An NPC pirate fleet riding its own orbit. D150. */
  | 'pirate';

export interface Contact {
  admiral?: AdmiralSnapshot;
  radiationBombLevel?: 1 | 2 | 3;
  appearance?: { engineId?: string; probeId?: string; flagId?: string; shipSkins?: ShipCosmeticEquipment };
  /**
   * Stable for the life of the flight, and meaningless on its own.
   *
   * Focus needs a key that survives a refetch — the player has selected THAT
   * squadron and the panel has to stay on it. The mission's own id serves, and
   * discloses nothing: it is a UUID that maps to no world, no player and no name
   * anywhere else in the payload.
   */
  id: string;
  /** What sort of craft it is — the neon colour, and the panel's heading. */
  kind: ContactKind;
  /** Where it is at `startAt`. A sample of the path, never its origin. */
  from: Vec3;
  /** Where it will be at `endAt`. A heading, never its destination. */
  to: Vec3;
  startAt: Date;
  endAt: Date;
  /** Exact hull composition, present only for a fleet inside Telescope sight. */
  fleet?: Fleet;
  /** Prize hulls already counted in fleet; identified return flights only. */
  towing?: Fleet;
  /**
   * A base season's raid takes its cargo rocket out and brings it home, alone when no ship is left (owner 2026-12-24: the
   * others' rockets were never drawn). Identified fleets only, and the same for every raid: it says nothing about who flies it.
   */
  capsule?: true;
  /** It waits in orbit over the base it came to attack. Identified fleets only; a battle says `engagement` instead. */
  orbiting?: true;
  /** Combined strikes only, after exact Telescope identification. */
  clanFleet?: { clanId: string; tag: string; label: string };
  /**
   * THIS WINDOW ENDS WHERE THE CRAFT DOES, RATHER THAN PART OF THE WAY ALONG.
   *
   * The client interpolates inside the window and, if a read is late, COASTS a
   * little past it on the published heading — because a craft that stops dead in
   * open space reads as a broken game, while one that carries on for a few more
   * seconds reads as exactly what an eye would guess.
   *
   * That is right for a heading and wrong for an arrival: coasting past `endAt`
   * when `endAt` IS the destination flies the craft straight through the world it
   * was landing on and out the other side. The client cannot tell the two apart —
   * a window is four numbers and none of them says which kind it is — so the server
   * says.
   *
   * IT DISCLOSES NOTHING. `windowOf` clamps to the arrival only inside the last
   * `MIN_COAST_MS` of a flight, and in that case the window's END POINT already IS
   * the destination, published in full. This names a property of a payload the
   * caller is already holding; it is the same concession D52 makes for a raid that
   * has landed, stated so the renderer can act on it instead of guessing.
   */
  landing?: boolean;
  /**
   * The whole leg, and the clock on it. MINING ONLY.
   *
   * A Prospector's run becomes a public race after this caller discovers the rock,
   * so hiding where it is going would withhold half of a contest the design wants
   * people to feel. Present for no other kind — this is the field that would give
   * away a raid, and only an authorised mining branch ever sets it.
   */
  route?: { from: Vec3; to: Vec3; departAt: Date; arriveAt: Date };
  /** Minutes until it gets there. Mining only, for the same reason. */
  minutesRemaining?: number;
  /**
   * THE BATTLE IS PUBLIC; THE CRAFT IS NOT. D52/D123.
   *
   * Present only when an engagement is outside every sensor sphere. The contact
   * then exists solely to carry the public moment below: `from` and `to` are both
   * the public target centre, and no mass, silhouette, bearing or craft geometry
   * may be inferred from it. The client draws the bombardment and nothing else.
   *
   * Inside Radar/Telescope reach this flag is absent and the ordinary disclosure
   * ladder applies to the squadron itself. The attacker never receives this
   * projection; their own pending thread already draws the exact fleet.
   */
  effectOnly?: true;
  /**
   * THIS RAID IS LANDING RIGHT NOW, AND EVERYBODY WATCHES IT. D52.
   *
   * The owner's decision, and a reversal of what D44 shipped: the ten-second
   * engagement was drawn for the attacker alone, because a contact carries a
   * bearing and no destination and there was nothing here for a bystander's client
   * to fire at. A battle that only one of the two people in it can see is not a
   * living galaxy — so the target is published, but ONLY for the seconds the fleet
   * is actually over it.
   *
   * WHAT IT DISCLOSES. `target` is a planet's coordinates, which are public on
   * `/api/galaxy` for every world in the disc. The moment says that world is under
   * fire and when the ten-second window ends. It does NOT itself disclose the
   * squadron: outside every sensor sphere `effectOnly` strips its position,
   * bearing and mass; Radar/Telescope earn those through the normal zone ladder.
   * There is still no owner, origin, name or outcome in this payload.
   *
   * It appears only on an attack, only between `arriveAt` and `endsAt`, and the
   * mission is genuinely `in_flight` throughout — this names a state of the world,
   * not an animation.
   */
  engagement?: { arriveAt: Date; endsAt: Date; target: Vec3 };
  /**
   * A STRIKE LANDED HERE, AT THIS INSTANT, AND EVERYBODY WATCHES IT. D106.
   *
   * The same decision as `engagement`, for the weapon that had no equivalent. A
   * raid publishes its ten seconds over the target, so every screen in the galaxy
   * fires the same bombardment at the same moment; a Death Star published nothing,
   * so its detonation existed only on the attacker's own client — which had the
   * mission and could work the moment out for itself. The one genuinely
   * spectacular thing in the game was visible to exactly one person, including the
   * commander it happened to.
   *
   * IT IS A MOMENT AND A PLACE, NOT A LEG. That is the whole point of the field:
   * an effect that is INFERRED from a flight has to be re-derived by every
   * renderer that draws it, and the two derivations drift. Published, there is one
   * instant and one point, and any client that has this payload draws the same
   * explosion at the same time whether it is the attacker's, the defender's or a
   * stranger's.
   *
   * `target` is the world's own centre rather than the orbit the craft held at:
   * the explosion happens AT the planet. It is public on `/api/galaxy` already.
   */
  impact?: { at: Date; target: Vec3 };
  /**
   * HOW BIG IT LOOKS BEFORE SIGHT RESOLVES IT. D123.
   *
   * This field used to be the whole fleet, hulls and counts, and that was the
   * single largest hole in the intel layer. `docs/game-design.md` sells a size
   * estimate at Radar L4 and an exact composition at Radar L5; both were on every
   * contact, for everybody, at every radar level including none — so the top two
   * rungs of that ladder bought nothing, and the first real play session found
   * exactly that. Scouting cannot matter while the disc answers the question for
   * free.
   *
   * Three steps, off `fleetValue`, for the same reason `worldWeight` has three: a
   * continuous size is a number no eye can separate. A stranger learns that
   * something big is crossing the disc, which is what makes the galaxy feel
   * inhabited, and learns nothing they could pack a counter-fleet against.
   *
   * Telescope sight separately adds `fleet`, while an attributed inbound warning
   * may also earn it through the private Radar ladder. `mass` itself never implies
   * an exact roster.
   */
  mass?: MassClass;
  /**
   * WHAT KIND OF CRAFT A QUESTION MARK IS, WHEN RADAR L5 HAS EARNED IT.
   *
   * Present ONLY on an `unknown` contact — inside telescope reach `kind` already
   * says it and this would be a second, redundant answer. It is the top of the
   * radar ladder made visible on ordinary traffic rather than only on a raid aimed
   * at you: a maxed Radar tells a fleet from a scout from a drill out at the edge
   * of its circle, hours before the eye could.
   *
   * It is a KIND and never a roster. Composition stays behind the Telescope for a
   * craft crossing the disc, and behind the timed warning for one coming at you.
   */
  silhouette?: ContactKind;
  /**
   * THIS ONE IS COMING FOR YOU, AND THAT IS ALL IT SAYS. D126.
   *
   * Present only on a hostile leg aimed at a world the caller controls, and only
   * once it is inside `radarContactRange` of that world. Detection and timed
   * warning are provisionally the same radius under D126.
   *
   * IT CARRIES NO CLOCK ON PURPOSE. This is the public moving-contact payload;
   * the clock, bearing and earned roster belong to the addressed defender's
   * private pending/notification surfaces. Sharing a radius does not merge those
   * disclosure channels.
   *
   * It may sit on an `unknown` contact, which is the intended picture: something
   * you cannot identify, bearing down on a world you own.
   */
  inbound?: true;
  /**
   * Optik Örtü rides on this leg (G17). Only those still allowed to see it get the contact at all (the
   * owner's clan), so this only tells them to draw it cloaked.
   */
  veiled?: true;
  /** How many craft are on a mining run. Public in full, like the rest of the run. */
  craft?: number;
  /**
   * HOW HARD THIS PIRATE HITS. IDENTIFIED SIGHT ONLY. D150.
   *
   * The level IS the price tag: it sets the damage handicap, the roster's tier
   * ceiling and the odds of towing a hull home, and a rule the player cannot see
   * is not a usable rule (D124). So it is the Telescope's product, exactly like a
   * fleet's manifest — a Radar contact gets a question mark and, on its top rungs,
   * a mass and a silhouette, and never this.
   */
  level?: PirateLevel;
  /**
   * THIS READING IS FROZEN, NOT LIVE. PIRATES ONLY. D160.
   *
   * Present when no circle of this commander's covers the craft right now and the
   * only reason it is on the disc at all is that they identified it once. The
   * position is still exact — an orbit is a solved function of time, which is why a
   * rock behaves the same way — but the crew, the level and the mass are what was
   * aboard the last time an eye was on it.
   *
   * IT EXISTS SO THE PICTURE CAN SAY SO. D151's rule is that a record is what you
   * last had eyes on and that no surface may show a frozen record as a live one, so
   * the disc draws a remembered pirate faded and the panel says when. Without this
   * flag the client would have to guess by re-deriving the caller's own circles —
   * a second opinion about sight, which is exactly what `sight.ts` exists to stop.
   */
  remembered?: true;
}

const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

/** Progress along a leg at `at`, clamped to its own ends. */
const progress = (depart: number, arrive: number, at: number): number => {
  const span = arrive - depart;
  if (span <= 0) return 1;
  return Math.max(0, Math.min(1, (at - depart) / span));
};

/**
 * One leg, as the slice of it the galaxy may see.
 *
 * Returns null when the craft is not in the air at `now`, so a caller never has to
 * reason about whether a mission has landed.
 *
 * THE WINDOW NO LONGER RUNS TO THE ARRIVAL, EXCEPT ON FINAL APPROACH. D63.
 *
 * D52 removed an arrival margin here because a margin PARKED a craft short of its
 * target, and that reasoning is intact — it is why `MIN_COAST_MS` exists. What
 * changed is that `BEARING_MINUTES` is an absolute duration and a mean leg became
 * exactly it, so the window covered the whole remaining flight and its end point
 * WAS the destination. That is a route, which is the one thing the fog rule here
 * forbids.
 *
 * So the window is capped at a SHARE of what is left, and floored at one refetch
 * so nothing ever freezes. The two together mean a craft with real flight ahead of
 * it publishes a heading, and a craft inside its last minute publishes its arrival
 * — the same concession D52 already makes for a raid that has landed.
 */
export function windowOf(
  from: Vec3,
  to: Vec3,
  departAt: Date,
  arriveAt: Date,
  now: Date,
): { from: Vec3; to: Vec3; startAt: Date; endAt: Date; landing?: boolean } | null {
  const depart = departAt.getTime();
  const arrive = arriveAt.getTime();
  if (arrive <= depart) return null;
  if (now.getTime() < depart || now.getTime() >= arrive) return null;

  const startAt = now;
  /**
   * Never past the landing itself, so the client's coast cannot carry a craft
   * through the world it is arriving at — and never as far as the landing either,
   * which is what keeps the window a heading rather than a route at any speed.
   */
  const remaining = arrive - now.getTime();
  const windowMs = Math.max(
    MIN_COAST_MS,
    Math.min(BEARING_MINUTES * 60_000, remaining * BEARING_SHARE),
  );
  const end = Math.min(now.getTime() + windowMs, arrive);

  return {
    from: lerp(from, to, progress(depart, arrive, startAt.getTime())),
    to: lerp(from, to, progress(depart, arrive, end)),
    startAt,
    endAt: new Date(end),
    // Only when the window's far end is the craft's actual stopping point, which
    // is only ever inside the last `MIN_COAST_MS`. See `Contact.landing`.
    ...(end >= arrive ? { landing: true } : {}),
  };
}

/**
 * WHOSE CRAFT IS THIS? D28's rule, applied where it was being approximated. D47.
 *
 * "An outbound leg belongs to its origin; a return leg belongs to its target" —
 * because a return leg is stored with the two SWAPPED, so a fleet coming home has
 * its owner in `targetPlanetId`. A probe's homeward leg is the same shape and is
 * marked by `parentMissionId`.
 *
 * THIS WAS `origin === me || target === me`, AND THAT IS A DIFFERENT QUESTION.
 * It was reached for because it happens to catch both legs of your own craft, and
 * it does — but it also catches every enemy fleet flying AT you. The effect was
 * that the one player who most needed to see a raid was the only player in the
 * galaxy who could not: strangers got the anonymous contact, the target got
 * nothing. The exclusion's own reason ("drawn from the player's own payload at
 * full fidelity") never covered that case, because an inbound attack is not yours
 * and is not drawn at full fidelity anywhere — it reaches you radar-gated, with no
 * path, and the disc cannot draw a thread that has no path.
 *
 * WHAT THIS DOES NOT DO IS GIVE AWAY THE RAID. A contact is a bearing window with
 * no origin, no destination, no owner and no name. Seeing one tells you a craft is
 * moving out there — the same thing it tells everybody else. Knowing that it is
 * coming for YOU, and how long you have, is still exactly what the Radar sells
 * (D9), and that ladder is untouched.
 *
 * IT IS NO LONGER SPELT OUT HERE. `legBelongsTo` in `flight.ts` is the one
 * statement of the rule for code holding a row, and this file, `pendingThreads`
 * and the bay count all read it — because the moment two of them disagreed, a
 * craft was either drawn twice on one disc or not at all. It was, and it is why
 * this import exists.
 */

/**
 * Everything in the air in this season, at the fidelity the galaxy is entitled to.
 *
 * The caller's OWN craft are excluded: those are drawn from the player's own
 * payload at full fidelity, complete with their route, and a second anonymous copy
 * beside the real one would be both confusing and a free calibration sample. What
 * counts as "own" is `legBelongsTo`, and the distinction matters — see above.
 *
 * `ownPlanetId` IS NULL FOR A CALLER WHO OWNS NOTHING. D56: `/api/preview` shows a
 * visitor the disc before they have an account, so there is no leg of theirs to
 * leave out and every contact is somebody else's by definition. Expressed as null
 * rather than as an id that matches no row, because the id has to reach a `uuid`
 * column — a sentinel string is a 500 from the driver, which is how this was found.
 */
export interface TrafficSnapshot {
  /**
   * A BASE SEASON'S RAIDS (v2 G5, notebook §11), by their mission. A raid's fleet waits in orbit until its commander
   * attacks: nothing is fired at its arrival, and the battle is the galaxy's to see from the attack to its end.
   */
  baseRaids?: ReadonlyMap<string, BaseRaidSight>;
  escorts?: ReadonlyMap<string, AdmiralSnapshot>;
  signalRows?: readonly (typeof unknownSignals.$inferSelect)[];
  bombRows?: readonly (typeof radiationBombFlights.$inferSelect)[];
  cosmeticAppearances?: ReadonlyMap<string, NonNullable<Contact['appearance']>>;
  radiation?: FlightRadiation;
  missionCohorts?: ReadonlyMap<string, FlightCohort[]>;
  physicalFleets?: ReadonlyMap<string, Fleet>;
  monumentTraffic?: NativeMonumentTraffic;
  missionRows: { mission: typeof missions.$inferSelect }[];
  /** Optik Örtü legs and the commanders allowed to see them (owner + clan). Absent means none. */
  veiled?: VeiledViewers;
  clanFleetByMission: ReadonlyMap<string, { clanId: string; tag: string; label: string }>;
  miningRows: { run: typeof miningRuns.$inferSelect }[];
  /** Raids in the air at a pirate. Somebody else's is a craft like any other. D150. */
  pirateRaidRows: { raid: typeof pirateRaids.$inferSelect }[];
  /**
   * CONVOYS IN THE AIR AT THE MERCHANT. D156.
   *
   * NO LIVE-ROSTER MAP BESIDE IT, and the absence is a fact about the lane rather
   * than an oversight: there is no combat at a merchant, so `trade_runs.fleet` is
   * what is aboard on BOTH legs and can never be stale the way `pirate_raids.fleet`
   * is on a return leg. One source, because there is only one truth.
   */
  tradeRunRows: { run: typeof tradeRuns.$inferSelect }[];
  /** Player fleets committed to the public intergalactic convoy. */
  convoyRunRows: { run: typeof intergalacticConvoyRuns.$inferSelect }[];
  /**
   * WHAT IS ACTUALLY ABOARD EACH RAID, keyed by raid id. D150.
   *
   * `pirate_raids.fleet` is the immutable LAUNCH roster, so a returning raid drawn
   * from it shows ships that died at the rendezvous — and "how weakened is that
   * neighbour" is exactly what a Telescope is bought to answer. The fog hides and
   * never lies. The parked `units` rows are the live answer, which is the same
   * source `pendingThreads` reads for the owner's own copy.
   */
  raidFleets: ReadonlyMap<string, Fleet>;
  interceptionRows: { interception: typeof strategicInterceptions.$inferSelect }[];
  /** Probes shot down inside `PROBE_DEFENCE.witnessMinutes` (2026-11-24). */
  probeShotRows: { id: string; targetPlanetId: string; shotAt: Date; attackerPlayerId: string; defenderPlayerId: string }[];
  landedDeathStarMissionIds: ReadonlySet<string>;
  positions: ReadonlyMap<string, Vec3>;
  /**
   * THE PUBLIC CORE LEVEL OF EVERY WORLD A LEG TOUCHES. D106 · D153.
   *
   * It is here for one reason: how big a world is DRAWN decides where a craft
   * stops short of it, and a published window has to end where the owner's own
   * client ends the same leg or the two screens disagree by more than a planet.
   * See `packages/rules/src/view.ts`.
   *
   * It discloses nothing — `coreLevel` is on `/api/galaxy` for every world in the
   * disc, which is exactly why the correction can be computed on both sides. It was
   * the coarse tier until D153 turned the drawn size into a per-level ramp; a
   * standoff off a tier is now the wrong distance for eight levels out of nine.
   */
  coreLevels: ReadonlyMap<string, number>;
}

/**
 * What the galaxy may see of a base raid: whether, and from when to when, it is being fought. `ttlAt` is what a battle led by
 * hand would have: a fleet that attacks on its own ends with its battle, and that would tell the defender nobody leads it.
 */
export interface BaseRaidSight { status: string; committedAt: Date | null; ttlAt: Date | null }

/** The base season's raids over the attacks in the air, or none in an old season. */
async function loadBaseRaids(db: Queryable, seasonId: string, missionRows: readonly { mission: typeof missions.$inferSelect }[]): Promise<Map<string, BaseRaidSight> | undefined> {
  const [season] = await db.select({ rulesetVersion: seasons.rulesetVersion }).from(seasons).where(eq(seasons.id, seasonId));
  if (!season || !baseApplies(season.rulesetVersion)) return undefined;
  const ids = missionRows.flatMap(({ mission }) => (mission.kind === 'attack' && mission.status === 'in_flight' ? [mission.id] : []));
  const rows = ids.length === 0 ? [] : await db.select({ missionId: v2Raids.missionId, status: v2Raids.status, committedAt: v2Raids.committedAt })
    .from(v2Raids).where(inArray(v2Raids.missionId, ids));
  return new Map(rows.map(({ missionId, ...sight }) => [missionId, { ...sight, ttlAt: sight.committedAt && new Date(sight.committedAt.getTime() + TTL_MS) }]));
}

/**
 * The common row set behind every caller's traffic view.
 *
 * It deliberately stops before ownership exclusion and before any time-derived
 * bearing window. Those are evaluated for the current caller and current instant
 * by `projectGalaxyTraffic`, so sharing this work cannot freeze motion or turn one
 * commander's filter into another's.
 */
export async function loadTrafficSnapshot(
  db: Queryable,
  seasonId: string,
  now: Date = new Date(),
): Promise<TrafficSnapshot> {
  const impactCutoff = new Date(now.getTime() - DEATH_STAR.impactSeconds * 1000);
  const shotCutoff = new Date(now.getTime() - PROBE_DEFENCE.witnessMinutes * 60_000);
  const [missionRows, miningRows, pirateRaidRows, tradeRunRows, convoyRunRows, interceptionRows, impactRows, monumentTraffic, bombRows, signalRows,
    probeShotRows] = await Promise.all([
    db
      .select({ mission: missions })
      .from(missions)
      .where(and(
        eq(missions.seasonId, seasonId),
        or(
          eq(missions.status, 'in_flight'),
          and(
            eq(missions.kind, 'death_star'),
            eq(missions.status, 'resolved'),
            gte(missions.arriveAt, impactCutoff),
          ),
        ),
      )),
    db
      .select({ run: miningRuns })
      .from(miningRuns)
      .where(and(eq(miningRuns.seasonId, seasonId), inArray(miningRuns.status, ['outbound', 'returning']))),
    db
      .select({ raid: pirateRaids })
      .from(pirateRaids)
      .where(and(eq(pirateRaids.seasonId, seasonId), inArray(pirateRaids.status, ['outbound', 'returning']))),
    db
      .select({ run: tradeRuns })
      .from(tradeRuns)
      .where(and(eq(tradeRuns.seasonId, seasonId), inArray(tradeRuns.status, ['outbound', 'returning']))),
    db
      .select({ run: intergalacticConvoyRuns })
      .from(intergalacticConvoyRuns)
      .where(and(
        eq(intergalacticConvoyRuns.seasonId, seasonId),
        ne(intergalacticConvoyRuns.status, 'done'),
      )),
    db
      .select({ interception: strategicInterceptions })
      .from(strategicInterceptions)
      .where(and(
        eq(strategicInterceptions.seasonId, seasonId),
        gte(strategicInterceptions.impactAt, impactCutoff),
      )),
    db
      .select({ missionId: strategicImpacts.missionId })
      .from(strategicImpacts)
      .where(and(
        eq(strategicImpacts.seasonId, seasonId),
        ne(strategicImpacts.outcome, 'INTERCEPTED'),
        gte(strategicImpacts.createdAt, impactCutoff),
      )),
    loadMonumentTraffic(db, seasonId),
    // An intercepted bomb is resolved at the interceptor's LAUNCH, eight seconds before
    // its collision; counted from that, the row left the map as the fireball began. Its
    // window runs from the collision, exactly as a Death Star's interception does.
    db.select().from(radiationBombFlights).where(and(eq(radiationBombFlights.seasonId, seasonId),
      or(eq(radiationBombFlights.status, 'OUTBOUND'),
        and(eq(radiationBombFlights.status, 'INTERCEPTED'),
          sql`(${radiationBombFlights.interception}->>'impactAt')::timestamptz >= ${impactCutoff.toISOString()}::timestamptz`)))),
    db.select().from(unknownSignals).where(and(eq(unknownSignals.seasonId, seasonId),
      inArray(unknownSignals.status, ['outbound', 'returning', 'recalled']))),
    db.select({ id: probeShots.id, targetPlanetId: probeShots.targetPlanetId, shotAt: probeShots.shotAt,
      attackerPlayerId: probeShots.attackerPlayerId, defenderPlayerId: probeShots.defenderPlayerId })
      .from(probeShots).where(and(eq(probeShots.seasonId, seasonId), gte(probeShots.shotAt, shotCutoff))),
  ]);

  const returningSignalOwners = [...new Set(signalRows.filter(signal => signal.status !== 'outbound').map(signal => signal.playerId))];
  const signalHomes = returningSignalOwners.length ? await db.select({id: planets.id, owner: planets.controllerPlayerId,
    kind: planets.kind, x: planets.x, y: planets.y, z: planets.z}).from(planets)
    .where(inArray(planets.controllerPlayerId, returningSignalOwners)) : [];
  for (const signal of signalRows) {
    if (signal.status === 'outbound') continue;
    const home = signalHomes.find(world => world.owner === signal.playerId && world.id === signal.originPlanetId)
      ?? signalHomes.find(world => world.owner === signal.playerId && world.kind === 'CAPITAL');
    if (home) {
      signal.origin = {x: home.x, y: home.y, z: home.z};
      signal.originPlanetId = home.id;
    }
  }

  const jointMissionIds = missionRows
    .filter(({ mission }) => mission.kind === 'clan_war')
    .map(({ mission }) => mission.id);
  const combined = jointMissionIds.length === 0 ? [] : await db
    .select({ missionId: clanWarMissions.missionId, clanId: clanWarOperations.clanId,
      tag: clanWarOperations.clanTag })
    .from(clanWarMissions)
    .innerJoin(clanWarOperations, eq(clanWarOperations.id, clanWarMissions.operationId))
    .where(and(
      inArray(clanWarMissions.missionId, jointMissionIds),
      eq(clanWarMissions.leg, 'COMBINED_ATTACK'),
    ));
  const clanFleetByMission = new Map(combined.map((row) => [row.missionId, {
    clanId: row.clanId, tag: row.tag, label: `[${row.tag}] Klan Filosu`,
  }]));
  const radiation = await liveRadiationFor(db, seasonId, new Map());
  const [cohorts, physical] = radiation.model === 'HP' ? await Promise.all([
    missionCohorts(db, missionRows.map(row => row.mission)),
    physicalFleets(db, [
      ...pirateRaidRows.map(({ raid }) => `pirate:${raid.id}`),
      ...tradeRunRows.map(({ run }) => `trade:${run.id}`),
      ...convoyRunRows.map(({ run }) => `intergalactic-convoy:${run.id}`),
      ...signalRows.map(signal => `unknown-signal:${signal.id}`),
    ]),
  ]) : [undefined, undefined];

  const ids = new Set<string>();
  for (const signal of signalRows) if (signal.originPlanetId) ids.add(signal.originPlanetId);
  for (const { mission } of missionRows) {
    ids.add(mission.originPlanetId);
    ids.add(mission.targetPlanetId);
  }
  for (const { run } of miningRows) ids.add(run.planetId);
  for (const { raid } of pirateRaidRows) ids.add(raid.planetId);
  for (const { run } of tradeRunRows) ids.add(run.planetId);
  for (const { run } of convoyRunRows) ids.add(run.planetId);
  for (const shot of probeShotRows) ids.add(shot.targetPlanetId);

  // The live roster of every raid still in the air. See `raidFleets` above for why
  // the row's own `fleet` column is the wrong answer on a return leg.
  const raidFleets = new Map<string, Fleet>();
  if (pirateRaidRows.length > 0) {
    const parked = await db
      .select({ location: units.location, hull: units.hull, count: units.count })
      .from(units)
      .where(inArray(units.location, pirateRaidRows.map(({ raid }) => `pirate:${raid.id}`)));
    for (const row of parked) {
      if (row.count <= 0) continue;
      const id = row.location.slice('pirate:'.length);
      const fleet: Fleet = raidFleets.get(id) ?? {};
      fleet[row.hull] = (fleet[row.hull] ?? 0) + row.count;
      raidFleets.set(id, fleet);
    }
  }

  const landedDeathStarMissionIds = new Set(impactRows.map((row) => row.missionId));
  const baseRaids = await loadBaseRaids(db, seasonId, missionRows);
  if (ids.size === 0) {
    return {
      ...(baseRaids ? { baseRaids } : {}),
      radiation, missionCohorts: cohorts, physicalFleets: physical,
      monumentTraffic, bombRows, signalRows,
      missionRows,
      // No world in flight, but a monument wave may be, and its veil holds here too.
      veiled: await veiledViewers(db, monumentTraffic?.flights ?? []),
      clanFleetByMission,
      miningRows,
      pirateRaidRows,
      tradeRunRows,
      convoyRunRows,
      raidFleets,
      interceptionRows,
      probeShotRows,
      landedDeathStarMissionIds,
      positions: new Map(),
      coreLevels: new Map(),
    };
  }

  const [planetRows, coreRows] = await Promise.all([
    db
      .select({ id: planets.id, x: planets.x, y: planets.y, z: planets.z })
      .from(planets)
      .where(inArray(planets.id, [...ids])),
    db
      .select({ planetId: buildings.planetId, level: buildings.level })
      .from(buildings)
      .where(and(inArray(buildings.planetId, [...ids]), eq(buildings.type, 'CORE'))),
  ]);
  const positions = new Map<string, Vec3>(
    planetRows.map((planet) => [
      planet.id,
      { x: planet.x, y: planet.y, z: planet.z },
    ]),
  );
  /**
   * The same exact Core level `/api/galaxy` publishes, from the same column. It
   * used to be reduced to the coarse tier here, which was fine while a world was
   * drawn at one of three sizes; D153 made the drawn size a per-level ramp, and a
   * standoff computed off a tier would put a craft in the wrong place for eight
   * levels out of every nine.
   */
  const coreLevels = new Map<string, number>(
    coreRows.map((row) => [row.planetId, row.level]),
  );
  const snapshot: TrafficSnapshot = {
    ...(baseRaids ? { baseRaids } : {}),
    radiation, missionCohorts: cohorts, physicalFleets: physical,
    monumentTraffic, bombRows, signalRows,
    missionRows,
    veiled: await veiledViewers(db, [...missionRows.map(({ mission }) => mission), ...(monumentTraffic?.flights ?? [])]),
    clanFleetByMission,
    miningRows,
    pirateRaidRows,
    tradeRunRows,
    convoyRunRows,
    raidFleets,
    interceptionRows,
    probeShotRows,
    landedDeathStarMissionIds,
    positions,
    coreLevels,
  };
  const [cosmeticAppearances, escorts] = await Promise.all([
    loadCosmeticTraffic(db, seasonId, snapshot), loadTrafficEscorts(db, seasonId),
  ]);
  return { ...snapshot, cosmeticAppearances, escorts };
}

export interface StrategicInterceptionView {
  radiationBombLevel?: 1 | 2 | 3;
  id: string;
  /**
   * The weapon this shot killed — the Death Star's mission or the bomb's flight, the id its
   * craft and landing moment carry — so no screen still lands it (owner, 2026-10-16).
   */
  weaponId: string;
  targetPlanetId: string;
  trigger: 'RADAR' | 'TELESCOPE';
  launchAt: Date;
  impactAt: Date;
  launch: Vec3;
  deathStarFrom: Vec3;
  collision: Vec3;
}

export interface StrategicInterceptionImpactView {
  id: string;
  /** See `StrategicInterceptionView.weaponId`. */
  weaponId: string;
  at: Date;
  collision: Vec3;
  /** True means the viewer earned the public blast but not either craft. */
  effectOnly: boolean;
  /** Only the defending commander may have their camera pulled to this blast. */
  focusEligible: boolean;
}

const identifiesStrategicCollision = (
  sensors: readonly SensorPost[],
  collision: Vec3,
): boolean => sensors.some(
  (post) => post.telescope && distance(post.at, collision) <= post.identify,
);

/** The collision is private transit until the caller actually identifies its point. */
export function projectStrategicInterceptions(
  snapshot: TrafficSnapshot,
  ownPlayerId: string | null,
  sensors: readonly SensorPost[],
): StrategicInterceptionView[] {
  const ordinary = snapshot.interceptionRows.flatMap(({ interception }) => {
    const collision = {
      x: interception.collisionX,
      y: interception.collisionY,
      z: interception.collisionZ,
    };
    const participant = ownPlayerId === interception.attackerPlayerId
      || ownPlayerId === interception.defenderPlayerId;
    // D139 grants third-party access through an effective Telescope, not through
    // the naked-eye floor shared by the general traffic model. `sensorZone`
    // deliberately calls that floor IDENTIFIED for nearby ordinary craft, so it
    // is too broad for this one strategic event.
    const telescopeWitness = identifiesStrategicCollision(sensors, collision);
    if (!participant && !telescopeWitness) return [];
    return [{
      id: interception.id,
      weaponId: interception.missionId,
      targetPlanetId: interception.targetPlanetId,
      trigger: interception.trigger,
      launchAt: interception.launchAt,
      impactAt: interception.impactAt,
      launch: {
        x: interception.launchX,
        y: interception.launchY,
        z: interception.launchZ,
      },
      deathStarFrom: {
        x: interception.deathStarFromX,
        y: interception.deathStarFromY,
        z: interception.deathStarFromZ,
      },
      collision,
    }];
  });
  const bombs: StrategicInterceptionView[] = (snapshot.bombRows ?? []).flatMap(flight => {
    const interception = flight.interception;
    if (flight.status !== 'INTERCEPTED' || !interception || flight.targetPlanetId === null) return [];
    const participant = ownPlayerId === flight.ownerPlayerId || ownPlayerId === interception.defenderPlayerId;
    if (!participant && !identifiesStrategicCollision(sensors, interception.collisionPosition)) return [];
    return [{ id: flight.id, weaponId: flight.id, radiationBombLevel: flight.level, targetPlanetId: flight.targetPlanetId,
      trigger: interception.trigger, launchAt: new Date(interception.launchAt), impactAt: new Date(interception.impactAt),
      launch: interception.launchPosition, deathStarFrom: interception.weaponPosition, collision: interception.collisionPosition }];
  });
  return [...ordinary, ...bombs];
}

export interface ProbeShotView {
  id: string;
  planetId: string;
  at: Date;
  // No point: where on the approach it was hit gives the bearing the probe came from, which a
  // bystander's probe contact never carries (D53). The witness sees the shot over the world.
}

/**
 * A PROBE SHOT DOWN, SEEN FROM AFAR (plan §3.5, 2026-11-24). The same audience as a strategic
 * interception: a Telescope that identifies the world. It names neither side: a witness learns
 * that this world's battery fired, not at whom. The two sides read it from their own intel.
 */
export function projectProbeShots(
  snapshot: TrafficSnapshot,
  ownPlayerId: string | null,
  sensors: readonly SensorPost[],
): ProbeShotView[] {
  return snapshot.probeShotRows.flatMap((shot) => {
    if (ownPlayerId === shot.attackerPlayerId || ownPlayerId === shot.defenderPlayerId) return [];
    const at = snapshot.positions.get(shot.targetPlanetId);
    if (!at || !identifiesStrategicCollision(sensors, at)) return [];
    return [{ id: shot.id, planetId: shot.targetPlanetId, at: shot.shotAt }];
  });
}

/**
 * Public collision fire without public strategic craft.
 *
 * Before `impactAt` the launch remains private to participants and Telescope
 * witnesses. At impact the explosion is a public live moment, just like ordinary
 * bombardment: viewers outside sight receive only this position/time and render it
 * dimly; no launch point, Death Star point, route or asset identity is disclosed.
 */
export function projectStrategicInterceptionImpacts(
  snapshot: TrafficSnapshot,
  ownPlayerId: string | null,
  sensors: readonly SensorPost[],
  now: Date,
): StrategicInterceptionImpactView[] {
  const ordinary = snapshot.interceptionRows.flatMap(({ interception }) => {
    const age = now.getTime() - interception.impactAt.getTime();
    if (age < 0 || age >= DEATH_STAR.impactSeconds * 1000) return [];
    const collision = {
      x: interception.collisionX,
      y: interception.collisionY,
      z: interception.collisionZ,
    };
    const participant = ownPlayerId === interception.attackerPlayerId
      || ownPlayerId === interception.defenderPlayerId;
    return [{
      id: interception.id,
      weaponId: interception.missionId,
      at: interception.impactAt,
      collision,
      effectOnly: !participant && !identifiesStrategicCollision(sensors, collision),
      focusEligible: ownPlayerId === interception.defenderPlayerId,
    }];
  });
  const bombs: StrategicInterceptionImpactView[] = (snapshot.bombRows ?? []).flatMap(flight => {
    const interception = flight.interception;
    if (flight.status !== 'INTERCEPTED' || !interception) return [];
    const at = new Date(interception.impactAt);
    const age = now.getTime() - at.getTime();
    if (age < 0 || age >= DEATH_STAR.impactSeconds * 1000) return [];
    const participant = ownPlayerId === flight.ownerPlayerId || ownPlayerId === interception.defenderPlayerId;
    return [{ id: flight.id, weaponId: flight.id, at, collision: interception.collisionPosition,
      effectOnly: !participant && !identifiesStrategicCollision(sensors, interception.collisionPosition),
      focusEligible: ownPlayerId === interception.defenderPlayerId }];
  });
  return [...ordinary, ...bombs];
}

/**
 * ONE WORLD'S EYES: WHERE THEY ARE, AND HOW FAR THEY REACH. D123.
 *
 * Caller-specific by construction, which is why it is a parameter rather than part
 * of `TrafficSnapshot`. The snapshot is shared across every commander in the shard
 * and cached; a reach baked into it would be one player's fog served to another.
 */
export interface SensorPost extends SensorSphere {
  /** Which world's instruments these are — the intent test is per target world. */
  planetId: string;
  /** A working, Uplink-gated Telescope is present; false means naked-eye reach. */
  telescope: boolean;
  /**
   * How far it gets a real warning, with a clock on it.
   *
   * Equal to `detect` while the two radar circles are merged — see
   * `INTEL.radarContactRange`. Kept as its own field because the timed warning and
   * the detection ring are two different products that are temporarily one number,
   * and every caller that means "the clock" already says `warn`.
   */
  warn: number;
  /** Radar L4: a contact's rough size, even while it is only a question mark. */
  revealsSize: boolean;
  /** Radar L5: what KIND of craft it is, without ordinary visual identification. */
  revealsKind: boolean;
}

/**
 * The sensor posts a commander is currently running.
 *
 * `instrumentLevels` already applies the Uplink gate, so a Telescope in orbit with
 * no active Uplink reports level 0 and contributes only the naked-eye floor —
 * which is correct and is the rule D25 already states: the Uplink is the one gate
 * on the two instruments that SEE.
 */
export async function sensorPosts(
  /**
   * A `Queryable` rather than a `Db`, so a launch can build its spheres INSIDE the
   * transaction it is about to commit. Casting a `Tx` to a `Db` at the call site
   * was the alternative and it is the kind of compiler-silencing this codebase
   * bans: it would also have read the caller's sensors on a different snapshot
   * from the one the fog gate is enforcing against.
   */
  db: Queryable,
  planetIds: readonly string[],
): Promise<SensorPost[]> {
  if (planetIds.length === 0) return [];
  const [rows, levels, blinded] = await Promise.all([
    db
      .select({ id: planets.id, x: planets.x, y: planets.y, z: planets.z, rulesetVersion: seasons.rulesetVersion })
      .from(planets)
      .innerJoin(seasons, eq(seasons.id, planets.seasonId))
      .where(inArray(planets.id, [...planetIds])),
    instrumentLevels(db, planetIds),
    /*
      TELESKOP ARIZASI: DEFAULT GÖRÜŞ. Koloni arızaları, `TELESCOPE_FAULT`.

      Read here because this is the ONE place a level becomes a radius, and a fault
      that took effect anywhere else would be a second opinion about how far a
      commander can see. It reduces the LEVEL rather than the radius, so the floor
      `sensorReach` already applies — the naked-eye neighbourhood a commander has
      with no instrument at all — is what is left. Nothing special-cases zero.

      WHAT IT DOES NOT TOUCH IS THE WATCH SLOT. The Telescope sells two things and
      only one of them is a circle; dropping a watch would silently delete an
      observation the commander set up days ago, on a world they may not be able to
      reach again, and no repair could give it back.
    */
    db
      .select({ planetId: planetFaults.planetId })
      .from(planetFaults)
      .where(and(
        inArray(planetFaults.planetId, [...planetIds]),
        eq(planetFaults.kind, 'TELESCOPE_FAULT'),
      )),
  ]);
  const dark = new Set(blinded.map((row) => row.planetId));
  return rows.map((world) => {
    const telescope = dark.has(world.id) ? 0 : levelOf(levels, world.id, 'TELESCOPE');
    const radar = levelOf(levels, world.id, 'RADAR');
    // The telescope is closed in a base season (owner 2026-12-03): every world sees what it showed, everywhere.
    const open = sightIsPublic(world.rulesetVersion);
    return {
      // `sensorSphere` is the ONE place a level becomes a radius. Everything below
      // is a disclosure flag, which is a different kind of fact and stays here.
      ...sensorSphere(
        { x: world.x, y: world.y, z: world.z },
        telescope,
        radar,
        world.id,
        { public: open },
      ),
      planetId: world.id,
      telescope: open || telescope > 0,
      warn: radarRange(radar),
      revealsSize: radarRevealsSize(radar),
      revealsKind: radarRevealsComposition(radar),
    };
  });
}

export async function galaxyTraffic(
  db: Queryable,
  seasonId: string,
  ownPlanetId: string | null,
  now: Date,
  ownPlayerId: string | null = null,
  ownPlanetIds: string[] = ownPlanetId === null ? [] : [ownPlanetId],
): Promise<Contact[]> {
  const [snapshot, sensors, mining, epochs, pirates, ownPirate] = await Promise.all([
    loadTrafficSnapshot(db, seasonId, now),
    sensorPosts(db, ownPlanetIds),
    ownPlayerId === null ? Promise.resolve(null) : loadMiningSnapshot(db, seasonId, now),
    ownPlayerId === null ? Promise.resolve([]) : sensorHistoryForPlayer(db, ownPlayerId, seasonId),
    loadPirateSnapshot(db, seasonId, now),
    ownPlayerId === null ? Promise.resolve(undefined) : personalPirateOf(db, ownPlayerId),
  ]);
  const ownCore = snapshot.baseRaids !== undefined && ownPlanetId !== null
    ? (snapshot.coreLevels.get(ownPlanetId)
      ?? (await db.select({ level: buildings.level }).from(buildings)
        .where(and(eq(buildings.planetId, ownPlanetId), eq(buildings.type, 'CORE'))).limit(1))[0]?.level
      ?? 1)
    : undefined;
  const discovered = mining === null
    ? new Set<number>()
    : discoveredAsteroidIndexes(mining, epochs, now, undefined, ownCore === undefined ? undefined : asteroidBandForKm(ownCore));
  return projectGalaxyTraffic(
    snapshot,
    ownPlanetId,
    now,
    ownPlayerId,
    ownPlanetIds,
    sensors,
    discovered,
    pirates,
    discoveredPirateIndexes(pirates, epochs, now),
    ownPirate ?? null,
  );
}

/**
 * Apply the authoritative caller filter and current clock to one shared snapshot.
 *
 * `sensors` IS REQUIRED, AND DELIBERATELY HAS NO DEFAULT. D123. An empty array is
 * a commander who can see nothing beyond a public moment, and that is a real state
 * — a visitor before they have a world. A default would make the horizon something
 * a call site could forget, and a fog rule that is off by omission is not a fog
 * rule. Every caller states what the caller can see.
 */
export function projectGalaxyTraffic(
  snapshot: TrafficSnapshot,
  ownPlanetId: string | null,
  now: Date,
  ownPlayerId: string | null,
  ownPlanetIds: string[],
  sensors: readonly SensorPost[],
  discoveredAsteroids: ReadonlySet<number>,
  /**
   * The season's pirate lane and its stored damage. D150.
   *
   * REQUIRED, LIKE `sensors`, AND FOR A WEAKER BUT REAL REASON. Omitting it cannot
   * leak anything — a missing lane publishes nothing — but it would silently empty
   * the disc of a whole target class on whichever surface forgot it, and "the
   * pirates only render on one screen" is exactly the kind of half-shipped feature
   * this file's history is made of. Null is a caller with no season lane at all.
   */
  pirates: PirateSnapshot | null,
  /**
   * THE PIRATES THIS COMMANDER HAS ALREADY HAD EYES ON. D158.
   *
   * Required for the reason `discoveredAsteroids` is: a discovery set that a call
   * site could forget is a surface where a whole target class silently disappears
   * again. Empty is a legitimate caller — a visitor, or a commander who has never
   * had one inside a post.
   */
  discoveredPirates: ReadonlySet<number>,
  /** This commander's personal onboarding pirate, visible to its owner alone. */
  personalPirate: PirateSpec | null = null,
): Contact[] {
  const {
    missionRows,
    clanFleetByMission,
    miningRows,
    pirateRaidRows,
    tradeRunRows,
    convoyRunRows,
    raidFleets,
    positions,
    coreLevels,
    landedDeathStarMissionIds,
  } = snapshot;
  const ownedPlanets = new Set(ownPlanetIds);
  const hpRadiation = snapshot.radiation?.model === 'HP' ? snapshot.radiation : null;

  /**
   * WHAT DOES THIS COMMANDER SEE OF THIS POINT? The whole rule, in one call.
   *
   * Applied to the craft's CURRENT position rather than to its leg, so a fleet
   * crossing into a commander's circles appears when it arrives there and drops
   * out again when it leaves. That is what a sensor horizon is; a per-leg test
   * would publish the whole flight of anything that ever came close.
   *
   * The three-zone model lives in `@astera/rules/sight`, not here — the client
   * draws the same boundaries and solves for the same crossings, and the moment
   * this file held its own opinion the two pictures drifted.
   */
  const zoneAt = (point: Vec3): SensorZone => sensorZone(sensors, point);

  /**
   * WHAT THE RADAR ADDS TO A CONTACT IT CANNOT IDENTIFY.
   *
   * The ladder used to pay out only on a leg aimed AT the caller, so a maxed Radar
   * bought nothing at all about the traffic crossing its own circle. It now reads
   * the best disclosure among the posts that actually DETECT this craft: L4 gives
   * a size class, L5 gives the kind. Both stop where identification begins —
   * inside telescope reach the eye has already answered.
   *
   * Scoped to the posts whose circle the craft is really inside, because a second
   * world's Radar 5 across the disc has not detected anything and may not speak.
   */
  const radarReveal = (point: Vec3): { size: boolean; kind: boolean } => {
    let size = false;
    let kind = false;
    for (const post of sensors) {
      if (distance(post.at, point) > post.detect) continue;
      if (post.revealsSize) size = true;
      if (post.revealsKind) kind = true;
    }
    return { size, kind };
  };

  /**
   * IS THIS LEG AIMED AT ONE OF MINE, AND CLOSE ENOUGH TO KNOW IT? D126.
   *
   * Measured from the TARGET world's own radar, not from wherever the craft
   * happens to be relative to the rest of the caller's holdings — the instrument
   * that senses the intent is the one being flown at. Read at request time, so a
   * defender who raises a radar while a fleet is in the air has bought exactly
   * this, which is the same rule the timed warning already follows.
   *
   * AND IT IS A RADIUS, WHICH IS THE WHOLE POINT AND WAS THE BUG. This tested
   * `mission.distance` — the LENGTH OF THE LEG — so the two errors were opposite
   * and both wrong. A neighbour's raid was flagged from the instant it launched,
   * which hands a defender more than the timed ladder does and is exactly what
   * D9 forbids ("a forty-minute flight must not give forty minutes of warning").
   * A raid from beyond the sense radius was never flagged at all, not even in its
   * last minute, so the tier bought nothing against a distant attacker. A radius
   * is answered by where the craft IS.
   */
  const aimedAtMe = (
    mission: typeof missions.$inferSelect,
    /** Where the craft is RIGHT NOW, which is the only distance a radius means. */
    craft: Vec3,
  ): SensorPost | null => {
    // Sessiz İtki: the craft is on the map, but no instrument reads it as coming here.
    if (missionSuppressesRadarWarning(mission.appliedCapsules)) return null;
    if (!isHostileMission(
      mission,
      clanFleetByMission.has(mission.id) ? 'COMBINED_ATTACK' : null,
    )) return null;
    const post = sensors.find((sensor) => sensor.planetId === mission.targetPlanetId);
    if (!post) return null;
    return radarSensesIntent(post.detect, distance(post.at, craft)) ? post : null;
  };

  /**
   * THE LEG AS IT IS DRAWN, WHICH IS THE ONLY LEG ANYBODY EVER SEES. D106.
   *
   * A craft stops in ORBIT, not at a world's centre (D44) — the owner's client has
   * drawn it that way since the engagement window made an arrival something people
   * watch. The public window knew nothing about it, so it published the craft's
   * true position while the owner drew it up to two planet radii further back, and
   * the gap grew along the leg: at the end of a raid the owner watched their fleet
   * still closing while the whole galaxy watched it sit on the target and wait.
   *
   * Both sides now derive the same two endpoints from the same public figures
   * through the same function, so the pictures cannot drift apart. An outbound leg
   * starts at its home surface and stops in foreign orbit; a return starts at that
   * orbit and ends at the home surface. Clearance is part of the leg once, never a
   * per-frame projection that can flatten motion (D120).
   */
  const drawnLeg = (
    mission: typeof missions.$inferSelect,
    origin: Vec3,
    target: Vec3,
  ): { from: Vec3; to: Vec3 } => {
    /*
      A RECALLED FLIGHT IS FLYING BACK FROM OPEN SPACE. Owner decision, 2026-09-21.

      It turned around mid-leg, so neither stored planet is where it started: the start is the
      point in `recallFrom` and there is no world there to stand off from. The end is the world it
      left, and it is LANDING rather than arriving, so it takes the surface clearance a return
      leg takes.
    */
    if (mission.recalledAt !== null && mission.recallFrom !== null) {
      const homeCore = coreLevels.get(mission.originPlanetId);
      const surface = homeCore === undefined ? 0 : surfaceStandoff(worldRadius(homeCore));
      return visualLeg(mission.recallFrom, origin, 0, surface);
    }
    const returning = mission.kind === 'return' || mission.parentMissionId !== null;
    const home = returning ? mission.targetPlanetId : mission.originPlanetId;
    const foreign = returning ? mission.originPlanetId : mission.targetPlanetId;
    const homeCore = coreLevels.get(home);
    const foreignCore = coreLevels.get(foreign);
    const surface = homeCore === undefined ? 0 : surfaceStandoff(worldRadius(homeCore));
    const orbit = foreignCore === undefined ? 0 : orbitStandoff(worldRadius(foreignCore));
    return returning
      ? visualLeg(origin, target, orbit, surface)
      : visualLeg(origin, target, surface, orbit);
  };

  const out: Contact[] = [];

  for (const flight of snapshot.bombRows ?? []) {
    if (flight.status !== 'OUTBOUND' || flight.ownerPlayerId === ownPlayerId) continue;
    const slice = windowOf(flight.originPosition, flight.targetPosition, flight.departAt, flight.arriveAt, now);
    if (!slice) continue;
    const zone = zoneAt(slice.from);
    if (zone === 'NONE') continue;
    const targetPost = sensors.find(post => post.planetId === flight.targetPlanetId);
    const inbound = targetPost && radarSensesIntent(targetPost.detect, distance(targetPost.at, slice.from))
      ? { inbound: true as const } : {};
    out.push(zone === 'CONTACT' ? { id: flight.id, kind: 'unknown', ...slice, ...inbound,
      ...(radarReveal(slice.from).kind ? { silhouette: 'radiation_bomb' as const } : {}) }
      : { id: flight.id, kind: 'radiation_bomb', radiationBombLevel: flight.level, ...slice, ...inbound });
  }

  if (snapshot.monumentTraffic && now.getTime() < snapshot.monumentTraffic.endsAt) {
    for (const flight of snapshot.monumentTraffic.flights) {
      if (ownPlayerId === flight.ownerPlayerId || (ownPlayerId === null && ownedPlanets.has(flight.originPlanetId))) continue;
      // Optik Örtü on a monument wave (owner 2026-12-02): off this map unless the caller shares its clan.
      if (hiddenByVeil(snapshot.veiled, flight.id, ownPlayerId)) continue;
      const leg = flight.route.find(segment => segment.startMs <= now.getTime() && now.getTime() < segment.endMs);
      if (!leg) continue;
      const slice = windowOf(leg.from, leg.to, new Date(leg.startMs), new Date(leg.endMs), now);
      if (!slice) continue;
      const zone = zoneAt(slice.from);
      if (zone === 'NONE') continue;
      const fleet = flight.kind === 'fleet' ? monumentTrafficFleet(snapshot.monumentTraffic, flight, now) : {};
      if (flight.kind === 'fleet' && fleetCount(fleet) === 0) continue;
      if (zone === 'CONTACT') {
        const reveal = radarReveal(slice.from);
        out.push({ id: flight.id, kind: 'unknown', ...slice,
          ...(reveal.size && flight.kind === 'fleet' ? { mass: massClass(fleet) } : {}),
          ...(reveal.kind ? { silhouette: flight.kind } : {}) });
      } else out.push({ id: flight.id, kind: flight.kind, ...slice,
        ...(flight.kind === 'fleet' ? { fleet, mass: massClass(fleet) } : {}) });
    }
  }

  for (const { mission: sourceMission } of missionRows) {
    // Optik Örtü: off this map unless the caller flies it or shares its clan (K11).
    if (hiddenByVeil(snapshot.veiled, sourceMission.id, ownPlayerId)) continue;
    let mission = sourceMission;
    const centres = {
      origin: positions.get(mission.originPlanetId),
      target: positions.get(mission.targetPlanetId),
    };
    if (!centres.origin || !centres.target) continue;
    const raidLeg = snapshot.baseRaids !== undefined && (mission.kind === 'attack' || mission.kind === 'return');
    const capsule = raidLeg ? ({ capsule: true } as const) : {};
    if (hpRadiation && mission.kind !== 'probe' && mission.kind !== 'death_star') {
      const flying = mission;
      const path = { origin: centres.origin, target: centres.target };
      const fleet = survivingFleet(snapshot, mission.id, now, at =>
        projectHpFlight(snapshot.missionCohorts?.get(flying.id) ?? [], missionFlightPath(flying, path), at, hpRadiation).fleet);
      // Lost to radiation, it is gone; a raid's rocket or Commander Ship that set off with no regular ships flies on.
      if (fleetCount(fleet) === 0 && !(raidLeg && fleetCount(flying.fleet) === 0) && !flying.commander) continue;
      mission = { ...mission, fleet };
    }
    // Where the craft is DRAWN flying between. The true centres are still what an
    // effect is anchored to — an explosion happens at the world, not in orbit.
    const { from: origin, to: target } = drawnLeg(mission, centres.origin, centres.target);

    /**
     * A RESOLVED IMPACT IS STILL A LIVE PUBLIC MOMENT FOR ITS EFFECT WINDOW.
     *
     * A tab opened or resumed after the worker committed no longer sees an
     * in-flight mission. Without this small replay window it can never reconstruct
     * the explosion, even though every continuously open tab is watching it. The
     * exact mission id, target and server time are enough; no owner is disclosed.
     */
    const arrive = mission.arriveAt.getTime();
    const recentDeathStarImpact = mission.kind === 'death_star'
      && mission.status === 'resolved'
      && landedDeathStarMissionIds.has(mission.id)
      && now.getTime() >= arrive
      && now.getTime() < arrive + DEATH_STAR.impactSeconds * 1000;
    if (recentDeathStarImpact) {
      const impactZone = zoneAt(centres.target);
      const effectOnly = impactZone === 'NONE';
      const reveal = impactZone === 'CONTACT' ? radarReveal(centres.target) : null;
      out.push({
        id: mission.id,
        kind: impactZone === 'IDENTIFIED' ? 'death_star' : 'unknown',
        from: effectOnly
          ? centres.target
          : lerp(
              origin,
              target,
              progress(mission.departAt.getTime(), arrive, arrive - APPROACH_MS),
            ),
        to: effectOnly ? centres.target : target,
        startAt: new Date(arrive - APPROACH_MS),
        endAt: mission.arriveAt,
        landing: true,
        ...(effectOnly ? { effectOnly: true as const } : {}),
        impact: { at: mission.arriveAt, target: centres.target },
        ...(reveal?.size ? { mass: massClass(mission.fleet) } : {}),
        ...(reveal?.kind ? { silhouette: 'death_star' as const } : {}),
      });
      continue;
    }

    // The snapshot also carries recently resolved Death Stars so a real impact
    // can be replayed. An intercepted mission is resolved BEFORE its original
    // arrival and has no landed-impact ledger; it must not fall through into the
    // ordinary in-flight window or the client draws a second, ghost weapon beside
    // the dedicated interceptor scene.
    if (mission.status !== 'in_flight') continue;

    if (
      (ownPlayerId !== null && mission.ownerPlayerId === ownPlayerId)
      || (ownPlayerId === null && ownPlanetId !== null && legBelongsTo(mission, ownPlanetId))
    ) continue;

    /**
     * A RAID DOES NOT VANISH THE INSTANT IT LANDS. D52.
     *
     * `windowOf` gives up once the arrival has passed, which is right for every
     * other leg and was wrong for this one: an attack stays `in_flight` for the
     * whole engagement, and that is exactly the ten seconds worth watching. It
     * used to blink out at `arriveAt` for everybody except the attacker.
     */
    /*
      OVER A BASE (v2 G5) the fleet waits in orbit for its commander: it holds there, drawn, and is fought only from
      the attack to the battle's end. An attack still in the air in a base season is always at a base.
    */
    const overBase = snapshot.baseRaids !== undefined && mission.kind === 'attack';
    const raid = overBase ? snapshot.baseRaids?.get(mission.id) : undefined;
    const battle = raid?.status === 'ACTIVE' && raid.committedAt && raid.ttlAt ? { from: raid.committedAt, to: raid.ttlAt } : null;
    const engaging = overBase
      ? battle !== null && now.getTime() >= battle.from.getTime() && now.getTime() < battle.to.getTime()
      : isHostileMission(
        mission,
        clanFleetByMission.has(mission.id) ? 'COMBINED_ATTACK' : null,
      ) && now.getTime() >= arrive && now.getTime() < engagementEndsAt(arrive);
    const holding = overBase && !engaging && now.getTime() >= arrive;

    if (engaging || holding) {
      const endsAt = battle && engaging ? battle.to : new Date(engagementEndsAt(arrive));
      const fought = { arriveAt: battle && engaging ? battle.from : mission.arriveAt, endsAt, target: centres.target };
      const engagement = engaging ? { engagement: fought } : {};

      /**
       * THE MOMENT BYPASSES THE HORIZON; THE SQUADRON DOES NOT. D52/D123.
       *
       * `target` is the craft's real held position in foreign orbit. Testing that
       * point — rather than the planet centre or the final minute of its leg — is
       * the same current-position rule every other contact answers to.
       */
      const zone = zoneAt(target);
      // A fleet merely waiting is seen only by a sensor that reaches it: it has no public moment.
      if (zone === 'NONE' && holding) continue;
      if (zone === 'NONE') {
        out.push({
          id: mission.id,
          kind: 'unknown',
          // A public point, deliberately not the orbit point: the latter would
          // reveal the incoming bearing even if the renderer drew no hull.
          from: centres.target,
          to: centres.target,
          startAt: mission.arriveAt,
          endAt: endsAt,
          landing: true,
          effectOnly: true,
          ...engagement,
        });
        continue;
      }

      // Once a sensor really sees the squadron, its final approach is legitimate
      // position/bearing data and lets the client hold the contact in the same
      // orbit as the attacker's own full-fidelity formation.
      const approach = lerp(
        origin,
        target,
        progress(mission.departAt.getTime(), arrive, arrive - APPROACH_MS),
      );
      const sight = {
        from: approach,
        to: target,
        startAt: new Date(arrive - APPROACH_MS),
        endAt: mission.arriveAt,
        landing: true as const,
      };
      const threatPost = aimedAtMe(mission, target);
      const inbound = threatPost ? ({ inbound: true } as const) : {};

      if (zone === 'CONTACT') {
        const reveal = radarReveal(target);
        out.push({
          id: mission.id,
          kind: 'unknown',
          ...sight,
          ...inbound,
          ...engagement,
          ...(reveal.size ? { mass: massClass(mission.fleet) } : {}),
          ...(reveal.kind ? { silhouette: 'fleet' as const } : {}),
        });
        continue;
      }

      out.push({
        id: mission.id,
        kind: 'fleet',
        ...sight,
        ...inbound,
        ...engagement,
        ...capsule,
        ...(holding ? { orbiting: true as const } : {}),
        mass: massClass(mission.fleet),
        fleet: mission.fleet,
        ...(clanFleetByMission.has(mission.id)
          ? { clanFleet: clanFleetByMission.get(mission.id) }
          : {}),
      });
      continue;
    }

    /*
      A RECALLED FLIGHT'S LEG BEGAN WHEN IT TURNED, not when it launched. `drawnLeg` already gives
      the two endpoints of the way home; timing it from `departAt` would draw the same craft
      crawling that shorter line over the whole original flight.
    */
    const legDepartAt = mission.recalledAt ?? mission.departAt;
    const slice = windowOf(origin, target, legDepartAt, mission.arriveAt, now);
    if (!slice) continue;

    // A return leg is still a fleet: the hull is what the neon names, and a
    // squadron flying home is exactly as much of a fact as one flying out.
    const kind: ContactKind = mission.kind === 'probe'
      ? 'probe'
      : mission.kind === 'death_star'
        ? 'death_star'
        : 'fleet';

    /**
     * THE FOG COVERS TRANSIT. IT DOES NOT COVER A PUBLIC MOMENT. D52.
     *
     * Every moving craft answers to the zones below. Engagement is handled above
     * only because its public EFFECT must survive `NONE`; that branch performs its
     * own zone check before disclosing any squadron. Impacts and wreck fields are
     * effects/state rather than living craft. D52 keeps the disc alive without
     * turning the public moment into a bypass around D123.
     */
    /**
     * THE THREE ZONES, AND EVERY CRAFT IN THE GALAXY GOES THROUGH THEM.
     *
     * `NONE` is a real answer and it is a DROP: outside every circle a craft does
     * not exist for this commander. That is the owner's model — not a question
     * mark, not a mote, nothing — and it is the half D125 got backwards by
     * publishing every craft in the galaxy to everybody as an anonymous return.
     *
     * There is no departure shroud any more. See `sensorZone` for why a rule that
     * deleted a craft for the first 225 units of its leg, from everybody, at every
     * instrument level, contradicted both this model and D125's own reasoning.
     */
    const zone = zoneAt(slice.from);
    if (zone === 'NONE') continue;

    const threatPost = aimedAtMe(mission, slice.from);
    const inbound = threatPost ? ({ inbound: true } as const) : {};

    if (zone === 'CONTACT') {
      /**
       * A QUESTION MARK THAT MOVES EXACTLY AS THE CRAFT MOVES.
       *
       * It carries a bearing window and whatever the Radar ladder has earned, and
       * nothing else: no kind unless L5 bought one, no origin, no destination. The
       * window is what makes it move; the absence of everything else is what makes
       * the Telescope worth buying.
       */
      const reveal = radarReveal(slice.from);
      out.push({
        id: mission.id,
        kind: 'unknown',
        ...slice,
        ...inbound,
        // L4 buys the size while the contact is still a question mark; L5 buys
        // what kind of craft it is. Both stop where the eye takes over.
        ...(reveal.size ? { mass: massClass(mission.fleet) } : {}),
        ...(reveal.kind ? { silhouette: kind } : {}),
        ...(mission.kind === 'death_star' && slice.landing === true
          ? { impact: { at: mission.arriveAt, target: centres.target } }
          : {}),
      });
      continue;
    }

    out.push({
      id: mission.id,
      kind,
      ...slice,
      ...inbound,
      /**
       * THE DETONATION IS ANNOUNCED BEFORE IT HAPPENS, AND ONLY ONCE THE
       * DESTINATION IS ALREADY CONCEDED. D106.
       *
       * `landing` is true only inside the final coast, where the window's own far
       * end IS the arrival — so the target is public at that point whatever this
       * field does, and D52 makes the same concession for a raid. What it buys is
       * that every watching client ARMS the explosion for an instant it already
       * knows, instead of having to notice afterwards that a mission vanished. A
       * client that misses the moment still gets it: the resolved mission is
       * republished for the length of the effect, above.
       */
      ...(mission.kind === 'death_star' && slice.landing === true
        ? { impact: { at: mission.arriveAt, target: centres.target } }
        : {}),
      // A silhouette, and never the loot it may be carrying home.
      mass: massClass(mission.fleet),
      // Sight resolves the actual hulls and their counts. Radar never reaches
      // this branch, so an exact manifest cannot leak into a CONTACT payload.
      ...(kind === 'fleet' ? { fleet: mission.fleet, ...capsule } : {}),
      ...(clanFleetByMission.has(mission.id)
        ? { clanFleet: clanFleetByMission.get(mission.id) }
        : {}),
    });
  }

  /**
   * A DRILL IS A CRAFT, AND IT ANSWERS TO THE SAME THREE ZONES AS EVERY OTHER ONE.
   *
   * TWO GATES, AND THEY ANSWER TWO DIFFERENT QUESTIONS. This used to be one gate
   * doing both jobs badly: an undiscovered rock dropped the whole run, so a
   * Prospector flying past a commander's own capital was invisible to them because
   * of a fact about a rock somewhere else.
   *
   *   · THE ZONE decides whether you can see the CRAFT. Same rule as a fleet or a
   *     probe: nothing outside your circles, a question mark inside the radar, the
   *     drill itself inside the telescope.
   *   · ROCK DISCOVERY decides whether you get the ROUTE. The mining race is meant
   *     to be public (D19) — but only once you have found the rock being raced
   *     for, or the line would hand over a schedule the sensor history gates.
   *
   * So a drill you can see but whose rock you have not found is exactly what it
   * looks like from a window: a craft going somewhere, and you do not know where.
   */
  for (const { run } of miningRows) {
    if (ownedPlanets.has(run.planetId)) continue;
    const home = positions.get(run.planetId);
    if (!home) continue;
    const returning = run.status === 'returning';
    const meet = { x: run.interceptX, y: run.interceptY, z: run.interceptZ };

    const rawFrom = returning ? meet : home;
    const rawTo = returning ? home : meet;
    const homeCore = coreLevels.get(run.planetId);
    const surface = homeCore === undefined ? 0 : surfaceStandoff(worldRadius(homeCore));
    const { from, to } = returning
      ? visualLeg(rawFrom, rawTo, 0, surface)
      : visualLeg(rawFrom, rawTo, surface, 0);
    const departAt = returning ? run.arriveAt : run.departAt;
    const arriveAt = returning ? (run.homeAt ?? run.arriveAt) : run.arriveAt;

    const slice = windowOf(from, to, departAt, arriveAt, now);
    if (!slice) continue;

    const zone = zoneAt(slice.from);
    if (zone === 'NONE') continue;

    /**
     * A SALVAGE RUN IS NOT A MINING RUN, AND THIS SAID IT WAS. D32.
     *
     * `harvest` has been in `ContactKind` since D32 and nothing ever produced one:
     * every row in this table went out as `mining`, so a craft flying to a wreck
     * field was drawn in the miner's amber and its panel said "Somebody is mining"
     * over the line "the rock, the route and the clock" — pointing at a rock that
     * was not its target.
     *
     * Read off the COLUMN rather than off `targetKind`, for the same reason
     * `resolveRun` does: the column is what the CHECK constraint guarantees, and
     * the text field beside it is a denormalisation.
     */
    const kind: ContactKind = run.debrisFieldId === null ? 'mining' : 'harvest';

    if (zone === 'CONTACT') {
      const reveal = radarReveal(slice.from);
      out.push({
        id: run.id,
        kind: 'unknown',
        ...slice,
        // Mining and salvage craft obey the same Radar ladder as every other
        // contact: L4 reveals rough mass, while L5 identifies the hull family.
        ...(reveal.size ? { mass: massClass({ PROSPECTOR: run.craft }) } : {}),
        ...(reveal.kind ? { silhouette: kind } : {}),
        // No `craft`, no `route`, no clock. A radar return is a position.
      });
      continue;
    }

    const discovered = run.asteroidIndex === null
      || discoveredAsteroids.has(run.asteroidIndex);

    out.push({
      id: run.id,
      kind,
      ...slice,
      /*
        THE CLOCK IS THE RACE, AND THE RACE NEEDS THE ROCK FOUND. The LINE went on
        2026-09-19 (owner): every stranger's Prospector drew one across the disc for
        whoever had found its rock, which was clutter to read and a line per craft
        to draw. The bearing window still animates the craft; nothing else does.
      */
      ...(discovered
        ? { minutesRemaining: Math.max(0, (arriveAt.getTime() - now.getTime()) / 60_000) }
        : {}),
      craft: run.craft,
      // `minedAlloy` and `minedCrystal` are deliberately absent. What a run is
      // bringing back is the owner's, and it is on `/api/mining` for them alone.
    });
  }

  /**
   * THE PIRATES THEMSELVES. D150, and D158 for the memory.
   *
   * A pirate is a CRAFT and answers to the same three zones as everything else:
   * nothing outside the caller's circles, a moving question mark inside a Radar
   * one, the fleet itself inside a Telescope one. There is no owner exclusion —
   * nobody owns a pirate.
   *
   * AND SINCE D158 IT IS REMEMBERED LIKE A ROCK. Once the caller's sensor history
   * has ever contained it, the mark never goes out again: `discoveredPirates`
   * floors the zone at CONTACT, so a target that flies out of every circle is
   * still on the disc and still raidable. It buys the mark and nothing else — the
   * crew, the level and the silhouette stay live readings — so the fidelity ladder
   * is unchanged.
   *
   * WHAT IS NEVER PUBLISHED: the orbital elements. Radius, period, phase,
   * inclination and ascending node ARE the route, and the route is the one thing
   * the fog rule here has always refused. What goes out is a point and a short
   * bearing, exactly as for a fleet.
   */
  if (pirates) {
    const nowMinutes = minutesSince(pirates.startsAt, now);
    /*
      A PIRATE UNDER ATTACK STANDS STILL FOR TEN SECONDS. G6.

      The fight happens at the rendezvous point, not wherever the orbit has carried
      the pirate to by then. Publishing the orbit through the engagement would draw
      two fleets shooting at each other while drifting apart — so for the length of
      the window the pirate's published position IS the meeting point, which is
      also what the attacking client is already holding.
    */
    const engagedAt = new Map<number, {
      at: Vec3;
      /** Where the attacking wing is holding — what the pirate shoots back at. */
      foe: Vec3;
      arriveAt: Date;
      endsAt: Date;
    }>();
    for (const { raid } of pirateRaidRows) {
      const endsAt = engagementEndsAt(raid.arriveAt.getTime());
      if (now.getTime() < raid.arriveAt.getTime() || now.getTime() >= endsAt) continue;
      const meet = { x: raid.interceptX, y: raid.interceptY, z: raid.interceptZ };
      const home = positions.get(raid.planetId);
      engagedAt.set(raid.pirateIndex, {
        at: meet,
        // The attacker holds short of the meeting point along the line it flew in
        // on, so the two formations have a gap to fire across. Both sides read the
        // same pair of points, which is what makes it one battle rather than two.
        foe: home ? visualLeg(home, meet, 0, ENGAGEMENT_STANDOFF).to : meet,
        arriveAt: raid.arriveAt,
        endsAt: new Date(endsAt),
      });
    }

    const standingPirates = pirates.standing(now);
    const allPirates = personalPirate
      && ownPlayerId !== null
      && pirateActive(personalPirate, nowMinutes)
      && pirates.destroyedAt(personalPirate.index) === null
      ? [...standingPirates, personalPirate]
      : standingPirates;

    for (const spec of allPirates) {
      const isPersonal = spec.index < 0;
      const engaging = engagedAt.get(spec.index);
      const at = engaging ? engaging.at : piratePosition(spec, nowMinutes);
      /*
        LIVE SIGHT, FLOORED BY MEMORY. D158 · D160.

        `zoneAt` is `sensorZone` and stays the only statement of the three zones;
        discovery is a floor under its answer and never a second opinion about it.
        The set is computed from the same `sensor_epochs` rows the rock lane reads,
        and the floor is IDENTIFIED because that reach IS the telescope's — a
        discovered pirate is one this commander has already counted the crew of.
        A pirate no epoch ever held keeps the live answer, radar contact included.

        `pirateSightZone` RATHER THAN THE TERNARY IT REPLACES. This loop cannot call
        `pirateZone`: it arrives with the whole lane's discovery answer precomputed
        as a set, and re-solving per pirate would be the same work twice. Writing the
        floor out inline here instead made it the SECOND statement of a sight rule,
        which is the thing `sight.ts` exists to prevent — and the two had already
        drifted at the expiry boundary before the floor was shared.

        The commander's own onboarding pirate is known to them wherever it is (plan 2026-11-20 §5.3).
      */
      const live = zoneAt(at);
      const zone = isPersonal ? 'IDENTIFIED' : pirateSightZone(live, discoveredPirates.has(spec.index));
      /**
       * NO CIRCLE COVERS IT — which is a statement about SIGHT, not about age. D160.
       *
       * The figures below are the lane's current state either way; what the flag
       * buys is the disc drawing this craft faded, so a commander can tell what they
       * are looking at from what they are remembering. A discovered rock publishes
       * its live `oreRemaining` on exactly these terms.
       */
      const frozen = !isPersonal && live === 'NONE' ? { remembered: true as const } : {};
      if (zone === 'NONE') {
        /*
          THE FLASH IS PUBLIC AT ANY RANGE; THE CRAFT IS NOT. D52 — owner rule.

          A pirate outside every circle does not exist for this commander and there
          is nothing more to say about it — unless it is FIGHTING, which is a public
          moment on the same terms a world battle has been since D52.

          THE OLD REFUSAL WAS THAT EMPTY SPACE HAS NO PUBLIC ADDRESS TO HANG IT ON,
          and that did not survive its own consequence: the fight leaves a
          `debris_fields` row at this exact point and wreckage is public to
          everybody at any range (D32), drawn on the disc and counted in the
          readout. The coordinate was already going out, durably, for the whole
          decay window — so withholding the ten seconds that produced it hid
          nothing and cost the disc one of the few genuinely public moments it has.

          WHAT GOES OUT IS A POINT AND AN INSTANT. The rendezvous, never the
          attacker's hold: the hold sits back along the approach and would hand over
          the direction of the raider's own world. Both window ends are that point,
          so there is no bearing to extrapolate, and the renderer invents its own
          firing direction from the event id (`concealedEngagementDirection`).
        */
        if (engaging) {
          out.push({
            id: pirateId(pirates.key, spec.index),
            kind: 'unknown',
            from: engaging.at,
            to: engaging.at,
            startAt: engaging.arriveAt,
            endAt: engaging.endsAt,
            landing: true,
            effectOnly: true,
            engagement: {
              arriveAt: engaging.arriveAt,
              endsAt: engaging.endsAt,
              target: engaging.at,
            },
          });
        }
        continue;
      }

      const crew = isPersonal
        ? livingRoster(spec.roster, pirates.state.get(spec.index)?.losses)
        : pirates.livingRosterOf(spec.index);
      /*
        THE WINDOW IS DERIVED FROM THE CLIENT'S POLL INTERVAL, and it is far
        shorter than a straight leg's. `TRAFFIC.bearingMinutes` was written for a
        line; a pirate's shortest revolution is about six minutes, so four minutes
        of it is most of a lap and the straight chord the client draws between the
        two points would visibly cut through the middle of the orbit. See
        `PIRATE.bearingMs` for why it may never fall below one refetch.
      */
      const ahead = engaging
        ? at
        : piratePosition(spec, nowMinutes + PIRATE.bearingMs / 60_000);
      const endAt = new Date(now.getTime() + PIRATE.bearingMs);
      /*
        AND IT TURNS TO FACE WHAT IS SHOOTING AT IT.

        The target used to be the pirate's own held position, which made the aim
        vector zero-length: the client skipped its `lookAt` entirely and the crew
        sat through the fight pointing wherever the orbit had last left them, with
        no round crossing the gap because there was no gap. Aimed at the attacker's
        hold point, the pirate both turns and has something to fire at.
      */
      const moment = engaging
        ? {
            engagement: {
              arriveAt: engaging.arriveAt,
              endsAt: engaging.endsAt,
              target: engaging.foe,
            },
          }
        : {};

      if (zone === 'CONTACT') {
        const reveal = radarReveal(at);
        out.push({
          id: pirateId(pirates.key, spec.index),
          kind: 'unknown',
          from: at,
          to: ahead,
          startAt: now,
          endAt,
          ...(reveal.size ? { mass: massClass(crew) } : {}),
          ...(reveal.kind ? { silhouette: 'pirate' } : {}),
          ...frozen,
          ...moment,
        });
        continue;
      }

      out.push({
        id: pirateId(pirates.key, spec.index),
        kind: 'pirate',
        from: at,
        to: ahead,
        startAt: now,
        endAt,
        mass: massClass(crew),
        // Actual sight, or the memory of it: the crew still aboard and the level
        // that prices it. `remembered` says which of the two the caller is doing —
        // the numbers are current in both cases, like a rock's. D160.
        fleet: crew,
        level: spec.level,
        ...frozen,
        ...moment,
      });
    }
  }

  /**
   * AND SOMEBODY ELSE'S RAID AT ONE. D150 — gap G2.
   *
   * A raid at a pirate is a real combat fleet crossing the disc, so it belongs in
   * the public contact list on the same terms as every other flight. The owner's
   * own is excluded here and drawn from `pendingThreads` instead — the same split
   * mining uses, and for the same reason: a decorated copy of your own fleet beside
   * the anonymous one is the duplicate-craft bug this file has already shipped once.
   *
   * WHOSE RAID IT IS, NOT WHOSE PAD IT LEFT. D150.
   *
   * The exclusion asked about the pad, which stops being the same question the
   * moment a colony changes hands mid-flight. The raider then started receiving
   * their own squadron as an anonymous contact — at the same instant
   * `pendingThreads` stopped sending it — while the captor was handed a
   * full-fidelity reading of a fleet they had never had eyes on, obtained by taking
   * a world rather than by looking at anything. `ownerPlayerId` is the same column
   * the delivery resolves through, and the shape is `missions`' own: the owner
   * column decides it, and the pad is the fallback only where there is no
   * commander to ask about (the seat-free preview path, `ownPlayerId === null`).
   */
  for (const { raid } of pirateRaidRows) {
    const mine = ownPlayerId === null
      ? ownedPlanets.has(raid.planetId)
      : raid.ownerPlayerId === ownPlayerId;
    if (mine) continue;
    // Another commander's personal onboarding pirate raid stays private to them.
    if (raid.pirateIndex < 0) continue;
    const home = positions.get(raid.planetId);
    if (!home) continue;
    const meet = { x: raid.interceptX, y: raid.interceptY, z: raid.interceptZ };
    const returning = raid.status === 'returning';
    // No survivors means no return leg at all; `homeAt` stays null and there is
    // nothing in the air to draw.
    const legArriveAt = returning ? raid.homeAt : raid.arriveAt;
    if (!legArriveAt) continue;
    const physicalWing = hpRadiation ? survivingFleet(snapshot, `pirate:${raid.id}`, now, at => projectHpFlight([{
      fleet: snapshot.physicalFleets?.get(`pirate:${raid.id}`) ?? {}, damage: raid.damage,
      tech: raid.tech ?? {}, paidAt: raid.radiationSettledAt,
    }], returning ? [flightSegment(meet, home, raid.returnDepartAt ?? raid.arriveAt, legArriveAt)]
      : [flightSegment(home, meet, raid.departAt, raid.arriveAt),
        flightSegment(meet, meet, raid.arriveAt, new Date(engagementEndsAt(raid.arriveAt.getTime())))], at, hpRadiation).fleet)
      : raidFleets.get(raid.id) ?? raid.fleet;
    if (hpRadiation && fleetCount(physicalWing) === 0) continue;

    const homeCore = coreLevels.get(raid.planetId);
    const surface = homeCore === undefined ? 0 : surfaceStandoff(worldRadius(homeCore));
    const { from, to } = returning
      ? visualLeg(meet, home, 0, surface)
      : visualLeg(home, meet, surface, 0);
    const departAt = returning ? raid.returnDepartAt ?? raid.arriveAt : raid.departAt;

    /*
      THE ATTACKING WING HOLDS, AND FIRES, FOR THE SAME TEN SECONDS. D52 · D150.

      A raid on a world is drawn stopping off the surface and shooting at it. A
      pirate fight had no such moment on this side at all: the leg simply ended and
      the fleet sat on top of its target. It now holds short of the rendezvous on
      its own approach line and carries the same `engagement` a world raid does —
      which is what makes every observer watch one battle instead of two craft
      overlapping.
    */
    const fightEndsAt = engagementEndsAt(raid.arriveAt.getTime());
    const fighting = raid.status === 'outbound'
      && now.getTime() >= raid.arriveAt.getTime()
      && now.getTime() < fightEndsAt;
    if (fighting) {
      const hold = visualLeg(home, meet, 0, ENGAGEMENT_STANDOFF).to;
      const zone = zoneAt(hold);
      const moment = {
        engagement: {
          arriveAt: raid.arriveAt,
          endsAt: new Date(fightEndsAt),
          target: meet,
        },
      } as const;
      if (zone === 'NONE') {
        /*
          THE WING'S FIRE IS PUBLIC TOO, AND FROM THE RENDEZVOUS. D52 — owner rule.

          The other half of the rule stated over the pirate lane above: the moment
          is public, the squadron answers to the horizon. Written from `meet` rather
          than from `hold` deliberately — the hold sits one `ENGAGEMENT_STANDOFF`
          back along the approach, so publishing it to a commander who cannot see
          the craft would hand them the bearing of the raider's own world. That is
          the same refusal the world case makes when it publishes a planet's centre
          instead of the orbit point a squadron is really standing at.

          The two sides publish separate rows under separate ids, so a commander who
          can see one of them gets that craft and the other one's fire only.
        */
        out.push({
          id: raid.id,
          kind: 'unknown',
          from: meet,
          to: meet,
          startAt: raid.arriveAt,
          endAt: new Date(fightEndsAt),
          landing: true,
          effectOnly: true,
          ...moment,
        });
        continue;
      }
      if (zone === 'CONTACT') {
        const reveal = radarReveal(hold);
        out.push({
          id: raid.id,
          kind: 'unknown',
          from: hold,
          to: hold,
          startAt: now,
          endAt: new Date(fightEndsAt),
          ...(reveal.size ? { mass: massClass(physicalWing) } : {}),
          ...(reveal.kind ? { silhouette: 'fleet' } : {}),
          ...moment,
        });
        continue;
      }
      const aboardNow = physicalWing;
      out.push({
        id: raid.id,
        kind: 'fleet',
        from: hold,
        to: hold,
        startAt: now,
        endAt: new Date(fightEndsAt),
        mass: massClass(aboardNow),
        fleet: aboardNow,
        ...moment,
      });
      continue;
    }

    const slice = windowOf(from, to, departAt, legArriveAt, now);
    if (!slice) continue;
    const zone = zoneAt(slice.from);
    if (zone === 'NONE') continue;

    /*
      WHAT IS ABOARD RIGHT NOW, not what left. The row's `fleet` is the immutable
      launch roster, so a returning raid read from it shows the ships that died at
      the rendezvous — the fog hides and never lies. The live `units` rows are the
      same source `pendingThreads` gives the owner.
    */
    const aboard = physicalWing;

    if (zone === 'CONTACT') {
      const reveal = radarReveal(slice.from);
      out.push({
        id: raid.id,
        kind: 'unknown',
        ...slice,
        ...(reveal.size ? { mass: massClass(aboard) } : {}),
        ...(reveal.kind ? { silhouette: 'fleet' } : {}),
      });
      continue;
    }

    out.push({
      id: raid.id,
      kind: 'fleet',
      ...slice,
      mass: massClass(aboard),
      ...rewardFlightFleet(aboard, returning && raid.capturedHull ? { [raid.capturedHull]: 1 } : undefined,
        snapshot.radiation?.model === 'HP'),
    });
  }

  /**
   * A TRADE CONVOY IS A CRAFT, AND IT ANSWERS TO THE SAME THREE ZONES. D123 · D156.
   *
   * THE MERCHANT IS PUBLIC; THE CONVOY IS NOT, and the split is the whole fog
   * position of this feature. The ship itself is an announced moment whose orbit
   * every commander in the galaxy is handed on `/api/galaxy/events` — fog hides
   * pre-decision knowledge, never a public live event. The transports flying at it
   * are ordinary craft carrying an ordinary decision, so they appear when they
   * enter a circle and stop existing when they leave it.
   *
   * `kind: 'fleet'`, AND THERE IS DELIBERATELY NO `trade` CONTACT KIND. A defender
   * who could tell a laden convoy from an inbound raid at a glance would be handed,
   * for nothing, the one judgement the whole intel layer is sold to make. At
   * IDENTIFIED the manifest reads like any other fleet's and a Telescope owner can
   * work out from the hulls that it is cargo — which is the Telescope doing its
   * job, not the payload doing it for them.
   *
   * NO CARGO FIELD, ON EITHER ZONE. What a convoy is carrying and what it is
   * fetching belong to the commander who sent it, exactly as a transfer's hold
   * does. There is no field here for a modified client to read.
   */
  for (const { run: sourceRun } of tradeRunRows) {
    let run = sourceRun;
    /*
      WHOSE CONVOY IT IS, NOT WHOSE PAD IT LEFT. D150.

      The mining loop above asks about the pad because a mining run has no owner
      column to ask about. A trade run does, for exactly the reason `pirate_raids`
      grew one: a colony that changes hands mid-flight would otherwise start
      sending the trader an anonymous copy of their own convoy — at the same instant
      `pendingThreads` stopped sending them the real one — while handing the captor
      a full-fidelity reading of a fleet they had never had eyes on, obtained by
      taking a world rather than by looking at anything. The pad is the fallback
      only where there is no commander to ask about, which is the seat-free preview
      path (D56).
    */
    const mine = ownPlayerId === null
      ? ownedPlanets.has(run.planetId)
      : run.ownerPlayerId === ownPlayerId;
    if (mine) continue;
    const origin = positions.get(run.planetId);
    if (!origin) continue;
    const home = tradeReturnHome(run, origin);

    const returning = run.status === 'returning';
    const meet = returning ? tradeReturnPoint(run) : { x: run.interceptX, y: run.interceptY, z: run.interceptZ };
    const legArriveAt = returning ? run.homeAt : run.arriveAt;
    if (!legArriveAt) continue;
    if (hpRadiation) {
      const flying = run;
      const fleet = survivingFleet(snapshot, `trade:${run.id}`, now, at => projectHpFlight([{ fleet: snapshot.physicalFleets?.get(`trade:${flying.id}`) ?? {},
        damage: flying.damage, tech: flying.tech ?? {}, paidAt: flying.radiationSettledAt }],
        returning ? [flightSegment(meet, home, tradeReturnDepartAt(flying), legArriveAt)]
          : [flightSegment(home, meet, flying.departAt, flying.arriveAt), flightSegment(meet, meet, flying.arriveAt, dockEndsAt(flying.arriveAt))],
        at, hpRadiation).fleet);
      if (fleetCount(fleet) === 0) continue;
      run = { ...run, fleet };
    }

    const homeCore = coreLevels.get(run.planetId);
    const surface = homeCore === undefined ? 0 : surfaceStandoff(worldRadius(homeCore));
    const { from, to } = returning
      ? visualLeg(meet, home, 0, surface)
      : visualLeg(home, meet, surface, 0);
    /*
      THE RETURN LEG STARTS WHEN THE DOCK ENDS, NOT WHEN THE CONVOY ARRIVED.
      The same instant `resolveTradeArrival` measures the leg from, so the window
      this publishes and the clock the queue is waiting on are one number.
    */
    const departAt = returning ? tradeReturnDepartAt(run) : run.departAt;

    /*
      ALONGSIDE, FOR TEN SECONDS, AND STILL SUBJECT TO THE HORIZON.

      `windowOf` returns null the instant a leg is over, so without this branch a
      convoy would blink out of every stranger's disc for the length of the dock
      and reappear on its way home. It holds AT the rendezvous rather than short of
      it: there is no combat here to stand off from, and the point is one the
      observer can already see — they are inside a circle that covers it, which is
      the only reason they are being told anything at all.

      AND NOTHING IS PUBLISHED AT `NONE`. A raid's flash is public at any range
      because a battle is a public moment (D52); a swap is a transaction, and there
      is no effect for a commander with no eyes on it to watch.
    */
    const dockEnd = dockEndsAt(run.arriveAt);
    const docked = run.status === 'outbound'
      && now.getTime() >= run.arriveAt.getTime()
      && now.getTime() < dockEnd.getTime();
    if (docked) {
      const zone = zoneAt(meet);
      if (zone === 'NONE') continue;
      if (zone === 'CONTACT') {
        const reveal = radarReveal(meet);
        out.push({
          id: run.id,
          kind: 'unknown',
          from: meet,
          to: meet,
          startAt: now,
          endAt: dockEnd,
          ...(reveal.size ? { mass: massClass(run.fleet) } : {}),
          ...(reveal.kind ? { silhouette: 'fleet' } : {}),
        });
        continue;
      }
      out.push({
        id: run.id,
        kind: 'fleet',
        from: meet,
        to: meet,
        startAt: now,
        endAt: dockEnd,
        mass: massClass(run.fleet),
        fleet: run.fleet,
      });
      continue;
    }

    const slice = windowOf(from, to, departAt, legArriveAt, now);
    if (!slice) continue;
    /*
      THE ZONE IS APPLIED TO THE CRAFT'S INSTANTANEOUS POSITION, NEVER TO THE LEG.
      A per-leg test would publish the whole flight of anything that ever passed
      near a circle, which is the opposite of what a sensor horizon is.
    */
    const zone = zoneAt(slice.from);
    if (zone === 'NONE') continue;

    if (zone === 'CONTACT') {
      const reveal = radarReveal(slice.from);
      out.push({
        id: run.id,
        kind: 'unknown',
        ...slice,
        ...(reveal.size ? { mass: massClass(run.fleet) } : {}),
        ...(reveal.kind ? { silhouette: 'fleet' } : {}),
      });
      continue;
    }

    out.push({
      id: run.id,
      kind: 'fleet',
      ...slice,
      mass: massClass(run.fleet),
      fleet: run.fleet,
    });
  }

  /**
   * A STRIKE WING IS ORDINARY TRAFFIC; ITS FIVE-SECOND IMPACT IS PUBLIC. D201.
   *
   * The wing follows the same NONE/CONTACT/IDENTIFIED disclosure as every other
   * player fleet. During the authored engagement only the impact point survives
   * at NONE: no hold position and therefore no bearing back to the launch pad.
   * Rewards and cargo never enter this projection.
   */
  for (const { run: sourceRun } of convoyRunRows) {
    let run = sourceRun;
    const mine = ownPlayerId === null
      ? ownedPlanets.has(run.planetId)
      : run.ownerPlayerId === ownPlayerId;
    if (mine) continue;

    const home = { x: run.returnX, y: run.returnY, z: run.returnZ };
    const intercept = { x: run.interceptX, y: run.interceptY, z: run.interceptZ };
    const engagementEnd = {
      x: run.engagementEndX,
      y: run.engagementEndY,
      z: run.engagementEndZ,
    };
    if (hpRadiation) {
      const flying = run;
      const fleet = survivingFleet(snapshot, `intergalactic-convoy:${run.id}`, now, at => projectHpFlight([{ fleet: snapshot.physicalFleets?.get(`intergalactic-convoy:${flying.id}`) ?? {},
        damage: flying.damage, tech: flying.tech, paidAt: flying.radiationSettledAt }], [
          flightSegment(home, intercept, flying.departAt, flying.arriveAt),
          flightSegment(intercept, engagementEnd, flying.arriveAt, flying.engagementEndsAt),
          flightSegment(engagementEnd, home, flying.engagementEndsAt, flying.homeAt),
        ], at, hpRadiation).fleet);
      if (fleetCount(fleet) === 0) continue;
      run = { ...run, fleet };
    }
    // The route is already frozen at launch, so rendering follows its timestamps
    // even if the arrival worker is late changing the persistence state.
    const returning = run.status === 'returning'
      || now.getTime() >= run.engagementEndsAt.getTime();
    const homeCore = coreLevels.get(run.planetId);
    const surface = homeCore === undefined ? 0 : surfaceStandoff(worldRadius(homeCore));

    if (run.status === 'outbound'
      && isConvoyEngaging(run.arriveAt.getTime(), now.getTime())) {
      const progress = Math.max(0, Math.min(1,
        (now.getTime() - run.arriveAt.getTime())
          / (run.engagementEndsAt.getTime() - run.arriveAt.getTime()),
      ));
      const target = {
        x: intercept.x + (engagementEnd.x - intercept.x) * progress,
        y: intercept.y + (engagementEnd.y - intercept.y) * progress,
        z: intercept.z + (engagementEnd.z - intercept.z) * progress,
      };
      const hold = visualLeg(home, intercept, 0, ENGAGEMENT_STANDOFF).to;
      const holdEnd = {
        x: hold.x + engagementEnd.x - intercept.x,
        y: hold.y + engagementEnd.y - intercept.y,
        z: hold.z + engagementEnd.z - intercept.z,
      };
      const currentHold = {
        x: hold.x + (holdEnd.x - hold.x) * progress,
        y: hold.y + (holdEnd.y - hold.y) * progress,
        z: hold.z + (holdEnd.z - hold.z) * progress,
      };
      const zone = zoneAt(currentHold);
      const moment = {
        engagement: {
          arriveAt: run.arriveAt,
          endsAt: run.engagementEndsAt,
          target: intercept,
          targetTo: engagementEnd,
        },
      } as const;
      if (zone === 'NONE') {
        out.push({
          id: run.id,
          kind: 'unknown',
          from: target,
          to: target,
          startAt: run.arriveAt,
          endAt: run.engagementEndsAt,
          landing: true,
          effectOnly: true,
          ...moment,
        });
        continue;
      }
      if (zone === 'CONTACT') {
        const reveal = radarReveal(currentHold);
        out.push({
          id: run.id,
          kind: 'unknown',
          from: currentHold,
          to: holdEnd,
          startAt: now,
          endAt: run.engagementEndsAt,
          /*
            THE FAR POINT IS WHERE THE PASS ENDS, NOT A HEADING. D201.

            `contactPosition` coasts a window past its end so a craft whose next
            read is late keeps moving — right for a bearing, wrong here: the
            far point is exactly where this wing stops being alongside, and
            extrapolating it draws the attacker overtaking the convoy it is
            firing at. `landing` is the payload saying which kind this is.
          */
          landing: true,
          ...(reveal.size ? { mass: massClass(run.fleet) } : {}),
          ...(reveal.kind ? { silhouette: 'fleet' } : {}),
          ...moment,
        });
        continue;
      }
      out.push({
        id: run.id,
        kind: 'fleet',
        from: currentHold,
        to: holdEnd,
        startAt: now,
        endAt: run.engagementEndsAt,
        landing: true,
        mass: massClass(run.fleet),
        fleet: run.fleet,
        ...moment,
      });
      continue;
    }

    /*
      THE TWO LEGS MEET THE PASS WHERE THE PASS ACTUALLY HAPPENS. D201 review.

      The five-second hold is drawn one `ENGAGEMENT_STANDOFF` short of the
      formation centre, on the approach line — so a leg that ran all the way to the
      raw centre left the craft to jump backwards by that gap the instant it began
      firing, and forwards again when it stopped. The convoy is ten world units
      long and the gap is 2.2 of them, so it read as a stutter rather than as an
      arrival. Both ends take the same clearance the hold does, which is also what
      the owner's own client reads (`legStandoff`).
    */
    const leg = returning
      ? visualLeg(engagementEnd, home, ENGAGEMENT_STANDOFF, surface)
      : visualLeg(home, intercept, surface, ENGAGEMENT_STANDOFF);
    const slice = windowOf(
      leg.from,
      leg.to,
      returning ? run.engagementEndsAt : run.departAt,
      returning ? run.homeAt : run.arriveAt,
      now,
    );
    if (!slice) continue;
    const zone = zoneAt(slice.from);
    if (zone === 'NONE') continue;
    if (zone === 'CONTACT') {
      const reveal = radarReveal(slice.from);
      out.push({
        id: run.id,
        kind: 'unknown',
        ...slice,
        ...(reveal.size ? { mass: massClass(run.fleet) } : {}),
        ...(reveal.kind ? { silhouette: 'fleet' } : {}),
      });
      continue;
    }
    out.push({
      id: run.id,
      kind: 'fleet',
      ...slice,
      mass: massClass(run.fleet),
      ...rewardFlightFleet(run.fleet, run.status === 'returning' ? run.awardedFleet : undefined,
        snapshot.radiation?.model === 'HP'),
    });
  }

  // The discovery site and outcome stay private. Only the physical flight follows sensor sight.
  for (const signal of snapshot.signalRows ?? []) {
    if (signal.playerId === ownPlayerId || (!ownPlayerId && signal.originPlanetId && ownedPlanets.has(signal.originPlanetId))) continue;
    if (!signal.origin || !signal.departAt || !signal.arriveAt || !signal.fleet) continue;
    const returning = signal.status !== 'outbound';
    const arriveAt = returning ? signal.returnAt : signal.arriveAt;
    if (!arriveAt) continue;
    const departAt = returning ? signal.returnDepartAt ?? signal.arriveAt : signal.departAt;
    const site = { x: signal.x, y: signal.y, z: signal.z };
    const home = signal.origin;
    const rawFrom = returning ? site : home;
    const rawTo = returning ? home : site;
    const surface = surfaceStandoff(worldRadius(coreLevels.get(signal.originPlanetId ?? '') ?? 1));
    const leg = visualLeg(rawFrom, rawTo, returning ? 0 : surface, returning ? surface : 0);
    const slice = windowOf(leg.from, leg.to, departAt, arriveAt, now);
    if (!slice) continue;
    const fleet = hpRadiation ? survivingFleet(snapshot, `unknown-signal:${signal.id}`, now, at => projectHpFlight([{
      fleet: snapshot.physicalFleets?.get(`unknown-signal:${signal.id}`) ?? {},
      damage: signal.damage, tech: signal.tech ?? {}, paidAt: signal.radiationSettledAt,
    }], [flightSegment(rawFrom, rawTo, departAt, arriveAt)], at, hpRadiation).fleet) : signal.fleet;
    if (fleetCount(fleet) === 0) continue;
    const zone = zoneAt(slice.from);
    if (zone === 'NONE') continue;
    if (zone === 'CONTACT') {
      const reveal = radarReveal(slice.from);
      out.push({id: signal.id, kind: 'unknown', ...slice,
        ...(reveal.size ? {mass: massClass(fleet)} : {}), ...(reveal.kind ? {silhouette: 'fleet'} : {})});
      continue;
    }
    out.push({id: signal.id, kind: 'fleet', ...slice, mass: massClass(fleet),
      ...rewardFlightFleet(fleet, signal.status === 'returning' && signal.outcome?.kind === 'DERELICT'
        ? {[signal.outcome.hull]: 1} : undefined, true)});
  }

  const veiled = snapshot.veiled;
  const marked = veiled && veiled.size > 0 ? out.map((contact) => veiled.has(contact.id) ? { ...contact, veiled: true as const } : contact) : out;
  return decorateTrafficEscorts(decorateCosmeticContacts(marked, snapshot.cosmeticAppearances), snapshot.escorts);
}
