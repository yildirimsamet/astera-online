import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { HELP, clanHelpTaps, openToHelp, type BaseBuilding, type BaseDoc, type OpenUpgrade } from '@astera/rules/base2d';
import type { Queryable } from '../../db/client.js';
import { accounts, clanMemberships, clans, players, v2Bases, v2ClanHelps } from '../../db/schema.js';
import { publishPrivate } from '../../stream/bus.js';
import type { ClanMembershipSnapshot } from '../clanCombat.js';

const DAY_MS = 86_400_000;
/** How far back helps are read, for a running upgrade's card and for the line that tells what is new; the longest upgrade of the game takes four days. */
const NAMED_MS = 7 * DAY_MS;
const dayStart = (now: Date): number => Math.floor(now.getTime() / DAY_MS) * DAY_MS;

/** A mate's upgrade, with whose it is. */
export interface MateUpgrade extends OpenUpgrade { accountId: string; name: string }

/** The clan's members past their settling in. */
export async function readyMembers(q: Queryable, clanId: string, now: Date): Promise<{ playerId: string; accountId: string; name: string }[]> {
  const rows = await q.select({ playerId: clanMemberships.playerId, matureAt: clanMemberships.matureAt, accountId: players.accountId, name: accounts.displayName }).from(clanMemberships)
    .innerJoin(players, eq(players.id, clanMemberships.playerId)).innerJoin(accounts, eq(accounts.id, players.accountId))
    .where(and(eq(clanMemberships.clanId, clanId), isNull(clanMemberships.leftAt)));
  return rows.flatMap(({ matureAt, ...member }) => (matureAt <= now ? [member] : []));
}

/** The mates' upgrades this commander has not helped with and four others have not either, the one that ends first in front. */
export async function openUpgrades(q: Queryable, accountId: string, clanId: string, now: Date): Promise<MateUpgrade[]> {
  const mates = (await readyMembers(q, clanId, now)).filter((m) => m.accountId !== accountId);
  if (mates.length === 0) return [];
  // Out of each mate's document only what is being built leaves the database.
  const bases = await q.select({ accountId: v2Bases.accountId, tree: sql<BaseDoc['tree'] | null>`${v2Bases.doc}->'tree'`,
    going: sql<BaseBuilding[]>`(select coalesce(jsonb_agg(b), '[]'::jsonb) from jsonb_array_elements(${v2Bases.doc}->'econ'->'buildings') b where b ? 'upgradeEndsAt')` })
    .from(v2Bases).where(inArray(v2Bases.accountId, mates.map((m) => m.accountId)));
  const all = bases.flatMap((base) => openToHelp(base.going, base.tree ?? undefined, now.getTime())
    .map((up) => ({ ...up, accountId: base.accountId, name: mates.find((m) => m.accountId === base.accountId)?.name ?? '' })));
  if (all.length === 0) return [];
  const given = await q.select({ helped: v2ClanHelps.helpedAccountId, building: v2ClanHelps.building, level: v2ClanHelps.level, helper: v2ClanHelps.helperAccountId }).from(v2ClanHelps)
    .where(and(inArray(v2ClanHelps.helpedAccountId, [...new Set(all.map((u) => u.accountId))]), inArray(v2ClanHelps.building, [...new Set(all.map((u) => u.id))])));
  return all.filter((up) => {
    const touches = given.filter((g) => g.helped === up.accountId && g.building === up.id && g.level === up.level);
    return touches.length < HELP.helpers && touches.every((g) => g.helper !== accountId);
  }).sort((a, b) => a.endsAt - b.endsAt || (a.id < b.id ? -1 : 1));
}

/** The touches a commander of this clan has in a UTC day, how many are left, and when the next day begins. */
export async function touchesLeft(q: Queryable, accountId: string, clanId: string, now: Date): Promise<{ left: number; max: number; resetsAt: number }> {
  const from = dayStart(now);
  const [clan] = await q.select({ level: clans.level }).from(clans).where(eq(clans.id, clanId));
  const max = clanHelpTaps(clan?.level ?? null);
  const spent = await q.select({ building: v2ClanHelps.building }).from(v2ClanHelps)
    .where(and(eq(v2ClanHelps.helperAccountId, accountId), gte(v2ClanHelps.helpedAt, new Date(from)))).limit(max);
  return { left: max - spent.length, max, resetsAt: from + DAY_MS };
}

/** The clan key's count: how many upgrades one press would shorten now. */
export async function helpCount(q: Queryable, accountId: string, membership: ClanMembershipSnapshot, now: Date): Promise<number> {
  if (membership.matureAt > now) return 0;
  const { left } = await touchesLeft(q, accountId, membership.clanId, now);
  return left === 0 ? 0 : Math.min(left, (await openUpgrades(q, accountId, membership.clanId, now)).length);
}

export interface HelpedBuilding { building: string; level: number; names: string[]; ms: number }
/** One help, with its hour. */
export interface HelpNewsItem { name: string; building: string; ms: number; at: number }
/** What mates did for this base, for its own commander alone. */
export interface HelpsGot {
  /** Who helped with each building's running upgrade: the building's card. */
  helps: HelpedBuilding[];
  /** Every help of late, first to last, on finished levels too: the line that tells what is new (owner 2026-12-29). */
  helpNews: HelpNewsItem[];
}
export async function helpsOf(q: Queryable, accountId: string, doc: BaseDoc, now: number): Promise<HelpsGot> {
  const rows = await q.select({ building: v2ClanHelps.building, level: v2ClanHelps.level, name: accounts.displayName, ms: v2ClanHelps.reducedMs, at: v2ClanHelps.helpedAt }).from(v2ClanHelps)
    .innerJoin(accounts, eq(accounts.id, v2ClanHelps.helperAccountId))
    .where(and(eq(v2ClanHelps.helpedAccountId, accountId), gte(v2ClanHelps.helpedAt, new Date(now - NAMED_MS)))).orderBy(asc(v2ClanHelps.helpedAt), asc(accounts.displayName));
  const helps = doc.econ.buildings.flatMap((b) => {
    if (b.upgradeEndsAt === undefined) return [];
    const level = b.level + 1;
    const mine = rows.filter((r) => r.building === b.id && r.level === level);
    return mine.length === 0 ? [] : [{ building: b.id, level, names: mine.map((r) => r.name), ms: mine.reduce((sum, r) => sum + r.ms, 0) }];
  });
  return { helps, helpNews: rows.map(({ name, building, ms, at }) => ({ name, building, ms, at: at.getTime() })) };
}

/** A commander's long upgrade began, ended or got shorter: their clan reads its list again. Asked at every write of a base, so it looks for a clan only then. */
export async function tellClanOfUpgrades(q: Queryable, playerId: string, before: BaseDoc, after: BaseDoc, now: Date): Promise<void> {
  const going = (doc: BaseDoc): string => openToHelp(doc.econ.buildings, doc.tree, 0).map((up) => `${up.id}:${String(up.endsAt)}`).join();
  if (going(before) === going(after)) return;
  const [seat] = await q.select({ clanId: clanMemberships.clanId, matureAt: clanMemberships.matureAt }).from(clanMemberships).where(and(eq(clanMemberships.playerId, playerId), isNull(clanMemberships.leftAt)));
  if (!seat || seat.matureAt > now) return;
  for (const mate of await readyMembers(q, seat.clanId, now)) if (mate.playerId !== playerId) await publishPrivate(q, mate.playerId, 'help');
}
