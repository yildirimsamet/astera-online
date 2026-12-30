import { eq, sql } from 'drizzle-orm';
import { helpCut, reduceQueueTime } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Queryable } from '../../db/client.js';
import { accounts, v2ClanHelps } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { clanActor } from '../clan.js';
import { activeClanMembership } from '../clanCombat.js';
import { GameError } from '../planet.js';
import { lockBases, saveBase, settleRow } from './base.js';
import { openUpgrades, touchesLeft, type MateUpgrade } from './clanHelpReads.js';

/** Of a mate's base a name, a building, its level, its end and what a touch takes off it, and nothing more. */
interface HelpRow { name: string; building: string; level: number; endsAt: number; cutMs: number }
export interface ClanHelpView {
  left: number; max: number; resetsAt: number; opensAt: number | null;
  rows: HelpRow[];
}

const rowOf = ({ name, type, level, endsAt }: MateUpgrade, cutMs: number): HelpRow => ({ name, building: type, level, endsAt, cutMs });

const seatOf = async (q: Queryable, accountId: string) => {
  const seat = await activeClanMembership(q, (await clanActor(q, accountId)).playerId);
  if (!seat) throw new GameError('NOT_IN_CLAN', 'You do not belong to a clan', 403);
  return seat;
};

export async function clanHelpView(q: Queryable, accountId: string, now: Date): Promise<ClanHelpView> {
  const seat = await seatOf(q, accountId), ready = seat.matureAt <= now;
  const rows = ready ? await openUpgrades(q, accountId, seat.clanId, now) : [];
  return { ...await touchesLeft(q, accountId, seat.clanId, now), opensAt: ready ? null : seat.matureAt.getTime(),
    rows: rows.map((up) => rowOf(up, helpCut(up, now.getTime()))) };
}

/**
 * ONE PRESS HELPS THEM ALL (v2 growth phase 12), as many as the day's touches reach, the upgrade that ends first in front.
 * Presses of one helper wait for each other, so their touches are counted once; then the helped bases are locked together
 * (`lockBases`), never the helper's own. What is still to be helped is read again under those locks (EN-03): an upgrade that
 * ended or was helped meanwhile costs nothing. `touched`: the helped ones as they stood before it, each with what it did lose.
 */
export async function helpClan(db: Db, accountId: string, clock: Clock): Promise<ClanHelpView & { helped: number; touched: HelpRow[] }> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`v2_clan_help:${accountId}`}, 0))`);
    // Each touch's row holds the helper's account: taken ahead of any base, as a store's order takes them.
    await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, accountId)).for('key share');
    const seat = await seatOf(tx, accountId);
    if (seat.matureAt > clock.now()) throw new GameError('CLAN_ADAPTING', 'Clan help opens after adaptation', 409, { until: seat.matureAt.toISOString() });
    const wanted = (await openUpgrades(tx, accountId, seat.clanId, clock.now())).slice(0, (await touchesLeft(tx, accountId, seat.clanId, clock.now())).left);
    const bases = wanted.length === 0 ? [] : await lockBases(tx, [...new Set(wanted.map((up) => up.accountId))]);
    const now = clock.now();
    const open = bases.length === 0 ? [] : (await openUpgrades(tx, accountId, seat.clanId, now)).filter((up) => wanted.some((w) => w.accountId === up.accountId && w.id === up.id && w.level === up.level));
    const lost = new Map<MateUpgrade, number>();
    for (const row of bases) {
      const mine = open.filter((up) => up.accountId === row.accountId);
      if (mine.length === 0) continue;
      let doc = await settleRow(tx, row, now);
      for (const up of mine) {
        const cut = reduceQueueTime(doc, { kind: 'building', buildingId: up.id }, helpCut(up, now.getTime()), now.getTime());
        if (!cut.ok) throw new Error(`upgrade ${up.id} ended under its own lock`);
        doc = cut.doc;
        lost.set(up, cut.reducedMs);
        await tx.insert(v2ClanHelps).values({ helpedAccountId: row.accountId, building: up.id, level: up.level, helperAccountId: accountId, reducedMs: Math.round(cut.reducedMs), helpedAt: now });
      }
      await saveBase(tx, row, doc, now);
      await publish(tx, row.home.playerId, 'build_complete');
    }
    return { ...await clanHelpView(tx, accountId, now), helped: open.length, touched: open.map((up) => rowOf(up, lost.get(up) ?? 0)) };
  });
}
