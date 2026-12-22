import { eq } from 'drizzle-orm';
import {
  COC_BUILDINGS, cargoHold, defenders, isAsteraBuilding, layoutOf, lootTable, neutralFleet, neutralKm, neutralLoot,
  neutralSeed, settleDoc, shieldAfterOwnAttack, battleBoosts, templateBase, withoutModules, type CapsuleCounts, type LayoutItem, type LootTable, type SiegeBoosts,
} from '@astera/rules/base2d';
import { BATTLE_ENGINE, FORMATIONS, validateBattle, type BattleCommand, type BattlePlan, type FleetShip, type Formation } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { accounts, missions, planets, v2Bases, v2NeutralBases, v2Raids, type V2RaidSnapshot } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { publish, publishShard } from '../../stream/bus.js';
import { docOf, saveBase, settleRow, topLevel } from './base.js';
import { lockRaid, raidSkins, raidView, underAttackIdOf, type LockedRaid, type RaidRow, type RaidSkins, type RaidView } from './raids.js';
import { clanMates, neutralPct } from './raidRules.js';
import { resolveRaid } from './resolve.js';

/**
 * THE LIVE RAID (plan §4.3 edge rules 4, 5, 7; meydan plan 2026-12-06). Scout: the base as an attacker may see
 * it — no trap, no hidden pylon, no held ship, no formation — and the defender is locked. Commit: the plan (a side
 * and the fleet's places on the field); from then the base's secrets go to the client so it can fight the same
 * battle. Checkpoints add orders and capsules in order and never ahead of the battle clock. Finish (or silence, or
 * the TTL) resolves it.
 */
const TICK_MS = 1000 / 30;
/** Commands may run this far ahead of the server's clock (network and frame jitter). */
const SLACK_TICKS = 60;
const LATE_TICKS = 150;
const TTL_MS = 225_000;

type Hold = Record<'ALLOY' | 'CRYSTAL' | 'DEUTERIUM', number>;
/**
 * The base without its secrets, and the home fleet in its line-up (owner 2026-12-08: "İlk aşamada bir alan seçince rakibin
 * formasyonu görünsün"): which ships and how they stand, not which building holds which.
 */
export interface ScoutView extends RaidView { base?: { layout: LayoutItem[]; loot: Hold; hold: Hold; silenced: boolean; defence: Defence } }
interface Defence { fleet: FleetShip[]; formation: Formation }
/** The home fleet a scout sees: its ships and line-up, never its parts (C1: they open with the battle). */
const defenceOf = (garrisons: readonly { ships: readonly FleetShip[] }[], formation: Formation): Defence => ({ fleet: withoutModules(garrisons.flatMap((g) => g.ships)), formation });
export interface BattleView extends RaidView { seed: number; base: { layout: LayoutItem[]; garrisons: { buildingId: string; ships: unknown[] }[]; formation: Formation; loot: LootTable; hold: Hold; silenced: boolean; boosts?: SiegeBoosts } }
/** What the attacker's cargo rocket can carry home (owner 2026-12-04, L10): its Launch Pad's level, now. */
const holdOf = (atk: LockedRaid['atk'], now: Date): Hold => cargoHold(topLevel(settleDoc(docOf(atk), now.getTime()).econ.buildings, 'LAUNCH_PAD'));

const hidden = (i: LayoutItem): boolean =>
  i.kind === 'TRAP' || (i.kind === 'BUILDING' && !isAsteraBuilding(i.type) && COC_BUILDINGS[i.type].combat?.hidden === true);

async function lockMine(tx: Tx, accountId: string, raidId: string, now: Date): Promise<LockedRaid> {
  const locked = await lockRaid(tx, raidId, now);
  if (locked?.raid.attackerAccountId !== accountId) throw new GameError('NOT_FOUND', 'No such raid', 404);
  return locked;
}

