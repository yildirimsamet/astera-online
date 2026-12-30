import { and, eq } from 'drizzle-orm';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { missions, planets, players, pushDevices, v2Bases, v2Raids } from '../../db/schema.js';
import { ORBIT_MS, fleetAttacksAlone, isPirateName, neutralNumber } from '@astera/rules/base2d';
import { schedule } from '../../worker/queue.js';
import { sendPush, type PushMessage } from '../notificationCenter.js';

/**
 * THE ATTACKER'S PUSHES (owner 2026-12-05 night, #3). A raid fleet waits `ORBIT_MS` over a base before flying home.
 * "Ready" goes the moment it is over the target, "last minute" 60 s before it turns for home. Both are scheduled when the
 * fleet launches and read the raid when they are due: a recalled, shielded, scouting or fighting fleet gets nothing, and the
 * defender never does (`defenderPush.ts`). They ring at night too: the player sent the fleet minutes ago (owner 2026-12-24). (Before this, one push went a minute BEFORE arrival; that event still answers if one was queued.)
 *
 * AUTO ATTACK (owner 2026-12-26): a commander gets no more pushes for it. While it is on, "ready" says what will happen and
 * "last minute" is not sent; its place is taken by one word when the fleet has fought and its commander did not join.
 */
export const RAID_ORBIT_READY_KIND = 'raid_orbit_ready';
export const RAID_ORBIT_LAST_KIND = 'raid_orbit_last';
export const RAID_AUTO_FOUGHT_KIND = 'raid_auto_fought';
export type RaidOrbitKind = typeof RAID_ORBIT_READY_KIND | typeof RAID_ORBIT_LAST_KIND;
/** "Ready" is due this long after arrival, once the worker has put the raid in orbit. */
export const RAID_ORBIT_READY_AFTER_MS = 2_000;
export const RAID_ORBIT_LAST_LEAD_MS = 60_000;
/** "Last minute" is sent only when the wait has at most this long left, so an orbit that was lengthened stays quiet. */
export const RAID_ORBIT_LAST_WINDOW_MS = 75_000;
/** The old one-minute-before-arrival push; its events still resolve. */
export const RAID_APPROACH_PAYLOAD_KIND = 'raid_approach';

type Locale = (typeof pushDevices.$inferSelect)['locale'];
interface Copy { title: string; body: string }

const APPROACH_COPY: Record<Locale, Copy> = {
  tr: { title: 'Filon yörüngeye yaklaşıyor', body: 'Filon 1 dakika sonra {target} yörüngesinde. Savaş emri seni bekliyor.' },
  en: { title: 'Fleet nearing orbit', body: 'Your fleet reaches {target} orbit in 1 minute. Your attack order awaits.' },
  de: { title: 'Flotte erreicht bald den Orbit', body: 'Deine Flotte erreicht in 1 Minute den Orbit von {target}. Dein Angriffsbefehl wartet.' },
  es: { title: 'Flota cerca de la órbita', body: 'Tu flota entra en órbita de {target} en 1 minuto. Tu orden de ataque espera.' },
  fr: { title: 'Flotte proche de l’orbite', body: 'Ta flotte atteint l’orbite de {target} dans 1 minute. Ton ordre d’attaque attend.' },
  ja: { title: '艦隊がまもなく軌道に到着', body: '艦隊はあと1分で{target}の軌道に入ります。攻撃命令を待っています。' },
};

const ORBIT_COPY: Record<RaidOrbitKind, Record<Locale, Copy>> = {
  [RAID_ORBIT_READY_KIND]: {
    tr: { title: 'Filon savaşa hazır', body: '{target} yörüngesinde. Saldırı emrini bekliyor.' },
    en: { title: 'Your fleet is ready', body: 'In orbit over {target}, waiting for your attack order.' },
    de: { title: 'Deine Flotte ist bereit', body: 'Im Orbit von {target}. Sie wartet auf deinen Angriffsbefehl.' },
    es: { title: 'Tu flota está lista', body: 'En órbita de {target}, esperando tu orden de ataque.' },
    fr: { title: 'Ta flotte est prête', body: 'En orbite de {target}, elle attend ton ordre d’attaque.' },
    ja: { title: '艦隊の準備ができました', body: '{target}の軌道で攻撃命令を待っています。' },
  },
  [RAID_ORBIT_LAST_KIND]: {
    tr: { title: 'Son 1 dakika', body: '{target} yörüngesindeki filon 1 dakika sonra eve dönüyor.' },
    en: { title: 'Last minute', body: 'Your fleet over {target} flies home in 1 minute.' },
    de: { title: 'Letzte Minute', body: 'Deine Flotte im Orbit von {target} fliegt in 1 Minute nach Hause.' },
    es: { title: 'Último minuto', body: 'Tu flota en órbita de {target} vuelve a casa en 1 minuto.' },
    fr: { title: 'Dernière minute', body: 'Ta flotte en orbite de {target} rentre dans 1 minute.' },
    ja: { title: '残り1分', body: '{target}の軌道にいる艦隊は1分後に帰還します。' },
  },
};

