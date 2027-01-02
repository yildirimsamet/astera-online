import { and, asc, eq, inArray, lt, lte, or, type SQL } from 'drizzle-orm';
import { capsulesCount, type CapsuleCounts, type LayoutItem, type LootTable } from '@astera/rules/base2d';
import { battleResult, fleetAfterBattle, type BattleCommand, type BattlePlan, type FleetShip } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { accounts, v2MockBattles, type V2MockKind, type V2MockResult, type V2MockStatus } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { CALL_OFF_MS, SCOUT_MS, SILENCE_MS, TTL_MS, addCommands, battleOver, elapsed, endCommands, fightAgain, finalWeek, heard } from './battleClock.js';
import { raidSkins, settleEach, type RaidSkins } from './raids.js';
import { V2_ENGINE_VERSION, defenceOf, hidden, replayInputs, type BattleView, type ReplayView, type ScoutView } from './siege.js';

/**
 * MOCK BATTLES (C2): the weekly challenge's attacks (`challenge.ts`) and friendly battles (`friendly.ts`). They cost
 * nothing and change nothing on either base: this file writes only their own rows. The server fights each again from its
 * stored inputs, exactly as a raid; a row moves on when its time is due, from a read and from the worker's sweep alike.
 * Locks: the attacker's base first (to open one), then the battle's row; a base is never locked after a row.
 */
export type MockRow = typeof v2MockBattles.$inferSelect;
const KEPT_MS = 90 * 86_400_000;
const NOTHING = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const NO_LOOT: LootTable = { perBuilding: {}, total: NOTHING, cap: NOTHING };

/** A mock battle as its attacker sees it, in a raid's words. */
export interface MockView {
  id: string;
  kind: V2MockKind;
  role: 'ATTACKER';
  status: V2MockStatus;
  /** The clan mate whose base it is; absent in a challenge. */
  opponent?: string;
  /** The challenge week it belongs to; absent in a friendly battle. */
  week?: number;
  result: (V2MockResult & { stars: number; percent: number; ticks: number }) | null;
  fleet: FleetShip[];
  capsules?: CapsuleCounts;
  skins: RaidSkins;
}
export interface MockScoutView extends MockView { base: Omit<NonNullable<ScoutView['base']>, 'hold'> }
export interface MockBattleView extends MockView { seed: number; base: Omit<BattleView['base'], 'hold'> }

const resultOf = ({ result, stars, percent, ticks }: MockRow): MockView['result'] =>
  result === null || stars === null || percent === null || ticks === null ? null : { ...result, stars, percent, ticks };
const skinsOf = (q: Queryable, row: MockRow): Promise<RaidSkins> => raidSkins(q, { attackerAccountId: row.accountId, defenderAccountId: row.hostAccountId });
const hostName = async (q: Queryable, row: MockRow): Promise<string | undefined> =>
  row.hostAccountId === null ? undefined : (await q.select({ name: accounts.displayName }).from(accounts).where(eq(accounts.id, row.hostAccountId)))[0]?.name;

async function mockView(q: Queryable, row: MockRow): Promise<MockView> {
  const opponent = await hostName(q, row);
  return {
    id: row.id, kind: row.kind, role: 'ATTACKER', status: row.status, ...(opponent === undefined ? {} : { opponent }), ...(row.week === null ? {} : { week: row.week }),
    result: resultOf(row), fleet: row.fleet, ...(Object.values(row.capsules).some((n) => n > 0) ? { capsules: row.capsules } : {}), skins: await skinsOf(q, row),
  };
}

/** The base as a scout shows it: no trap, no hidden gun, no part on the home fleet. */
export async function mockScoutView(q: Queryable, row: MockRow): Promise<MockScoutView> {
  const { layout, garrisons, formation = 'STANDARD' } = row.snapshot;
  const seen: LayoutItem[] = layout.filter((i) => !hidden(i));
  return { ...await mockView(q, row), base: { layout: seen, loot: NOTHING, silenced: false, defence: defenceOf(garrisons, formation) } };
}

/** The whole base, its secrets open: what the battle is fought on. */
export async function mockBattleView(q: Queryable, row: MockRow): Promise<MockBattleView> {
  const { layout, garrisons, formation = 'STANDARD', boosts } = row.snapshot;
  return { ...await mockView(q, row), seed: row.seed, base: { layout, garrisons, formation, loot: NO_LOOT, silenced: false, ...(boosts ? { boosts } : {}) } };
}