const badCommands = (index: number, code: string) => new GameError('BAD_COMMANDS', `Command ${String(index)} refused: ${code}`, 409, { index, code });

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
      const loot = neutralLoot(layout, km, atk.km, await neutralPct(tx, accountId, now));
      const silenced = false;
      // A pirate outpost lines up one of the four ways, the same each time (its seed).
      const formation = FORMATIONS[seed % FORMATIONS.length]!;
      await tx.update(v2NeutralBases).set({ underAttackRaidId: raid.id, updatedAt: now }).where(eq(v2NeutralBases.planetId, target.planetId));
      const fleetBoosts = battleBoosts(settleDoc(docOf(atk), now.getTime()), {});
      await tx.update(v2Raids).set({ status: 'SCOUTING', scoutedAt: now, snapshot: { layout, garrisons, loot, silenced, formation, ...(fleetBoosts ? { boosts: fleetBoosts } : {}) } }).where(eq(v2Raids.id, raid.id));
      return { ...await raidView(tx, raid.id, accountId), base: { layout: layout.filter((i) => !hidden(i)), loot: loot.total, hold: holdOf(atk, now), silenced, defence: defenceOf(garrisons, formation) } };
    }
    const def = target.base;
    if (await clanMates(tx, atk.planetId, def.planetId)) throw new GameError('TARGET_CLANMATE', 'That commander is in your clan', 409);
    const doc = await settleRow(tx, def, now);
    const garrisons = defenders(doc);
    const layout = layoutOf(doc);
    const loot = lootTable(doc.econ, atk.km);
    const silenced = def.home.empUntil !== null && def.home.empUntil > now;
    const boosts = battleBoosts(settleDoc(docOf(atk), now.getTime()), doc);
    await saveBase(tx, def, doc, now, { underAttackRaidId: raid.id });
    await tx.update(v2Raids).set({ status: 'SCOUTING', scoutedAt: now, snapshot: { layout, garrisons, loot, silenced, formation: doc.formation ?? 'STANDARD', ...(boosts ? { boosts } : {}) } }).where(eq(v2Raids.id, raid.id));
    await publish(tx, def.home.playerId, 'raid');
    return { ...await raidView(tx, raid.id, accountId), base: { layout: layout.filter((i) => !hidden(i)), loot: loot.total, hold: holdOf(atk, now), silenced, defence: defenceOf(garrisons, doc.formation ?? 'STANDARD') } };
  });
}

/**
 * New commands (the plan, orders, capsules) checked against the clock, the fleet and the carried capsules. None ahead of
 * the clock, and none older than the last word heard from the commander (R2 S2: the client sends what it has every
 * 2 s, so an older one would rewrite the battle with hindsight); `LATE_TICKS` covers a slow line.
 */
function addCommands(raid: RaidRow, next: readonly BattleCommand[], elapsedTicks: number, heardTicks: number): BattleCommand[] {
  const ahead = next.findIndex((d) => d.tick > elapsedTicks + SLACK_TICKS);
  if (ahead >= 0) throw badCommands(ahead, 'FUTURE');
  const late = next.findIndex((d) => d.tick < heardTicks - LATE_TICKS);
  if (late >= 0) throw badCommands(late, 'LATE');
  const all = [...raid.commands, ...next];
  const checked = validateBattle(all, raid.fleet, raid.capsules ?? {}, raid.snapshot?.garrisons ?? []);
  if (!checked.ok) throw badCommands(Math.max(0, checked.index - raid.commands.length), checked.code);
  return all;
}
const elapsed = (raid: RaidRow, now: Date): number => Math.floor((now.getTime() - (raid.committedAt ?? now).getTime()) / TICK_MS);
/** The battle's tick when the commander was last heard (a checkpoint, the commit). */
const heard = (raid: RaidRow): number => (raid.lastHeartbeatAt ? elapsed(raid, raid.lastHeartbeatAt) : 0);

export async function commitRaid(db: Db, accountId: string, raidId: string, plan: BattlePlan, clock: Clock): Promise<BattleView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid, atk, target } = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'SCOUTING' || !raid.snapshot) throw new GameError('NOT_SCOUTING', 'Scout the base first', 409);
    const commands = addCommands(raid, [{ tick: 0, side: plan.side, places: plan.places }], 0, 0);
    if (target.kind === 'PLAYER' && atk.shieldUntil) {
      await tx.update(v2Bases).set({ shieldUntil: new Date(shieldAfterOwnAttack(atk.shieldUntil.getTime(), now.getTime(), 0)) })
        .where(eq(v2Bases.accountId, accountId));
      await publishShard(tx, atk.home.seasonId, 'world');
    }
    const [next] = await tx.update(v2Raids).set({ status: 'ACTIVE', committedAt: now, engineVersion: V2_ENGINE_VERSION, ttlAt: new Date(now.getTime() + TTL_MS), lastHeartbeatAt: now, commands })
      .where(eq(v2Raids.id, raid.id)).returning();
    if (!next?.snapshot) throw new Error('raid vanished under lock');
    return { ...await raidView(tx, next.id, accountId), seed: next.seed, base: battleBase(next.snapshot, atk, now) };
  });
}

