import { eq } from 'drizzle-orm';
import {
  COC_BUILDINGS, capsulesCount, cargoHold, deployMask, defenders, isAsteraBuilding, layoutOf, lootTable, neutralFleet, neutralKm, neutralLoot,
  neutralSeed, settleDoc, shieldAfterOwnAttack, siegeBoosts, templateBase, type CapsuleCounts, type LayoutItem, type LootTable, type SiegeBoosts,
} from '@astera/rules/base2d';
import { splitCommands, validateCapsuleDrops, validateDrops, type SiegeCommand } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { accounts, missions, planets, v2Bases, v2NeutralBases, v2Raids } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { publish } from '../../stream/bus.js';
import { docOf, saveBase, settleRow, topLevel } from './base.js';
import { lockRaid, raidView, underAttackIdOf, type LockedRaid, type RaidRow, type RaidView } from './raids.js';
import { resolveRaid } from './resolve.js';

/**
 * THE LIVE RAID (plan §4.3 edge rules 4, 5, 7). Scout: the base as an attacker may see it — no
 * trap, no hidden pylon, no held ship — and the defender is locked. Commit: the first drop; from
 * then the base's secrets go to the client so it can fight the same siege. Checkpoints add drops
 * in order and never ahead of the battle clock. Finish (or silence, or the TTL) resolves it.
 */
const TICK_MS = 1000 / 30;
/** Drops may run this far ahead of the server's clock (network and frame jitter). */
const SLACK_TICKS = 60;
const TTL_MS = 225_000;

type Hold = Record<'ALLOY' | 'CRYSTAL' | 'DEUTERIUM', number>;
export interface ScoutView extends RaidView { base?: { layout: LayoutItem[]; loot: Hold; hold: Hold; silenced: boolean } }
export interface BattleView extends RaidView { seed: number; base: { layout: LayoutItem[]; garrisons: { buildingId: string; ships: unknown[] }[]; loot: LootTable; hold: Hold; silenced: boolean; boosts?: SiegeBoosts } }
/** What the attacker's cargo rocket can carry home (owner 2026-12-04, L10): its Launch Pad's level, now. */
const holdOf = (atk: LockedRaid['atk'], now: Date): Hold => cargoHold(topLevel(settleDoc(docOf(atk), now.getTime()).econ.buildings, 'LAUNCH_PAD'));

const hidden = (i: LayoutItem): boolean =>
  i.kind === 'TRAP' || (i.kind === 'BUILDING' && !isAsteraBuilding(i.type) && COC_BUILDINGS[i.type].combat?.hidden === true);

async function lockMine(tx: Tx, accountId: string, raidId: string, now: Date): Promise<LockedRaid> {
  const locked = await lockRaid(tx, raidId, now);
  if (locked?.raid.attackerAccountId !== accountId) throw new GameError('NOT_FOUND', 'No such raid', 404);
  return locked;
}

const badDrops = (index: number, code: string) => new GameError('BAD_DROPS', `Drop ${String(index)} refused: ${code}`, 409, { index, code });

