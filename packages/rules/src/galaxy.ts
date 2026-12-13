import { monthlySupply } from './monthly-supply.js';
import { MONTHLY_REFERENCE_DAYS } from './economy-profile.js';
import {
  ASTEROID_SHOWER_FRONT_LOAD,
  DEBRIS,
  GALAXY,
  MULTI_WORLD,
  PROBE,
  PROSPECTOR,
} from './constants.js';
import { BASE_PACE, baseApplies, baseProspectorHold } from './baseRuleset.js';
import { prospectorHoldMult, type TechLevels } from './tech.js';
import { mulberry32, seededFrom } from './rng.js';
import { drillHoldMult, drillSpeedMult } from './economy.js';
import { isotopeProfile } from './research.js';
import { distance, travelExact } from './travel.js';
import type { Resources, SatelliteSet, Vec3 } from './types.js';
import type { PlannedGalaxyEvent } from './galaxyEvents.js';
import { LEGACY_ASTEROID_GENERATION } from './asteroidGeneration.js';

export interface PlanetSlot extends Vec3 {
  index: number;
}

/**
 * A rock orbiting inside the galaxy sphere. D19.
 *
 * Circular orbit, constant speed, finite life. Everything about it is a pure
 * function of a server-held season key and its internal index. The server stores
 * only non-derivable ore claims and durable sensor epochs; clients receive only
 * trajectories they have earned, under opaque ids.
 *
 * WHY AN ORBIT AND NOT A STRAIGHT PASS. A one-way path can only ever be met by a
 * craft that is FASTER than the rock, which forced the speed band down until the
 * disc looked frozen. A closed orbit has no such constraint: the rock returns, so
 * a slower craft simply aims at a point on a later revolution. That frees the
 * speed to be whatever reads as movement, which is the whole point of drawing them.
 */
/**
 * ONE CLOSED CIRCLE INSIDE THE DISC, and the reason two unrelated lanes share it.
 *
 * A rock rides one of these (D19) and so does a pirate (D150), and the two must
 * describe the SAME shape — not two hand-copied blocks of trigonometry that
 * agree today. The whole reason either of them orbits rather than passing
 * through is written above `AsteroidSpec`: a straight pass can only be met by a
 * craft faster than the target, and a circle returns.
 *
 * NOTHING HERE IS EVER PUBLISHED. These five numbers ARE the route, and both the
 * asteroid fog (D143) and the pirate fog (D150) forbid a route. What reaches a
 * client is a point and a short bearing, never the elements that generate them.
 */
export interface OrbitElements {
  /** Orbital radius in game units. */
  radius: number;
  /** Minutes for one revolution. Derived from radius and speed. */
  period: number;
  /** Angle at time zero, in radians. */
  phase: number;
  /** Tilt from the horizontal plane, in radians. */
  inclination: number;
  /** Rotation of the tilted plane around the vertical axis, in radians. */
  ascendingNode: number;
  /** Game units per minute along the orbit. */
  speed: number;
}

export interface AsteroidSpec extends OrbitElements {
  index: number;
  /** 1-5. Sets how much ore it carries and nothing else. */
  level: number;
  /** Total ore at entry, in resource units. */
  ore: number;
  /** Share of `ore` that comes home as crystal; the remainder is alloy. */
  crystalShare: number;
  /** Share of total ore replaced by Deuterium. Zero on an ordinary rock. D93. */
  deuteriumShare: number;
  /** Public anomaly classification; exact composition remains research-gated. */
  isotopeRich: boolean;
  /** Minutes since season start. */
  appearsAt: number;
  /** Minutes since season start. It is gone after this. */
  expiresAt: number;
}

/** One uninterrupted version of a commander's spherical sensor post. */
export interface SensorEpoch {
  at: Vec3;
  reach: number;
  /** Minutes since season start, inclusive. */
  startsAt: number;
  /** Minutes since season start, exclusive. Null while this post is current. */
  endsAt: number | null;
}

export interface GalaxySpec {
  seed: number;
  slots: PlanetSlot[];
  asteroids: AsteroidSpec[];
}

export interface SlotLayout {
  /** Indexes `[0, capitalSlots)` stand on the commander shell. */
  capitalSlots: number;
  /** The next `botSlots` stand on the bot band; everything after is neutral pool. */
  botSlots: number;
  /** Exact authored neutral addresses. Omit for small synthetic/custom layouts. */
  neutralCounts?: Readonly<Record<1 | 2 | 3, number>>;
}

interface Band {
  readonly inner: number;
  readonly outer: number;
}

