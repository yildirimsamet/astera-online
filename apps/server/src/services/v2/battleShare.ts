import { BATTLE_SHARE, inviteCodeOf, postIdIn, postedAt } from '@astera/rules';
import { challengeWeek, challengeWindow } from '@astera/rules/siege2d';
import { and, desc, eq, gte, inArray, isNull, lte, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Clock } from '../../clock.js';
import type { Db } from '../../db/client.js';
import { accountTraces, accounts, planets, pushDevices, referralCodes, v2Bases, v2BattleShares, v2Raids } from '../../db/schema.js';
import { accountIsBanned } from '../accountBan.js';
import { sendPush, type PushMessage } from '../notificationCenter.js';
import { notify } from '../notifications.js';
import { GameError } from '../planet.js';
import { creditAccountGems } from './gems.js';
import { V2_ENGINE_VERSION } from './siege.js';
import { linkBehind, readPost, type XPost } from './xPost.js';

/**
 * A BATTLE SHARED ON X PAYS A DAY LATER (owner 2026-12-25, docs/savas-videosu-paylasim-plani-2026-12-25.md). The commander
 * hands in the post's link; a day after it was written the worker looks whether it still stands and pays. A post counts
 * once in the whole game, and in a week each account, X author and device has one. The last two are only ever answered with
 * `SHARE_REFUSED`: how sharing is checked is not told (as with invites). The gems never ask what the post says.
 *
 * WHAT CANNOT BE READ COUNTS FOR THE COMMANDER (owner 2026-12-25: nobody may stop playing over this). While X does not
 * answer a post is taken, and paid on time, unseen; only a post X itself calls gone, twice, pays nothing.
 */
const MINUTE = 60_000, DAY = 24 * 60 * MINUTE;
/** The last won battle is offered for a film this long. */
const FILM_MS = 3 * DAY;
/** A post is at most this old, and its battle was fought at most this long before it. */
const RECENT_MS = 7 * DAY;
/** "Not there" is asked twice, this far apart, before it counts. */
const SECOND_LOOK_MS = 30 * MINUTE;
const MISSES = 2;
/** How long a look belongs to the worker that took it. */
const LOOK_MS = 15 * MINUTE;
const LOOKS = 20;
const SITE = 'asteraonline.space';

export interface BattleShareView {
  gems: number;
  /** When the next week's reward opens. */
  resetsAt: string;
  /** This week's reward can still be earned. */
  open: boolean;
  /** The last post was not found when its day was over; it, or another, can be handed in. */
  lost: boolean;
  waiting: { url: string; dueAt: string } | null;
  /** Paid, and not shown to the commander yet. */
  unseen: { id: string; gems: number } | null;
  /** The last won battle whose film can still be made and handed in. */
  battle: { raidId: string; stars: number; percent: number } | null;
}

const urlOf = (postId: string): string => `https://x.com/i/status/${postId}`;

export async function battleShareView(db: Db, accountId: string, now: Date): Promise<BattleShareView> {
  const week = challengeWeek(now.getTime());
  const shares = await db.select().from(v2BattleShares).where(eq(v2BattleShares.accountId, accountId))
    .orderBy(desc(v2BattleShares.createdAt)).limit(10);
  // Both fleets met in it, and the client still fights it the way it went (`raidReplay`).
  const [won] = await db.select({ raidId: v2Raids.id, result: v2Raids.result }).from(v2Raids).where(and(
    eq(v2Raids.attackerAccountId, accountId), eq(v2Raids.status, 'RESOLVED'), eq(v2Raids.engineVersion, V2_ENGINE_VERSION),
    gte(v2Raids.resolvedAt, new Date(now.getTime() - FILM_MS)), sql`(${v2Raids.result} ->> 'stars')::int > 0`,
    sql`(jsonb_path_exists(${v2Raids.snapshot}, '$.garrisons[*].ships[*]') OR (${v2Raids.snapshot} ? 'defenderCommander'))`,
  )).orderBy(desc(v2Raids.resolvedAt)).limit(1);
  const thisWeek = shares.filter((s) => s.week === week);
  const waiting = shares.find((s) => s.state === 'WAITING');
  const open = thisWeek.every((s) => s.state === 'GONE');
  const unseen = shares.findLast((s) => s.state === 'PAID' && s.seenAt === null);
  return {
    gems: BATTLE_SHARE.gems,
    resetsAt: new Date(challengeWindow(week).endsAt).toISOString(),
    open,
    lost: open && shares[0]?.state === 'GONE' && now.getTime() - shares[0].createdAt.getTime() < RECENT_MS,
    waiting: waiting ? { url: urlOf(waiting.postId), dueAt: waiting.dueAt.toISOString() } : null,
    unseen: unseen ? { id: unseen.id, gems: BATTLE_SHARE.gems } : null,
    battle: won ? { raidId: won.raidId, stars: won.result?.stars ?? 0, percent: won.result?.percent ?? 0 } : null,
  };
}

