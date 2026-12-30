import { and, eq, gt, gte, isNull, lt, or } from 'drizzle-orm';
import { baseApplies } from '@astera/rules';
import { CLAN_LEVEL_TOP, CLAN_STEPS, CLAN_WEEK, clanStepReward, clanStepsFilled, clanStepNeeds, clanWeekTally, clanWeekTarget, settleDoc, type BaseState, type ClanDeed, type ClanSeat, type WeekWindow } from '@astera/rules/base2d';
import { challengeWeek, challengeWindow } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable } from '../../db/client.js';
import { accounts, clanMemberships, clans, players, seasons, v2ClanWeekClaims, v2ClanWeeks } from '../../db/schema.js';
import { publishPrivate, publishShard } from '../../stream/bus.js';
import { GameError } from '../planet.js';
import { docOf, lockBases, readBase, saveBase, settleRow } from './base.js';
import { deedsOf } from './deeds.js';
import { creditSettledGems } from './gems.js';

/**
 * THE CLAN'S WEEK (owner 2026-12-26, v2 growth phase 13; the rules: `base2d/clanWeek.ts`). The points are counted at every
 * read; written are only the week's target, the steps that were seen filled (they never empty again) and the level a full
 * week gave. Whoever looks first after a step is full writes it, under the clan's row alone; a reward is paid under the
 * base's lock alone. The two never wait for each other, nor for a clan that is being left or disbanded.
 */
interface Reward { alloy: number; crystal: number; gems: number }
export type ClanStepState = 'OPEN' | 'READY' | 'IDLE' | 'TAKEN';
export interface ClanWeekView {
  here: {
    week: number; startsAt: number; endsAt: number; target: number; points: number;
    /** `IDLE`: full, and waits for this commander's first point of the week. */
    steps: (Reward & { need: number; state: ClanStepState })[];
    crew: { name: string; points: number; me: boolean; left: boolean }[];
    /** This commander's points of the running UTC day. */
    today: number;
    level: number;
    /** When a full week last raised the clan, if this commander was there. */
    raisedAt: number | null;
  } | null;
  /** Ready steps the running week's page does not show: last week's, or of a clan they are no longer in. */
  owed: (Reward & { week: number; step: number; clan: string })[];
}

const DAY_MS = 86_400_000;
interface Stay extends ClanSeat { accountId: string; name: string }
interface Week {
  week: number; window: WeekWindow; clan: { id: string; tag: string; level: number | null };
  stays: Stay[]; deeds: ClanDeed[]; points: Map<string, number>;
  target: number; steps: number; raisedAt: number | null;
}

async function staysIn(q: Queryable, clanId: string, { startsAt, endsAt }: WeekWindow): Promise<Stay[]> {
  const rows = await q.select({ playerId: clanMemberships.playerId, accountId: players.accountId, name: accounts.displayName, from: clanMemberships.joinedAt, to: clanMemberships.leftAt })
    .from(clanMemberships).innerJoin(players, eq(players.id, clanMemberships.playerId)).innerJoin(accounts, eq(accounts.id, players.accountId))
    .where(and(eq(clanMemberships.clanId, clanId), lt(clanMemberships.joinedAt, new Date(endsAt)), or(isNull(clanMemberships.leftAt), gt(clanMemberships.leftAt, new Date(startsAt)))))
    .orderBy(clanMemberships.joinedAt, clanMemberships.slot);
  return rows.map((row) => ({ ...row, from: row.from.getTime(), to: row.to?.getTime() ?? null }));
}
const totalOf = (points: Map<string, number>): number => [...points.values()].reduce((sum, own) => sum + own, 0);

