import { randomInt } from 'node:crypto';
import { and, desc, eq, gt, sql } from 'drizzle-orm';
import { battleBoosts, defenders, equipFleet, layoutOf, settleDoc, takeCapsules, withFreeCapsules, type CapsuleCounts } from '@astera/rules/base2d';
import { FRIENDLY } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { accounts, planets, players, v2Bases, v2MockBattles } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { docOf, ensureBaseInTx, readBase, type BaseRow } from './base.js';
import { clearTable, mockBothWays, mockScoutView, settleMocks, type MockScoutView } from './mockBattles.js';
import { clanMates } from './raidRules.js';
import { V2_ENGINE_VERSION } from './siege.js';

/**
 * A FRIENDLY BATTLE (C2): a copy of a clan mate's base as it stands now against a healthy copy of the commander's whole
 * home fleet. Any time, no permission asked, nothing at stake. The host's base is only read, never locked. It shows the
 * base's traps, so whoever started one may not raid that base for a day (`raidRules.assertNoFriendly`).
 */
const HOUR_MS = 3_600_000;
const LOG_SIZE = 20;

/** The base a player commands, as it stands. */
async function baseOfPlayer(db: Db, playerId: string): Promise<BaseRow | null> {
  const [found] = await db.select({ accountId: v2Bases.accountId }).from(v2Bases)
    .innerJoin(planets, eq(planets.id, v2Bases.planetId)).where(eq(planets.controllerPlayerId, playerId));
  return found ? readBase(db, found.accountId) : null;
}

/** Each battle opened reads a whole base and may be fought twice (here and on the phone): ten an hour. */
async function assertHourOpen(tx: Tx, accountId: string, now: Date): Promise<void> {
  const last = await tx.select({ at: v2MockBattles.createdAt }).from(v2MockBattles)
    .where(and(eq(v2MockBattles.accountId, accountId), eq(v2MockBattles.kind, 'FRIENDLY'), gt(v2MockBattles.createdAt, new Date(now.getTime() - HOUR_MS))))
    .orderBy(desc(v2MockBattles.createdAt)).limit(FRIENDLY.perHour);
  const tenth = last[FRIENDLY.perHour - 1];
  if (tenth) throw new GameError('FRIENDLY_LIMIT', 'That is enough friendly battles for now', 409, { until: new Date(tenth.at.getTime() + HOUR_MS).toISOString() });
}

export async function openFriendly(db: Db, accountId: string, input: { playerId: string; capsules?: CapsuleCounts }, clock: Clock): Promise<MockScoutView> {
  await settleMocks(db, clock, eq(v2MockBattles.accountId, accountId));
  const host = await baseOfPlayer(db, input.playerId);
  return db.transaction(async (tx) => {
    const now = clock.now();
    const me = await ensureBaseInTx(tx, accountId, now);
    if (!host || !await clanMates(tx, me.planetId, host.planetId)) throw new GameError('NOT_CLANMATE', 'That commander is not in your clan', 409);
    const mine = settleDoc(docOf(me), now.getTime());
    const theirs = settleDoc(docOf(host), now.getTime());
    if (mine.army.length === 0) throw new GameError('NO_SHIPS', 'No ship is at home', 409);
    // A copy: what the raid's own rule would take is carried, and the base keeps every one.
    const carried = takeCapsules(mine, input.capsules ?? {});
    if (!carried.ok) throw new GameError(carried.code, 'Not enough capsules ready', 400);
    await assertHourOpen(tx, accountId, now);
    await clearTable(tx, accountId, now);
    const boosts = battleBoosts(mine, theirs);
    const [row] = await tx.insert(v2MockBattles).values({
      kind: 'FRIENDLY', accountId, hostAccountId: host.accountId, status: 'SCOUTING', engineVersion: V2_ENGINE_VERSION, seed: randomInt(0, 2 ** 31 - 1),
      fleet: equipFleet(mine, mine.army.map((s) => ({ ...s, hpLost: 0 }))), capsules: withFreeCapsules(carried.taken),
      snapshot: { layout: layoutOf(theirs), garrisons: defenders(theirs), formation: theirs.formation ?? 'STANDARD', ...(boosts ? { boosts } : {}) },
      scoutedAt: now, createdAt: now,
    }).returning();
    if (!row) throw new Error('friendly battle insert returned nothing');
    return mockScoutView(tx, row);
  });
}

export interface FriendlyLogEntry {
  id: string;
  role: 'ATTACKER' | 'DEFENDER';
  /** The other commander. */
  opponent: string; playerId: string;
  stars: number; percent: number; ticks: number;
  at: string;
}

/** The last friendly battles fought from either side, newest first. */
export async function friendlyLog(db: Db, accountId: string, clock: Clock): Promise<FriendlyLogEntry[]> {
  await settleMocks(db, clock, mockBothWays(accountId));
  const m = v2MockBattles;
  const other = sql`case when ${m.accountId} = ${accountId} then ${m.hostAccountId} else ${m.accountId} end`;
  const rows = await db.select({ battle: m, opponent: accounts.displayName, playerId: players.id }).from(m)
    .innerJoin(accounts, eq(accounts.id, other)).innerJoin(v2Bases, eq(v2Bases.accountId, accounts.id))
    .innerJoin(planets, eq(planets.id, v2Bases.planetId)).innerJoin(players, eq(players.id, planets.controllerPlayerId))
    .where(and(mockBothWays(accountId), eq(m.kind, 'FRIENDLY'), eq(m.status, 'DONE'))).orderBy(desc(m.resolvedAt)).limit(LOG_SIZE);
  return rows.map(({ battle, opponent, playerId }) => ({
    id: battle.id, role: battle.accountId === accountId ? 'ATTACKER' : 'DEFENDER', opponent, playerId,
    stars: battle.stars!, percent: battle.percent!, ticks: battle.ticks!, at: battle.resolvedAt!.toISOString(),
  }));
}
