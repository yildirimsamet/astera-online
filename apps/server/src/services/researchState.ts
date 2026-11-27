import { and, eq, sql } from 'drizzle-orm';
import {
  DEUTERIUM,
  moonsEnabled,
  RESEARCH_PROJECT_IDS,
  RESEARCH_PROJECTS,
  researchAvailable,
  type ResearchProjectId,
  type TechLevels,
  researchOfferedInRuleset,
  researchPrerequisiteMet,
  shipDamageApplies,
} from '@astera/rules';
import { atMinute } from '../clock.js';
import type { Queryable } from '../db/client.js';
import { battleReports, buildings, planets, playerResearch } from '../db/schema.js';
import type { LockedPlanet } from './planet.js';
import { monumentRadiationStart } from './monumentRadiation.js';

/**
 * WHAT THIS COMMANDER HOLDS, AND HOW FAR UP EACH LADDER. T7.
 *
 * Keyed on the PLAYER. It used to be keyed on the planet, which was tolerable
 * while every project was a one-off permission and became a regression the moment
 * one carried a level: a commander with three colonies would buy the same ladder
 * four times, and "micromanagement grows" is the first signal on the list the
 * design says to fix.
 *
 * A missing entry is level 0. Nothing stores a zero.
 */
export type ResearchLevels = ReadonlyMap<ResearchProjectId, number>;

/**
 * The same levels as a plain record, which is the shape every EFFECT reads. T8.
 *
 * `researchLevels` hands back a Map because the build queue projects into it; the
 * rules package takes `TechLevels`. One converter rather than two storage shapes,
 * so there is never a question of which one an effect is looking at.
 */
export const asTech = (levels: ReadonlyMap<ResearchProjectId, number>): TechLevels =>
  Object.fromEntries(levels);

/**
 * THE COMMAND CORE RESEARCH IS GATED AND TIMED BY: THE CAPITAL'S. D209, owner instruction.
 *
 * Research belongs to the commander (T7/D134), and so does the development that
 * unlocks it. It read the FUNDING world's Core, which let a commander whose own
 * capital was Core 5 order a Core-12 project — and order everything faster — from
 * a Core 8 world a garrison fight had handed them. The world that funds an order
 * still pays for it; the Core that gates and times it is the one the commander
 * built. Zero when the commander somehow holds no capital, which gates everything.
 */
export async function researchCoreLevel(db: Queryable, playerId: string): Promise<number> {
  const [row] = await db
    .select({ level: buildings.level })
    .from(planets)
    .innerJoin(buildings, and(eq(buildings.planetId, planets.id), eq(buildings.type, 'CORE')))
    .where(and(eq(planets.controllerPlayerId, playerId), eq(planets.kind, 'CAPITAL')))
    .limit(1);
  return row?.level ?? 0;
}

/** Everything this commander has researched, ready for an effect function. */
export async function techOf(db: Queryable, playerId: string): Promise<TechLevels> {
  return asTech(await researchLevels(db, playerId));
}

export async function researchLevels(
  db: Queryable,
  playerId: string,
): Promise<Map<ResearchProjectId, number>> {
  const rows = await db
    .select({ projectId: playerResearch.projectId, level: playerResearch.level })
    .from(playerResearch)
    .where(eq(playerResearch.playerId, playerId));
  return new Map(rows.map((row) => [row.projectId, row.level]));
}

/** Does this commander hold the project at all — the question a permission asks. */
export async function hasResearch(
  db: Queryable,
  playerId: string,
  projectId: ResearchProjectId,
): Promise<boolean> {
  const [row] = await db
    .select({ level: playerResearch.level })
    .from(playerResearch)
    .where(
      and(
        eq(playerResearch.playerId, playerId),
        eq(playerResearch.projectId, projectId),
      ),
    )
    .limit(1);
  return (row?.level ?? 0) > 0;
}

/**
 * Everything the owner may know about the frontier. D93–D95, moved to the
 * commander by T7.
 *
 * No discovery flag is stored. The isotope project is revealed by the shared
 * season clock; Dense Fuel Cells is revealed by a real cargo-limited raid after
 * its prerequisite is complete. That keeps research attached to PvP instead of
 * becoming a detached checklist — and both reads were ALREADY keyed on the
 * attacking commander, so a rung opened by a raid flown from one world has always
 * been open on every world. Moving the completions to the player is what finally
 * makes the two halves agree.
 */