function bandOf(index: number, layout: SlotLayout): Band {
  if (index < layout.capitalSlots) return GALAXY.strata.commander;
  if (index < layout.capitalSlots + layout.botSlots) return GALAXY.strata.bot;
  return GALAXY.strata.neutral;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/**
 * The 130 neutral worlds are addresses in their own right, not winners drawn from
 * hundreds of invisible candidates. Build those exact addresses around balanced
 * Fibonacci directions, then move only a colliding T1 address locally. T2 and T3
 * have more than one minimum separation of radial clearance from their neighbours;
 * T1 is the only band close enough to the bot shell to need collision avoidance.
 */
function authoredNeutralSlots(
  seed: number,
  layout: SlotLayout & { neutralCounts: Readonly<Record<1 | 2 | 3, number>> },
  obstacles: readonly PlanetSlot[],
): PlanetSlot[] {
  const start = layout.capitalSlots + layout.botSlots;
  const result: PlanetSlot[] = [];
  const radialOrderRng = seededFrom('neutral-address-radii', seed);
  const radialKeys = Array.from(
    { length: layout.neutralCounts[1] },
    (_, rank) => ({ rank, key: radialOrderRng() }),
  ).toSorted((a, b) => a.key - b.key || a.rank - b.rank);
  const radialRank = new Map(radialKeys.map((entry, index) => [entry.rank, index]));
  let nextIndex = start;

  for (const tier of [1, 2, 3] as const) {
    const count = layout.neutralCounts[tier];
    const phase = seededFrom('neutral-address-phase', seed, tier)() * Math.PI * 2;
    for (let ordinal = 0; ordinal < count; ordinal++) {
      const vertical = 1 - (2 * (ordinal + 0.5)) / count;
      const planar = Math.sqrt(1 - vertical * vertical);
      const angle = phase + ordinal * GOLDEN_ANGLE;
      const direction = {
        x: planar * Math.cos(angle),
        y: vertical,
        z: planar * Math.sin(angle),
      };
      const rng = seededFrom('neutral-address-jitter', seed, tier, ordinal);
      let accepted: Vec3 | null = null;

      for (let attempt = 0; attempt < 512; attempt++) {
        let candidateDirection = direction;
        if (attempt > 0) {
          const reference = Math.abs(direction.y) < 0.9
            ? { x: 0, y: 1, z: 0 }
            : { x: 1, y: 0, z: 0 };
          const cross = {
            x: direction.y * reference.z - direction.z * reference.y,
            y: direction.z * reference.x - direction.x * reference.z,
            z: direction.x * reference.y - direction.y * reference.x,
          };
          const crossLength = Math.hypot(cross.x, cross.y, cross.z);
          const tangent = {
            x: cross.x / crossLength,
            y: cross.y / crossLength,
            z: cross.z / crossLength,
          };
          const bitangent = {
            x: direction.y * tangent.z - direction.z * tangent.y,
            y: direction.z * tangent.x - direction.x * tangent.z,
            z: direction.x * tangent.y - direction.y * tangent.x,
          };
          const sweep = rng() * Math.PI * 2;
          const maxAngle = Math.min(0.65, 0.04 + (attempt / 128) * 0.61);
          const offset = Math.sqrt(rng()) * maxAngle;
          const along = Math.cos(offset);
          const across = Math.sin(offset);
          candidateDirection = {
            x: direction.x * along
              + (tangent.x * Math.cos(sweep) + bitangent.x * Math.sin(sweep)) * across,
            y: direction.y * along
              + (tangent.y * Math.cos(sweep) + bitangent.y * Math.sin(sweep)) * across,
            z: direction.z * along
              + (tangent.z * Math.cos(sweep) + bitangent.z * Math.sin(sweep)) * across,
          };
        }

        const rank = radialRank.get(ordinal) ?? ordinal;
        const { t1, t2Share, t3Share } = GALAXY.strata;
        const radialShare = tier === 1
          ? Math.cbrt(
            t1.inner ** 3
            + ((rank + (attempt === 0 ? 0.5 : rng())) / count) * (t1.outer ** 3 - t1.inner ** 3),
          )
          : tier === 2 ? t2Share : t3Share;
        const radius = radialShare * GALAXY.radius;
        const candidate = {
          x: candidateDirection.x * radius,
          y: candidateDirection.y * radius,
          z: candidateDirection.z * radius,
        };
        const clear = [...obstacles, ...result].every(
          (other) => distance(candidate, other) >= GALAXY.minSeparation,
        );
        if (clear) {
          accepted = candidate;
          break;
        }
      }

      if (accepted === null) {
        throw new RangeError(`Unable to place neutral tier ${String(tier)} address ${String(ordinal)}`);
      }
      result.push({ index: nextIndex, ...accepted });
      nextIndex += 1;
    }
  }
  return result;
}

/**
 * Deterministic galaxy generation. The same seed produces the same galaxy in the
 * server, simulator and deterministic tooling. Player APIs still send the
 * authoritative, fog-projected world coordinates rather than asking a client to
 * reconstruct private state.
 *
 * THE SLOT'S INDEX DECIDES ITS BAND (`GALAXY.strata`): capitals first on the outer
 * shell, then the server's commanders one band deeper, then the neutral search
 * pool inside them. Each band is sampled uniformly by volume, and Poisson-style
 * rejection still keeps every pair `minSeparation` apart across bands. Because
 * the band follows the index and the stream is consumed in index order, any
 * prefix of a larger galaxy IS the smaller one — admission (capitals only) and
 * neutral selection (the whole pool) read the same addresses.
 */
export function generateGalaxy(
  seed: number,
  slotCount: number = GALAXY.defaultSlots,
  layout: SlotLayout = {
    capitalSlots: MULTI_WORLD.capitalSlots,
    botSlots: MULTI_WORLD.botSlots,
    neutralCounts: MULTI_WORLD.neutralCounts,
  },
): GalaxySpec {
  const rng = mulberry32(seed);
  const slots: PlanetSlot[] = [];
  const authoredNeutralStart = layout.capitalSlots + layout.botSlots;
  const authoredNeutralCount = layout.neutralCounts === undefined
    ? 0
    : layout.neutralCounts[1] + layout.neutralCounts[2] + layout.neutralCounts[3];
  const randomSlots = layout.neutralCounts === undefined
    ? slotCount
    : Math.min(slotCount, authoredNeutralStart);

  for (let i = 0; i < randomSlots; i++) {
    let accepted: Vec3 | null = null;
    const band = bandOf(i, layout);
    const innerCubed = band.inner ** 3;
    const outerCubed = band.outer ** 3;

    // A minimum separation is a contract, not a preference. The old best-of-12
    // fallback silently accepted overlaps once the 750-slot neutral search pool
    // became dense enough. Rejection remains cheap at the shipped density; an
    // impossible future layout fails loudly instead of creating a corrupt map.
    for (let attempt = 0; attempt < 96; attempt++) {
      // Cube-root radius gives equal density throughout the band's volume;
      // choosing radius linearly would crowd points against its inner edge.
      const r = Math.cbrt(innerCubed + rng() * (outerCubed - innerCubed)) * GALAXY.radius;
      const th = rng() * Math.PI * 2;
      const vertical = rng() * 2 - 1;
      const planar = Math.sqrt(1 - vertical * vertical);
      const candidate: Vec3 = {
        x: r * planar * Math.cos(th),
        y: r * vertical,
        z: r * planar * Math.sin(th),
      };

      let nearest = Infinity;
      for (const s of slots) nearest = Math.min(nearest, distance(candidate, s));
      if (slots.length === 0) nearest = Infinity;

      if (nearest >= GALAXY.minSeparation) {
        accepted = candidate;
        break;
      }
    }

    if (!accepted) {
      throw new RangeError(
        `Unable to place galaxy slot ${String(i)} with separation ${String(GALAXY.minSeparation)}`,
      );
    }
    slots.push({ index: i, x: accepted.x, y: accepted.y, z: accepted.z });
  }

  if (layout.neutralCounts !== undefined && slotCount > authoredNeutralStart) {
    const authored = authoredNeutralSlots(
      seed,
      { ...layout, neutralCounts: layout.neutralCounts },
      slots,
    );
    slots.push(...authored.slice(0, Math.min(authoredNeutralCount, slotCount - authoredNeutralStart)));
  }

  if (slots.length < slotCount) {
    throw new RangeError(
      `Requested ${String(slotCount)} slots beyond the ${String(slots.length)} authored addresses`,
    );
  }

  /**
   * The asteroid field gets its OWN generator, not the tail of the slot stream.
   *
   * Slot placement consumes a variable number of draws — the Poisson-disc loop
   * breaks early whenever a candidate is far enough from its neighbours — so
   * continuing that stream made the entire field depend on `slotCount`. Shards
   * with different capacities would then produce different rocks from the same
   * field input. Seeding separately keeps the deterministic schedule independent
   * from world-placement rejection draws, which is what A5 needs.
   */
  const field = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  return { seed, slots, asteroids: generateAsteroidSchedule(field, seasonMinutes, seed) };
}

/** Legacy static lanes retain the frozen monthly budget. New seasons use dynamic hours. */
const seasonMinutes = MONTHLY_REFERENCE_DAYS * 24 * 60;

/**
 * Pick a level from the weight table.
 *
 * Walks the cumulative weights rather than building a lookup, because the table is
 * five entries long and the arithmetic is the documentation.
 */
function rollLevel(roll: number): number {
  let acc = 0;
  for (let level = 1; level < GALAXY.asteroidLevelWeights.length; level++) {
    acc += GALAXY.asteroidLevelWeights[level] ?? 0;
    if (roll < acc) return level;
  }
  return 1;
}

/**
 * The season's whole asteroid schedule, in one deterministic pass.
 *
 * Spawns are spread evenly across the season with a jitter of one interval, so the
 * field holds a roughly steady population instead of arriving in clumps — the
 * player should never open the game to an empty sky or to forty rocks at once.
 *
 * Each rock is a CIRCLE: pick a radius inside the sphere, pick a speed, and the
 * revolution time falls out of the two. The phase and an isotropic orbital plane
 * are rolled; the period is never chosen. (This paragraph described chords long
 * after the straight-pass model was retired — see the note on `GALAXY` for why it
 * went, and `interceptAsteroid` for what a closed orbit buys the solver.)
 */
/** The established lane stays fixed so a density increase never moves a live rock. */
const ASTEROID_BASE_SPAWN_PER_HOUR = 9;
/** The complete standing field before the 2026-09-13 owner-set 50% increase. */
const ASTEROID_ESTABLISHED_SPAWN_PER_HOUR = 10.35;
/** Independent from both planet placement and the established asteroid lane. */
const ASTEROID_EXTRA_LANE_SEED = 0x243f6a88;
/** Independent standing lane for the 10.35 -> 15.525 increase. */
const ASTEROID_INCREASE_LANE_SEED = 0x13198a2e;

/**
 * Map one uniform draw onto the measured orbit distribution.
 *
 * Measured against 4,000 generated player positions, sampling uniformly over
 * radius made the p90:p10 naked-eye opportunity ratio roughly 7.6x: it crowded
 * rocks near the centre while player worlds fill the sphere's volume. Sampling
 * uniformly over the fourth power of radius keeps that ratio near 2.1x while
 * retaining the full 400–2,000 span. `tools/asteroid-visibility-study.ts` owns
 * the reproducible comparison.
 */
export function orbitRadius(roll: number, inner: number, outer: number): number {
  if (!Number.isFinite(roll) || roll < 0 || roll > 1) {
    throw new RangeError('orbit roll must be between 0 and 1');
  }
  return Math.pow(inner ** 4 + roll * (outer ** 4 - inner ** 4), 1 / 4);
}

/** The rocks' band, through the shared draw. Byte-identical to what it replaced. */
export const asteroidOrbitRadius = (roll: number): number =>
  orbitRadius(roll, GALAXY.asteroidOrbitMin, GALAXY.asteroidOrbitMax);

/** A lane's arrivals, weighted toward its opening. See `ASTEROID_SHOWER_FRONT_LOAD`. */
export interface AsteroidLaneFrontLoad {
  /** Share of the lane that arrives inside `minutes`. */
  share: number;
  /** Width of the front, in minutes from the lane's start. */
  minutes: number;
}

function appendAsteroidLane(
  asteroids: AsteroidSpec[],
  rng: () => number,
  span: number,
  seed: number,
  count: number,
  indexOffset: number,
  appearsAtOffset = 0,
  frontLoad?: AsteroidLaneFrontLoad,
): void {
  if (count <= 0) return;
  /*
    TWO EVEN SPREADS RATHER THAN ONE, AND THE DRAW ORDER IS UNCHANGED.

    Without a front load this is the single `span / count` interval it always was.
    With one, the lane is split in two at `frontLoad.minutes` and each half is
    spread evenly over its own stretch with the same one-interval jitter — so the
    front is dense and the tail is thin, and neither is a pile at one instant.

    EACH ROCK STILL TAKES EXACTLY THE SAME DRAWS IN THE SAME ORDER, one of them for
    this jitter. That is what lets a front load change WHEN a lane's rocks appear
    without changing which rocks they are, and it is why the option is a schedule
    rather than a different lane builder.
  */
  const front = frontLoad !== undefined && span > frontLoad.minutes
    ? {
        minutes: frontLoad.minutes,
        count: Math.min(count, Math.max(0, Math.round(count * frontLoad.share))),
      }
    : { minutes: 0, count: 0 };
  const frontCount = front.count;
  // Coupled to the count on purpose: a front of zero rocks must not still push the
  // tail five minutes late, which is what an unconditional `front.minutes` would do
  // if a future share ever rounded the front away.
  const frontSpan = frontCount > 0 ? front.minutes : 0;
  const frontInterval = frontCount > 0 ? frontSpan / frontCount : 0;
  const tailCount = count - frontCount;
  const tailInterval = tailCount > 0 ? (span - frontSpan) / tailCount : 0;

  for (let laneIndex = 0; laneIndex < count; laneIndex++) {
    const index = indexOffset + laneIndex;
    const radius = asteroidOrbitRadius(rng());
    const speed =
      GALAXY.asteroidSpeedMin + rng() * (GALAXY.asteroidSpeedMax - GALAXY.asteroidSpeedMin);
    const level = rollLevel(rng());
    const jitter = rng();
    // Written as `slot * interval + jitter * interval` rather than the algebraically
    // equal `(slot + jitter) * interval`: the two differ in the last bit of a float,
    // and the un-front-loaded form has to stay identical to the byte.
    const [slot, interval, from] = laneIndex < frontCount
      ? [laneIndex, frontInterval, appearsAtOffset]
      : [laneIndex - frontCount, tailInterval, appearsAtOffset + frontSpan];
    const appearsAt = from + slot * interval + jitter * interval;
    const life =
      (LEGACY_ASTEROID_GENERATION.lifeHoursMin +
        rng() * (LEGACY_ASTEROID_GENERATION.lifeHoursMax - LEGACY_ASTEROID_GENERATION.lifeHoursMin)) *
      60;

    // Derived pre-hour seasons have no stored snapshot; retain their exact targets.
    const isotope = isotopeProfile(seed, index, appearsAt, LEGACY_ASTEROID_GENERATION.isotope);
    asteroids.push({
      index,
      level,
      ore: LEGACY_ASTEROID_GENERATION.oreByLevel[level] ?? 0,
      crystalShare:
        GALAXY.asteroidCrystalShareMin +
        rng() * (GALAXY.asteroidCrystalShareMax - GALAXY.asteroidCrystalShareMin),
      deuteriumShare: isotope.deuteriumShare,
      isotopeRich: isotope.rich,
      radius,
      // Period follows from the two: speed is chosen for legibility, radius for
      // where in the disc it runs, and the revolution time is whatever that implies.
      period: (2 * Math.PI * radius) / speed,
      phase: rng() * Math.PI * 2,
      // Uniform cos(inclination) makes the orbit normals isotropic. Choosing the
      // angle itself uniformly would crowd orbital planes around the poles.
      inclination: Math.acos(rng() * 2 - 1),
      ascendingNode: rng() * Math.PI * 2,
      speed,
      appearsAt,
      expiresAt: appearsAt + life,
    });
  }
}

const ORE_RESOURCES = ['alloy', 'crystal', 'deuterium'] as const;

/** What one rock's ore weighs against the day's three-resource allowance. */
const oreCost = (rock: AsteroidSpec, ore: number): Resources => ({
  alloy: ore * (1 - rock.crystalShare - rock.deuteriumShare),
  crystal: ore * rock.crystalShare,
  deuterium: ore * rock.deuteriumShare,
});

/** The same sum over a whole lane-day. */
function oreMix(rocks: readonly AsteroidSpec[], oreOf: (rock: AsteroidSpec) => number): Resources {
  const mix: Resources = { alloy: 0, crystal: 0, deuterium: 0 };
  for (const rock of rocks) {
    const cost = oreCost(rock, oreOf(rock));
    for (const resource of ORE_RESOURCES) mix[resource] += cost[resource];
  }
  return mix;
}

/**
 * A DAY'S ROCKS, PAID FOR IN WHOLE PACKETS. Owner instruction, 2026-09-14.
 *
 * THE LEVEL TABLE WAS NEVER THE WHOLE ANSWER, and that is the trap this function
 * exists to close. `GALAXY.asteroidOreByLevel` states five yields and a reader
 * naturally concludes those are the yields; they are not. A season's field is then
 * rescaled to fit `monthlySupply('mining', …)`, and the old rescale was continuous
 * — `floor(ore x factor)` — so a 1,600-unit rock reached the disc holding 337. That
 * is where the twenty- and thirty-unit remainders a player complained about
 * actually came from, and re-typing the table alone would have changed nothing.
 *
 * SO THE BUDGET IS SPENT IN PACKETS RATHER THAN SCALED. Each rock is offered the
 * packets its own level buys at the day's rate, floored to a whole one and never
 * below one, and the running allowance is debited as they are handed out. Three
 * properties follow, and every one of them is a requirement rather than a
 * by-product:
 *
 *   · EVERY YIELD IS A POSITIVE MULTIPLE OF `asteroidOreQuantum`, so the final
 *     Prospector load is never smaller than one ore packet;
 *   · NO DAY EVER OUTSPENDS ITS ALLOWANCE, because the debit is checked before it
 *     is made rather than approximated by a factor — a quantised total can round
 *     UP past a continuous one, which is exactly how a cap gets silently breached;
 *   · IT IS A PURE FUNCTION OF THE LANE, so two processes deriving the same season
 *     key agree to the unit.
 *
 * THE FLOOR AT ONE PACKET IS WHAT KEEPS THE FIELD POPULATED. Flooring alone turns
 * roughly a third of the opening field into zero-ore rows — invisible to every
 * player surface (`oreRemaining > 0`) and therefore a silent thinning of the disc,
 * which is the opposite of what a density increase is for. Measured across twelve
 * seeds and thirty days, the floor never once forces the allowance over: the
 * packets other rocks give up by flooring more than pay for it. The descending
 * clamp below is the guarantee rather than the expectation — it is what makes the
 * cap true by construction on a season where that arithmetic does not hold.
 *
 * ROCKS ARE SERVED IN INDEX ORDER, which is the only order a derived field has.
 * It biases nothing while the allowance covers the day, and on the day it does not
 * it is at least the same bias in every process that derives it.
 */
function quantiseDailyOre(rocks: readonly AsteroidSpec[], budget: Resources): void {
  if (rocks.length === 0) return;
  const quantum = GALAXY.asteroidOreQuantum;
  const demand = oreMix(rocks, (rock) => rock.ore);
  const factor = Math.min(1, ...ORE_RESOURCES.map((resource) =>
    demand[resource] > 0 ? budget[resource] / demand[resource] : 1));
  const left: Resources = { ...budget };
  // A shared allowance is real to within floating-point noise; a rock may not be
  // starved of a packet it can afford by the last bit of a resource share.
  const epsilon = 1e-9;
  for (const rock of rocks) {
    const capacity = Math.max(0, Math.floor(rock.ore / quantum));
    let packets = capacity === 0
      ? 0
      : Math.min(capacity, Math.max(1, Math.floor((rock.ore * factor) / quantum)));
    let spend = oreCost(rock, packets * quantum);
    while (packets > 0
      && ORE_RESOURCES.some((resource) => spend[resource] > left[resource] + epsilon)) {
      packets -= 1;
      spend = oreCost(rock, packets * quantum);
    }
    rock.ore = packets * quantum;
    for (const resource of ORE_RESOURCES) left[resource] -= spend[resource];
  }
}

export function generateAsteroidSchedule(
  rng: () => number,
  span = seasonMinutes,
  seed = 0,
): AsteroidSpec[] {
  const totalCount = Math.round((GALAXY.asteroidSpawnPerHour * span) / 60);
  const establishedCount = Math.min(
    totalCount,
    Math.round((ASTEROID_ESTABLISHED_SPAWN_PER_HOUR * span) / 60),
  );
  const baseCount = Math.min(
    establishedCount,
    Math.round((ASTEROID_BASE_SPAWN_PER_HOUR * span) / 60),
  );
  const asteroids: AsteroidSpec[] = [];

  // Preserve the established 9/hour lane byte-for-byte. Increasing the rate by
  // squeezing one interval would move every live rock and invalidate a player's
  // visual target between two reads. New density is additive instead: the extra
  // lane has its own seed-shifted RNG and receives fresh indices after the stable
  // lane, so later edits to either lane cannot re-roll the other.
  appendAsteroidLane(asteroids, rng, span, seed, baseCount, 0);
  appendAsteroidLane(
    asteroids,
    mulberry32((seed ^ ASTEROID_EXTRA_LANE_SEED) >>> 0),
    span,
    seed,
    establishedCount - baseCount,
    baseCount,
  );

  // Cap the established field against its original 10% allowance, then apply
  // the ore cut. The public monthly allowance is now 15%; the lane ratio keeps
  // the added allowance available for the new lane.
  for (let day = 0; day < MONTHLY_REFERENCE_DAYS; day++) {
    const today = asteroids.filter(r => Math.floor(r.appearsAt / 1440) === day);
    const expandedBudget = monthlySupply('mining', day, GALAXY.asteroidBudgetSeats);
    const budgetScale = GALAXY.asteroidOreBudgetShare
      * ASTEROID_ESTABLISHED_SPAWN_PER_HOUR / GALAXY.asteroidSpawnPerHour;
    const budget = {
      alloy: expandedBudget.alloy * budgetScale,
      crystal: expandedBudget.crystal * budgetScale,
      deuterium: expandedBudget.deuterium * budgetScale,
    };
    quantiseDailyOre(today, budget);
  }

  appendStandingAsteroidIncrease(asteroids, asteroids, span, seed, totalCount - establishedCount);
  return asteroids;
}

/** Append the new standing lane after every established index and cap only that lane. */
function appendStandingAsteroidIncrease(
  target: AsteroidSpec[],
  established: readonly AsteroidSpec[],
  span: number,
  seed: number,
  count: number,
): void {
  const lane: AsteroidSpec[] = [];
  appendAsteroidLane(
    lane,
    mulberry32((seed ^ ASTEROID_INCREASE_LANE_SEED) >>> 0),
    span,
    seed,
    count,
    target.length,
  );

  // The expanded allowance belongs to the expanded lane. Existing rocks keep
  // their cut ore; only the new lane is reduced if its independent draws
  // overshoot the remaining resource mix on a particular day.
  for (let day = 0; day < MONTHLY_REFERENCE_DAYS; day++) {
    const existingToday = established.filter(r => Math.floor(r.appearsAt / 1440) === day);
    const laneToday = lane.filter(r => Math.floor(r.appearsAt / 1440) === day);
    const monthlyBudget = monthlySupply('mining', day, GALAXY.asteroidBudgetSeats);
    const budget = {
      alloy: monthlyBudget.alloy * GALAXY.asteroidOreBudgetShare,
      crystal: monthlyBudget.crystal * GALAXY.asteroidOreBudgetShare,
      deuterium: monthlyBudget.deuterium * GALAXY.asteroidOreBudgetShare,
    };
    const existing = oreMix(existingToday, (rock) => rock.ore);
    quantiseDailyOre(laneToday, {
      alloy: Math.max(0, budget.alloy - existing.alloy),
      crystal: Math.max(0, budget.crystal - existing.crystal),
      deuterium: Math.max(0, budget.deuterium - existing.deuterium),
    });
  }
  target.push(...lane);
}

export interface AsteroidShowerLaneOptions {
  rngForOccurrence?: (occurrence: PlannedGalaxyEvent) => () => number;
  rngForIncreaseOccurrence?: (occurrence: PlannedGalaxyEvent) => () => number;
  span?: number;
}

/**
 * Append one isolated bonus lane per persisted Asteroid Shower occurrence.
 *
 * The input field is never mutated. Every pre-increase index, random draw and
 * opaque id remains stable. The new standing lane is deliberately re-appended
 * after all frozen event lanes, followed by each event's new-rate delta; only
 * those fresh rocks receive fresh indices. A shower's lane contains no spawn at
 * or after `endsAtMinute`, while each generated rock's ordinary lifetime may
 * extend well beyond that boundary.
 *
 * IT IS HANDED THE WHOLE CALENDAR AND TAKES ONLY WHAT IS ITS OWN. D156.
 *
 * This appended a lane for EVERY occurrence it was given, which was correct while
 * the calendar had exactly one kind in it. The moment a second kind exists, that
 * same code turns every trade-ship window into an asteroid shower — and NOTHING
 * WOULD FAIL: the field would simply be denser than the design says, for a reason
 * no test asks about. The filter therefore lives here rather than at the call
 * site, because a call site is a place a rule can be forgotten, and there will be
 * more call sites than there are today.
 *
 * The filter runs BEFORE the sort and before any draw, so the shower lanes take
 * exactly the number of draws in exactly the order they always did and no
 * existing rock id moves.
 */
export function withAsteroidShowerLanes(
  base: readonly AsteroidSpec[],
  occurrences: readonly PlannedGalaxyEvent[],
  isotopeSeed: number,
  options: AsteroidShowerLaneOptions = {},
): AsteroidSpec[] {
  const span = options.span ?? seasonMinutes;
  const establishedCount = Math.round((ASTEROID_ESTABLISHED_SPAWN_PER_HOUR * span) / 60);
  if (base.length < establishedCount) {
    throw new RangeError('Asteroid base field is shorter than the established lane');
  }
  const established = base.slice(0, establishedCount);
  const asteroids = [...established];
  const showers = occurrences
    .filter((occurrence) => occurrence.kind === 'ASTEROID_SHOWER')
    .sort((left, right) => left.sequence - right.sequence);
  const rngForOccurrence = options.rngForOccurrence
    ?? ((occurrence: PlannedGalaxyEvent) =>
      seededFrom('asteroid:shower:v1', isotopeSeed, occurrence.sequence));
  const rngForIncreaseOccurrence = options.rngForIncreaseOccurrence
    ?? ((occurrence: PlannedGalaxyEvent) =>
      seededFrom('asteroid:shower:spawn-increase:v1', isotopeSeed, occurrence.sequence));

  /*
    THE FRONT LOAD IS READ OFF THE OCCURRENCE, NEVER OFF TODAY'S DEFINITION.

    A calendar row carries the version it was dealt under (D149), so a window that
    was planned — or has already opened — under the old shape keeps the arrival
    times its rocks were derived with. That is the whole safety argument: a lane's
    rocks are addressed by index, and moving one that is already in the sky moves a
    claim, a flight and a drawn target with it. `restampFutureOccurrences` is the
    only door onto the new shape, and it refuses a window that has opened.
  */
  const frontLoadFor = (occurrence: PlannedGalaxyEvent): AsteroidLaneFrontLoad | undefined => {
    if (occurrence.definitionVersion < ASTEROID_SHOWER_FRONT_LOAD.fromDefinitionVersion) return undefined;
    if (occurrence.definitionVersion < ASTEROID_SHOWER_FRONT_LOAD.tenMinuteFromDefinitionVersion) {
      return { share: 0.5, minutes: LEGACY_ASTEROID_GENERATION.frontLoadMinutes };
    }
    return { share: ASTEROID_SHOWER_FRONT_LOAD.share, minutes: ASTEROID_SHOWER_FRONT_LOAD.minutes };
  };

  // Recreate every pre-increase shower lane first. This entire prefix is the
  // live field: changing its count would move claims and flights to another rock.
  for (const occurrence of showers) {
    const duration = occurrence.endsAtMinute - occurrence.startsAtMinute;
    const multiplier = occurrence.effect.asteroidSpawnMultiplier;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new RangeError('Asteroid Shower duration must be positive');
    }
    if (!Number.isFinite(multiplier) || multiplier <= 1) {
      throw new RangeError('Asteroid Shower multiplier must be greater than one');
    }
    const count = Math.round(
      ASTEROID_ESTABLISHED_SPAWN_PER_HOUR * (multiplier - 1) * duration / 60,
    );
    appendAsteroidLane(
      asteroids,
      rngForOccurrence(occurrence),
      duration,
      isotopeSeed,
      count,
      asteroids.length,
      occurrence.startsAtMinute,
      frontLoadFor(occurrence),
    );
  }

  // The standing increase comes after every old event index, even though its
  // appearances span the whole season. Index order is identity, not chronology.
  const totalBaseCount = Math.round((GALAXY.asteroidSpawnPerHour * span) / 60);
  appendStandingAsteroidIncrease(
    asteroids,
    established,
    span,
    isotopeSeed,
    totalBaseCount - establishedCount,
  );

  // Add only the delta that turns each old event total into the new-rate total.
  // These lanes are also last, so resizing them cannot renumber an old event.
  for (const occurrence of showers) {
    const duration = occurrence.endsAtMinute - occurrence.startsAtMinute;
    const multiplier = occurrence.effect.asteroidSpawnMultiplier;
    const establishedBonus = Math.round(
      ASTEROID_ESTABLISHED_SPAWN_PER_HOUR * (multiplier - 1) * duration / 60,
    );
    const expandedBonus = Math.round(
      GALAXY.asteroidSpawnPerHour * (multiplier - 1) * duration / 60,
    );
    appendAsteroidLane(
      asteroids,
      rngForIncreaseOccurrence(occurrence),
      duration,
      isotopeSeed,
      expandedBonus - establishedBonus,
      asteroids.length,
      occurrence.startsAtMinute,
      frontLoadFor(occurrence),
    );
  }
  return asteroids;
}

