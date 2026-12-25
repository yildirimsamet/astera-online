import { and, asc, between, desc, eq, gte, inArray, lte, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { planetSkinById } from '@astera/rules';
import { settleDoc, tutorialOver } from '@astera/rules/base2d';
import { CHALLENGE, challengeFleet, challengeGems, challengeOf, challengeWeek, challengeWindow, type BattlePlan, type ChallengePick, type ChallengeSetup } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable } from '../../db/client.js';
import { accounts, planets, players, v2Bases, v2GemLedger, v2MockBattles } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { docOf, ensureBaseInTx } from './base.js';
import { addCommands, finalWeek } from './battleClock.js';
import { creditAccountGems } from './gems.js';
import { clearTable, mockBattleView, settleMocks, started, type MockBattleView } from './mockBattles.js';

/**
 * THE WEEKLY CHALLENGE (C2). Everyone attacks the week's base with a loaned fleet (the rules: `siege2d/challenge.ts`).
 * Practice never comes here; an attack is spent the moment it starts, and a commander's best one ranks them. Operator
 * accounts are not ranked, as on the trophy ladder (`hidden`: their login names).
 */
const LISTED = 50;
const PODIUM = 3;

export interface ChallengeLine {
  rank: number; playerId: string; name: string; stars: number; percent: number; ticks: number;
  /** What the commander's planet wears. Where it is stays unsaid: the list is no way to find a planet. */
  skinId: string | null;
  /** To watch it again: one's own, and everyone's once the week is final. */
  battleId?: string;
}
export interface ChallengeReward { week: number; rank: number; stars: number; gems: number }
export interface ChallengeView {
  week: number; startsAt: string; endsAt: string;
  setup: ChallengeSetup;
  attacks: { used: number; max: number };
  /** The battle this commander is in now, of either kind: no other can start before it is over. */
  open: string | null;
  mine: (Pick<ChallengeLine, 'stars' | 'percent' | 'ticks' | 'rank' | 'skinId'> & { planetId: string }) | null;
  top: ChallengeLine[];
  champions: Pick<ChallengeLine, 'rank' | 'playerId' | 'name'>[];
  rewards: ChallengeReward[];
}

/** Every account's best attack of each week in its place: `compareChallenge`, then the earlier end, then the id. */
export function standings(q: Queryable, from: number, to: number, hidden: ReadonlySet<string>) {
  const m = v2MockBattles;
  const best = q.selectDistinctOn([m.week, m.accountId], {
    week: m.week, accountId: m.accountId, name: accounts.displayName, stars: m.stars, percent: m.percent, ticks: m.ticks, at: m.resolvedAt, battleId: m.id,
  }).from(m).innerJoin(accounts, eq(accounts.id, m.accountId))
    .where(and(eq(m.kind, 'CHALLENGE'), eq(m.status, 'DONE'), between(m.week, from, to), hidden.size > 0 ? notInArray(accounts.username, [...hidden]) : undefined))
    .orderBy(asc(m.week), asc(m.accountId), desc(m.stars), desc(m.percent), asc(m.ticks), asc(m.resolvedAt), asc(m.id)).as('best');
  return q.select({
    // A ranked row is a fought attack: the database keeps none of these empty in one.
    week: sql<number>`${best.week}`.as('ranked_week'), accountId: best.accountId, name: best.name,
    stars: sql<number>`${best.stars}`.as('ranked_stars'), percent: sql<number>`${best.percent}`.as('ranked_percent'), ticks: sql<number>`${best.ticks}`.as('ranked_ticks'),
    battleId: best.battleId,
    rank: sql<number>`(row_number() over (partition by ${best.week} order by ${best.stars} desc, ${best.percent} desc, ${best.ticks}, ${best.at}, ${best.battleId}))::int`.as('rank'),
  }).from(best).as('ranked');
}
type Standings = ReturnType<typeof standings>;