/** The post carries this commander's invite, or names the game and nobody else's invite. A link that cannot be followed is taken for theirs. */
async function isTheirs(post: XPost, code: string | undefined): Promise<boolean> {
  let ours = post.named, another = false;
  for (const short of post.links) {
    const to = await linkBehind(short);
    if (to === null) ours = true;
    else if (to.hostname === SITE && /^\/i\/[^/]+\/?$/u.test(to.pathname)) {
      if (inviteCodeOf(to.pathname.split('/')[2]!) === code) return true;
      another = true;
    }
  }
  return ours && !another;
}

const trace = alias(accountTraces, 'their_trace');
/** Another account seen on this one's device has a share this week. */
async function deviceShared(db: Db, accountId: string, week: number): Promise<boolean> {
  const [found] = await db.select({ id: v2BattleShares.id }).from(accountTraces)
    .innerJoin(trace, and(eq(trace.kind, accountTraces.kind), eq(trace.key, accountTraces.key), ne(trace.accountId, accountTraces.accountId)))
    .innerJoin(v2BattleShares, and(eq(v2BattleShares.accountId, trace.accountId), eq(v2BattleShares.week, week), ne(v2BattleShares.state, 'GONE')))
    .where(and(eq(accountTraces.accountId, accountId), eq(accountTraces.kind, 'device'))).limit(1);
  return found !== undefined;
}

const refused = () => new GameError('SHARE_REFUSED', 'This post cannot be used', 409);
const weekDone = () => new GameError('SHARE_WEEK_DONE', 'This week\'s share is already in', 409);