/** Is this rock in the disc at this instant? */
export const asteroidActive = (a: AsteroidSpec, minutes: number): boolean =>
  minutes >= a.appearsAt && minutes < a.expiresAt;

/**
 * Asteroid position is a pure function of the clock — never stored, never
 * simulated. This is what makes a living galaxy cost zero server work and zero
 * realtime bandwidth.
 *
 * Deliberately NOT clamped to the rock's lifetime: the solver evaluates it at
 * candidate times and then checks the answer lands inside the rock's life.
 * Callers that need "is it there" ask `asteroidActive`.
 */
export function orbitPosition(o: OrbitElements, minutes: number): Vec3 {
  const theta = o.phase + (2 * Math.PI * minutes) / o.period;
  const cosTheta = Math.cos(theta);
  const sinTheta = Math.sin(theta);
  const cosNode = Math.cos(o.ascendingNode);
  const sinNode = Math.sin(o.ascendingNode);
  const cosInclination = Math.cos(o.inclination);
  const sinInclination = Math.sin(o.inclination);
  return {
    x: o.radius * (cosNode * cosTheta - sinNode * sinTheta * cosInclination),
    y: o.radius * sinTheta * sinInclination,
    z: o.radius * (sinNode * cosTheta + cosNode * sinTheta * cosInclination),
  };
}

