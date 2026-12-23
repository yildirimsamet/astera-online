import { randomInt } from 'node:crypto';
import { INVITE_CODE_ALPHABET, INVITE_CODE_LENGTH, REFERRAL, inviteCodeOf, referralTier, type CosmeticId } from '@astera/rules';
import { normalizeIP } from '@fastify/rate-limit';
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Clock } from '../../clock.js';
import type { Db, Queryable, Tx } from '../../db/client.js';
import { accountTraces, accounts, referralCodes, referrals, v2Bases } from '../../db/schema.js';
import { accountIsBanned } from '../accountBan.js';
import { grantWonCosmetic } from '../cosmetics.js';
import { securityDigest } from '../mail.js';
import { GameError } from '../planet.js';
import { ensureBaseInTx, settleRow } from './base.js';
import { DISPOSABLE_MAIL_DOMAINS } from './disposableMail.generated.js';
import { creditSettledGems } from './gems.js';

/**
 * INVITE A FRIEND (owner 2026-12-23, docs/davet-odulu-plani-2026-12-23.md). A friend takes a commander's code within two
 * days of signing up; with a verified email and Command Center 3 both take gems, the inviter for three friends at most.
 *
 * An invite is judged only once both steps are done, and only against accounts OLDER than the friend's: of two accounts
 * that share a device or a mailbox the first one counts. A shared network is no proof (homes, schools and phone
 * networks share one), so it only waits until the friend has played on three different days. The player is told the
 * state and never the reason: no answer, error code or client file may name one (owner).
 */
const REVIEW_PLAY_DAYS = 3;
const TRACE_KEPT_MS = 90 * 86_400_000;
/** The panel's list. Friends still on their steps past it are counted, judged and paid the same. */
const LISTED = 50;

/** One mailbox, however it is written: the tag is dropped, and Gmail's dots with it. Never used to sign in. */
export function mailboxOf(email: string): string {
  const at = email.lastIndexOf('@');
  const host = email.slice(at + 1).toLowerCase();
  const typed = email.slice(0, at).toLowerCase();
  const domain = host === 'googlemail.com' ? 'gmail.com' : host;
  const local = typed.startsWith('+') ? typed : typed.split('+')[0]!;
  return `${domain === 'gmail.com' ? local.replaceAll('.', '') : local}@${domain}`;
}

/** `box.mailinator.com` is as throwaway as `mailinator.com`. */
function isDisposable(domain: string): boolean {
  const labels = domain.split('.');
  return labels.some((_, i) => DISPOSABLE_MAIL_DOMAINS.has(labels.slice(i).join('.')));
}

const utcDay = (now: Date): string => now.toISOString().slice(0, 10);

type TraceKind = (typeof accountTraces.$inferSelect)['kind'];
const traceKey = (secret: string, kind: TraceKind, value: string): string => securityDigest(secret, `trace:${kind}:${value}`);

/**
 * Every commander leaves these when the game asks for their invites, at each opening (owner 2026-12-23): a second account
 * is told from its first even when the first never touched an invite. One already there is renewed once a day at most.
 */
export async function leaveTraces(q: Queryable, secret: string, who: Visitor, seal: string, now: Date): Promise<void> {
  await q.insert(accountTraces).values([
    { accountId: who.accountId, kind: 'ip', key: traceKey(secret, 'ip', normalizeIP(who.ip)), seenAt: now },
    { accountId: who.accountId, kind: 'device', key: traceKey(secret, 'device', seal), seenAt: now },
  ]).onConflictDoUpdate({
    target: [accountTraces.accountId, accountTraces.kind, accountTraces.key], set: { seenAt: now },
    setWhere: lt(accountTraces.seenAt, new Date(now.getTime() - 86_400_000)),
  });
}

/** Who is asking, and from where. */
export interface Visitor { accountId: string; ip: string }

/** The commander opened the game (`markSeen`, hourly at most): a friend's open invite counts the days they came. */
export async function noteInviteVisit(db: Db, accountId: string, now: Date): Promise<void> {
  const today = utcDay(now);
  await db.update(referrals).set({ playDays: sql`${referrals.playDays} + 1`, lastPlayDay: today }).where(and(
    eq(referrals.friendId, accountId), inArray(referrals.state, ['STEPS', 'REVIEW']), lt(referrals.lastPlayDay, today),
  ));
}

/** The worker's sweep: a trace nobody has renewed for 90 days is forgotten. */
export async function sweepAccountTraces(db: Db, clock: Clock): Promise<void> {
  await db.delete(accountTraces).where(lt(accountTraces.seenAt, new Date(clock.now().getTime() - TRACE_KEPT_MS)));
}

