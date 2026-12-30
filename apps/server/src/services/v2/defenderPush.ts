import { createHash } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { opensRevenge } from '@astera/rules/base2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { accounts, deferredPushes, missions, planets, players, pushDevices, v2Raids } from '../../db/schema.js';
import { schedule } from '../../worker/queue.js';
import { sendPush, type PushMessage } from '../notificationCenter.js';
import { quietDeliveryAt } from '../pushDelivery.js';

/**
 * THE DEFENDER'S TWO PUSHES (owner 2026-12-24), free for everyone. "Coming" goes when the base's Radar Station picks the
 * fleet up, so a base without one never hears it; "raided" goes when a battle was fought, radar or not. A fleet standing in
 * orbit is never told. Both are `base_due` events written with the fact they report, so a rolled back fight sends nothing.
 *
 * QUIET FROM 23:00 TO 08:00 on the phone's own clock: "coming" is dropped, and the night's battles wait as ONE message
 * per phone that counts them and adds their losses up, delivered at 08:00 (`deliverDeferredPushes`).
 */
export const RAID_COMING_KIND = 'raid_coming';
export const RAID_FOUGHT_KIND = 'raid_fought';
export type DefenderPushKind = typeof RAID_COMING_KIND | typeof RAID_FOUGHT_KIND;

type Phone = typeof pushDevices.$inferSelect;
type Locale = Phone['locale'];
interface Loss { alloy: number; crystal: number; deuterium: number }
type Revenge = 'NOW' | 'STANDS';
interface Copy {
  coming: { title: string; body: string };
  raided: string;
  night: string;
  loss: string;
  nightLoss: string;
  noLoss: string;
  /** The raid opened a revenge (owner 2026-12-26): as it is told at once, and in the morning. */
  revenge: Record<Revenge, string>;
  resources: Record<keyof Loss, string>;
}

const COPY: Record<Locale, Copy> = {
  tr: {
    coming: { title: 'Saldırı geliyor', body: 'Üssüne bir filo yaklaşıyor. Varış: {minutes} dk.' },
    raided: '{raider} üssüne saldırdı', night: 'Gece üssüne {count} saldırı oldu',
    loss: 'Kaybın: {loss}.', nightLoss: 'Toplam kaybın: {loss}.', noLoss: 'Kaynak kaybın yok.',
    revenge: { NOW: '12 saat içinde rövanş alabilirsin.', STANDS: 'Rövanş hakkın duruyor.' },
    resources: { alloy: '{n} alaşım', crystal: '{n} kristal', deuterium: '{n} döteryum' },
  },
  en: {
    coming: { title: 'Attack incoming', body: 'A fleet is heading for your base. Arrives in {minutes} min.' },
    raided: '{raider} attacked your base', night: 'Your base was attacked {count} times overnight',
    loss: 'You lost {loss}.', nightLoss: 'You lost {loss} in total.', noLoss: 'You lost no resources.',
    revenge: { NOW: 'You can take revenge within 12 hours.', STANDS: 'You can still take revenge.' },
    resources: { alloy: '{n} alloy', crystal: '{n} crystal', deuterium: '{n} Deuterium' },
  },
  de: {
    coming: { title: 'Angriff im Anflug', body: 'Eine Flotte fliegt auf deine Basis zu. Ankunft in {minutes} Min.' },
    raided: '{raider} hat deine Basis angegriffen', night: 'Deine Basis wurde nachts {count}-mal angegriffen',
    loss: 'Dein Verlust: {loss}.', nightLoss: 'Dein Verlust insgesamt: {loss}.', noLoss: 'Du hast keine Rohstoffe verloren.',
    revenge: { NOW: 'Du kannst 12 Stunden lang Revanche nehmen.', STANDS: 'Deine Revanche steht dir noch offen.' },
    resources: { alloy: '{n} Legierung', crystal: '{n} Kristall', deuterium: '{n} Deuterium' },
  },
  es: {
    coming: { title: 'Ataque en camino', body: 'Una flota se dirige a tu base. Llega en {minutes} min.' },
    raided: '{raider} atacó tu base', night: 'Atacaron tu base {count} veces esta noche',
    loss: 'Has perdido {loss}.', nightLoss: 'En total has perdido {loss}.', noLoss: 'No has perdido recursos.',
    revenge: { NOW: 'Tienes 12 horas para tomarte la revancha.', STANDS: 'Aún puedes tomarte la revancha.' },
    resources: { alloy: '{n} de aleación', crystal: '{n} de cristal', deuterium: '{n} de deuterio' },
  },
  fr: {
    coming: { title: 'Attaque en approche', body: 'Une flotte se dirige vers ta base. Arrivée dans {minutes} min.' },
    raided: '{raider} a attaqué ta base', night: 'Ta base a été attaquée {count} fois cette nuit',
    loss: 'Tu as perdu {loss}.', nightLoss: 'Tu as perdu {loss} au total.', noLoss: 'Tu n’as perdu aucune ressource.',
    revenge: { NOW: 'Tu as 12 heures pour prendre ta revanche.', STANDS: 'Tu peux encore prendre ta revanche.' },
    resources: { alloy: '{n} d’alliage', crystal: '{n} de cristal', deuterium: '{n} de deutérium' },
  },
  ja: {
    coming: { title: '攻撃接近中', body: '艦隊があなたの基地へ向かっています。到着まで{minutes}分。' },
    raided: '{raider}が基地を攻撃しました', night: '夜の間に基地が{count}回攻撃されました',
    loss: '失った資源：{loss}。', nightLoss: '失った資源の合計：{loss}。', noLoss: '資源は失っていません。',
    revenge: { NOW: '12時間以内なら報復できます。', STANDS: 'まだ報復できます。' },
    resources: { alloy: '合金{n}', crystal: 'クリスタル{n}', deuterium: '重水素{n}' },
  },
};