export async function handInShare(db: Db, accountId: string, typed: string, now: Date): Promise<void> {
  const postId = postIdIn(typed);
  if (postId === null) throw new GameError('SHARE_LINK_INVALID', 'That is not a link to a post on X', 400);
  const week = challengeWeek(now.getTime());
  const [mine] = await db.select({ id: v2BattleShares.id }).from(v2BattleShares)
    .where(and(eq(v2BattleShares.accountId, accountId), eq(v2BattleShares.week, week), ne(v2BattleShares.state, 'GONE')));
  if (mine) throw weekDone();
  // Everything the database knows comes before X is asked.
  const [used] = await db.select({ accountId: v2BattleShares.accountId, state: v2BattleShares.state }).from(v2BattleShares).where(eq(v2BattleShares.postId, postId));
  // Their own post, once taken for gone: it may only have been out of sight.
  const again = used?.accountId === accountId && used.state === 'GONE';
  if ((used && !again) || await deviceShared(db, accountId, week)) throw refused();
  const [invite] = await db.select({ code: referralCodes.code }).from(referralCodes).where(eq(referralCodes.accountId, accountId));

  const answer = await readPost(postId);
  if (answer === 'GONE') throw new GameError('SHARE_POST_NOT_FOUND', 'No public post was found at that link', 404);
  if (answer && !await isTheirs(answer.post, invite?.code)) throw new GameError('SHARE_NO_LINK', 'Your invite link is not in this post', 409);
  const written = new Date(postedAt(postId));
  const [battle] = await db.select({ id: v2Raids.id }).from(v2Raids).where(and(
    eq(v2Raids.attackerAccountId, accountId), eq(v2Raids.status, 'RESOLVED'), sql`${v2Raids.result} ? 'stars'`,
    lte(v2Raids.resolvedAt, written), gte(v2Raids.resolvedAt, new Date(written.getTime() - RECENT_MS)),
  )).limit(1);
  if (!battle || now.getTime() - written.getTime() > RECENT_MS) throw new GameError('SHARE_OLD', 'This post is not of a recent battle', 409);

  const dueAt = new Date(written.getTime() + BATTLE_SHARE.standsMs);
  if (again) await db.delete(v2BattleShares).where(and(eq(v2BattleShares.postId, postId), eq(v2BattleShares.accountId, accountId), eq(v2BattleShares.state, 'GONE')));
  // The indexes have the last word: two presses, or two accounts with one X name, in the same moment (EN-03).
  const [row] = await db.insert(v2BattleShares).values({ accountId, week, postId, author: answer?.post.author ?? null, dueAt, lookAt: dueAt, createdAt: now })
    .onConflictDoNothing().returning({ id: v2BattleShares.id });
  if (row) return;
  const [same] = await db.select({ id: v2BattleShares.id }).from(v2BattleShares)
    .where(and(eq(v2BattleShares.accountId, accountId), eq(v2BattleShares.week, week), ne(v2BattleShares.state, 'GONE')));
  throw same ? weekDone() : refused();
}

export async function seeShare(db: Db, accountId: string, id: string, now: Date): Promise<void> {
  await db.update(v2BattleShares).set({ seenAt: now })
    .where(and(eq(v2BattleShares.id, id), eq(v2BattleShares.accountId, accountId), eq(v2BattleShares.state, 'PAID'), isNull(v2BattleShares.seenAt)));
}

type Share = typeof v2BattleShares.$inferSelect;

/**
 * The worker's look at every post whose day is over (EN-10). Never inside a transaction: X may take its time. `stop`: the
 * server is closing and waits for nobody; what is left is looked at again after `LOOK_MS`.
 */
export async function sweepBattleShares(db: Db, clock: Clock, stop?: AbortSignal): Promise<void> {
  const now = clock.now();
  const due = db.select({ id: v2BattleShares.id }).from(v2BattleShares)
    .where(and(eq(v2BattleShares.state, 'WAITING'), lte(v2BattleShares.lookAt, now))).orderBy(v2BattleShares.lookAt).limit(LOOKS).for('update', { skipLocked: true });
  const taken = await db.update(v2BattleShares).set({ lookAt: new Date(now.getTime() + LOOK_MS) }).where(inArray(v2BattleShares.id, due)).returning();
  for (const share of taken) {
    const answer = await readPost(share.postId, stop);
    // Cut short is not silence: that would pay a post nobody looked at.
    if (stop?.aborted) return;
    if (answer === 'GONE' && share.misses + 1 < MISSES) {
      await db.update(v2BattleShares).set({ misses: share.misses + 1, lookAt: new Date(now.getTime() + SECOND_LOOK_MS) }).where(eq(v2BattleShares.id, share.id));
      continue;
    }
    await settle(db, share, answer !== 'GONE', clock.now());
  }
}

