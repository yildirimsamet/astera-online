import { awaySql } from './unitLocation.js';
import { landMoonShips, moonMovePending, moveMoon } from './moon.js';
import { createNeutralWorld } from './season.js';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, gt, inArray, isNull, ne, notInArray, or, sql } from 'drizzle-orm';
import { CLAN, DEBRIS, INACTIVITY_MS, MULTI_WORLD, generateGalaxy, silentSpaceDue, waitingColonySlots, selectNeutralSlots, neutralOpeningOrder, hashSeed } from '@astera/rules';
import type { Clock } from '../clock.js';
import type { Db } from '../db/client.js';
import { accounts, buildOrders, clanMemberships, clanRequests, clans, honorObservations, honorSeasons,
  clanSupportWaves, clanWarContributions, clanWarOperations, commanderTransfers, debrisFields, mainVacancies, newcomerScenario, personalRocks,
  miningRuns, missions, planets, playerRivals, players, probeWorldMemories, researchOrders, returnApplications,
  scheduledEvents, seasons, shards, strategicAssets, strategicInterceptions, units, watches, pirateRaids, tradeRuns,
  intergalacticConvoyRuns, radiationBombFlights, hpRadiationSources, unknownSignals, unknownSignalState } from '../db/schema.js';
import { loadLocked } from './planet.js';
import { observeHonorOwner } from './honorReference.js';
import { lockAdmission } from './returnQueue.js';
import { peopleIn } from './people.js';
import { refreshSensorEpoch } from './sensorHistory.js';
import { reconcileClanPlayerReclaim } from './clan.js';
import { publish, publishShard, publishSight } from '../stream/bus.js';
import { notifyDmPeers } from './dm.js';
import { hasMonumentActivity } from './monumentLifecycle.js';
import { ensureUnknownSignalSchedule } from './unknownSignalSchedule.js';
import { preserveLegacySeasonEvents } from './legacyArchive.js';

export type TransferStatus = 'MOVED' | 'ACTIVE' | 'PLACEMENT' | 'SEASON' | 'CAPACITY' | 'FLIGHT' | 'EVENT' | 'EFFECT' | 'UNITS' | 'CONTENTION' | 'APPLICATION';
class Deferred extends Error { constructor(readonly status: TransferStatus) { super(status); } }
function defer(status: TransferStatus): never { throw new Deferred(status); }

/**
 * No gameplay retry in this transaction: a busy row defers the whole move without skipping FIFO.
 *
 * `ownerRequested` WAIVES THE ACTIVITY CLOCK AND NOTHING ELSE.
 *
 * Silent Space is otherwise entered by inactivity alone — thirty hours without a
 * development or combat order (D212) — and that is the right default: nobody is
 * removed from a galaxy because of an opinion. The one case
 * absence cannot describe is a commander who is playing right now and has asked
 * to be taken out — a request that arrives in a message, which no server-side
 * check can verify, so the operator is the one who answers it (`season
 * silent-space`, the same shape as `season delete-account`).
 *
 * It skips the `silentSpaceDue` gate and steps around no other fence: a
 * fleet in the air, a live wreck, an unfinished event and a contended world all
 * still defer, and a defer writes nothing. The return path never reads it — a
 * return is authorised by its application, not by the operator.
 */