function lossLine(locale: Locale, loss: Loss, line: string): string {
  const copy = COPY[locale];
  const parts = (['alloy', 'crystal', 'deuterium'] as const).filter((r) => loss[r] >= 1)
    .map((r) => copy.resources[r].replace('{n}', Math.floor(loss[r]).toLocaleString(locale)));
  return parts.length === 0 ? copy.noLoss : line.replace('{loss}', parts.join(locale === 'ja' ? '、' : ', '));
}

/** What it cost, then the revenge it opened. */
const raidedBody = (locale: Locale, loss: Loss, line: string, revenge?: Revenge): string =>
  [lossLine(locale, loss, line), ...(revenge ? [COPY[locale].revenge[revenge]] : [])].join(locale === 'ja' ? '' : ' ');

const comingMessage = (locale: Locale, minutes: number, missionId: string, planetId: string): PushMessage => ({
  kind: 'incoming_attack', title: COPY[locale].coming.title, body: COPY[locale].coming.body.replace('{minutes}', String(minutes)),
  data: { kind: 'incoming_attack', category: 'attack', refId: missionId, planetId },
});

const raidedData = (missionId: string, planetId: string, count: number, loss: Loss, revenge?: Revenge): Record<string, string> => ({
  kind: 'raided', category: 'attack', refId: missionId, planetId,
  count: String(count), alloy: String(loss.alloy), crystal: String(loss.crystal), deuterium: String(loss.deuterium),
  ...(revenge ? { revenge } : {}),
});

/** One battle: who came and what it cost. */
export const raidedMessage = (locale: Locale, { raider, revenge, ...loss }: Loss & { raider: string; revenge?: Revenge | undefined }, missionId: string, planetId: string): PushMessage => ({
  kind: 'raided', title: COPY[locale].raided.replace('{raider}', () => raider), body: raidedBody(locale, loss, COPY[locale].loss, revenge),
  data: raidedData(missionId, planetId, 1, loss, revenge),
});

/** A night of more than one battle. */
export const raidedNightMessage = (locale: Locale, { count, revenge, ...loss }: Loss & { count: number; revenge?: Revenge | undefined }, missionId: string, planetId: string): PushMessage => ({
  kind: 'raided', title: COPY[locale].night.replace('{count}', String(count)), body: raidedBody(locale, loss, COPY[locale].nightLoss, revenge),
  data: raidedData(missionId, planetId, count, loss, revenge),
});

export async function scheduleDefenderPush(tx: Tx, kind: DefenderPushKind, input: { seasonId: string; missionId: string; at: Date }): Promise<void> {
  await schedule(tx, {
    seasonId: input.seasonId, kind: 'base_due', refId: input.missionId, dedupeKey: `${kind}:${input.missionId}`, payload: { kind }, resolveAt: input.at,
  });
}

export const sendDefenderPush = (db: Db, clock: Clock, kind: DefenderPushKind, missionId: string): Promise<void> =>
  kind === RAID_COMING_KIND ? sendComing(db, clock, missionId) : sendRaided(db, clock, missionId);