/** Pays, or closes a post that is gone, and tells the commander. */
async function settle(db: Db, share: Share, stands: boolean, now: Date): Promise<void> {
  const told = await db.transaction(async (tx) => {
    const [open] = await tx.select().from(v2BattleShares).where(and(eq(v2BattleShares.id, share.id), eq(v2BattleShares.state, 'WAITING'))).for('update');
    if (!open) return null;
    const [banned] = await tx.select({ id: accounts.id }).from(accounts).where(and(eq(accounts.id, share.accountId), accountIsBanned));
    const paid = stands && !banned;
    await tx.update(v2BattleShares).set({ state: paid ? 'PAID' : 'GONE', settledAt: now }).where(eq(v2BattleShares.id, share.id));
    if (banned) return null;
    if (paid) await creditAccountGems(tx, share.accountId, BATTLE_SHARE.gems, 'BATTLE_SHARE', share.id, now);
    const [home] = await tx.select({ planetId: planets.id, playerId: planets.controllerPlayerId }).from(v2Bases)
      .innerJoin(planets, eq(planets.id, v2Bases.planetId)).where(eq(v2Bases.accountId, share.accountId));
    if (!home?.playerId) return null;
    await notify(tx, { playerId: home.playerId, kind: 'battle_share', payload: { paid, gems: BATTLE_SHARE.gems }, at: now, refId: share.id });
    return { paid, planetId: home.planetId };
  });
  if (!told) return;
  const devices = await db.select({ token: pushDevices.token, locale: pushDevices.locale }).from(pushDevices).where(eq(pushDevices.accountId, share.accountId));
  await sendPush(db, devices, (locale) => pushOf(locale, told.paid, share.id, told.planetId), now);
}

type Locale = (typeof pushDevices.$inferSelect)['locale'];
const GEMS = String(BATTLE_SHARE.gems);
const COPY: Record<Locale, Record<'paid' | 'gone', { title: string; body: string }>> = {
  tr: {
    paid: { title: `${GEMS} elmas hesabında`, body: `Paylaştığın savaş 24 saattir yayında. ${GEMS} elmasın geldi.` },
    gone: { title: 'Gönderin bulunamadı', body: `Savaş gönderini X’te bulamadık. Hâlâ yayındaysa linkini yeniden yapıştır, ${GEMS} elmasını al.` },
  },
  en: {
    paid: { title: `${GEMS} gems are yours`, body: `Your shared battle has been up for 24 hours. Your ${GEMS} gems are here.` },
    gone: { title: 'We could not find your post', body: `We could not find your battle post on X. If it is still up, paste its link again and get your ${GEMS} gems.` },
  },
  de: {
    paid: { title: `${GEMS} Edelsteine für dich`, body: `Deine geteilte Schlacht steht seit 24 Stunden. Deine ${GEMS} Edelsteine sind da.` },
    gone: { title: 'Dein Beitrag wurde nicht gefunden', body: `Wir haben deinen Schlachtbeitrag auf X nicht gefunden. Ist er noch online, füge den Link noch einmal ein und hol dir die ${GEMS} Edelsteine.` },
  },
  es: {
    paid: { title: `${GEMS} gemas para ti`, body: `Tu batalla compartida lleva 24 horas publicada. Ya tienes tus ${GEMS} gemas.` },
    gone: { title: 'No encontramos tu publicación', body: `No encontramos la publicación de tu batalla en X. Si sigue ahí, pega el enlace otra vez y recibe tus ${GEMS} gemas.` },
  },
  fr: {
    paid: { title: `${GEMS} gemmes pour toi`, body: `Ta bataille partagée est en ligne depuis 24 heures. Tes ${GEMS} gemmes sont là.` },
    gone: { title: 'Publication introuvable', body: `Nous n’avons pas trouvé la publication de ta bataille sur X. Si elle est encore en ligne, colle à nouveau son lien et reçois tes ${GEMS} gemmes.` },
  },
  ja: {
    paid: { title: `ジェム${GEMS}個を獲得`, body: `共有した戦闘が24時間公開されました。ジェム${GEMS}個を受け取りました。` },
    gone: { title: '投稿が見つかりません', body: `Xで戦闘の投稿が見つかりませんでした。まだ公開中なら、リンクをもう一度貼るとジェム${GEMS}個を受け取れます。` },
  },
};
const pushOf = (locale: Locale, paid: boolean, refId: string, planetId: string): PushMessage => ({
  kind: 'battle_share', ...COPY[locale][paid ? 'paid' : 'gone'], data: { kind: 'battle_share', refId, planetId },
});