const friendAccount = alias(accounts, 'friend');
const inviterAccount = alias(accounts, 'inviter');
const other = alias(accounts, 'other');
const otherTrace = alias(accountTraces, 'other_trace');

/** An older account was seen with the same device, or on the same network. */
async function sharedWithOlder(tx: Tx, friend: { id: string; createdAt: Date }, kind: TraceKind): Promise<boolean> {
  const [found] = await tx.select({ id: other.id }).from(accountTraces)
    .innerJoin(otherTrace, and(eq(otherTrace.kind, accountTraces.kind), eq(otherTrace.key, accountTraces.key)))
    .innerJoin(other, eq(other.id, otherTrace.accountId))
    .where(and(eq(accountTraces.accountId, friend.id), eq(accountTraces.kind, kind), ne(other.id, friend.id), lt(other.createdAt, friend.createdAt)))
    .limit(1);
  return found !== undefined;
}

/** An older account signs in with the same mailbox, or an earlier invite counted it (its account may be gone since). */
async function mailboxTaken(tx: Tx, friend: { id: string; createdAt: Date }, inviteId: string, mailbox: string, mailKey: string): Promise<boolean> {
  const [counted] = await tx.select({ id: referrals.id }).from(referrals).where(and(eq(referrals.mailKey, mailKey), ne(referrals.id, inviteId)));
  if (counted) return true;
  const domain = mailbox.slice(mailbox.lastIndexOf('@') + 1);
  const near = await tx.select({ email: accounts.email }).from(accounts).where(and(
    ne(accounts.id, friend.id), lt(accounts.createdAt, friend.createdAt), isNotNull(accounts.email),
    sql`lower(left(${accounts.email}, 1)) = ${mailbox.slice(0, 1)}`,
    inArray(sql`lower(split_part(${accounts.email}, '@', 2))`, domain === 'gmail.com' ? ['gmail.com', 'googlemail.com'] : [domain]),
  ));
  return near.some((row) => row.email !== null && mailboxOf(row.email) === mailbox);
}

/** Judges one invite whose friend has done both steps. READY and REFUSED are final. */
async function judge(db: Db, secret: string, inviteId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [invite] = await tx.select().from(referrals).where(eq(referrals.id, inviteId)).for('update');
    if (!invite?.friendId || (invite.state !== 'STEPS' && invite.state !== 'REVIEW')) return;
    const [friend] = await tx.select({ id: accounts.id, email: accounts.email, createdAt: accounts.createdAt })
      .from(accounts).where(eq(accounts.id, invite.friendId));
    if (!friend?.email) return;
    // In a WHERE on purpose: selected from one table, drizzle drops the table names inside `accountIsBanned`.
    const [banned] = await tx.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, friend.id), accountIsBanned));
    const mailbox = mailboxOf(friend.email);
    const mailKey = securityDigest(secret, `mailbox:${mailbox}`);
    const verdict = banned ? 'BANNED'
      : await sharedWithOlder(tx, friend, 'device') ? 'DEVICE'
        : isDisposable(mailbox.slice(mailbox.lastIndexOf('@') + 1)) ? 'DISPOSABLE_MAIL'
          : await mailboxTaken(tx, friend, invite.id, mailbox, mailKey) ? 'MAILBOX'
            : invite.playDays < REVIEW_PLAY_DAYS && await sharedWithOlder(tx, friend, 'ip') ? 'IP' : null;
    const state = verdict === null ? 'READY' : verdict === 'IP' ? 'REVIEW' : 'REFUSED';
    await tx.update(referrals).set({ state, verdict, mailKey: state === 'REFUSED' ? null : mailKey }).where(eq(referrals.id, invite.id));
  });
}

/** Judges every invite of this commander, on either side, that is ripe for it. */
async function judgeRipe(db: Db, secret: string, accountId: string): Promise<void> {
  const ripe = await db.select({ id: referrals.id }).from(referrals)
    .innerJoin(accounts, eq(accounts.id, referrals.friendId))
    .innerJoin(v2Bases, eq(v2Bases.accountId, referrals.friendId))
    .where(and(
      or(eq(referrals.inviterId, accountId), eq(referrals.friendId, accountId)),
      isNotNull(accounts.emailVerifiedAt), isNotNull(accounts.email), gte(v2Bases.km, REFERRAL.friendLevel),
      or(eq(referrals.state, 'STEPS'), and(eq(referrals.state, 'REVIEW'), gte(referrals.playDays, REVIEW_PLAY_DAYS))),
    )).orderBy(asc(referrals.createdAt));
  for (const { id } of ripe) await judge(db, secret, id);
}