/** "Ready" while auto attack is on. */
const AUTO_READY_COPY: Record<Locale, Copy> = {
  tr: { title: 'Filon hedefte', body: '{target} yörüngesinde. {minutes} dakika içinde komutayı almazsan kendisi saldırır.' },
  en: { title: 'Your fleet is on target', body: 'In orbit over {target}. Take command within {minutes} minutes or it attacks on its own.' },
  de: { title: 'Deine Flotte ist am Ziel', body: 'Im Orbit von {target}. Übernimmst du nicht in {minutes} Minuten das Kommando, greift sie selbst an.' },
  es: { title: 'Tu flota está en el objetivo', body: 'En órbita de {target}. Si no tomas el mando en {minutes} minutos, atacará por su cuenta.' },
  fr: { title: 'Ta flotte est sur la cible', body: 'En orbite de {target}. Si tu ne prends pas le commandement dans les {minutes} minutes, elle attaquera seule.' },
  ja: { title: '艦隊が目標に到着', body: '{target}の軌道上です。{minutes}分以内に指揮を執らないと、艦隊が自動で攻撃します。' },
};

/** The fleet has fought on its own: its stars (one, more), or a base that held, and whether anything is on its way home. */
const AUTO_FOUGHT_COPY: Record<Locale, { star: string; stars: string; held: string; target: string; loot: string }> = {
  tr: { star: 'Filon savaştı: {n} yıldız', stars: 'Filon savaştı: {n} yıldız', held: 'Filon savaştı, üs dayandı', target: 'Hedef: {target}.', loot: ' Ganimet yolda.' },
  en: { star: 'Your fleet fought: {n} star', stars: 'Your fleet fought: {n} stars', held: 'Your fleet fought, the base held', target: 'Target: {target}.', loot: ' Loot is on its way.' },
  de: { star: 'Deine Flotte hat gekämpft: {n} Stern', stars: 'Deine Flotte hat gekämpft: {n} Sterne', held: 'Deine Flotte hat gekämpft, die Basis hielt stand', target: 'Ziel: {target}.', loot: ' Die Beute ist unterwegs.' },
  es: { star: 'Tu flota ha combatido: {n} estrella', stars: 'Tu flota ha combatido: {n} estrellas', held: 'Tu flota ha combatido, la base resistió', target: 'Objetivo: {target}.', loot: ' El botín está en camino.' },
  fr: { star: 'Ta flotte a combattu : {n} étoile', stars: 'Ta flotte a combattu : {n} étoiles', held: 'Ta flotte a combattu, la base a tenu', target: 'Cible : {target}.', loot: ' Le butin est en route.' },
  ja: { star: '艦隊が戦いました：星{n}', stars: '艦隊が戦いました：星{n}', held: '艦隊が戦いましたが、基地は持ちこたえました', target: '目標：{target}。', loot: '戦利品を輸送中です。' },
};

/** An abandoned base in the reader's language, as the game's screens name it (`neutralName.ts` in the client; owner 2026-12-22). */
const NEUTRAL_NAME: Record<Locale, string> = {
  tr: 'Terk edilmiş üs {n}',
  en: 'Abandoned base {n}',
  de: 'Verlassene Basis {n}',
  es: 'Base abandonada {n}',
  fr: 'Base abandonnée {n}',
  ja: '放棄された基地{n}',
};
const targetIn = (locale: Locale, name: string): string => {
  const n = neutralNumber(name);
  return n === null ? name : NEUTRAL_NAME[locale].replace('{n}', String(n));
};