export async function researchView(
  db: Queryable,
  planet: LockedPlanet,
  projectedLevels: ResearchLevels = new Map(),
) {
  return buildResearchView(planet, await loadResearchViewData(db, planet.playerId), projectedLevels);
}

/** What a commander's own raids have found: the two battle-found Frontier rungs. */
export interface ResearchInsight { cargo: boolean; shield: boolean }

/**
 * Whether any report filed with this commander as the attacker was cargo-limited
 * (Dense Fuel Cells), and whether any had a shield absorb at least
 * `graviticDiscoveryShieldShare` of the attack's damage (Gravitic Charges). One
 * statement; each report's round damage is summed once (F1.8 Q5).
 */
export async function loadResearchInsight(db: Queryable, playerId: string): Promise<ResearchInsight> {
  const [row] = await db.select({
    cargo: sql<boolean>`exists (select 1 from ${battleReports}
      where ${battleReports.attackerPlayerId} = ${playerId} and ${battleReports.cargoLimited})`,
    shield: sql<boolean>`exists (select 1 from ${battleReports}
      where ${battleReports.attackerPlayerId} = ${playerId} and ${battleReports.shieldAbsorbed} > 0
        and (select total > 0 and ${battleReports.shieldAbsorbed} >= total * ${DEUTERIUM.graviticDiscoveryShieldShare}
          from (select coalesce(sum((round ->> 'attackerDamage')::double precision), 0) as total
            from jsonb_array_elements(${battleReports.rounds}) as round) as damage))`,
  }).from(sql`(select 1) as one`);
  return { cargo: row?.cargo ?? false, shield: row?.shield ?? false };
}

/**
 * Commander-scoped facts; reuse only within the current response snapshot. A read
 * may pass the remembered insight (`Projections.researchInsight`, F1.8 C5); a
 * command reads it here.
 */
export async function loadResearchViewData(db: Queryable, playerId: string,
  insight: (playerId: string) => Promise<ResearchInsight> = id => loadResearchInsight(db, id)) {
  const [rows, found] = await Promise.all([
    db
      .select({
        projectId: playerResearch.projectId,
        level: playerResearch.level,
        completedAt: playerResearch.completedAt,
      })
      .from(playerResearch)
      .where(eq(playerResearch.playerId, playerId)),
    insight(playerId),
  ]);
  return { rows, insight: found };
}