/** An invite as either side sees it. `FULL`: a good friend, past the inviter's three. */
export interface InviteLine {
  id: string;
  /** The other commander; null once they have left the game. */
  name: string | null;
  mail: boolean;
  level: number;
  state: 'STEPS' | 'REVIEW' | 'READY' | 'CLAIMED' | 'FULL' | 'REFUSED';
  tier: number | null;
}

export interface InviteView {
  code: string | null;
  taken: number;
  /** Rewards waiting to be taken, on both sides. */
  claimable: number;
  canAccept: boolean;
  friends: InviteLine[];
  /** The invite this commander came by. */
  invite: InviteLine | null;
}

export async function inviteView(db: Db, secret: string, accountId: string, now: Date): Promise<InviteView> {
  await judgeRipe(db, secret, accountId);
  const [me] = await db.select({ createdAt: accounts.createdAt, code: referralCodes.code }).from(accounts)
    .leftJoin(referralCodes, eq(referralCodes.accountId, accounts.id)).where(eq(accounts.id, accountId));
  if (!me) throw new GameError('ACCOUNT_NOT_FOUND', 'Account not found', 404);
  const lines = (where: ReturnType<typeof eq>) => db.select({
    invite: referrals, friendName: friendAccount.displayName, inviterName: inviterAccount.displayName,
    mailAt: friendAccount.emailVerifiedAt, km: v2Bases.km,
  }).from(referrals)
    .leftJoin(friendAccount, eq(friendAccount.id, referrals.friendId))
    .leftJoin(inviterAccount, eq(inviterAccount.id, referrals.inviterId))
    .leftJoin(v2Bases, eq(v2Bases.accountId, referrals.friendId))
    .where(where);
  const [mine] = await lines(eq(referrals.friendId, accountId));
  // Paid ones first, in their order, then those waiting to be taken, then the rest, newest first.
  const brought = await lines(and(
    eq(referrals.inviterId, accountId),
    // Someone who left before finishing is nobody's friend any more.
    or(isNotNull(referrals.friendId), inArray(referrals.state, ['READY', 'REFUSED'])),
  )!).orderBy(asc(referrals.tier), desc(eq(referrals.state, 'READY')), desc(referrals.createdAt)).limit(LISTED);
  const taken = brought.filter((l) => l.invite.tier !== null).length;
  const full = taken >= REFERRAL.tiers.length;
  const steps = (line: (typeof brought)[number]) => {
    // Judged good: both steps were done, whatever became of the account since.
    const done = line.invite.state === 'READY';
    return { mail: done || line.mailAt !== null, level: done ? REFERRAL.friendLevel : Math.min(line.km ?? 1, REFERRAL.friendLevel) };
  };
  const friends = brought.map((line): InviteLine => ({
    id: line.invite.id, name: line.friendName, ...steps(line), tier: line.invite.tier,
    state: line.invite.tier !== null ? 'CLAIMED' : line.invite.state === 'READY' && full ? 'FULL' : line.invite.state,
  }));
  const invite: InviteLine | null = mine ? {
    id: mine.invite.id, name: mine.inviterName, ...steps(mine), tier: null,
    state: mine.invite.friendClaimedAt !== null ? 'CLAIMED' : mine.invite.state,
  } : null;
  return {
    code: me.code, taken,
    claimable: Math.min(friends.filter((f) => f.state === 'READY').length, REFERRAL.tiers.length - taken) + (invite?.state === 'READY' ? 1 : 0),
    canAccept: !mine && isNew(me.createdAt, now),
    friends, invite,
  };
}

const isNew = (createdAt: Date, now: Date): boolean => now.getTime() - createdAt.getTime() <= REFERRAL.acceptWithinMs;

const newCode = (): string => Array.from({ length: INVITE_CODE_LENGTH }, () => INVITE_CODE_ALPHABET[randomInt(INVITE_CODE_ALPHABET.length)]).join('');

/** The commander's own code, made on the first ask. */
export async function openInviteCode(db: Db, accountId: string, now: Date): Promise<void> {
  // The code is one of 850 billion: a second try is already a formality.
  for (let attempt = 0; attempt < 3; attempt++) {
    await db.insert(referralCodes).values({ accountId, code: newCode(), createdAt: now }).onConflictDoNothing();
    const [row] = await db.select({ code: referralCodes.code }).from(referralCodes).where(eq(referralCodes.accountId, accountId));
    if (row) return;
  }
  throw new Error('No free invite code');
}