export async function scoutRaid(db: Db, accountId: string, raidId: string, clock: Clock): Promise<ScoutView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid, atk, target } = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'ORBIT_READY') throw new GameError('NOT_IN_ORBIT', 'The fleet is not waiting in orbit', 409);
    if (underAttackIdOf(target)) throw new GameError('TARGET_BUSY', 'Someone else is attacking that base', 409);
    if (target.kind === 'NEUTRAL') {
      if (target.row.restUntil !== null && target.row.restUntil > now) {
        throw new GameError('TARGET_RESTING', 'That neutral base is recovering', 409, { until: target.row.restUntil.toISOString() });
      }
      const km = neutralKm(target.tier);
      const seed = neutralSeed(target.planetId);
      const layout = templateBase(km, seed);
      const garrisons = neutralFleet(km, seed, layout);
      const loot = neutralLoot(layout, km, atk.km);
      const silenced = false;
      await tx.update(v2NeutralBases).set({ underAttackRaidId: raid.id, updatedAt: now }).where(eq(v2NeutralBases.planetId, target.planetId));
      await tx.update(v2Raids).set({ status: 'SCOUTING', scoutedAt: now, snapshot: { layout, garrisons, loot, silenced } }).where(eq(v2Raids.id, raid.id));
      return { ...await raidView(tx, raid.id, accountId), base: { layout: layout.filter((i) => !hidden(i)), loot: loot.total, hold: holdOf(atk, now), silenced } };
    }
    const def = target.base;
    const doc = await settleRow(tx, def, now);
    const garrisons = defenders(doc);
    const layout = layoutOf(doc);
    const loot = lootTable(doc.econ, atk.km);
    const silenced = def.home.empUntil !== null && def.home.empUntil > now;
    const boosts = siegeBoosts(doc);
    await saveBase(tx, def, doc, now, { underAttackRaidId: raid.id });
    await tx.update(v2Raids).set({ status: 'SCOUTING', scoutedAt: now, snapshot: { layout, garrisons, loot, silenced, ...(boosts ? { boosts } : {}) } }).where(eq(v2Raids.id, raid.id));
    await publish(tx, def.home.playerId, 'raid');
    return { ...await raidView(tx, raid.id, accountId), base: { layout: layout.filter((i) => !hidden(i)), loot: loot.total, hold: holdOf(atk, now), silenced } };
  });
}

/** New drops (ships and capsules) checked against the clock, fleet, carried capsules and field. */
function addDrops(raid: RaidRow, drops: readonly SiegeCommand[], elapsedTicks: number): SiegeCommand[] {
  const prev = splitCommands(raid.commands);
  const late = drops.findIndex((d) => d.tick > elapsedTicks + SLACK_TICKS);
  if (late >= 0) throw badDrops(late, 'FUTURE');
  const all = [...raid.commands, ...drops];
  const { ships, capsules } = splitCommands(all);
  const checkedShips = validateDrops(ships, raid.fleet, deployMask(raid.snapshot?.layout ?? []));
  if (!checkedShips.ok) throw badDrops(Math.max(0, checkedShips.index - prev.ships.length), checkedShips.code);
  const checkedCaps = validateCapsuleDrops(capsules, raid.capsules ?? {}, checkedShips.drops[0]?.tick ?? null);
  if (!checkedCaps.ok) throw badDrops(Math.max(0, checkedCaps.index - prev.capsules.length), checkedCaps.code);
  return all;
}
const elapsed = (raid: RaidRow, now: Date): number => Math.floor((now.getTime() - (raid.committedAt ?? now).getTime()) / TICK_MS);

export async function commitRaid(db: Db, accountId: string, raidId: string, drops: SiegeCommand[], clock: Clock): Promise<BattleView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid, atk, target } = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'SCOUTING' || !raid.snapshot) throw new GameError('NOT_SCOUTING', 'Scout the base first', 409);
    const commands = addDrops(raid, drops, 0);
    if (target.kind === 'PLAYER' && atk.shieldUntil) {
      await tx.update(v2Bases).set({ shieldUntil: new Date(shieldAfterOwnAttack(atk.shieldUntil.getTime(), now.getTime(), 0)) })
        .where(eq(v2Bases.accountId, accountId));
    }
    const [next] = await tx.update(v2Raids).set({ status: 'ACTIVE', committedAt: now, engineVersion: V2_ENGINE_VERSION, ttlAt: new Date(now.getTime() + TTL_MS), lastHeartbeatAt: now, commands })
      .where(eq(v2Raids.id, raid.id)).returning();
    if (!next?.snapshot) throw new Error('raid vanished under lock');
    return { ...await raidView(tx, next.id, accountId), seed: next.seed, base: { layout: next.snapshot.layout, garrisons: next.snapshot.garrisons, loot: next.snapshot.loot, hold: holdOf(atk, now), silenced: next.snapshot.silenced ?? false, ...(next.snapshot.boosts ? { boosts: next.snapshot.boosts } : {}) } };
  });
}

