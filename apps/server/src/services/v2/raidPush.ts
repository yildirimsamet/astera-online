import { eq } from 'drizzle-orm';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { missions, planets, players, pushDevices, v2Raids } from '../../db/schema.js';
import { schedule } from '../../worker/queue.js';
import { sendPush, type PushMessage } from '../notificationCenter.js';

/**
 * ONE-MINUTE ORBIT NOTICE FOR THE ATTACKER (G3). A raid fleet waits `ORBIT_MS` over a base before
 * flying home; a minute before arrival we ping the attacker's phone so they are ready to press
 * attack. Skipped for short flights (< 2 min), cancelled on recall, never sent once in orbit.
 */
export const RAID_APPROACH_LEAD_MS = 60_000;
export const RAID_APPROACH_MIN_FLIGHT_MS = 2 * 60_000;
export const RAID_APPROACH_PAYLOAD_KIND = 'raid_approach';

type Locale = (typeof pushDevices.$inferSelect)['locale'];

const COPY: Record<Locale, { title: string; body: string }> = {
  tr: { title: 'Filon yörüngeye yaklaşıyor', body: 'Filon 1 dakika sonra {target} yörüngesinde. Savaş emri seni bekliyor.' },
  en: { title: 'Fleet nearing orbit', body: 'Your fleet reaches {target} orbit in 1 minute. Your attack order awaits.' },
  de: { title: 'Flotte erreicht bald den Orbit', body: 'Deine Flotte erreicht in 1 Minute den Orbit von {target}. Dein Angriffsbefehl wartet.' },
  es: { title: 'Flota cerca de la órbita', body: 'Tu flota entra en órbita de {target} en 1 minuto. Tu orden de ataque espera.' },
  fr: { title: 'Flotte proche de l’orbite', body: 'Ta flotte atteint l’orbite de {target} dans 1 minute. Ton ordre d’attaque attend.' },
  ja: { title: '艦隊がまもなく軌道に到着', body: '艦隊はあと1分で{target}の軌道に入ります。攻撃命令を待っています。' },
};

export function raidApproachMessage(locale: Locale, target: string, missionId: string, planetId: string): PushMessage {
  const copy = COPY[locale];
  return {
    kind: 'raid_over',
    title: copy.title,
    body: copy.body.replace('{target}', target),
    data: { kind: 'raid_over', category: 'fleet', refId: missionId, planetId },
  };
}

export async function scheduleRaidApproachPush(
  tx: Tx,
  input: { seasonId: string; missionId: string; departAt: Date; arriveAt: Date },
): Promise<boolean> {
  if (input.arriveAt.getTime() - input.departAt.getTime() < RAID_APPROACH_MIN_FLIGHT_MS) return false;
  await schedule(tx, {
    seasonId: input.seasonId,
    kind: 'base_due',
    refId: input.missionId,
    dedupeKey: `${RAID_APPROACH_PAYLOAD_KIND}:${input.missionId}`,
    payload: { kind: RAID_APPROACH_PAYLOAD_KIND },
    resolveAt: new Date(input.arriveAt.getTime() - RAID_APPROACH_LEAD_MS),
  });
  return true;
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