/** A pirate fleet has no orbit and no base that holds: a fleet stands before it, and wins or loses. */
const PIRATE_COPY: Record<Locale, { name: string; ready: string; auto: string; last: string; won: string; lost: string }> = {
  tr: { name: 'Korsan filosu', ready: 'Korsan filosunun karşısında, saldırı emrini bekliyor.', auto: 'Korsan filosunun karşısında. {minutes} dakika içinde komutayı almazsan kendisi saldırır.', last: 'Korsan filosunun karşısındaki filon 1 dakika sonra eve dönüyor.', won: 'Filon savaştı ve kazandı', lost: 'Filon savaştı ve yenildi' },
  en: { name: 'Pirate fleet', ready: 'Facing the pirate fleet, waiting for your attack order.', auto: 'Facing the pirate fleet. Take command within {minutes} minutes or it attacks on its own.', last: 'Your fleet facing the pirates flies home in 1 minute.', won: 'Your fleet fought and won', lost: 'Your fleet fought and lost' },
  de: { name: 'Piratenflotte', ready: 'Sie steht vor der Piratenflotte und wartet auf deinen Angriffsbefehl.', auto: 'Sie steht vor der Piratenflotte. Übernimmst du nicht in {minutes} Minuten das Kommando, greift sie selbst an.', last: 'Deine Flotte vor den Piraten fliegt in 1 Minute nach Hause.', won: 'Deine Flotte hat gekämpft und gewonnen', lost: 'Deine Flotte hat gekämpft und verloren' },
  es: { name: 'Flota pirata', ready: 'Frente a la flota pirata, esperando tu orden de ataque.', auto: 'Frente a la flota pirata. Si no tomas el mando en {minutes} minutos, atacará por su cuenta.', last: 'Tu flota frente a los piratas vuelve a casa en 1 minuto.', won: 'Tu flota ha combatido y ha ganado', lost: 'Tu flota ha combatido y ha perdido' },
  fr: { name: 'Flotte pirate', ready: 'Face à la flotte pirate, elle attend ton ordre d’attaque.', auto: 'Face à la flotte pirate. Si tu ne prends pas le commandement dans les {minutes} minutes, elle attaquera seule.', last: 'Ta flotte face aux pirates rentre dans 1 minute.', won: 'Ta flotte a combattu et gagné', lost: 'Ta flotte a combattu et perdu' },
  ja: { name: '海賊艦隊', ready: '海賊艦隊の前で攻撃命令を待っています。', auto: '海賊艦隊の前にいます。{minutes}分以内に指揮を執らないと、艦隊が自動で攻撃します。', last: '海賊艦隊の前にいる艦隊は1分後に帰還します。', won: '艦隊が戦い、勝利しました', lost: '艦隊が戦い、敗れました' },
};

const message = (copy: Copy, target: string, missionId: string, planetId: string): PushMessage => ({
  kind: 'raid_over',
  title: copy.title,
  body: copy.body.replace('{target}', () => target).replace('{minutes}', String(ORBIT_MS / 60_000)),
  data: { kind: 'raid_over', category: 'fleet', refId: missionId, planetId },
});

export const raidApproachMessage = (locale: Locale, target: string, missionId: string, planetId: string): PushMessage =>
  message(APPROACH_COPY[locale], targetIn(locale, target), missionId, planetId);

export const raidOrbitMessage = (kind: RaidOrbitKind, locale: Locale, target: string, missionId: string, planetId: string, auto = false): PushMessage => {
  const alone = auto && kind === RAID_ORBIT_READY_KIND, copy = (alone ? AUTO_READY_COPY : ORBIT_COPY[kind])[locale];
  if (!isPirateName(target)) return message(copy, targetIn(locale, target), missionId, planetId);
  const pirate = PIRATE_COPY[locale];
  return message({ title: copy.title, body: alone ? pirate.auto : kind === RAID_ORBIT_READY_KIND ? pirate.ready : pirate.last }, pirate.name, missionId, planetId);
};

export function autoFoughtMessage(locale: Locale, fought: { target: string; stars: number; won?: boolean | undefined; loot: boolean }, missionId: string, planetId: string): PushMessage {
  const copy = AUTO_FOUGHT_COPY[locale];
  const pirate = isPirateName(fought.target) ? PIRATE_COPY[locale] : null;
  const title = pirate ? (fought.won ? pirate.won : pirate.lost) : fought.stars === 0 ? copy.held : (fought.stars === 1 ? copy.star : copy.stars).replace('{n}', String(fought.stars));
  return message({ title, body: `${copy.target}${fought.loot ? copy.loot : ''}` }, pirate?.name ?? targetIn(locale, fought.target), missionId, planetId);
}

/** Both pushes for a fleet that has just launched; scheduling again for the same mission is a no-op (dedupe key per kind). */
export async function scheduleRaidOrbitPushes(tx: Tx, input: { seasonId: string; missionId: string; arriveAt: Date }): Promise<void> {
  const arrive = input.arriveAt.getTime();
  const when: Record<RaidOrbitKind, number> = {
    [RAID_ORBIT_READY_KIND]: arrive + RAID_ORBIT_READY_AFTER_MS,
    [RAID_ORBIT_LAST_KIND]: arrive + ORBIT_MS - RAID_ORBIT_LAST_LEAD_MS,
  };
  for (const kind of [RAID_ORBIT_READY_KIND, RAID_ORBIT_LAST_KIND] as const) {
    await schedule(tx, {
      seasonId: input.seasonId,
      kind: 'base_due',
      refId: input.missionId,
      dedupeKey: `${kind}:${input.missionId}`,
      payload: { kind },
      resolveAt: new Date(when[kind]),
    });
  }
}

/**
 * Sends one orbit push if the raid still earns it. "Ready" needs the raid waiting in orbit; "last minute" needs it still
 * waiting with at most 75 s left (and not already over). One query reads the raid, its target and the attacker's account.
 */