/** One week's places, with who holds them. */
async function places(q: Queryable, week: number, hidden: ReadonlySet<string>, which: (r: Standings) => SQL | undefined) {
  const r = standings(q, week, week, hidden);
  const rows = await q.select({ rank: r.rank, accountId: r.accountId, playerId: players.id, name: r.name, stars: r.stars, percent: r.percent, ticks: r.ticks, battleId: r.battleId, planetId: planets.id, skinId: planets.equippedSkinId })
    .from(r).innerJoin(v2Bases, eq(v2Bases.accountId, r.accountId)).innerJoin(planets, eq(planets.id, v2Bases.planetId)).innerJoin(players, eq(players.id, planets.controllerPlayerId))
    .where(which(r)).orderBy(asc(r.rank));
  return rows.map((row) => ({ ...row, skinId: row.skinId === null ? null : planetSkinById(row.skinId)?.id ?? null }));
}
const lines = (rows: Awaited<ReturnType<typeof places>>, viewer: string, final: boolean): ChallengeLine[] =>
  rows.filter((r) => r.rank <= LISTED).map(({ accountId, battleId, planetId: _hidden, ...line }) => ({ ...line, ...(final || accountId === viewer ? { battleId } : {}) }));

const mineIn = (rows: Awaited<ReturnType<typeof places>>, accountId: string): ChallengeView['mine'] => {
  const mine = rows.find((r) => r.accountId === accountId);
  return mine ? { stars: mine.stars, percent: mine.percent, ticks: mine.ticks, rank: mine.rank, skinId: mine.skinId, planetId: mine.planetId } : null;
};

const rewardRef = (week: number, accountId: string): string => `${String(week)}:${accountId}`;
/** This commander's places in those weeks that pay something, the newest first. */
async function won(q: Queryable, accountId: string, from: number, to: number, hidden: ReadonlySet<string>): Promise<ChallengeReward[]> {
  const r = standings(q, from, to, hidden);
  const rows = await q.select({ week: r.week, rank: r.rank, stars: r.stars }).from(r).where(eq(r.accountId, accountId)).orderBy(desc(r.week));
  return rows.map((row) => ({ ...row, gems: challengeGems(row.rank, row.stars) })).filter((row) => row.gems > 0);
}
async function unpaid(db: Db, accountId: string, final: number, hidden: ReadonlySet<string>): Promise<ChallengeReward[]> {
  const rewards = await won(db, accountId, final - CHALLENGE.rewardWeeks + 1, final, hidden);
  if (rewards.length === 0) return [];
  const paid = await db.select({ ref: v2GemLedger.ref }).from(v2GemLedger)
    .where(and(eq(v2GemLedger.reason, 'CHALLENGE'), inArray(v2GemLedger.ref, rewards.map((w) => rewardRef(w.week, accountId)))));
  return rewards.filter((w) => !paid.some((p) => p.ref === rewardRef(w.week, accountId)));
}

/** The attacks of a week a commander has spent: one the server had to drop is given back. */
const spentAttacks = (q: Queryable, accountId: string, week: number): Promise<number> =>
  q.$count(v2MockBattles, and(eq(v2MockBattles.accountId, accountId), eq(v2MockBattles.week, week), ne(v2MockBattles.status, 'DROPPED')));

export async function challengeView(db: Db, accountId: string, hidden: ReadonlySet<string>, clock: Clock): Promise<ChallengeView> {
  await settleMocks(db, clock, eq(v2MockBattles.accountId, accountId));
  const now = clock.now();
  const week = challengeWeek(now.getTime()), final = finalWeek(now);
  const { startsAt, endsAt } = challengeWindow(week);
  const [used, [open], table, champions, rewards] = await Promise.all([
    spentAttacks(db, accountId, week),
    db.select({ id: v2MockBattles.id }).from(v2MockBattles).where(and(eq(v2MockBattles.accountId, accountId), eq(v2MockBattles.status, 'ACTIVE'))),
    places(db, week, hidden, (r) => or(lte(r.rank, LISTED), eq(r.accountId, accountId))),
    // No mark without a star, as no gem (`challengeGems`).
    places(db, final, hidden, (r) => and(lte(r.rank, PODIUM), gte(r.stars, 1))),
    unpaid(db, accountId, final, hidden),
  ]);
  return {
    week, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(), setup: challengeOf(week),
    attacks: { used, max: CHALLENGE.attacks }, open: open?.id ?? null,
    mine: mineIn(table, accountId),
    top: lines(table, accountId, false),
    champions: champions.map(({ rank, playerId, name }) => ({ rank, playerId, name })),
    rewards,
  };
}