const codeOwner = async (db: Db, typed: string) => {
  const code = inviteCodeOf(typed);
  if (code === null) return null;
  const [owner] = await db.select({ id: accounts.id, name: accounts.displayName, createdAt: accounts.createdAt }).from(referralCodes)
    .innerJoin(accounts, eq(accounts.id, referralCodes.accountId))
    .where(and(eq(referralCodes.code, code), sql`not ${accountIsBanned}`, isNull(accounts.deletionApprovedAt)));
  return owner ?? null;
};

const unknownCode = () => new GameError('INVITE_CODE_UNKNOWN', 'No commander has this invite code', 404);

/** Whose code it is, for someone who has not signed up yet. */
export async function inviteFrom(db: Db, typed: string): Promise<{ name: string }> {
  const owner = await codeOwner(db, typed);
  if (!owner) throw unknownCode();
  return { name: owner.name };
}

/** A new commander takes a friend's code. The same code again is an answer lost on the way, not a second invite. */
export async function acceptInvite(db: Db, secret: string, who: Visitor, input: { code: string; seal: string }, now: Date): Promise<void> {
  const owner = await codeOwner(db, input.code);
  if (!owner) throw unknownCode();
  const [me] = await db.select({ createdAt: accounts.createdAt }).from(accounts).where(eq(accounts.id, who.accountId));
  // The inviter was here first: two new accounts cannot invite each other.
  const fits = me !== undefined && isNew(me.createdAt, now) && owner.createdAt < me.createdAt;
  if (fits) {
    await db.insert(referrals).values({ inviterId: owner.id, friendId: who.accountId, lastPlayDay: utcDay(now), createdAt: now }).onConflictDoNothing();
  }
  const [taken] = await db.select({ inviterId: referrals.inviterId }).from(referrals).where(eq(referrals.friendId, who.accountId));
  if (taken?.inviterId !== owner.id) throw new GameError('INVITE_REFUSED', 'This invite cannot be used by this account', 409);
  await leaveTraces(db, secret, who, input.seal, now);
}

const notReady = () => new GameError('INVITE_NOT_READY', 'This invite has no reward to take', 409);

/** Pays one side of an invite: the base is locked first, as every other order does, then the invite. */
export async function claimInvite(db: Db, secret: string, accountId: string, inviteId: string, now: Date): Promise<{ gems: number; cosmeticId?: CosmeticId }> {
  await judgeRipe(db, secret, accountId);
  return db.transaction(async (tx) => {
    const base = await ensureBaseInTx(tx, accountId, now);
    const [invite] = await tx.select().from(referrals).where(eq(referrals.id, inviteId)).for('update');
    const asFriend = invite?.friendId === accountId;
    if (!invite || (!asFriend && invite.inviterId !== accountId)) throw new GameError('INVITE_NOT_FOUND', 'No such invite', 404);
    if (invite.state !== 'READY') throw notReady();
    if ((asFriend ? invite.friendClaimedAt : invite.inviterClaimedAt) !== null) throw new GameError('INVITE_CLAIMED', 'This reward has been taken', 409);
    if (asFriend) {
      await tx.update(referrals).set({ friendClaimedAt: now }).where(eq(referrals.id, invite.id));
      await creditSettledGems(tx, base, await settleRow(tx, base, now), REFERRAL.friendGems, 'REFERRAL_FRIEND', `referral:${accountId}`, now);
      return { gems: REFERRAL.friendGems };
    }
    // The base's lock makes this commander's claims wait for each other, so two at once are the first and the second.
    const taken = await tx.$count(referrals, and(eq(referrals.inviterId, accountId), isNotNull(referrals.tier)));
    const tier = taken + 1;
    const reward = referralTier(tier);
    if (!reward) throw new GameError('INVITE_FULL', 'Every invite reward has been taken', 409);
    const ref = `referral:${accountId}:${String(tier)}`;
    await tx.update(referrals).set({ tier, inviterClaimedAt: now }).where(eq(referrals.id, invite.id));
    await creditSettledGems(tx, base, await settleRow(tx, base, now), reward.gems, 'REFERRAL', ref, now);
    if (reward.cosmeticId) {
      await grantWonCosmetic(tx, { accountId, seasonId: base.home.seasonId, cosmeticId: reward.cosmeticId, source: 'REFERRAL', orderRef: ref }, now);
    }
    return { ...reward };
  });
}