/** The whole base, its secrets open: what the battle is fought on. */
const battleBase = (snap: V2RaidSnapshot, atk: LockedRaid['atk'], now: Date): BattleView['base'] => ({
  layout: snap.layout, garrisons: snap.garrisons, formation: snap.formation ?? 'STANDARD', loot: snap.loot, hold: holdOf(atk, now),
  silenced: snap.silenced ?? false, ...(snap.boosts ? { boosts: snap.boosts } : {}),
});

/** A scout or a battle again, after the page dropped or was refreshed: where it stands now on the server's clock. */
export type ResumeView = (ScoutView & { scoutMs: number }) | (BattleView & { battleMs: number; commands: BattleCommand[] });

export async function resumeRaid(db: Db, accountId: string, raidId: string, clock: Clock): Promise<ResumeView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid, atk } = await lockMine(tx, accountId, raidId, now);
    const snap = raid.snapshot;
    if (raid.status === 'SCOUTING' && snap && raid.scoutedAt) {
      const base = { layout: snap.layout.filter((i) => !hidden(i)), loot: snap.loot.total, hold: holdOf(atk, now), silenced: snap.silenced ?? false, defence: defenceOf(snap.garrisons, snap.formation ?? 'STANDARD') };
      return { ...await raidView(tx, raid.id, accountId), base, scoutMs: now.getTime() - raid.scoutedAt.getTime() };
    }
    if (raid.status !== 'ACTIVE' || !snap || !raid.committedAt) throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    // Coming back is a word heard: the battle is not resolved by the silence of a reload.
    await tx.update(v2Raids).set({ lastHeartbeatAt: now }).where(eq(v2Raids.id, raid.id));
    return { ...await raidView(tx, raid.id, accountId), seed: raid.seed, base: battleBase(snap, atk, now), battleMs: now.getTime() - raid.committedAt.getTime(), commands: raid.commands };
  });
}

export async function checkpointRaid(db: Db, accountId: string, raidId: string, next: BattleCommand[], clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid } = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'ACTIVE') throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    const commands = addCommands(raid, next, elapsed(raid, now), heard(raid));
    await tx.update(v2Raids).set({ commands, lastHeartbeatAt: now }).where(eq(v2Raids.id, raid.id));
    return raidView(tx, raid.id, accountId);
  });
}

export async function finishRaid(db: Db, accountId: string, raidId: string, input: { commands: BattleCommand[]; endTick?: number }, clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const locked = await lockMine(tx, accountId, raidId, now);
    const { raid } = locked;
    if (raid.status !== 'ACTIVE') throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    const clockTicks = elapsed(raid, now);
    const commands = addCommands(raid, input.commands, clockTicks, heard(raid));
    const last = commands.reduce((m, c) => Math.max(m, c.tick), 0);
    if (input.endTick !== undefined && (input.endTick < last || input.endTick > clockTicks + SLACK_TICKS)) {
      throw new GameError('BAD_END', 'The battle cannot end at that moment', 409);
    }
    await tx.update(v2Raids).set({ commands, lastHeartbeatAt: now }).where(eq(v2Raids.id, raid.id));
    await resolveRaid(tx, { ...locked, raid: { ...raid, commands } }, now, input.endTick ?? null);
    return raidView(tx, raid.id, accountId);
  });
}

/** The battle rules this server fights with; a replay saved under another cannot be re-fought (plan §4.3-8, R2 S4). */
export const V2_ENGINE_VERSION = BATTLE_ENGINE;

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
  formation?: Formation;
  fleet?: unknown[];
  capsules?: CapsuleCounts;
  silenced?: boolean;
  boosts?: SiegeBoosts;
  commands?: BattleCommand[];
  /** Each side's ship skins (owner 2026-12-16), so a replay shows the ships as they fought. */
  skins?: RaidSkins;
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
    ...summary, replayable: true, seed: r.seed, layout: r.snapshot.layout, garrisons: r.snapshot.garrisons, formation: r.snapshot.formation ?? 'STANDARD', fleet: r.fleet,
    ...(r.capsules && Object.values(r.capsules).some((n) => n > 0) ? { capsules: r.capsules } : {}),
    silenced: r.snapshot.silenced ?? false, ...(r.snapshot.boosts ? { boosts: r.snapshot.boosts } : {}), commands: r.commands,
    skins: await raidSkins(db, r),
  };
}