const phonesOf = (db: Db, accountId: string): Promise<Phone[]> => db.select().from(pushDevices).where(eq(pushDevices.accountId, accountId));

async function sendComing(db: Db, clock: Clock, missionId: string): Promise<void> {
  const now = clock.now();
  const [flight] = await db.select({ arriveAt: missions.arriveAt, planetId: planets.id, accountId: players.accountId }).from(missions)
    .innerJoin(planets, eq(planets.id, missions.targetPlanetId))
    .innerJoin(players, eq(players.id, planets.controllerPlayerId))
    .where(and(eq(missions.id, missionId), eq(missions.status, 'in_flight'), isNull(missions.recalledAt)));
  if (!flight || flight.arriveAt <= now) return;
  const minutes = Math.ceil((flight.arriveAt.getTime() - now.getTime()) / 60_000);
  await sendPush(db, await phonesOf(db, flight.accountId), (locale) => comingMessage(locale, minutes, missionId, flight.planetId), now, { nowOrNever: true });
}

async function sendRaided(db: Db, clock: Clock, missionId: string): Promise<void> {
  const now = clock.now();
  const [raid] = await db.select({ result: v2Raids.result, accountId: v2Raids.defenderAccountId, planetId: missions.targetPlanetId, raider: accounts.displayName, avenges: missions.avengesRaidId })
    .from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId))
    .innerJoin(accounts, eq(accounts.id, v2Raids.attackerAccountId))
    .where(and(eq(v2Raids.missionId, missionId), eq(v2Raids.status, 'RESOLVED')));
  if (!raid?.accountId) return;
  const lost = raid.result?.defence?.lootLost;
  const loss: Loss = { alloy: lost?.ALLOY ?? 0, crystal: lost?.CRYSTAL ?? 0, deuterium: lost?.DEUTERIUM ?? 0 };
  const opens = raid.avenges === null && opensRevenge(raid.result);
  const write = (locale: Locale, revenge: Revenge): PushMessage => raidedMessage(locale, { raider: raid.raider, ...loss, ...(opens ? { revenge } : {}) }, missionId, raid.planetId);
  const awake: Phone[] = [];
  for (const phone of await phonesOf(db, raid.accountId)) {
    const deliverAt = quietDeliveryAt(now, phone.utcOffsetMinutes);
    if (deliverAt <= now) awake.push(phone);
    else await holdForMorning(db, phone, write(phone.locale, 'STANDS'), loss, deliverAt);
  }
  await sendPush(db, awake, (locale) => write(locale, 'NOW'), now);
}

const heldSchema = z.object({ data: z.object({
  refId: z.string(), count: z.coerce.number(), alloy: z.coerce.number(), crystal: z.coerce.number(), deuterium: z.coerce.number(),
  // Absent when none was opened, and from an older server.
  revenge: z.literal('STANDS').optional(),
}) });

/** The night's one message for this phone: the first battle in its own words, from the second on a count and a sum. */
async function holdForMorning(db: Db, phone: Phone, message: PushMessage, loss: Loss, deliverAt: Date): Promise<void> {
  const id = createHash('sha256').update(JSON.stringify([phone.token, phone.accountId, 'raided'])).digest('hex');
  await db.transaction(async (tx) => {
    const [first] = await tx.insert(deferredPushes).values({ id, token: phone.token, accountId: phone.accountId, message: { ...message }, deliverAt })
      .onConflictDoNothing().returning({ id: deferredPushes.id });
    if (first) return;
    const [row] = await tx.select().from(deferredPushes).where(eq(deferredPushes.id, id)).for('update');
    const held = heldSchema.safeParse(row?.message);
    const refId = message.data.refId ?? '';
    // The same battle twice is a redelivered event.
    if (!held.success || held.data.data.refId === refId) return;
    const { data } = held.data;
    const night = raidedNightMessage(phone.locale, {
      count: data.count + 1, alloy: data.alloy + loss.alloy, crystal: data.crystal + loss.crystal, deuterium: data.deuterium + loss.deuterium,
      ...(data.revenge ?? message.data.revenge ? { revenge: 'STANDS' } : {}),
    }, refId, message.data.planetId ?? '');
    await tx.update(deferredPushes).set({ message: { ...night } }).where(eq(deferredPushes.id, id));
  });
}