/** One rock's point on its own circle. The shared trig, nothing added. */
export const asteroidPosition = (a: AsteroidSpec, minutes: number): Vec3 =>
  orbitPosition(a, minutes);

const TAU = Math.PI * 2;
const CONTACT_EPSILON = 1e-10;

/**
 * A BODY ON A CLOSED ORBIT WITH A LIFE. A rock, and since D158 a pirate.
 *
 * The discovery solve below is pure geometry — a circle, a sphere and a window —
 * and knows nothing about ore or crews. Naming the shape is what lets the pirate
 * lane share the exact maths rather than grow a second copy that drifts: the
 * failure this project has shipped before is two answers to one question, not one
 * answer used twice.
 */
export interface OrbitingBody extends OrbitElements {
  /** Minutes since season start. */
  appearsAt: number;
  /** Minutes since season start. It is gone after this. */
  expiresAt: number;
}

/** Squared distance without allocating the body's current point twice. */
function orbitDistanceSquared(a: OrbitingBody, at: Vec3, minutes: number): number {
  const point = orbitPosition(a, minutes);
  const dx = point.x - at.x;
  const dy = point.y - at.y;
  const dz = point.z - at.z;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * First exact instant a circular 3B orbit enters one spherical sensor epoch.
 *
 * The orbit is resolved analytically, not sampled. Sampling can miss a tangent or
 * a short pass and makes discovery depend on a server tick; the dot product below
 * reduces sphere contact to one cosine interval per revolution.
 */
export function firstOrbitSensorContact(
  asteroid: OrbitingBody,
  epoch: SensorEpoch,
  fromMinutes: number,
  toMinutes: number,
): number | null {
  if (
    !Number.isFinite(fromMinutes)
    || !Number.isFinite(toMinutes)
    || !Number.isFinite(epoch.startsAt)
    || !Number.isFinite(epoch.reach)
    || epoch.reach <= 0
    || !Number.isFinite(asteroid.period)
    || asteroid.period <= 0
    || !Number.isFinite(asteroid.radius)
    || asteroid.radius <= 0
    || toMinutes <= fromMinutes
  ) return null;

  const start = Math.max(fromMinutes, epoch.startsAt, asteroid.appearsAt);
  const epochEnd = epoch.endsAt ?? Infinity;
  const end = Math.min(toMinutes, epochEnd, asteroid.expiresAt);
  if (!Number.isFinite(start) || end < start) return null;
  if (start >= epochEnd || start >= asteroid.expiresAt) return null;

  const reachSquared = epoch.reach * epoch.reach;
  if (orbitDistanceSquared(asteroid, epoch.at, start) <= reachSquared + CONTACT_EPSILON) {
    return start;
  }

  const cosNode = Math.cos(asteroid.ascendingNode);
  const sinNode = Math.sin(asteroid.ascendingNode);
  const cosInclination = Math.cos(asteroid.inclination);
  const sinInclination = Math.sin(asteroid.inclination);
  // Unit basis of the orbit plane: p(theta) = radius * (u cos + v sin).
  const dotU = epoch.at.x * cosNode + epoch.at.z * sinNode;
  const dotV = epoch.at.x * (-sinNode * cosInclination)
    + epoch.at.y * sinInclination
    + epoch.at.z * (cosNode * cosInclination);
  const amplitude = Math.hypot(dotU, dotV);
  const centreSquared = epoch.at.x ** 2 + epoch.at.y ** 2 + epoch.at.z ** 2;
  const threshold = (
    asteroid.radius ** 2 + centreSquared - reachSquared
  ) / (2 * asteroid.radius);

  if (amplitude <= CONTACT_EPSILON || threshold > amplitude + CONTACT_EPSILON) return null;
  // The entire orbit is enclosed. The start check above would normally catch it;
  // retaining this branch makes the floating-point boundary explicit.
  if (threshold <= -amplitude + CONTACT_EPSILON) return start;

  const halfWidth = Math.acos(Math.max(-1, Math.min(1, threshold / amplitude)));
  const centreAngle = Math.atan2(dotV, dotU);
  const entryAngle = centreAngle - halfWidth;
  const angularSpeed = TAU / asteroid.period;
  const startAngle = asteroid.phase + angularSpeed * start;
  const revolutions = Math.ceil((startAngle - entryAngle) / TAU - CONTACT_EPSILON);
  const candidateAngle = entryAngle + Math.max(0, revolutions) * TAU;
  const candidate = (candidateAngle - asteroid.phase) / angularSpeed;

  if (candidate < start - CONTACT_EPSILON || candidate > end + CONTACT_EPSILON) return null;
  if (candidate >= epochEnd - CONTACT_EPSILON || candidate >= asteroid.expiresAt - CONTACT_EPSILON) {
    return null;
  }
  return Math.max(start, candidate);
}

/**
 * First contact already earned by this commander while the body still exists.
 *
 * PERMANENT BY CONSTRUCTION: it asks whether the orbit has EVER been inside one of
 * this commander's posts, so nothing that happens later — the body flying on, the
 * post being upgraded, the world being lost — can take the discovery back. Both
 * lanes rest on that: a rock stays mineable (D143) and, since D158, a pirate stays
 * on the disc (`pirateDiscoveredAt`).
 */
export function orbitDiscoveredAt(
  asteroid: OrbitingBody,
  epochs: readonly SensorEpoch[],
  nowMinutes: number,
): number | null {
  if (!Number.isFinite(nowMinutes) || nowMinutes < asteroid.appearsAt || nowMinutes >= asteroid.expiresAt) {
    return null;
  }
  let first: number | null = null;
  for (const epoch of epochs) {
    const found = firstOrbitSensorContact(
      asteroid,
      epoch,
      Math.max(asteroid.appearsAt, epoch.startsAt),
      Math.min(nowMinutes, epoch.endsAt ?? nowMinutes) + CONTACT_EPSILON,
    );
    if (found !== null && found <= nowMinutes + CONTACT_EPSILON && (first === null || found < first)) {
      first = found;
    }
  }
  return first;
}

/** Next contact the current/future sensor epochs will earn, excluding known rocks. */
export function nextAsteroidDiscoveryAt(
  asteroids: readonly OrbitingBody[],
  epochs: readonly SensorEpoch[],
  nowMinutes: number,
): number | null {
  if (!Number.isFinite(nowMinutes) || epochs.length === 0) return null;
  let next: number | null = null;
  for (const asteroid of asteroids) {
    if (asteroid.expiresAt <= nowMinutes || orbitDiscoveredAt(asteroid, epochs, nowMinutes) !== null) {
      continue;
    }
    for (const epoch of epochs) {
      const found = firstOrbitSensorContact(
        asteroid,
        epoch,
        Math.max(nowMinutes, epoch.startsAt, asteroid.appearsAt),
        Math.min(epoch.endsAt ?? asteroid.expiresAt, asteroid.expiresAt),
      );
      if (found !== null && found >= nowMinutes && (next === null || found < next)) next = found;
    }
  }
  return next;
}

/** Every rock in the disc right now, in stable index order. */
export const activeAsteroids = (
  asteroids: readonly AsteroidSpec[],
  minutes: number,
): AsteroidSpec[] => asteroids.filter((a) => asteroidActive(a, minutes));

export interface Interception {
  /** Minutes from now until the two meet. Fractional — the meeting is exact. */
  flightMinutes: number;
  /** Minutes since season start at which they meet. */
  meetsAtMinutes: number;
  /** Where. The craft flies a straight line from its planet to this point. */
  at: Vec3;
}

/** Bisection reaches floating-point precision even for a season-long bracket. */
const REFINE = 60;

/**
 * WHERE TO AIM.
 *
 * A Prospector does not chase an asteroid; it flies to the place the asteroid WILL
 * BE, and the two arrive together. That is the whole of D19's "interception is
 * exact", and getting it right is what stops a mining run looking like a craft
 * sliding along behind a rock it never touches.
 *
 * THE EQUATION. Flight time obeys the game's own travel rule, so a meeting is any
 * delta where the time to fly to the rock's future position equals that delta:
 *
 *     f(d) = |A(now + d) - P| * factor / hullSpeed  -  d  =  0
 *
 * WHY THIS IS SOLVED NUMERICALLY AND NOT IN CLOSED FORM. On a straight-line path
 * `A` is linear and this collapses to a quadratic — which is how it was written
 * first, and it is genuinely neater. The cost was that a quadratic only has a
 * usable root when the craft is FASTER than the rock, which forced asteroid speeds
 * down until the field stopped visibly moving. On a circular orbit `A` is
 * trigonometric and there is no closed form, but the rock RETURNS: `f` changes
 * sign once per revolution, so a meeting exists for a craft of any speed. Trading
 * an elegant formula for a few hundred additions bought the motion back.
 *
 * A fixed time scan is unsafe when the target is faster: a whole reachable pass
 * can fit between samples. The old 0.2-minute scan turned a 4.7-second pirate
 * interception into 44.78 minutes. Instead, partition the squared equation at
 * ALL its extrema using the analytic second derivative below, then find the
 * first root. This also handles a tangent and a target already at the origin.
 */
export function interceptOrbit(
  from: Vec3,
  hullSpeed: number,
  orbit: OrbitElements,
  expiresAt: number,
  nowMinutes: number,
): Interception | null {
  if (!Number.isFinite(hullSpeed) || hullSpeed <= 0
    || !Number.isFinite(orbit.period) || orbit.period <= 0
    || !Number.isFinite(expiresAt) || !Number.isFinite(nowMinutes)) return null;
  const positionAt = (minutes: number): Vec3 => orbitPosition(orbit, minutes);

  /**
   * Time to fly to where the rock is at `now + delta`, minus delta.
   *
   * Reads `travelExact` rather than re-deriving the trip, so the moment this
   * solves for is the moment the craft actually arrives. The two used to be
   * written out separately and drifted by up to a minute — enough for a craft to
   * sit at the meeting point waiting for a rock that had not got there yet.
   *
   * IT USED TO READ A MINING-ONLY COPY OF THAT FUNCTION, because a drill paid a
   * smaller launch overhead than a warship (D48). D121 removed the overhead from
   * every craft, so there is one function again and the hazard that made the copy
   * necessary is gone with it. The LEAD is not: the rock moves for the whole
   * flight, which is what makes this a solve rather than a straight line — the
   * overhead only ever widened the angle, and `invariants.test.ts` still sweeps
   * the generated field to prove every rock stays reachable.
   */
  const f = (delta: number): number =>
    travelExact(distance(from, positionAt(nowMinutes + delta)), hullSpeed) - delta;

  // Never search past the target's own life: a meeting after it has gone is not one.
  const horizon = expiresAt - nowMinutes;
  if (horizon <= 0) return null;

  const meeting = (delta: number): Interception | null => {
    const meets = nowMinutes + delta;
    return meets >= expiresAt ? null : {
      flightMinutes: delta, meetsAtMinutes: meets, at: positionAt(meets),
    };
  };
  if (f(0) === 0) return meeting(0);

  /*
   * g(t) = |A(now+t)-P|² - (s*t)² has the same roots/sign as f for t >= 0.
   * On a circle: g = C - B*cos(theta+w*t) - s²*t².
   * Thus g'' = B*w²*cos(theta+w*t) - 2*s² has ANALYTIC roots. Between
   * those roots g' is monotone, so bisecting it finds every extremum of g.
   * Between the extrema g is monotone: the first reachable endpoint brackets
   * the first meeting, even when an entire close pass lasts under 12 seconds.
   * Orbit elements are required internally; pirates still never publish them.
   */
  const speed = 1 / travelExact(1, hullSpeed);
  const angularSpeed = TAU / orbit.period;
  const cosNode = Math.cos(orbit.ascendingNode);
  const sinNode = Math.sin(orbit.ascendingNode);
  const dotU = from.x * cosNode + from.z * sinNode;
  const dotV = (-from.x * sinNode + from.z * cosNode) * Math.cos(orbit.inclination)
    + from.y * Math.sin(orbit.inclination);
  const amplitude = 2 * orbit.radius * Math.hypot(dotU, dotV);
  const theta = (orbit.phase + angularSpeed * nowMinutes - Math.atan2(dotV, dotU)) % TAU;
  const derivative = (t: number): number =>
    amplitude * angularSpeed * Math.sin(theta + angularSpeed * t) - 2 * speed * speed * t;
  // Past this time the expanding reachable sphere encloses the entire orbit.
  // Leave numerical room at the geometric bound: at the exact radius a last-bit
  // distance error can otherwise reject a valid centre-to-orbit rendezvous.
  const end = Math.min(horizon, (orbit.radius + Math.hypot(from.x, from.y, from.z)) / speed * (1 + 1e-12));
  const inflections = [0, end];
  const ratio = 2 * speed * speed / (amplitude * angularSpeed * angularSpeed);
  if (ratio < 1) {
    const angle = Math.acos(ratio);
    for (const base of [-angle, angle]) {
      const first = Math.ceil((theta - base) / TAU);
      const last = Math.floor((theta + angularSpeed * end - base) / TAU);
      for (let lap = first; lap <= last; lap++) {
        const t = (base + lap * TAU - theta) / angularSpeed;
        if (t > 0 && t < end) inflections.push(t);
      }
    }
  }
  inflections.sort((a, b) => a - b);
  const extrema = [end];
  for (let i = 1; i < inflections.length; i++) {
    let lo = inflections[i - 1]!;
    let hi = inflections[i]!;
    const left = derivative(lo);
    const right = derivative(hi);
    if (left === 0) extrema.push(lo);
    if (right === 0) extrema.push(hi);
    if ((left < 0 && right > 0) || (left > 0 && right < 0)) {
      for (let j = 0; j < REFINE; j++) {
        const mid = (lo + hi) / 2;
        if ((derivative(mid) > 0) === (left > 0)) lo = mid;
        else hi = mid;
      }
      extrema.push((lo + hi) / 2);
    }
  }
  extrema.sort((a, b) => a - b);
  const roundoff = 32 * Number.EPSILON * (1 + Math.abs(nowMinutes)
    + travelExact(orbit.radius + Math.hypot(from.x, from.y, from.z), hullSpeed));
  let last = 0;
  for (const delta of extrema) {
    const residual = f(delta);
    // A tangent need not change sign. Only an INTERNAL extremum may use this
    // floating-point tolerance; never turn expiry or the launch into a meeting.
    if (delta > 0 && delta < end && residual > 0 && residual <= roundoff) return meeting(delta);
    if (residual <= 0) {
      let lo = last;
      let hi = delta;
      for (let j = 0; j < REFINE; j++) {
        const mid = (lo + hi) / 2;
        if (f(mid) > 0) lo = mid;
        else hi = mid;
      }
      return meeting(hi);
    }
    last = delta;
  }
  return null;
}

/**
 * WHERE TO AIM AT ONE ROCK. The shared solver, handed this rock's own orbit.
 *
 * This used to BE the solver. D150 needed the identical answer for a moving
 * pirate, and a second copy of the root solve is precisely the failure this
 * project has already shipped and named — a rule honoured in one place and
 * forgotten in the other. `interception.test.ts` and the generated-field sweep in
 * `invariants.test.ts` were run unchanged either side of the extraction, which is
 * the only proof that mattered.
 */
export const interceptAsteroid = (
  from: Vec3,
  hullSpeed: number,
  asteroid: AsteroidSpec,
  nowMinutes: number,
): Interception | null =>
  interceptOrbit(
    from,
    hullSpeed,
    asteroid,
    asteroid.expiresAt,
    nowMinutes,
  );

export interface OreClaim {
  /** Ore units taken out of the rock. */
  taken: number;
  alloy: number;
  crystal: number;
  deuterium: number;
  /** What is left in the rock afterwards. Zero means it is mined out. */
  remaining: number;
}

/**
 * Take what the hold can carry, and no more.
 *
 * First craft to arrive gets first call on the ore; a later one takes whatever is
 * left; one that finds nothing takes nothing and goes home empty. That is the
 * whole race, and it is decided by arrival time alone — there is no dwell time at
 * the rock, so nobody can be beaten by a craft that arrived after them.
 */
export function claimOre(
  remaining: number,
  hold: number,
  crystalShare: number,
  deuteriumShare: number,
): OreClaim {
  const taken = Math.max(0, Math.min(remaining, hold));
  // A rock's independently seeded Crystal seam stays the same when it is isotope
  // rich. Deuterium replaces the ordinary Alloy body, never the Crystal that
  // makes the research path reachable. The generated maxima (65% + 25%) leave
  // at least 10% Alloy. The clamps also keep this shared primitive conservative
  // if a malformed caller ever supplies shares outside the generated range.
  const crystal = Math.max(0, Math.min(taken, Math.floor(taken * crystalShare)));
  const deuterium = Math.max(
    0,
    Math.min(taken - crystal, Math.floor(taken * deuteriumShare)),
  );
  return {
    taken,
    alloy: taken - crystal - deuterium,
    crystal,
    deuterium,
    remaining: Math.max(0, remaining - taken),
  };
}

/**
 * What a mining craft can do, given what is in orbit. D25.
 *
 * One satellite lifts the whole squadron at once — that is the Derrick's entire
 * job, and it is why it is worth a slot against production or fleet speed.
 */
export const prospectorSpeed = (orbit: SatelliteSet, rulesetVersion: number): number =>
  PROSPECTOR.speed * (baseApplies(rulesetVersion) ? BASE_PACE.prospectorSpeed : 1) * drillSpeedMult(orbit);

/**
 * Return speed for a mining craft (`prospectorReturnFactor`: half in a live galaxy, full in a base-season one).
 *
 * One definition, because three processes have to agree on it: the server writes
 * `homeAt` from it, every consumer — the owner's craft, the public contact, the
 * scheduled return — reads that stored instant rather than recomputing, and the
 * simulator has to price the same trip or it models a game we do not ship.
 *
 * A Derrick still lifts it: the multiplier is applied to the lifted speed rather
 * than to the base, so upgrading orbit shortens both legs in the same proportion.
 */
export const prospectorReturnSpeed = (orbit: SatelliteSet, laden: boolean, rulesetVersion: number): number =>
  prospectorSpeed(orbit, rulesetVersion) * (laden ? prospectorReturnFactor(rulesetVersion) : 1);

/** The share of its outbound speed a laden craft keeps on the way home in this galaxy. */
export const prospectorReturnFactor = (rulesetVersion: number): number =>
  baseApplies(rulesetVersion) ? BASE_PACE.prospectorReturnSpeedFactor : PROSPECTOR.returnSpeedFactor;

/** A probe's speed in this galaxy, before research. */
export const probeSpeed = (rulesetVersion: number): number =>
  PROBE.speed * (baseApplies(rulesetVersion) ? BASE_PACE.probeSpeed : 1);

/**
 * What one mining craft carries home. T8.
 *
 * Hardware and technique, multiplied: a Derrick lifts every craft the player owns
 * and the research lifts every craft they will ever own. See `prospectorHoldMult`
 * for why the two compound rather than share.
 */
export const prospectorHold = (orbit: SatelliteSet, tech: TechLevels, baseDockLevel?: number): number =>
  baseDockLevel !== undefined
    ? baseProspectorHold(baseDockLevel)
    : PROSPECTOR.hold * drillHoldMult(orbit) * prospectorHoldMult(tech);

/**
 * WAS THIS TRIP TOO SHORT TO HAVE COST ANYTHING? D183.
 *
 * Every brake on mining is written against a DISTANCE — `returnSpeedFactor` scales
 * one, a flight bay is held for the length of one, and `PROSPECTOR.max` rations
 * craft that are away for one. A raid resolved over the commander's own world
 * leaves its wreckage at that world, so a salvage run's leg is zero units and all
 * three evaluate to nothing. This is the predicate that notices.
 *
 * THE OUTBOUND LEG, because that is the trip the player chose; the way home is
 * priced from the same distance, so measuring both would be measuring one fact
 * twice. A leg that is not a number is not short — a missing figure must never
 * become a lockout.
 */
export const shortProspectorTrip = (outboundMinutes: number): boolean =>
  Number.isFinite(outboundMinutes) && outboundMinutes < PROSPECTOR.shortTripMinutes;

/**
 * WHEN CRAFT THAT LANDED FROM A SHORT DEBRIS TRIP MAY LAUNCH AGAIN. Asteroid
 * runs never earn a cooldown, regardless of distance (owner correction, 2026-09-13).
 *
 * AN INSTANT RATHER THAN A DURATION, like every other clock here: the client draws
 * countdowns against `serverNow()` (D51), and a duration would have to be re-based
 * by whoever received it — which is how two surfaces start disagreeing about the
 * same wait.
 *
 * Null on anything that is not a pair of finite numbers. A NaN in a timestamp
 * renders as a countdown that never ends, and this function is read on both sides
 * of the wire.
 */
export const prospectorReadyAt = (
  outboundMinutes: number,
  homeAtMs: number,
  targetKind: 'asteroid' | 'debris',
): number | null =>
  targetKind === 'debris' && shortProspectorTrip(outboundMinutes) && Number.isFinite(homeAtMs)
    ? homeAtMs + PROSPECTOR.shortTripCooldownMinutes * 60_000
    : null;

/** Independent landed batches; resting craft cannot be spent, fresh craft can. */
export function prospectorAvailability(
  homeCraft: number,
  cooldowns: readonly { craft: number; readyAtMs: number }[],
  nowMs: number,
): { available: number; readyAtMs: number | null } {
  let resting = 0;
  let readyAtMs: number | null = null;
  for (const cooldown of cooldowns) {
    if (cooldown.readyAtMs <= nowMs) continue;
    resting += cooldown.craft;
    readyAtMs = readyAtMs === null ? cooldown.readyAtMs : Math.min(readyAtMs, cooldown.readyAtMs);
  }
  return { available: Math.max(0, homeCraft - resting), readyAtMs };
}

/**
 * A joining player takes the free slot furthest from everyone already placed, so
 * the galaxy fills outward evenly rather than clustering by join order.
 */
export function pickSpawnSlot(
  slots: readonly PlanetSlot[],
  occupied: ReadonlySet<number>,
): PlanetSlot | null {
  let best: PlanetSlot | null = null;
  let bestScore = -1;

  for (const slot of slots) {
    if (occupied.has(slot.index)) continue;
    if (occupied.size === 0) return slot;

    let nearest = Infinity;
    for (const other of slots) {
      if (!occupied.has(other.index)) continue;
      nearest = Math.min(nearest, distance(slot, other));
    }
    if (nearest > bestScore) {
      bestScore = nearest;
      best = slot;
    }
  }
  return best;
}

/** Slots within `minutes` of `from`, at a given fleet speed. Someone's practical world. */
export function neighboursWithin(
  from: PlanetSlot,
  slots: readonly PlanetSlot[],
  maxDistance: number,
): PlanetSlot[] {
  return slots
    .filter((s) => s.index !== from.index && distance(from, s) <= maxDistance)
    .sort((a, b) => distance(from, a) - distance(from, b));
}

/* ── wreckage ───────────────────────────────────────────────── */

/**
 * What is left of a debris field right now. D32.
 *
 * Derived from the initial amount, the clock and what has already been carried
 * off — nothing about a field's current value is stored (A5). Decay is linear and
 * applies to the ORIGINAL pile rather than to the remainder, so a field is worth
 * exactly nothing at `DEBRIS.decayMinutes` however much of it was taken early.
 */
export function debrisRemaining(
  initial: number,
  taken: number,
  ageMinutes: number,
): number {
  if (initial <= 0) return 0;
  const left = 1 - ageMinutes / DEBRIS.decayMinutes;
  if (left <= 0) return 0;
  return Math.max(0, initial * left - taken);
}

/** Whether a field is still worth flying to. */
export const debrisAlive = (
  alloy: number,
  crystal: number,
  deuterium: number,
  takenAlloy: number,
  takenCrystal: number,
  takenDeuterium: number,
  ageMinutes: number,
): boolean =>
  debrisRemaining(alloy, takenAlloy, ageMinutes) +
    debrisRemaining(crystal, takenCrystal, ageMinutes) +
    debrisRemaining(deuterium, takenDeuterium, ageMinutes) >
  1;

/**
 * How much of a wreck field one trip takes.
 *
 * The same first-come-first-served shape as `claimOre`: whoever arrives takes what
 * their hold allows, and a later arrival gets whatever is left. Split across the
 * two piles in proportion to what is actually there, so a crystal-rich wreck
 * comes home crystal-rich.
 */
export function claimDebris(
  alloyLeft: number,
  crystalLeft: number,
  deuteriumLeft: number,
  hold: number,
): { alloy: number; crystal: number; deuterium: number } {
  const total =
    Math.max(0, alloyLeft) + Math.max(0, crystalLeft) + Math.max(0, deuteriumLeft);
  if (total <= 0 || hold <= 0) return { alloy: 0, crystal: 0, deuterium: 0 };
  const factor = Math.min(1, hold / total);
  return {
    alloy: Math.floor(Math.max(0, alloyLeft) * factor),
    crystal: Math.floor(Math.max(0, crystalLeft) * factor),
    deuterium: Math.floor(Math.max(0, deuteriumLeft) * factor),
  };
}