export function buildResearchView(
  planet: LockedPlanet,
  data: Awaited<ReturnType<typeof loadResearchViewData>>,
  projectedLevels: ResearchLevels = new Map(),
) {
  const { rows, insight } = data;
  const completedAt = new Map(rows.map((row) => [row.projectId, row.completedAt]));
  const held = new Map(rows.map((row) => [row.projectId, row.level]));
  /** Held, plus whatever the construction queue ahead of this order will finish. */
  const queued = new Map(held);
  for (const [id, level] of projectedLevels) {
    queued.set(id, Math.max(queued.get(id) ?? 0, level));
  }
  const graviticInsight = insight.shield;

  const discoveredWith = (
    id: ResearchProjectId,
    levels: ReadonlyMap<ResearchProjectId, number>,
  ): boolean => {
    const done = (project: ResearchProjectId): boolean => (levels.get(project) ?? 0) > 0;
    /*
      DISCOVERY IS A FRONTIER CONCEPT, AND ONLY THE FRONTIER THREE HAVE ONE.

      The three are FOUND — by the season clock, by a cargo-limited raid, by a shield
      that held — which is the mechanism that keeps research attached to PvP.
      Everything else is simply THERE, and what stands in front of it is its own
      declared `prerequisite` and `availableAtMinutes`, checked separately below.

      THIS WAS A FALL-THROUGH, AND IT COST TEN PROJECTS. The last branch used to be
      the Death Star Protocol's rule — Gravitic Charges held, and the War act open —
      written when those four ids were the whole enum. Every id added after it
      inherited that rule silently: all three economy ladders, all five doctrines,
      and both strategic projects. Their own declarations say `availableAtMinutes:
      0` and `prerequisite: null`, and T8's docblock says in as many words that they
      are "open from the first minute like the refinery: they are not Frontier
      content". A brand new commander could research exactly one of fifteen.

      The strategic pair is DISCOVERED and still shut, which is a different sentence
      from "not discovered" and the one its card has to be able to say: the War act
      has not opened, or Gravitic Charges is not held yet.
    */
    switch (id) {
      case 'ISOTOPE_SPECTROMETRY':
        return researchAvailable(id, planet.nowMinutes);
      case 'DENSE_FUEL_CELLS':
        return done('ISOTOPE_SPECTROMETRY') && insight.cargo;
      case 'GRAVITIC_CHARGES':
        return done('ISOTOPE_SPECTROMETRY') && graviticInsight;
      default:
        return true;
    }
  };

  /*
    INDUSTRIAL MAKES THE REPAIR STATION CHEAPER, AND A SEASON DEALT BEFORE THE STATION
    HAS NONE. It is not listed there at all, so it can be neither shown nor bought.
  */
  const offered = RESEARCH_PROJECT_IDS.filter((id) =>
    (id !== 'INDUSTRIAL' || shipDamageApplies(planet.rulesetVersion))
    && (id !== 'RADIATION_SHIELDING' || monumentRadiationStart({ rulesetVersion: planet.rulesetVersion,
      startsAt: planet.seasonStart, monumentRadiationStartsAt: planet.monumentRadiationStartsAt }) !== undefined)
    // Ay S7: Lunar Capture opens a moon, and only a galaxy with moons has one to open.
    && (id !== 'LUNAR_CAPTURE' || moonsEnabled(planet, { role: planet.silentSpace ? 'WAITING' : 'MAIN' }))
    // The physical season does not sell the legacy combat projects (step 2.1 K6/K7).
    && researchOfferedInRuleset(id, planet.rulesetVersion));
  return offered.map((id) => {
    const project = RESEARCH_PROJECTS[id];
    const level = held.get(id) ?? 0;
    const queuedLevel = queued.get(id) ?? 0;
    // A permission is "completed" at its ceiling; a ladder is completed only at
    // the top of it. One expression covers both, and `maxLevel: 1` reproduces
    // exactly what the four seasonal projects did before they had levels.
    const completed = level >= project.maxLevel;
    const discovered = discoveredWith(id, held);
    const prerequisiteMet = researchPrerequisiteMet(project, (other) => held.get(other) ?? 0);
    const queueDiscovered = discoveredWith(id, queued);
    const queuePrerequisiteMet = researchPrerequisiteMet(project, (other) => queued.get(other) ?? 0);

    return {
      id,
      level,
      /**
       * THE RUNG THIS WORLD WOULD BUY NEXT, counting what its queue will finish.
       *
       * `level` is what is HELD and is what the screen shows; this is what the next
       * order is for. They differ exactly when a rung of the same ladder is already
       * queued, and reading the held one there priced a second order at the first
       * rung and stamped it with the first rung's number — so it was paid for and
       * bought nothing, because the completion writes `GREATEST(level, count)`.
       */
      nextLevel: Math.min(project.maxLevel, queuedLevel + 1),
      maxLevel: project.maxLevel,
      /** The price of the NEXT rung, or of the top one when there is no next. */
      cost: project.costAt(Math.min(project.maxLevel, queuedLevel + 1)),
      discovered,
      completed,
      completedAt: completedAt.get(id) ?? null,
      available: !completed
        && discovered
        && prerequisiteMet
        && researchAvailable(id, planet.nowMinutes),
      /**
       * WHETHER THE PROJECT IN FRONT OF THIS ONE IS DONE — PUBLISHED, NOT INFERRED.
       *
       * Both gates were computed here and neither left the server, so a card that
       * saw `available: false` had exactly one visible gate to blame and blamed it:
       * a live commander was told the Interception Grid was researchable "in 0m"
       * two days after the War act opened, when the truth was that Gravitic Charges
       * was not held. Five projects are gated by a project alone — the three stat
       * ladders and the two strategic ones — and `discovered` is true for every one
       * of them, so nothing else in the payload can carry the reason.
       *
       * A project with no prerequisite reports `true`: nothing stands in front of
       * it, which is what "met" means when there is nothing to meet.
       */
      prerequisiteMet,
      /** Whether this project may be appended after the active Construction tail. */
      queueDiscovered,
      queuePrerequisiteMet,
      queueAvailable: queuedLevel < project.maxLevel
        && queueDiscovered
        && queuePrerequisiteMet
        && researchAvailable(id, planet.nowMinutes),
      availableAt: atMinute(planet.seasonStart, project.availableAtMinutes),
      prerequisite: project.prerequisite,
    };
  });
}