/** A clan's week, what was newly filled written. Null: a past week nobody of the clan looked at while it ran. */
async function weekOf(db: Db, clanId: string, week: number, now: Date): Promise<Week | null> {
  const window = challengeWindow(week);
  const key = and(eq(v2ClanWeeks.clanId, clanId), eq(v2ClanWeeks.week, week));
  const [kept] = await db.select().from(v2ClanWeeks).where(key);
  if (!kept && now.getTime() >= window.endsAt) return null;
  const [clan] = await db.select({ id: clans.id, tag: clans.tag, level: clans.level, seasonId: clans.seasonId, createdAt: clans.createdAt }).from(clans).where(eq(clans.id, clanId));
  if (!clan) return null;
  const stays = await staysIn(db, clanId, window);
  const deeds = await deedsOf(db, [...new Map(stays.map((stay) => [stay.playerId, stay])).values()], new Date(window.startsAt), new Date(window.endsAt));
  const points = clanWeekTally(deeds, stays, window), total = totalOf(points);
  const told = (row: Pick<typeof v2ClanWeeks.$inferSelect, 'target' | 'steps' | 'leveledAt'>, level: number | null): Week =>
    ({ week, window, clan: { id: clan.id, tag: clan.tag, level }, stays, deeds, points, target: row.target, steps: row.steps, raisedAt: row.leveledAt?.getTime() ?? null });
  if (kept && clanStepsFilled(kept.target, total) <= kept.steps) return told(kept, clan.level);

  return db.transaction(async (tx) => {
    // Two who look at once wait here, and the second finds it written (EN-03).
    const [held] = await tx.select({ level: clans.level }).from(clans).where(eq(clans.id, clanId)).for('update');
    if (!held) return null;
    const [seen] = await tx.select().from(v2ClanWeeks).where(key);
    const opening = Math.max(window.startsAt, clan.createdAt.getTime());
    const members = stays.filter((stay) => stay.from <= opening && (stay.to === null || stay.to > opening)).length;
    const target = seen?.target ?? clanWeekTarget(members, clan.createdAt.getTime(), window);
    const steps = Math.max(seen?.steps ?? 0, clanStepsFilled(target, total));
    const before = held.level ?? 1;
    const raised = steps === CLAN_STEPS && (seen?.steps ?? 0) < CLAN_STEPS && before < CLAN_LEVEL_TOP;
    const mark = { steps, ...(raised ? { level: before + 1, leveledAt: now } : {}) };
    const [row] = await tx.insert(v2ClanWeeks).values({ clanId, week, members, target, openedAt: now, ...mark })
      .onConflictDoUpdate({ target: [v2ClanWeeks.clanId, v2ClanWeeks.week], set: mark }).returning();
    if (!row) throw new Error(`week ${String(week)} of clan ${clanId} vanished under lock`);
    if (raised) {
      await tx.update(clans).set({ level: before + 1 }).where(eq(clans.id, clanId));
      await publishShard(tx, clan.seasonId, 'clan');
    }
    if (steps > (seen?.steps ?? 0)) for (const stay of stays) if (stay.to === null) await publishPrivate(tx, stay.playerId, 'help');
    return told(row, raised ? before + 1 : held.level);
  });
}

/** Up to when a commander belonged to the clan that week; null: to its end, or still. */
function leftAt(week: Week, playerId: string): number | null {
  const own = week.stays.filter((stay) => stay.playerId === playerId);
  return own.some((stay) => stay.to === null || stay.to >= week.window.endsAt) ? null : Math.max(...own.map((stay) => stay.to ?? 0));
}
/** The steps this commander can be paid for: what was full while they were there. */
function stepsFor(week: Week, playerId: string): number {
  const left = leftAt(week, playerId);
  return left === null ? week.steps : Math.min(week.steps, clanStepsFilled(week.target, totalOf(clanWeekTally(week.deeds, week.stays, week.window, left))));
}

interface Reading { now: Date; playerId: string | null; here: Week | null; weeks: Week[]; taken: Set<string> }
const mark = (week: number, step: number): string => `${String(week)}:${String(step)}`;