/** What starting a battle writes, whichever kind it is. */
export const started = (commands: BattleCommand[], now: Date) => ({
  status: 'ACTIVE' as const, engineVersion: V2_ENGINE_VERSION, commands, committedAt: now, lastHeartbeatAt: now, ttlAt: new Date(now.getTime() + TTL_MS),
});

async function write(tx: Tx, id: string, set: Partial<typeof v2MockBattles.$inferInsert>): Promise<MockRow> {
  const [row] = await tx.update(v2MockBattles).set(set).where(eq(v2MockBattles.id, id)).returning();
  if (!row) throw new Error(`mock battle ${id} vanished under lock`);
  return row;
}
const drop = (tx: Tx, row: MockRow, now: Date): Promise<MockRow> => write(tx, row.id, { status: 'DROPPED', resolvedAt: now });

/** The server's own fight decides it; `endTick`, the attacker surrendered there. */
async function settle(tx: Tx, row: MockRow, now: Date, endTick: number | null): Promise<MockRow> {
  const fought = battleResult(fightAgain(row, endTick));
  return write(tx, row.id, {
    status: 'DONE', resolvedAt: now, stars: fought.stars, percent: fought.percent, ticks: fought.ticks,
    result: {
      survivors: fleetAfterBattle(row.fleet, fought), commandCenterDestroyed: fought.commandCenterDestroyed,
      ...(fought.ccDamagePct !== undefined ? { ccDamagePct: fought.ccDamagePct } : {}),
      ...(capsulesCount(fought.capsulesUsed) > 0 ? { capsulesUsed: fought.capsulesUsed } : {}),
    },
  });
}

/** Lock a battle, moved on through the step already due. */
async function lockMock(tx: Tx, id: string, now: Date): Promise<MockRow | null> {
  const [row] = await tx.select().from(v2MockBattles).where(eq(v2MockBattles.id, id)).for('update');
  if (!row) return null;
  if (row.status === 'SCOUTING' && row.scoutedAt && row.scoutedAt.getTime() + SCOUT_MS <= now.getTime()) return drop(tx, row, now);
  if (row.status === 'ACTIVE' && battleOver(row, now)) return settle(tx, row, now, null);
  return row;
}
async function lockMine(tx: Tx, accountId: string, id: string, now: Date): Promise<MockRow> {
  const row = await lockMock(tx, id, now);
  if (row?.accountId !== accountId) throw new GameError('NOT_FOUND', 'No such battle', 404);
  return row;
}
const notActive = () => new GameError('NOT_ACTIVE', 'This battle is over', 409);

/**
 * Room for a new battle, the attacker's base already locked: a scout nobody fought is dropped, a battle still running is
 * not (a commander fights one at a time).
 */
export async function clearTable(tx: Tx, accountId: string, now: Date): Promise<void> {
  const [open] = await tx.select().from(v2MockBattles).where(and(eq(v2MockBattles.accountId, accountId), inArray(v2MockBattles.status, ['SCOUTING', 'ACTIVE']))).for('update');
  if (open?.status === 'ACTIVE') throw new GameError('BATTLE_OPEN', 'Another battle of yours is still running', 409, { id: open.id });
  if (open) await drop(tx, open, now);
}

/** A scouted friendly battle begins: from here on the base's secrets are the client's too. */
export async function startMock(db: Db, accountId: string, id: string, plan: BattlePlan, clock: Clock): Promise<MockBattleView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const row = await lockMine(tx, accountId, id, now);
    if (row.status !== 'SCOUTING') throw new GameError('NOT_SCOUTING', 'Scout the base first', 409);
    const commands = addCommands(row, [{ tick: 0, side: plan.side, places: plan.places }], 0, 0);
    return mockBattleView(tx, await write(tx, row.id, started(commands, now)));
  });
}

export async function checkpointMock(db: Db, accountId: string, id: string, next: BattleCommand[], clock: Clock): Promise<MockView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const row = await lockMine(tx, accountId, id, now);
    if (row.status !== 'ACTIVE') throw notActive();
    return mockView(tx, await write(tx, row.id, { commands: addCommands(row, next, elapsed(row, now), heard(row)), lastHeartbeatAt: now }));
  });
}

export async function finishMock(db: Db, accountId: string, id: string, input: { commands: BattleCommand[]; endTick?: number }, clock: Clock): Promise<MockView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const row = await lockMine(tx, accountId, id, now);
    if (row.status !== 'ACTIVE') throw notActive();
    const ended = await write(tx, row.id, { commands: endCommands(row, input, now), lastHeartbeatAt: now });
    return mockView(tx, await settle(tx, ended, now, input.endTick ?? null));
  });
}