export async function checkpointRaid(db: Db, accountId: string, raidId: string, drops: SiegeCommand[], clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid } = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'ACTIVE') throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    const commands = addDrops(raid, drops, elapsed(raid, now));
    await tx.update(v2Raids).set({ commands, lastHeartbeatAt: now }).where(eq(v2Raids.id, raid.id));
    return raidView(tx, raid.id, accountId);
  });
}

export async function finishRaid(db: Db, accountId: string, raidId: string, input: { drops: SiegeCommand[]; endTick?: number }, clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const locked = await lockMine(tx, accountId, raidId, now);
    const { raid } = locked;
    if (raid.status !== 'ACTIVE') throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    const clockTicks = elapsed(raid, now);
    const commands = addDrops(raid, input.drops, clockTicks);
    const lastDrop = commands.reduce((m, c) => Math.max(m, c.tick), 0);
    if (input.endTick !== undefined && (input.endTick < lastDrop || input.endTick > clockTicks + SLACK_TICKS)) {
      throw new GameError('BAD_END', 'The battle cannot end at that moment', 409);
    }
    await tx.update(v2Raids).set({ commands, lastHeartbeatAt: now }).where(eq(v2Raids.id, raid.id));
    await resolveRaid(tx, { ...locked, raid: { ...raid, commands } }, now, input.endTick ?? null);
    return raidView(tx, raid.id, accountId);
  });
}

/** The siege rules this server fights with; a replay saved under another cannot be re-fought (plan §4.3-8). v2.3: ships fly straight along their paths (2026-12-05). */
export const V2_ENGINE_VERSION = 'v2.4';

export interface ReplayView {
  engineVersion: string;
  replayable: boolean;
  status: string;
  result: RaidView['result'];
  /** The target's name: world name for neutral bases, defender's display name for player bases (identical for both sides). */
  targetName?: string;
  neutral?: boolean;
  seed?: number;
  layout?: LayoutItem[];
  garrisons?: { buildingId: string; ships: unknown[] }[];
  fleet?: unknown[];
  capsules?: CapsuleCounts;
  silenced?: boolean;
  boosts?: SiegeBoosts;
  commands?: SiegeCommand[];
}

/**
 * Everything a client needs to fight the siege again, for either side, from the first drop on —
 * live (the defender's "watch", plan §4.3-6) and after. Before the drop it would give the traps
 * away, so it is refused.
 */
export async function raidReplay(db: Db, accountId: string, raidId: string): Promise<ReplayView> {
  const [row] = await db.select({
    raid: v2Raids,
    planetName: planets.name,
    defenderName: accounts.displayName,
  })
    .from(v2Raids)
    .innerJoin(missions, eq(missions.id, v2Raids.missionId))
    .innerJoin(planets, eq(planets.id, missions.targetPlanetId))
    .leftJoin(accounts, eq(accounts.id, v2Raids.defenderAccountId))
    .where(eq(v2Raids.id, raidId));
  const r = row?.raid;
  if (!r || (r.attackerAccountId !== accountId && r.defenderAccountId !== accountId)) throw new GameError('NOT_FOUND', 'No such raid', 404);
  if (!r.committedAt || !r.snapshot) throw new GameError('NOT_STARTED', 'The battle has not started', 409);
  const neutral = r.defenderAccountId === null;
  const targetName = neutral ? row.planetName : (row.defenderName ?? row.planetName);
  const summary = {
    engineVersion: r.engineVersion,
    status: r.status,
    result: r.resolvedAt ? r.result : null,
    targetName,
    ...(neutral ? { neutral: true } : {}),
  };
  if (r.engineVersion !== V2_ENGINE_VERSION) return { ...summary, replayable: false };
  return {
    ...summary, replayable: true, seed: r.seed, layout: r.snapshot.layout, garrisons: r.snapshot.garrisons, fleet: r.fleet,
    ...(r.capsules && capsulesCount(r.capsules) > 0 ? { capsules: r.capsules } : {}),
    silenced: r.snapshot.silenced ?? false, ...(r.snapshot.boosts ? { boosts: r.snapshot.boosts } : {}), commands: r.commands,
  };
}