async function read(db: Db, accountId: string, now: Date): Promise<Reading> {
  const [me] = await db.select({ playerId: players.id, ruleset: seasons.rulesetVersion }).from(players).innerJoin(seasons, eq(seasons.id, players.seasonId)).where(eq(players.accountId, accountId)).limit(1);
  const none: Reading = { now, playerId: null, here: null, weeks: [], taken: new Set() };
  if (!me || !baseApplies(me.ruleset)) return none;
  const current = challengeWeek(now.getTime()), oldest = Math.max(1, current - CLAN_WEEK.keptWeeks);
  const mine = await db.select({ clanId: clanMemberships.clanId, from: clanMemberships.joinedAt, to: clanMemberships.leftAt }).from(clanMemberships)
    .where(and(eq(clanMemberships.playerId, me.playerId), or(isNull(clanMemberships.leftAt), gt(clanMemberships.leftAt, new Date(challengeWindow(oldest).startsAt)))));
  const weeks: Week[] = [];
  for (let week = current; week >= oldest; week--) {
    const { startsAt, endsAt } = challengeWindow(week);
    const during = mine.filter((stay) => stay.from.getTime() < endsAt && (stay.to === null || stay.to.getTime() > startsAt));
    for (const clanId of new Set(during.map((stay) => stay.clanId))) {
      const found = await weekOf(db, clanId, week, now);
      if (found) weeks.push(found);
    }
  }
  const active = mine.find((stay) => stay.to === null)?.clanId;
  const claims = weeks.length === 0 ? [] : await db.select({ week: v2ClanWeekClaims.week, step: v2ClanWeekClaims.step }).from(v2ClanWeekClaims)
    .where(and(eq(v2ClanWeekClaims.accountId, accountId), gte(v2ClanWeekClaims.week, oldest)));
  return { now, playerId: me.playerId, weeks, here: weeks.find((week) => week.week === current && week.clan.id === active) ?? null, taken: new Set(claims.map((c) => mark(c.week, c.step))) };
}

const worked = (week: Week, playerId: string): boolean => (week.points.get(playerId) ?? 0) > 0;
function hereSteps({ here, playerId, taken }: Reading): ClanStepState[] {
  if (!here || playerId === null) return [];
  return clanStepNeeds(here.target).map((_, step) => (taken.has(mark(here.week, step)) ? 'TAKEN' : step >= here.steps ? 'OPEN' : worked(here, playerId) ? 'READY' : 'IDLE'));
}
function owedSteps(reading: Reading): { week: number; step: number; clan: string }[] {
  const { here, weeks, playerId, taken } = reading;
  if (playerId === null) return [];
  const told = new Set([...taken, ...hereSteps(reading).flatMap((state, step) => (state === 'READY' ? [mark(here!.week, step)] : []))]);
  return weeks.filter((week) => week !== here && worked(week, playerId)).flatMap((week) => Array.from({ length: stepsFor(week, playerId) }, (_, step) => ({ week: week.week, step, clan: week.clan.tag })))
    .filter(({ week, step }) => {
      const due = mark(week, step), first = !told.has(due);
      told.add(due);
      return first;
    });
}

/** Rewards waiting: the clan key's count. */
export async function clanWeekCount(db: Db, accountId: string, now: Date): Promise<number> {
  const reading = await read(db, accountId, now);
  return hereSteps(reading).filter((state) => state === 'READY').length + owedSteps(reading).length;
}