/** The list of a week that is over, and the commander's own place in it. */
export async function challengeTop(db: Db, accountId: string, week: number, hidden: ReadonlySet<string>, clock: Clock): Promise<{ week: number; top: ChallengeLine[]; mine: ChallengeView['mine'] }> {
  const now = clock.now();
  if (week >= challengeWeek(now.getTime())) throw new GameError('NOT_FOUND', 'That week has not been yet', 404);
  const table = await places(db, week, hidden, (r) => or(lte(r.rank, LISTED), eq(r.accountId, accountId)));
  return { week, top: lines(table, accountId, week <= finalWeek(now)), mine: mineIn(table, accountId) };
}

/** One of the week's three attacks: spent here, whatever becomes of it. Everything that can refuse it does so before that. */
export async function startChallenge(db: Db, accountId: string, input: { week: number; pick: ChallengePick; plan: BattlePlan }, clock: Clock): Promise<MockBattleView> {
  await settleMocks(db, clock, eq(v2MockBattles.accountId, accountId));
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { week, pick, plan } = input;
    if (week !== challengeWeek(now.getTime())) throw new GameError('WEEK_OVER', 'Another challenge is running now', 409);
    const setup = challengeOf(week);
    const made = challengeFleet(setup, pick);
    if (!made.ok) throw new GameError(made.code, `That fleet cannot attack: ${made.code}`, 409);
    const battle = {
      fleet: made.fleet, capsules: setup.capsules,
      snapshot: { layout: [...setup.layout], garrisons: setup.held.map((h) => ({ buildingId: h.buildingId, ships: [...h.ships] })), formation: setup.formation },
    };
    const commands = addCommands({ ...battle, commands: [] }, [{ tick: 0, side: plan.side, places: plan.places }], 0, 0);
    // The base's lock makes a commander's starts wait for each other: the count below is theirs alone.
    const base = await ensureBaseInTx(tx, accountId, now);
    if (!tutorialOver(settleDoc(docOf(base), now.getTime()))) throw new GameError('TUTORIAL', 'Finish the first lessons first', 409);
    await clearTable(tx, accountId, now);
    const spent = await spentAttacks(tx, accountId, week);
    if (spent >= CHALLENGE.attacks) throw new GameError('NO_ATTACKS', 'No attack left this week', 409);
    const [row] = await tx.insert(v2MockBattles)
      .values({ kind: 'CHALLENGE', accountId, week, attempt: spent + 1, seed: setup.seed, ...battle, ...started(commands, now), createdAt: now }).returning();
    if (!row) throw new Error('challenge attack insert returned nothing');
    return mockBattleView(tx, row);
  });
}

/** A finished week's gems, once: the ledger's own line is what stops a second. */
export async function claimChallenge(db: Db, accountId: string, week: number, hidden: ReadonlySet<string>, clock: Clock): Promise<{ applied: true; gems: number } | { applied: false }> {
  const now = clock.now(), final = finalWeek(now);
  if (week > final) throw new GameError('NOT_FINAL', 'That week is not settled yet', 409);
  // The worker has long been here, unless it was down over the turn of the week: no place may move once one is paid.
  await settleMocks(db, clock, eq(v2MockBattles.week, week));
  return db.transaction(async (tx) => {
    const [reward] = week > final - CHALLENGE.rewardWeeks ? await won(tx, accountId, week, week, hidden) : [];
    if (!reward) throw new GameError('NO_REWARD', 'That week pays you nothing', 409);
    const { applied } = await creditAccountGems(tx, accountId, reward.gems, 'CHALLENGE', rewardRef(week, accountId), now);
    return applied ? { applied, gems: reward.gems } : { applied };
  });
}
