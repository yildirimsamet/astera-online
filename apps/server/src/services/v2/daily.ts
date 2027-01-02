import { and, eq } from 'drizzle-orm';
import { utcDay } from '@astera/rules';
import { DAILY_JOBS, dailyReward, isDailyJob, settleDoc, type BaseState, type DailyJobId } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { dailyQuestClaims } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { GameError } from '../planet.js';
import { buildPlanetResult, loadPlanetViewData, type planetView } from '../planetView.js';
import { docOf, lockBases, readBase, saveBase, settleRow } from './base.js';
import { deedsOf } from './deeds.js';
import { settleMyRaids } from './raids.js';

/**
 * THREE SMALL JOBS A DAY (owner 2026-12-26), v2's side of `/api/daily-quests`. Progress is COUNTED from the rows the game
 * keeps anyway (`deeds.ts`), between two UTC midnights; the claim is the one thing written, and its key is what makes it once a day.
 */
interface DailyJobRow {
  id: DailyJobId;
  goal: number;
  /** Never above the goal. */
  progress: number;
  state: 'locked' | 'claimable' | 'claimed';
  alloy: number;
  crystal: number;
  deuterium: number;
  /** Always 0: these jobs pay no Honor. The key stays for a client that still reads the old game's quests. */
  honor: 0;
}
export interface DailyJobsView { day: string; resetsAt: string; quests: DailyJobRow[]; claimable: number }

interface Actor { accountId: string; playerId: string }

async function assemble(q: Db | Tx, me: Actor, econ: BaseState, now: Date): Promise<DailyJobsView> {
  const today = utcDay(now.getTime());
  const [start, end] = [new Date(today.startMs), new Date(today.endMs)];
  const deeds = await deedsOf(q, [me], start, end);
  const claims = await q.select({ id: dailyQuestClaims.questId }).from(dailyQuestClaims)
    .where(and(eq(dailyQuestClaims.playerId, me.playerId), eq(dailyQuestClaims.day, today.key)));
  const counted = (id: DailyJobId): number => deeds.filter((deed) => deed.kind === id || (id === 'RAID' && deed.kind === 'PVP_WIN')).length;
  const taken = new Set(claims.map((c) => c.id));
  const quests = DAILY_JOBS.map(({ id, goal }): DailyJobRow => {
    const progress = Math.min(counted(id), goal);
    return { id, goal, progress, state: taken.has(id) ? 'claimed' : progress >= goal ? 'claimable' : 'locked', ...dailyReward(id, econ), honor: 0 };
  });
  return { day: today.key, resetsAt: end.toISOString(), quests, claimable: quests.filter((quest) => quest.state === 'claimable').length };
}

/** The day so far; empty for an account that has no base yet, which this read never opens. */
export async function dailyJobsView(db: Db, accountId: string, clock: Clock): Promise<DailyJobsView> {
  await settleMyRaids(db, accountId, clock);
  const row = await readBase(db, accountId);
  const now = clock.now();
  if (!row) {
    const today = utcDay(now.getTime());
    return { day: today.key, resetsAt: new Date(today.endMs).toISOString(), quests: [], claimable: 0 };
  }
  return assemble(db, { accountId, playerId: row.home.playerId }, settleDoc(docOf(row), now.getTime()).econ, now);
}

/**
 * Take one job's reward into the store, over its cap on purpose like every reward. The day, the count and the amount are all
 * read under the base's lock, so of two claims at once the second finds the first one's row.
 */
export async function claimDailyJob(db: Db, accountId: string, id: string, clock: Clock): Promise<{
  granted: { alloy: number; crystal: number; deuterium: number; honor: 0 };
  quests: DailyJobsView;
  planet: Awaited<ReturnType<typeof planetView>>;
}> {
  if (!isDailyJob(id)) throw new GameError('NO_SUCH_DAILY_QUEST', 'No such daily quest', 404);
  await settleMyRaids(db, accountId, clock);
  return db.transaction(async (tx) => {
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
    if (row.underAttackRaidId !== null) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);
    // Read after the wait for the lock: a claim that waited over midnight belongs to the new day.
    const now = clock.now();
    const me = { accountId, playerId: row.home.playerId };
    const settled = await settleRow(tx, row, now);
    const view = await assemble(tx, me, settled.econ, now);
    const job = view.quests.find((quest) => quest.id === id)!;
    if (job.state === 'locked') throw new GameError('DAILY_QUEST_LOCKED', 'You have not done that yet today', 400, { goal: job.goal, progress: job.progress });
    const { alloy, crystal, deuterium } = job;
    const written = job.state === 'claimed' ? [] : await tx.insert(dailyQuestClaims)
      .values({ playerId: me.playerId, day: view.day, questId: id, alloy, crystal, deuterium, honorMicros: 0, claimedAt: now })
      .onConflictDoNothing().returning({ id: dailyQuestClaims.questId });
    if (written.length === 0) throw new GameError('DAILY_QUEST_TAKEN', 'You have already taken that purse today');
    const { ALLOY, CRYSTAL, DEUTERIUM } = settled.econ.resources;
    const resources = { ALLOY: ALLOY + alloy, CRYSTAL: CRYSTAL + crystal, DEUTERIUM: DEUTERIUM + deuterium };
    await saveBase(tx, row, { ...settled, econ: { ...settled.econ, resources } }, now);
    await publish(tx, me.playerId, 'build_complete');
    return { granted: { alloy, crystal, deuterium, honor: 0 as const }, quests: await assemble(tx, me, settled.econ, now), planet: await loadPlanetViewData(tx, row.planetId, clock) };
  }).then(buildPlanetResult);
}