export async function clanWeekView(db: Db, accountId: string, clock: Clock): Promise<ClanWeekView> {
  const now = clock.now(), reading = await read(db, accountId, now), base = await readBase(db, accountId);
  const econ: Pick<BaseState, 'buildings'> = base ? settleDoc(docOf(base), now.getTime()).econ : { buildings: [] };
  const { here, playerId, weeks } = reading;
  const owed = owedSteps(reading).map((due) => ({ ...due, ...clanStepReward(due.step, econ) }));
  if (!here || playerId === null) return { here: null, owed };
  const states = hereSteps(reading), day = Math.floor(now.getTime() / DAY_MS) * DAY_MS;
  const present = new Set(here.stays.filter((stay) => stay.to === null).map((stay) => stay.playerId));
  const crew = [...new Map(here.stays.map((stay) => [stay.playerId, stay])).values()]
    .map((stay) => ({ name: stay.name, points: here.points.get(stay.playerId) ?? 0, me: stay.playerId === playerId, left: !present.has(stay.playerId) }))
    .filter((mate) => !mate.left || mate.points > 0).sort((a, b) => b.points - a.points);
  const since = Math.min(...here.stays.filter((stay) => stay.playerId === playerId && stay.to === null).map((stay) => stay.from));
  const raises = weeks.filter((week) => week.clan.id === here.clan.id).flatMap((week) => (week.raisedAt !== null && week.raisedAt >= since ? [week.raisedAt] : []));
  return {
    here: {
      week: here.week, ...here.window, target: here.target, points: totalOf(here.points), level: here.clan.level ?? 1,
      steps: clanStepNeeds(here.target).map((need, step) => ({ need, state: states[step]!, ...clanStepReward(step, econ) })),
      crew, today: clanWeekTally(here.deeds, here.stays, { startsAt: Math.max(day, here.window.startsAt), endsAt: day + DAY_MS }).get(playerId) ?? 0,
      raisedAt: raises.length > 0 ? Math.max(...raises) : null,
    },
    owed,
  };
}

/** A full step's reward, over the stores' cap as every reward, by the base as it stands now. Of two askings at once one is paid. */
export async function claimClanStep(db: Db, accountId: string, { week, step }: { week: number; step: number }, clock: Clock): Promise<{ granted: Reward; week: ClanWeekView }> {
  const reading = await read(db, accountId, clock.now()), current = challengeWeek(reading.now.getTime());
  if (week > current || week < current - CLAN_WEEK.keptWeeks) throw new GameError('CLAN_WEEK_OVER', 'That week is over', 409);
  const taken = () => new GameError('CLAN_STEP_TAKEN', 'You have already taken that reward', 409);
  if (reading.taken.has(mark(week, step))) throw taken();
  const { playerId } = reading;
  const full = playerId === null ? [] : reading.weeks.filter((one) => one.week === week && step < stepsFor(one, playerId));
  if (playerId === null || full.length === 0) throw new GameError('CLAN_STEP_OPEN', 'That step is not full yet', 409);
  if (!full.some((one) => worked(one, playerId))) throw new GameError('CLAN_STEP_IDLE', 'Do something for the clan this week first', 409);
  // A step seen full stays full, so nothing of the clan has to stand still while its reward is paid.
  const granted = await db.transaction(async (tx) => {
    await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for('key share');
    const [row] = await lockBases(tx, [accountId]);
    if (!row) throw new GameError('NO_PLANET', 'Join a galaxy first', 404);
    if (row.underAttackRaidId !== null) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);
    const now = clock.now(), settled = await settleRow(tx, row, now), reward = clanStepReward(step, settled.econ);
    const marked = await tx.insert(v2ClanWeekClaims).values({ accountId, week, step, ...reward, claimedAt: now }).onConflictDoNothing().returning({ step: v2ClanWeekClaims.step });
    if (marked.length === 0) throw taken();
    const { ALLOY, CRYSTAL, DEUTERIUM } = settled.econ.resources;
    const paid = { ...settled, econ: { ...settled.econ, resources: { ALLOY: ALLOY + reward.alloy, CRYSTAL: CRYSTAL + reward.crystal, DEUTERIUM } } };
    if (reward.gems > 0) await creditSettledGems(tx, row, paid, reward.gems, 'CLAN_WEEK', `${String(week)}:${accountId}`, now);
    else await saveBase(tx, row, paid, now);
    return reward;
  });
  return { granted, week: await clanWeekView(db, accountId, clock) };
}