export async function transferCommander(db: Db, playerId: string, targetSeasonId: string, clock: Clock, applicationId?: string, options: { ownerRequested?: boolean; adminUsernames?: readonly string[] } = {}): Promise<{ status: TransferStatus }> {
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local lock_timeout = '150ms'`);
      await tx.execute(sql`set local statement_timeout = '3000ms'`);
      const [initial] = await tx.select().from(players).where(eq(players.id, playerId));
      const [targetBefore] = await tx.select().from(seasons).where(eq(seasons.id, targetSeasonId));
      if (!initial || !targetBefore || initial.seasonId === targetSeasonId) defer('PLACEMENT');
      // Wait for in-flight writes inside this transaction's `lock_timeout` (150 ms)
      // rather than deferring the move the instant one holds the shared side; a
      // longer hold raises 55P03, which still defers as CONTENTION below.
      for (const seasonId of [initial.seasonId, targetSeasonId].sort()) {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`placement:${seasonId}`}, 0))`);
      }
      // Lifecycle first; NOWAIT prevents a transfer from holding up the world queue.
      const [lifecycle] = await tx.execute<{ acquired: boolean }>(sql`select pg_try_advisory_xact_lock(83202488) as acquired`);
      if (!lifecycle?.acquired) defer('CONTENTION');
      await lockAdmission(tx, targetBefore.cycleId, targetBefore.shardId);
      const lockedSeasons = await tx.select().from(seasons)
        .where(inArray(seasons.id, [initial.seasonId, targetSeasonId])).orderBy(asc(seasons.id)).for('update', { noWait: true });
      const source = lockedSeasons.find(s => s.id === initial.seasonId);
      const target = lockedSeasons.find(s => s.id === targetSeasonId);
      if (!source || !target || source.status !== 'live' || target.status !== 'live'
        || source.cycleId !== target.cycleId || source.rulesetVersion !== target.rulesetVersion) defer('SEASON');
      const [fromShard] = await tx.select().from(shards).where(eq(shards.id, source.shardId));
      const [toShard] = await tx.select().from(shards).where(eq(shards.id, target.shardId));
      const returning = applicationId !== undefined;
      if (fromShard?.role !== (returning ? 'WAITING' : 'MAIN') || toShard?.role !== (returning ? 'MAIN' : 'WAITING')) defer('PLACEMENT');
      // Clan reconciliation has a clan → players order. Take those locks before the commander.
      const [membership] = await tx.select().from(clanMemberships).where(and(eq(clanMemberships.playerId, playerId), isNull(clanMemberships.leftAt)));
      const memberIds = [playerId];
      if (membership) {
        await tx.select({ id: clans.id }).from(clans).where(eq(clans.id, membership.clanId)).for('update', { noWait: true });
        const members = await tx.select({ id: clanMemberships.playerId }).from(clanMemberships)
          .where(and(eq(clanMemberships.clanId, membership.clanId), isNull(clanMemberships.leftAt)));
        memberIds.push(...members.map(m => m.id));
      }
      const lockedPlayers = await tx.select().from(players).where(inArray(players.id, [...new Set(memberIds)]))
        .orderBy(asc(players.id)).for('update', { noWait: true });
      const player = lockedPlayers.find(p => p.id === playerId);
      if (player?.seasonId !== source.id || player.placementVersion !== initial.placementVersion) defer('PLACEMENT');
      const worlds = await tx.select().from(planets).where(eq(planets.controllerPlayerId, playerId)).orderBy(asc(planets.id)).for('update', { noWait: true });
      const capital = worlds.find(w => w.kind === 'CAPITAL');
      const colonies = worlds.filter(w => w.kind === 'COLONY');
      if (!capital || worlds.some(w => w.seasonId !== source.id) || worlds.length !== colonies.length + 1) defer('PLACEMENT');
      const ids = worlds.map(w => w.id);
      const now = clock.now();
      if (player.vacationUntil && player.vacationUntil > now) defer('ACTIVE');
      if (now >= source.endsAt || now >= target.endsAt) defer('SEASON');
      if (!returning && options.ownerRequested !== true
        && !silentSpaceDue({ lastProgressAt: player.lastProgressAt?.getTime() ?? null, resetAt: player.silentSpaceResetAt?.getTime(), joinedAt: player.joinedAt.getTime(), mainEnteredAt: (player.mainEnteredAt ?? player.joinedAt).getTime(), newcomerShieldUntil: player.newcomerShieldUntil?.getTime() ?? null }, now.getTime())) defer('ACTIVE');
      if (returning) {
        const [application] = await tx.select().from(returnApplications).where(eq(returnApplications.id, applicationId)).for('update', { noWait: true });
        if (application?.playerId !== playerId || application.status !== 'QUEUED' || now >= application.expiresAt
          || application.cycleId !== source.cycleId || application.targetShardId !== target.shardId || player.homeShardId !== target.shardId) defer('APPLICATION');
      }
      // A joint operation has live roles that do not always have a generic
      // mission row (a marked target or a staged leader-capital wave). Moving any
      // coordinator, target or contributor would split one state machine across
      // two seasons, so both OUT and RETURN wait for the operation to settle.
      const relatedJointWars = await tx
        .selectDistinct({ id: clanWarOperations.id })
        .from(clanWarOperations)
        .leftJoin(
          clanWarContributions,
          eq(clanWarContributions.operationId, clanWarOperations.id),
        )
        .where(and(
          ne(clanWarOperations.status, 'COMPLETED'),
          or(
            eq(clanWarOperations.leaderPlayerId, playerId),
            eq(clanWarOperations.targetPlayerId, playerId),
            inArray(clanWarOperations.stagingPlanetId, ids),
            inArray(clanWarOperations.targetPlanetId, ids),
            eq(clanWarContributions.playerId, playerId),
            inArray(clanWarContributions.originPlanetId, ids),
          ),
        ));
      if (relatedJointWars.length > 0) {
        await tx.select({ id: clanWarOperations.id })
          .from(clanWarOperations)
          .where(inArray(clanWarOperations.id, relatedJointWars.map((row) => row.id)))
          .orderBy(asc(clanWarOperations.id))
          .for('update', { noWait: true });
        defer('FLIGHT');
      }
      // Klan Savunma Desteği: a wave sent or hosted ties two worlds together for its life.
      if (await hasMonumentActivity(tx, playerId, ids)) defer('FLIGHT');
      const [support] = await tx.select({ id: clanSupportWaves.id }).from(clanSupportWaves).where(and(
        inArray(clanSupportWaves.status, ['OUTBOUND', 'STATIONED', 'RETURNING']),
        or(eq(clanSupportWaves.senderPlayerId, playerId), eq(clanSupportWaves.hostPlayerId, playerId),
          inArray(clanSupportWaves.originPlanetId, ids), inArray(clanSupportWaves.hostPlanetId, ids)))).limit(1);
      if (support) defer('FLIGHT');
      // Others can still attack an inactive commander. Neither cancel nor teleport a launched fleet.
      const [flight] = await tx.select({ id: missions.id }).from(missions).where(and(eq(missions.status, 'in_flight'),
        or(eq(missions.ownerPlayerId, playerId), inArray(missions.originPlanetId, ids), inArray(missions.targetPlanetId, ids)))).limit(1);
      if (flight) defer('FLIGHT');
      const [bomb] = await tx.select({ id: radiationBombFlights.id }).from(radiationBombFlights).where(and(
        or(eq(radiationBombFlights.status, 'OUTBOUND'), and(eq(radiationBombFlights.status, 'INTERCEPTED'),
          sql`(${radiationBombFlights.interception}->>'impactAt')::timestamptz > ${now.toISOString()}::timestamptz`)),
        or(eq(radiationBombFlights.ownerPlayerId, playerId),
          inArray(radiationBombFlights.originPlanetId, ids), inArray(radiationBombFlights.targetPlanetId, ids)),
      )).limit(1);
      if (bomb) defer('FLIGHT');
      const [radiation] = await tx.select({ id: hpRadiationSources.id }).from(hpRadiationSources).where(and(
        eq(hpRadiationSources.seasonId, source.id), eq(hpRadiationSources.anchorKind, 'PLANET'),
        inArray(hpRadiationSources.anchorId, ids), or(isNull(hpRadiationSources.activeUntil), gt(hpRadiationSources.activeUntil, now)),
      )).limit(1);
      if (radiation) defer('EFFECT');
      const [mining] = await tx.select({ id: miningRuns.id }).from(miningRuns).where(and(inArray(miningRuns.planetId, ids), ne(miningRuns.status, 'done'))).limit(1);
      const [pirate] = await tx.select({ id: pirateRaids.id }).from(pirateRaids).where(and(ne(pirateRaids.status, 'done'), or(eq(pirateRaids.ownerPlayerId, playerId), inArray(pirateRaids.planetId, ids)))).limit(1);
      const [trade] = await tx.select({ id: tradeRuns.id }).from(tradeRuns).where(and(ne(tradeRuns.status, 'done'), or(eq(tradeRuns.ownerPlayerId, playerId), inArray(tradeRuns.planetId, ids)))).limit(1);
      const [convoy] = await tx.select({ id: intergalacticConvoyRuns.id }).from(intergalacticConvoyRuns).where(and(ne(intergalacticConvoyRuns.status, 'done'), or(eq(intergalacticConvoyRuns.ownerPlayerId, playerId), inArray(intergalacticConvoyRuns.planetId, ids)))).limit(1);
      if (mining || pirate || trade || convoy) defer('FLIGHT');
      const [signalFlight] = await tx.select({ id: unknownSignals.id }).from(unknownSignals).where(and(
        inArray(unknownSignals.status, ['outbound', 'returning', 'recalled']),
        or(eq(unknownSignals.playerId, playerId), inArray(unknownSignals.originPlanetId, ids)),
      )).limit(1);
      if (signalFlight) defer('FLIGHT');
      if (await moonMovePending(tx, playerId, ids)) defer('FLIGHT');
      const [foreign] = await tx.select({ id: units.planetId }).from(units).where(and(gt(units.count, 0), or(
        // A docked ship stands on its world and moves with it: it is not away (Kalıcı gemi hasarı).
        and(inArray(units.planetId, ids), or(
          ne(units.ownerPlayerId, playerId),
          awaySql(units.location),
        )),
        and(eq(units.ownerPlayerId, playerId), notInArray(units.planetId, ids)),
      ))).limit(1);
      if (foreign) defer('UNITS');
      const [interception] = await tx.select({ id: strategicInterceptions.id }).from(strategicInterceptions).where(and(isNull(strategicInterceptions.resolvedAt),
        or(eq(strategicInterceptions.attackerPlayerId, playerId), eq(strategicInterceptions.defenderPlayerId, playerId), inArray(strategicInterceptions.targetPlanetId, ids)))).limit(1);
      if (interception || worlds.some(w => w.recoveryUntil !== null || (w.protectedUntil !== null && w.protectedUntil > now))) defer('EFFECT');
      const wreckCutoff = new Date(now.getTime() - DEBRIS.decayMinutes * 60_000);
      const [wreck] = await tx.select({ id: debrisFields.id }).from(debrisFields).where(and(inArray(debrisFields.planetId, ids), or(
        gt(debrisFields.createdAt, wreckCutoff),
        sql`exists (select 1 from mining_runs r where r.debris_field_id = ${debrisFields.id} and r.status <> 'done')`,
      ))).limit(1);
      if (wreck) defer('EFFECT');
      const orders = await tx.select().from(buildOrders).where(inArray(buildOrders.planetId, ids));
      const research = await tx.select().from(researchOrders).where(eq(researchOrders.playerId, playerId));
      const assets = await tx.select().from(strategicAssets).where(inArray(strategicAssets.planetId, ids));
      if (assets.some(a => a.status === 'LAUNCHED')) defer('FLIGHT');
      const refs = [...ids, ...orders.map(o => o.id), ...research.map(o => o.id), ...assets.map(a => a.id)];
      const events = await tx.select().from(scheduledEvents).where(and(inArray(scheduledEvents.refId, refs), ne(scheduledEvents.status, 'done'))).for('update', { noWait: true });
      // Never retarget a claim that a stale handler may still hold. Attempts>0 is an incident, not absence.
      for (const e of events) {
        const personal = (e.kind === 'build_complete' && orders.some(o => o.id === e.refId))
          || (e.kind === 'research_complete' && research.some(o => o.id === e.refId))
          || (e.kind === 'death_star_ready' && assets.some(a => a.id === e.refId))
          || (e.kind === 'newcomer_hour' && e.refId !== null && ids.includes(e.refId));
        if (e.status !== 'pending' || e.attempts !== 0 || e.resolveAt <= now || (!personal && e.kind !== 'neutral_reinforce')) defer('EVENT');
      }
      for (const work of [...orders.filter(o => o.status === 'BUILDING'), ...research.filter(o => o.status === 'BUILDING'), ...assets.filter(a => a.status === 'BUILDING')]) {
        if (!events.some(e => e.refId === work.id)) defer('EVENT');
      }
      if (!returning && await peopleIn(tx, target.id) >= toShard.playerCap) defer('CAPACITY');
      const occupiedWorlds = await tx.select().from(planets).where(eq(planets.seasonId, target.id));
      const occupied = new Set(occupiedWorlds.map(w => w.slotIndex));
      const vacancies = returning ? await tx.select().from(mainVacancies).where(and(eq(mainVacancies.seasonId, target.id), isNull(mainVacancies.consumedAt))).for('update') : [];
      const addresses = vacancies.toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
      const capitalAddress = addresses.find(v => v.kind === 'CAPITAL' && !occupied.has(v.slotIndex));
      const safeNeutrals = returning ? await tx.select({ id: planets.id }).from(planets).where(and(
        eq(planets.seasonId, target.id), eq(planets.kind, 'NEUTRAL'), isNull(planets.controllerPlayerId), isNull(planets.recoveryUntil),
        sql`not exists (select 1 from debris_fields d where d.planet_id = ${planets.id} and (d.created_at > ${wreckCutoff.toISOString()}::timestamptz or exists (select 1 from mining_runs r where r.debris_field_id = d.id and r.status <> 'done')))`,
        sql`not exists (select 1 from missions m where m.status = 'in_flight' and (m.origin_planet_id = ${planets.id} or m.target_planet_id = ${planets.id}))`,
        sql`not exists (select 1 from radiation_bomb_flights b where (b.status = 'OUTBOUND' or (b.status = 'INTERCEPTED' and (b.interception->>'impactAt')::timestamptz > ${now.toISOString()}::timestamptz)) and (b.origin_planet_id = ${planets.id} or b.target_planet_id = ${planets.id}))`,
        sql`not exists (select 1 from hp_radiation_sources r where r.season_id = ${planets.seasonId} and r.anchor_kind = 'PLANET' and r.anchor_id = ${planets.id} and (r.active_until is null or r.active_until > ${now.toISOString()}::timestamptz))`,
        sql`not exists (select 1 from units u where u.planet_id = ${planets.id} and u.owner_player_id is not null and u.count > 0)`,
        sql`not exists (select 1 from scheduled_events e where e.ref_id = ${planets.id} and e.status <> 'done' and (e.kind <> 'neutral_reinforce' or e.status <> 'pending' or e.attempts <> 0 or e.resolve_at <= ${now.toISOString()}::timestamptz))`,
      )) : [];
      const safeIds = new Set(safeNeutrals.map(world => world.id));
      const colonyAddresses = addresses.filter(v => v.kind === 'COLONY' && occupiedWorlds.some(w => w.slotIndex === v.slotIndex && safeIds.has(w.id))).slice(0, colonies.length);
      const reserved = generateGalaxy(target.seed, MULTI_WORLD.capitalSlots).slots;
      const obstacles = [...reserved, ...occupiedWorlds.map(w => ({ index: w.slotIndex, x: w.x, y: w.y, z: w.z }))];
      const capitalSlot = returning
        ? capitalAddress ? { ...capitalAddress, index: capitalAddress.slotIndex }
          : reserved.find(slot => !occupied.has(slot.index)) ?? waitingColonySlots(target.seed, obstacles, 1)[0]
        : reserved.slice(0, toShard.playerCap).find(slot => !occupied.has(slot.index));
      const colonySlots = returning ? colonyAddresses.map(v => ({ ...v, index: v.slotIndex })) : waitingColonySlots(target.seed, obstacles, colonies.length);
      // The neutral and returning colony exchange addresses. Keeping both UUIDs
      // preserves old battle/probe references without attaching them to the newcomer.
      const replacements = returning ? colonyAddresses.map(v => occupiedWorlds.find(w => w.slotIndex === v.slotIndex)!) : [];
      if (replacements.length > 0) {
        const replacementIds = replacements.map(w => w.id);
        await tx.select().from(planets).where(inArray(planets.id, replacementIds)).orderBy(asc(planets.id)).for('update', { noWait: true });
        const [incoming] = await tx.select({ id: missions.id }).from(missions).where(and(eq(missions.status, 'in_flight'), or(inArray(missions.originPlanetId, replacementIds), inArray(missions.targetPlanetId, replacementIds)))).limit(1);
        const [foreignUnit] = await tx.select({ id: units.planetId }).from(units).where(and(inArray(units.planetId, replacementIds), sql`${units.ownerPlayerId} is not null`, gt(units.count, 0))).limit(1);
        if (incoming || foreignUnit || replacements.some(w => w.recoveryUntil !== null)) defer('FLIGHT');
        const replacementEvents = await tx.select().from(scheduledEvents).where(and(inArray(scheduledEvents.refId, replacementIds), ne(scheduledEvents.status, 'done'))).for('update', { noWait: true });
        if (replacementEvents.some(e => e.kind !== 'neutral_reinforce' || e.status !== 'pending' || e.attempts !== 0 || e.resolveAt <= now)) defer('EVENT');
        for (const event of replacementEvents) await tx.update(scheduledEvents).set({ seasonId: source.id }).where(eq(scheduledEvents.id, event.id));
        // Temporary transaction-local indexes break the swap's unique-index cycle.
        for (let i = 0; i < replacements.length; i++) await tx.update(planets).set({ slotIndex: -1 - i }).where(eq(planets.id, replacements[i]!.id));
        const neutralObservers = await tx.selectDistinct({ id: watches.observerPlayerId }).from(watches).where(inArray(watches.targetPlanetId, replacementIds));
        for (const observer of neutralObservers) await publishSight(tx, observer.id);
        await tx.update(watches).set({ detachedAt: now, lastStatus: null, lastConfirmedAt: null }).where(inArray(watches.targetPlanetId, replacementIds));
        await tx.update(probeWorldMemories).set({ invalidatedAt: now }).where(inArray(probeWorldMemories.targetPlanetId, replacementIds));
      }
      if (!capitalSlot || colonySlots.length !== colonies.length) defer('CAPACITY');
      const ordered = [capital, ...colonies];
      const slots = [capitalSlot, ...colonySlots];
      const transferId = randomUUID();
      // Settle source production exactly once. This never collects the works or gives a starter grant.
      for (const w of worlds) await loadLocked(tx, w.id, { now: () => now });
      await preserveLegacySeasonEvents(tx, source.id, now, playerId);
      if (membership) {
        const [account] = await tx.select().from(accounts).where(eq(accounts.id, player.accountId));
        await reconcileClanPlayerReclaim(tx, { playerId, seasonId: source.id, displayName: account?.displayName ?? player.name, now, preserveCommander: true, activeCutoff: new Date(now.getTime() - INACTIVITY_MS), adminUsernames: options.adminUsernames });
        await tx.update(clanMemberships).set({ leftAt: now }).where(and(eq(clanMemberships.playerId, playerId), isNull(clanMemberships.leftAt)));
      }
      await tx.update(clanRequests).set({ status: 'CLOSED', resolvedAt: now }).where(and(eq(clanRequests.playerId, playerId), eq(clanRequests.status, 'PENDING')));
      const observers = await tx.selectDistinct({ id: watches.observerPlayerId }).from(watches).where(inArray(watches.targetPlanetId, ids));
      await tx.update(watches).set({ detachedAt: now, lastStatus: null, lastConfirmedAt: null }).where(or(eq(watches.observerPlayerId, playerId), inArray(watches.targetPlanetId, ids)));
      await tx.update(probeWorldMemories).set({ invalidatedAt: now }).where(or(eq(probeWorldMemories.observerPlayerId, playerId), inArray(probeWorldMemories.targetPlanetId, ids)));
      await tx.insert(commanderTransfers).values({ id: transferId, playerId, accountId: player.accountId, cycleId: source.cycleId,
        sourceSeasonId: source.id, targetSeasonId: target.id, fromVersion: player.placementVersion, toVersion: player.placementVersion + 1,
        direction: returning ? 'RETURN' : 'OUT', applicationId: applicationId ?? null, committedAt: now,
        worlds: [
          ...ordered.map((w, i) => ({ id: w.id, kind: w.kind, from: { index: w.slotIndex, x: w.x, y: w.y, z: w.z }, to: slots[i]! })),
          ...replacements.map((w, i) => ({ id: w.id, kind: w.kind, from: { index: w.slotIndex, x: w.x, y: w.y, z: w.z }, to: { index: colonies[i]!.slotIndex, x: colonies[i]!.x, y: colonies[i]!.y, z: colonies[i]!.z } })),
        ],
      });
      if (!returning) {
        await tx.update(mainVacancies).set({ consumedAt: now, consumedReason: 'REPLACED_DEPARTURE' })
          .where(and(eq(mainVacancies.seasonId, source.id), inArray(mainVacancies.slotIndex, ordered.map(world => world.slotIndex)), isNull(mainVacancies.consumedAt)));
        await tx.insert(mainVacancies).values(ordered.map(w => ({ cycleId: source.cycleId, seasonId: source.id, departureTransferId: transferId,
        kind: w.kind === 'CAPITAL' ? 'CAPITAL' as const : 'COLONY' as const, slotIndex: w.slotIndex, x: w.x, y: w.y, z: w.z, createdAt: now })));
      } else {
        await tx.update(mainVacancies).set({ consumedAt: now, consumedReason: 'RETURN' }).where(inArray(mainVacancies.id, [...(capitalAddress ? [capitalAddress.id] : []), ...colonyAddresses.map(v => v.id)]));
        await tx.update(returnApplications).set({ status: 'COMPLETED', closedAt: now, updatedAt: now, closedReason: 'RETURNED' }).where(eq(returnApplications.id, applicationId));
      }
      // Nobody stays on a moon through a transfer: Silent Space has no gates (V20).
      await landMoonShips(tx, ordered.map((world) => world.id));
      for (let i = 0; i < ordered.length; i++) {
        const slot = slots[i]!;
        await tx.update(planets).set({ seasonId: target.id, slotIndex: slot.index, x: slot.x, y: slot.y, z: slot.z }).where(eq(planets.id, ordered[i]!.id));
      }
      for (let i = 0; i < replacements.length; i++) {
        const former = colonies[i]!;
        await tx.update(planets).set({ seasonId: source.id, slotIndex: former.slotIndex, x: former.x, y: former.y, z: former.z }).where(eq(planets.id, replacements[i]!.id));
        // The moon stays in its MAIN slot (S56): the returning colony that takes the address takes it.
        await moveMoon(tx, replacements[i]!.id, colonies[i]!.id);
      }
      if (!returning && colonies.length > 0) {
        const originals = neutralOpeningOrder(
          source.seed,
          selectNeutralSlots(source.seed, generateGalaxy(source.seed, MULTI_WORLD.neutralSlotPool).slots),
        );
        for (const colony of colonies) {
          const original = originals.find(neutral => neutral.slot.index === colony.slotIndex);
          const originalNumber = original
            ? originals.filter((neutral) => neutral.tier === original.tier)
              .findIndex((neutral) => neutral.slot.index === original.slot.index) + 1
            : colony.slotIndex;
          const neutralId = await createNeutralWorld(tx, source.id, {
            tier: original?.tier ?? 1,
            profileSeed: original?.profileSeed ?? (hashSeed(source.seed, colony.slotIndex) & 0x7fffffff),
            slot: { index: colony.slotIndex, x: colony.x, y: colony.y, z: colony.z },
          }, now, originalNumber);
          // A colony's moon stays in its slot as a new prize (S56); the capital's travels with the capital row.
          await moveMoon(tx, colony.id, neutralId);
        }
      }
      await tx.update(players).set({ seasonId: target.id, homeShardId: player.homeShardId ?? source.shardId,
        placementVersion: player.placementVersion + 1,
        ...(returning ? { mainEnteredAt: now } : {}),
        ...(membership ? { clanLockedUntil: new Date(Math.max(player.clanLockedUntil?.getTime() ?? 0, now.getTime() + CLAN.membershipLockMinutes * 60_000)) } : {}),
      }).where(eq(players.id, playerId));
      const [honorSource] = await tx.select().from(honorSeasons).where(eq(honorSeasons.seasonId, source.id));
      if (honorSource?.version === 4 && honorSource.closedAt === null) {
        const [previous] = await tx.select().from(honorObservations).where(and(eq(honorObservations.seasonId, source.id),
          eq(honorObservations.playerId, playerId))).orderBy(sql`${honorObservations.id} desc`).limit(1);
        if (previous) await tx.insert(honorObservations).values({ seasonId: source.id, playerId,
          at: now, navy: 0, coreTier: previous.coreTier });
      }
      // The target season needs a genuine arrival sample, even if the commander
      // takes no further action. Never copy current inventory into a past launch.
      await observeHonorOwner(tx, playerId, now);
      await notifyDmPeers(tx, playerId);
      /*
        THE RIVAL MARKS DO NOT COME ALONG. D183.

        A mark names a COMMANDER, and a commander who is not in this galaxy is not
        on this disc — `rivalSlotOf` matches by controller id, so a mark that
        crossed with its owner would never be drawn again while still counting
        against `RIVAL.max`. A commander back from Silent Space would find their
        bookmarks gone AND their five slots spent.

        Both directions, exactly as `demolish` clears them: what this commander was
        watching, and what other commanders were watching about them. The second set
        belongs to people who stayed, and the thing they were watching has left.
      */
      await tx.delete(playerRivals).where(or(
        eq(playerRivals.playerId, playerId),
        eq(playerRivals.targetPlayerId, playerId),
      ));
      for (const event of events) await tx.update(scheduledEvents).set({ seasonId: target.id }).where(eq(scheduledEvents.id, event.id));
      // Discovery coordinates belong to the old galaxy. A dormant cadence moves
      // with its commander; a permanently stopped T4 cadence remains stopped.
      await tx.update(unknownSignals).set({ status: 'expired' }).where(and(eq(unknownSignals.playerId, playerId), eq(unknownSignals.status, 'open')));
      await tx.delete(scheduledEvents).where(and(eq(scheduledEvents.refId, playerId), eq(scheduledEvents.kind, 'unknown_signal_spawn')));
      // Personal rocks and the opening pirate scenario belong to the old capital's coordinates.
      await tx.delete(personalRocks).where(eq(personalRocks.playerId, playerId));
      await tx.update(newcomerScenario)
        .set({ step: 'DISMISSED', dismissedAt: now, updatedAt: now })
        .where(and(eq(newcomerScenario.playerId, playerId), notInArray(newcomerScenario.step, ['DONE', 'DISMISSED'])));
      const [signalState] = await tx.select().from(unknownSignalState).where(eq(unknownSignalState.playerId, playerId));
      if (signalState?.nextAt === null) {
        await tx.update(unknownSignalState).set({ seasonId: target.id }).where(eq(unknownSignalState.playerId, playerId));
      } else {
        await tx.delete(unknownSignalState).where(eq(unknownSignalState.playerId, playerId));
        await ensureUnknownSignalSchedule(tx, playerId, target.id, now);
      }
      for (const w of worlds) await refreshSensorEpoch(tx, w.id, now);
      for (const observer of observers) await publishSight(tx, observer.id);
      await publish(tx, playerId, 'placement_changed');
      for (const id of [source.id, target.id]) { await publishShard(tx, id, 'world'); await publishShard(tx, id, 'score'); }
    });
    return { status: 'MOVED' };
  } catch (error) {
    if (error instanceof Deferred) return { status: error.status };
    if (databaseCode(error) === '55P03' || databaseCode(error) === '40P01' || databaseCode(error) === '57014') return { status: 'CONTENTION' };
    throw error;
  }
}
export function databaseCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  if ('code' in error && typeof error.code === 'string') return error.code;
  return 'cause' in error ? databaseCode(error.cause) : undefined;
}

/** Deadlock, lock timeout, serialization failure: the transaction rolled back. Scaling plan F1.9. */
const RACE_CODES: ReadonlySet<string> = new Set(['40P01', '55P03', '40001']);
/** A race the database lost and rolled back: the same work can succeed now. */
export const isDatabaseRace = (error: unknown): boolean => RACE_CODES.has(databaseCode(error) ?? '');

/** The audit is the outbox; crashes after COMMIT are recovered, duplicate invalidations are harmless. */
export async function emitTransferOutbox(db: Db): Promise<void> {
  await db.transaction(async (tx) => {
    const pending = await tx.select().from(commanderTransfers).where(isNull(commanderTransfers.emittedAt)).limit(25).for('update', { skipLocked: true });
    for (const move of pending) {
      await publish(tx, move.playerId, 'placement_changed');
      await notifyDmPeers(tx, move.playerId);
      for (const id of [move.sourceSeasonId, move.targetSeasonId]) await publishShard(tx, id, 'world');
      await tx.update(commanderTransfers).set({ emittedAt: move.committedAt }).where(eq(commanderTransfers.id, move.id));
    }
  });
}