/** A scout or a battle again, after the page dropped or was refreshed: where it stands now on the server's clock. */
export async function resumeMock(db: Db, accountId: string, id: string, clock: Clock):
Promise<(MockScoutView & { scoutMs: number }) | (MockBattleView & { battleMs: number; commands: BattleCommand[] })> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const row = await lockMine(tx, accountId, id, now);
    if (row.status === 'SCOUTING' && row.scoutedAt) return { ...await mockScoutView(tx, row), scoutMs: now.getTime() - row.scoutedAt.getTime() };
    if (row.status !== 'ACTIVE' || !row.committedAt) throw notActive();
    // Coming back is a word heard, as in a raid.
    await write(tx, row.id, { lastHeartbeatAt: now });
    return { ...await mockBattleView(tx, row), battleMs: now.getTime() - row.committedAt.getTime(), commands: row.commands };
  });
}

/**
 * A started battle's inputs, to fight it again: for its attacker, for the friendly host, and once a challenge week is final
 * for everyone (until then a good attack is its commander's secret).
 */
export async function mockReplay(db: Db, accountId: string, id: string, clock: Clock): Promise<ReplayView> {
  const [row] = await db.select().from(v2MockBattles).where(eq(v2MockBattles.id, id));
  const open = row !== undefined && (row.accountId === accountId || row.hostAccountId === accountId
    || (row.week !== null && row.status === 'DONE' && row.week <= finalWeek(clock.now())));
  if (!open || !row.committedAt) throw new GameError('NOT_FOUND', 'No such battle', 404);
  const targetName = await hostName(db, row);
  const summary = { engineVersion: row.engineVersion, status: row.status, result: resultOf(row), ...(targetName === undefined ? {} : { targetName }) };
  if (row.engineVersion !== V2_ENGINE_VERSION) return { ...summary, replayable: false };
  return { ...summary, replayable: true, ...replayInputs(row, row.snapshot), skins: await skinsOf(db, row) };
}

const due = (now: Date) => or(
  and(eq(v2MockBattles.status, 'SCOUTING'), lte(v2MockBattles.scoutedAt, new Date(now.getTime() - SCOUT_MS))),
  and(eq(v2MockBattles.status, 'ACTIVE'), or(lte(v2MockBattles.ttlAt, now), lte(v2MockBattles.lastHeartbeatAt, new Date(now.getTime() - SILENCE_MS)))),
);

/** A battle nobody could settle for a minute never was: a challenge attack is given back with it. */
async function callOff(tx: Tx, id: string, now: Date): Promise<void> {
  const [row] = await tx.select().from(v2MockBattles).where(eq(v2MockBattles.id, id)).for('update');
  if (row?.status === 'ACTIVE' && battleOver(row, new Date(now.getTime() - CALL_OFF_MS))) await drop(tx, row, now);
}

/** Move on every due battle among `which`, each on its own; returns what failed. */
export async function settleMocks(db: Db, clock: Clock, which?: SQL, batch = 100): Promise<unknown[]> {
  const now = clock.now();
  const ids = await db.select({ id: v2MockBattles.id }).from(v2MockBattles).where(and(due(now), which)).orderBy(asc(v2MockBattles.createdAt)).limit(batch);
  return settleEach(db, ids, 'mockBattleId', (tx, id) => lockMock(tx, id, now), (tx, id) => callOff(tx, id, now));
}

/** What touches a commander, on either side. */
export const mockBothWays = (accountId: string) => or(eq(v2MockBattles.accountId, accountId), eq(v2MockBattles.hostAccountId, accountId));

/** The worker's sweep. What failed is thrown once the others have moved on, for the worker's log. */
export async function sweepV2MockBattles(db: Db, clock: Clock): Promise<void> {
  const failures = await settleMocks(db, clock);
  if (failures.length > 0) throw new AggregateError(failures, 'mock battles could not be settled');
}

/** The worker's other sweep: battles older than 90 days are forgotten; eight finished weeks and their rewards are far inside that. */
export async function pruneV2MockBattles(db: Db, clock: Clock): Promise<void> {
  await db.delete(v2MockBattles).where(lt(v2MockBattles.createdAt, new Date(clock.now().getTime() - KEPT_MS)));
}
