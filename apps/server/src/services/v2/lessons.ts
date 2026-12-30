import { and, eq, isNull } from 'drizzle-orm';
import { settleDoc, tutorialOver } from '@astera/rules/base2d';
import { LESSON_IDS, battleResult, isLesson, lessonReward, lessonSetup, lessonStates, type BattleCommand, type BattlePlan, type LessonId, type LessonReward, type LessonState } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable } from '../../db/client.js';
import { v2LessonPasses } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { docOf, lockBases, readBase, settleRow } from './base.js';
import { addCommands, fightAgain } from './battleClock.js';
import { creditSettledGems } from './gems.js';

/**
 * THE TEACHING BATTLES (v2 growth phase 11; the rules: `siege2d/lessons.ts`). Fought on the phone alone, as often as one
 * likes: nothing of it is known here, no battle stands open, so a line that drops costs nothing. Only a won one is sent,
 * and it counts once this server has fought the same orders on its own setup and won too (EN-21).
 */
export interface LessonsView { lessons: { id: LessonId; state: LessonState; reward: LessonReward }[] }
/** How a lesson was won, as the phone tells it: the line-up, the orders and where it was ended. */
export interface LessonFight { plan: BattlePlan; commands: BattleCommand[]; endTick?: number }

/** The last tick a battle can have. */
const LAST_TICK = 5400;

async function wonBy(q: Queryable, accountId: string): Promise<Map<LessonId, boolean>> {
  const rows = await q.select({ lesson: v2LessonPasses.lesson, claimedAt: v2LessonPasses.claimedAt }).from(v2LessonPasses).where(eq(v2LessonPasses.accountId, accountId));
  return new Map(rows.flatMap((r) => (isLesson(r.lesson) ? [[r.lesson, r.claimedAt !== null] as const] : [])));
}
const known = (id: string): LessonId => {
  if (!isLesson(id)) throw new GameError('NOT_FOUND', 'No such lesson', 404);
  return id;
};

export async function lessonsView(db: Db, accountId: string, clock: Clock): Promise<LessonsView> {
  const [won, base] = [await wonBy(db, accountId), await readBase(db, accountId)];
  const econ = base ? settleDoc(docOf(base), clock.now().getTime()).econ : { buildings: [] };
  const states = lessonStates(won);
  return { lessons: LESSON_IDS.map((id, k) => ({ id, state: states[k]!, reward: lessonReward(id, econ) })) };
}

/** The stars of a lesson fought again here, from its own setup alone. */
function starsOf(id: LessonId, { plan, commands, endTick }: LessonFight): number {
  const { seed, fleet, capsules, layout, held, formation } = lessonSetup(id);
  const battle = { id, seed, fleet, capsules, commands: [], snapshot: { layout: [...layout], garrisons: held, formation } };
  const all = addCommands(battle, [{ tick: 0, side: plan.side, places: plan.places }, ...commands], LAST_TICK, 0);
  if (endTick !== undefined && all.some((c) => c.tick > endTick)) throw new GameError('BAD_END', 'The battle cannot end at that moment', 409);
  return battleResult(fightAgain({ ...battle, commands: all }, endTick ?? null)).stars;
}

/** A won lesson told by its commander. One won already is not fought again. */
export async function passLesson(db: Db, accountId: string, lesson: string, fight: LessonFight, clock: Clock): Promise<LessonsView> {
  const id = known(lesson), now = clock.now();
  const won = await wonBy(db, accountId);
  if (won.has(id)) return lessonsView(db, accountId, clock);
  const base = await readBase(db, accountId);
  if (!base || !tutorialOver(settleDoc(docOf(base), now.getTime()))) throw new GameError('TUTORIAL', 'Finish the first lessons first', 409);
  if (lessonStates(won)[LESSON_IDS.indexOf(id)] === 'locked') throw new GameError('LESSON_LOCKED', 'Win the lesson before it first', 409);
  if (starsOf(id, fight) === 0) throw new GameError('LESSON_LOST', 'That battle is not won', 409);
  await db.insert(v2LessonPasses).values({ accountId, lesson: id, passedAt: now }).onConflictDoNothing();
  return lessonsView(db, accountId, clock);
}

/** A lesson's reward, over the stores' cap as every reward: read and marked under the base's lock, so of two claims at once one is paid. */
export async function claimLesson(db: Db, accountId: string, lesson: string, clock: Clock): Promise<{ granted: LessonReward; lessons: LessonsView }> {
  const id = known(lesson);
  const granted = await db.transaction(async (tx) => {
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
    if (row.underAttackRaidId !== null) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);
    const taken = (await wonBy(tx, accountId)).get(id);
    if (taken === undefined) throw new GameError('LESSON_OPEN', 'Win that lesson first', 409);
    const now = clock.now();
    const marked = await tx.update(v2LessonPasses).set({ claimedAt: now })
      .where(and(eq(v2LessonPasses.accountId, accountId), eq(v2LessonPasses.lesson, id), isNull(v2LessonPasses.claimedAt))).returning({ lesson: v2LessonPasses.lesson });
    if (marked.length === 0) throw new GameError('LESSON_TAKEN', 'You have already taken that reward', 409);
    const settled = await settleRow(tx, row, now);
    const reward = lessonReward(id, settled.econ), { ALLOY, CRYSTAL, DEUTERIUM } = settled.econ.resources;
    const paid = { ...settled, econ: { ...settled.econ, resources: { ALLOY: ALLOY + reward.alloy, CRYSTAL: CRYSTAL + reward.crystal, DEUTERIUM } } };
    await creditSettledGems(tx, row, paid, reward.gems, 'LESSON', `${id}:${accountId}`, now);
    return reward;
  });
  return { granted, lessons: await lessonsView(db, accountId, clock) };
}