export async function sendRaidOrbitPush(db: Db, clock: Clock, kind: RaidOrbitKind, missionId: string): Promise<boolean> {
  const now = clock.now();
  const [raid] = await db
    .select({
      orbitExpiresAt: v2Raids.orbitExpiresAt,
      planetId: missions.targetPlanetId,
      targetName: planets.name,
      accountId: players.accountId,
      base: v2Bases.doc,
    })
    .from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId))
    .innerJoin(planets, eq(planets.id, missions.targetPlanetId))
    .innerJoin(players, eq(players.id, missions.ownerPlayerId))
    .innerJoin(v2Bases, eq(v2Bases.accountId, v2Raids.attackerAccountId))
    .where(and(eq(v2Raids.missionId, missionId), eq(v2Raids.status, 'ORBIT_READY')))
    .limit(1);
  if (!raid) return false;
  const auto = fleetAttacksAlone(raid.base);
  if (kind === RAID_ORBIT_LAST_KIND) {
    if (auto) return false;
    const left = raid.orbitExpiresAt.getTime() - now.getTime();
    if (left <= 0 || left > RAID_ORBIT_LAST_WINDOW_MS) return false;
  }

  const devices = await db
    .select({ token: pushDevices.token, locale: pushDevices.locale })
    .from(pushDevices)
    .where(eq(pushDevices.accountId, raid.accountId));
  if (devices.length === 0) return false;

  const accepted = await sendPush(db, devices, (locale) => raidOrbitMessage(kind, locale, raid.targetName, missionId, raid.planetId, auto), now, { anyHour: true });
  return accepted > 0;
}

/** Written with the settled battle, if its fleet fought it alone. */
export async function scheduleAutoFoughtPush(tx: Tx, raid: typeof v2Raids.$inferSelect, seasonId: string, at: Date): Promise<void> {
  if (!raid.auto || raid.lastHeartbeatAt !== null) return;
  await schedule(tx, {
    seasonId, kind: 'base_due', refId: raid.missionId, dedupeKey: `${RAID_AUTO_FOUGHT_KIND}:${raid.missionId}`,
    payload: { kind: RAID_AUTO_FOUGHT_KIND }, resolveAt: at,
  });
}

export async function sendAutoFoughtPush(db: Db, clock: Clock, missionId: string): Promise<void> {
  const [raid] = await db
    .select({ result: v2Raids.result, accountId: v2Raids.attackerAccountId, planetId: missions.targetPlanetId, target: planets.name })
    .from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId))
    .innerJoin(planets, eq(planets.id, missions.targetPlanetId))
    .where(and(eq(v2Raids.missionId, missionId), eq(v2Raids.status, 'RESOLVED')));
  if (!raid?.result) return;
  const { stars = 0, won, loot } = raid.result;
  const fought = { target: raid.target, stars, won, loot: loot !== undefined && Object.values(loot).some((n) => n >= 1) };
  const devices = await db.select({ token: pushDevices.token, locale: pushDevices.locale }).from(pushDevices).where(eq(pushDevices.accountId, raid.accountId));
  await sendPush(db, devices, (locale) => autoFoughtMessage(locale, fought, missionId, raid.planetId), clock.now(), { anyHour: true });
}

export async function sendRaidApproachPush(db: Db, clock: Clock, missionId: string): Promise<boolean> {
  const now = clock.now();
  const [mission] = await db
    .select({
      id: missions.id,
      kind: missions.kind,
      status: missions.status,
      recalledAt: missions.recalledAt,
      arriveAt: missions.arriveAt,
      targetPlanetId: missions.targetPlanetId,
      targetName: planets.name,
      accountId: players.accountId,
    })
    .from(missions)
    .innerJoin(planets, eq(planets.id, missions.targetPlanetId))
    .innerJoin(players, eq(players.id, missions.ownerPlayerId))
    .where(eq(missions.id, missionId));

  if (
    mission?.kind !== 'attack'
    || mission.status !== 'in_flight'
    || mission.recalledAt !== null
    || mission.arriveAt <= now
  ) {
    return false;
  }

  const [inOrbit] = await db
    .select({ id: v2Raids.id })
    .from(v2Raids)
    .where(eq(v2Raids.missionId, missionId))
    .limit(1);
  if (inOrbit) return false;

  const devices = await db
    .select({ token: pushDevices.token, locale: pushDevices.locale })
    .from(pushDevices)
    .where(eq(pushDevices.accountId, mission.accountId));
  if (devices.length === 0) return false;

  const accepted = await sendPush(
    db,
    devices,
    (locale) => raidApproachMessage(locale, mission.targetName, mission.id, mission.targetPlanetId),
    now,
    { nowOrNever: true },
  );
  return accepted > 0;
}
