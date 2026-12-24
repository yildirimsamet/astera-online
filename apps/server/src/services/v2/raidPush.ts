import { and, eq } from 'drizzle-orm';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { missions, planets, players, pushDevices, v2Raids } from '../../db/schema.js';
import { ORBIT_MS, neutralNumber } from '@astera/rules/base2d';
import { schedule } from '../../worker/queue.js';
import { sendPush, type PushMessage } from '../notificationCenter.js';

/**
 * THE ATTACKER'S TWO ORBIT PUSHES (owner 2026-12-05 night, #3). A raid fleet waits `ORBIT_MS` over a base before flying home.
 * "Ready" goes the moment it is over the target, "last minute" 60 s before it turns for home. Both are scheduled when the
 * fleet launches and read the raid when they are due: a recalled, shielded, scouting or fighting fleet gets nothing, and the
 * defender never does (`defenderPush.ts`). They ring at night too: the player sent the fleet minutes ago (owner 2026-12-24). (Before this, one push went a minute BEFORE arrival; that event still answers if one was queued.)
 */
export const RAID_ORBIT_READY_KIND = 'raid_orbit_ready';
export const RAID_ORBIT_LAST_KIND = 'raid_orbit_last';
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

const message = (copy: Copy, target: string, missionId: string, planetId: string): PushMessage => ({
  kind: 'raid_over',
  title: copy.title,
  body: copy.body.replace('{target}', target),
  data: { kind: 'raid_over', category: 'fleet', refId: missionId, planetId },
});

export const raidApproachMessage = (locale: Locale, target: string, missionId: string, planetId: string): PushMessage =>
  message(APPROACH_COPY[locale], targetIn(locale, target), missionId, planetId);

export const raidOrbitMessage = (kind: RaidOrbitKind, locale: Locale, target: string, missionId: string, planetId: string): PushMessage =>
  message(ORBIT_COPY[kind][locale], targetIn(locale, target), missionId, planetId);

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
    })
    .from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId))
    .innerJoin(planets, eq(planets.id, missions.targetPlanetId))
    .innerJoin(players, eq(players.id, missions.ownerPlayerId))
    .where(and(eq(v2Raids.missionId, missionId), eq(v2Raids.status, 'ORBIT_READY')))
    .limit(1);
  if (!raid) return false;
  if (kind === RAID_ORBIT_LAST_KIND) {
    const left = raid.orbitExpiresAt.getTime() - now.getTime();
    if (left <= 0 || left > RAID_ORBIT_LAST_WINDOW_MS) return false;
  }

  const devices = await db
    .select({ token: pushDevices.token, locale: pushDevices.locale })
    .from(pushDevices)
    .where(eq(pushDevices.accountId, raid.accountId));
  if (devices.length === 0) return false;

  const accepted = await sendPush(db, devices, (locale) => raidOrbitMessage(kind, locale, raid.targetName, missionId, raid.planetId), now, { anyHour: true });
  return accepted > 0;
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
