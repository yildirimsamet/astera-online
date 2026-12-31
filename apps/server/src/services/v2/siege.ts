import { captureException } from '@sentry/node';
import { eq } from 'drizzle-orm';
import {
  COC_BUILDINGS, cargoHold, commanderHome, defenders, fleetAttacksAlone, isAsteraBuilding, layoutOf, lootTable, neutralFleet, neutralKm, neutralLoot,
  neutralSeed, pirateLoot, PIRATE_BAY, settleDoc, shieldAfterOwnAttack, battleBoosts, templateBase, withoutModules, type CapsuleCounts, type LayoutItem, type LootTable, type SiegeBoosts,
} from '@astera/rules/base2d';
import { BASE_SIDES, BATTLE_ENGINE, FORMATIONS, battleResult, formationPlaces, type BattleCommand, type BattleCommander, type BattlePlan, type FleetShip, type Formation } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { accounts, missions, planets, v2Bases, v2NeutralBases, v2Raids, type V2RaidSnapshot } from '../../db/schema.js';
import { isDatabaseRace } from '../commanderTransfer.js';
import { GameError } from '../planet.js';
import { publish, publishShard } from '../../stream/bus.js';
import { docOf, saveBase, settleRow, topLevel } from './base.js';
import { TTL_MS, addCommands, elapsed, endCommands, fightAgain, heard, lengthMs, withSoloCasts } from './battleClock.js';
import { pirateFormation, pirateKm } from './pirates.js';
import { avenges, freeDefender, keepLook, lockRaid, raidSkins, raidView, resultFor, turnHome, underAttackIdOf, type LockedRaid, type RaidRow, type RaidSkins, type RaidView } from './raids.js';
import { assertNoCeasefire } from '../clanCombat.js';
import { assertNoFriendly, clanMates, protectedAt } from './raidRules.js';
import { resolveRaid } from './resolve.js';

/**
 * THE LIVE RAID (plan §4.3 edge rules 4, 5, 7; meydan plan 2026-12-06). Scout: the base as an attacker may see
 * it — no trap, no hidden pylon, no held ship, no formation — and the defender is locked. Commit: the plan (a side
 * and the fleet's places on the field); from then the base's secrets go to the client so it can fight the same
 * battle. Checkpoints add orders and capsules in order and never ahead of the battle clock. Finish (or silence, or
 * the TTL) resolves it.
 */
type Hold = Record<'ALLOY' | 'CRYSTAL' | 'DEUTERIUM', number>;
/**
 * The base without its secrets, and the home fleet in its line-up (owner 2026-12-08: "İlk aşamada bir alan seçince rakibin
 * formasyonu görünsün"): which ships and how they stand, not which building holds which.
 */
export interface ScoutView extends RaidView { base?: { layout: LayoutItem[]; loot: Hold; hold: Hold; silenced: boolean; fieldOnly?: true; defence: Defence } }
interface Defence { fleet: FleetShip[]; formation: Formation; commander?: BattleCommander }
/** The home fleet a scout sees: its ships and line-up, never its parts (C1: they open with the battle). */
export const defenceOf = (garrisons: readonly { ships: readonly FleetShip[] }[], formation: Formation, commander?: BattleCommander): Defence => ({
  fleet: withoutModules(garrisons.flatMap((g) => g.ships)),
  formation,
  ...(commander ? { commander } : {}),
});
export interface BattleView extends RaidView { seed: number; base: { layout: LayoutItem[]; garrisons: { buildingId: string; ships: unknown[] }[]; formation: Formation; loot: LootTable; hold: Hold; silenced: boolean; fieldOnly?: true; boosts?: SiegeBoosts; attackerCommander?: BattleCommander; defenderCommander?: BattleCommander } }
/** What the attacker's cargo rocket can carry home (owner 2026-12-04, L10): its Launch Pad's level, now. */
const holdOf = (atk: LockedRaid['atk'], now: Date): Hold => cargoHold(topLevel(settleDoc(docOf(atk), now.getTime()).econ.buildings, 'LAUNCH_PAD'));

/** What a scout is not told of: a trap, a gun that hides until it fires. */
export const hidden = (i: LayoutItem): boolean =>
  i.kind === 'TRAP' || (i.kind === 'BUILDING' && !isAsteraBuilding(i.type) && COC_BUILDINGS[i.type].combat?.hidden === true);

async function lockMine(tx: Tx, accountId: string, raidId: string, now: Date): Promise<LockedRaid> {
  const locked = await lockRaid(tx, raidId, now);
  if (locked?.raid.attackerAccountId !== accountId) throw new GameError('NOT_FOUND', 'No such raid', 404);
  return locked;
}

/** The base as its attacker may see it before the battle. */
const scoutBase = (snap: V2RaidSnapshot, atk: LockedRaid['atk'], now: Date): NonNullable<ScoutView['base']> => ({
  layout: snap.layout.filter((i) => !hidden(i)), loot: snap.loot.total, hold: holdOf(atk, now), silenced: snap.silenced ?? false,
  ...(snap.fieldOnly ? { fieldOnly: true } : {}),
  defence: defenceOf(snap.garrisons, snap.formation ?? 'STANDARD', snap.defenderCommander),
});

/** The fleet's look at the base, by hand or on its own: what the battle is fought on is frozen, and the target is locked to this raid. */
async function openScout(tx: Tx, { raid, atk, target }: LockedRaid, now: Date): Promise<RaidRow & { snapshot: V2RaidSnapshot }> {
  const scouted = async (look: V2RaidSnapshot) => {
    const snapshot: V2RaidSnapshot = { ...look, ...(raid.commander ? { attackerCommander: raid.commander } : {}) };
    const [next] = await tx.update(v2Raids).set({ status: 'SCOUTING', scoutedAt: now, snapshot }).where(eq(v2Raids.id, raid.id)).returning();
    if (!next) throw new Error('raid vanished under lock');
    return { ...next, snapshot };
  };
  if (target.kind === 'PIRATE') {
    const { fleet } = target;
    if (fleet.status !== 'HERE') throw new GameError('TARGET_RESTING', 'That pirate fleet has left', 409);
    const boosts = battleBoosts(settleDoc(docOf(atk), now.getTime()), {});
    return scouted({
      layout: [], garrisons: [{ buildingId: PIRATE_BAY, ships: fleet.ships }], loot: pirateLoot(pirateKm(fleet), atk.km), formation: pirateFormation(fleet), fieldOnly: true, ...(boosts ? { boosts } : {}),
    });
  }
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
    // A pirate outpost lines up one of the four ways, the same each time (its seed).
    const formation = FORMATIONS[seed % FORMATIONS.length]!;
    await tx.update(v2NeutralBases).set({ underAttackRaidId: raid.id, updatedAt: now }).where(eq(v2NeutralBases.planetId, target.planetId));
    const fleetBoosts = battleBoosts(settleDoc(docOf(atk), now.getTime()), {});
    return scouted({ layout, garrisons, loot, silenced, formation, ...(fleetBoosts ? { boosts: fleetBoosts } : {}) });
  }
  const def = target.base;
  if (await clanMates(tx, atk.planetId, def.planetId)) throw new GameError('TARGET_CLANMATE', 'That commander is in your clan', 409);
  await assertNoCeasefire(tx, atk.home.playerId, def.home.playerId, now);
  await assertNoFriendly(tx, raid.attackerAccountId, def.accountId, now);
  const doc = await settleRow(tx, def, now);
  const garrisons = defenders(doc);
  const layout = layoutOf(doc);
  const loot = lootTable(doc.econ, atk.km);
  const silenced = def.home.empUntil !== null && def.home.empUntil > now;
  const boosts = battleBoosts(settleDoc(docOf(atk), now.getTime()), doc);
  const defenderCommander = commanderHome(doc);
  await saveBase(tx, def, doc, now, { underAttackRaidId: raid.id });
  const next = await scouted({ layout, garrisons, loot, silenced, formation: doc.formation ?? 'STANDARD', ...(boosts ? { boosts } : {}), ...(defenderCommander ? { defenderCommander } : {}) });
  await publish(tx, def.home.playerId, 'raid');
  return next;
}

/** The battle opens with its plan, by hand or on its own. Attacking a player costs the attacker's own shield. `own`: what a battle nobody leads has different. */
async function openBattle(tx: Tx, { raid, atk, target }: LockedRaid, plan: BattlePlan, now: Date, own: Partial<typeof v2Raids.$inferInsert> = {}): Promise<RaidRow> {
  const commands = addCommands(raid, [{ tick: 0, side: plan.side, places: plan.places, ...(plan.commanderPlace !== undefined ? { commanderPlace: plan.commanderPlace } : {}) }], 0, 0);
  if (target.kind === 'PLAYER' && atk.shieldUntil) {
    await tx.update(v2Bases).set({ shieldUntil: new Date(shieldAfterOwnAttack(atk.shieldUntil.getTime(), now.getTime())) })
      .where(eq(v2Bases.accountId, atk.accountId));
    await publishShard(tx, atk.home.seasonId, 'world');
  }
  const [next] = await tx.update(v2Raids).set({ status: 'ACTIVE', committedAt: now, engineVersion: V2_ENGINE_VERSION, ttlAt: new Date(now.getTime() + TTL_MS), lastHeartbeatAt: now, commands, ...own })
    .where(eq(v2Raids.id, raid.id)).returning();
  if (!next) throw new Error('raid vanished under lock');
  return next;
}

/** Why a fleet that could not attack on its own flew home; anything else reads as a wait that ran out. */
const HOME_WHY: Readonly<Record<string, 'RESTING' | 'CLANMATE'>> = { TARGET_RESTING: 'RESTING', TARGET_CLANMATE: 'CLANMATE' };
type HomeWhy = 'RESTING' | 'CLANMATE' | 'EXPIRED';

/**
 * THE FLEET ATTACKS ON ITS OWN (owner 2026-12-26), in the ready line-up, without orders or capsules, on the look `look` gives
 * it. The battle is fought here once for its length, so that it ends when it really ends; with no word heard yet, the rule of
 * silence does not run. If it cannot begin, nothing of it stays and the fleet goes `home`.
 */
async function attackAlone(
  tx: Tx, locked: LockedRaid, now: Date, look: (tx: Tx) => Promise<RaidRow & { snapshot: V2RaidSnapshot }>, home: (why: HomeWhy) => Promise<RaidRow>,
): Promise<RaidRow> {
  const { raid, atk } = locked;
  try {
    return await tx.transaction(async (alone) => {
      const scouted = await look(alone);
      const plan: BattlePlan = { side: scouted.snapshot.fieldOnly ? 'S' : BASE_SIDES[raid.seed % BASE_SIDES.length]!, places: formationPlaces(raid.fleet, 'STANDARD', 'ATTACK') };
      const { ticks } = battleResult(fightAgain({ ...scouted, commands: [{ tick: 0, ...plan }] }, null, 0));
      const next = await openBattle(alone, { ...locked, raid: scouted }, plan, now, { auto: true, lastHeartbeatAt: null, ttlAt: new Date(now.getTime() + lengthMs(ticks)) });
      await publish(alone, atk.home.playerId, 'raid');
      return next;
    });
  } catch (error) {
    if (isDatabaseRace(error)) throw error;
    if (!(error instanceof GameError)) captureException(error, { extra: { raidId: raid.id } });
    return home(error instanceof GameError ? HOME_WHY[error.code] ?? 'EXPIRED' : 'EXPIRED');
  }
}

/** The wait is over and nobody took command: the fleet attacks on its own, or flies home if its commander wants that or the target cannot be attacked. */
export async function orbitOver(tx: Tx, locked: LockedRaid, now: Date): Promise<RaidRow> {
  const { raid, atk, target } = locked;
  if (!fleetAttacksAlone(atk.doc)) return turnHome(tx, raid, raid.orbitExpiresAt, 'EXPIRED');
  if (target.kind === 'PLAYER' && protectedAt(target.base, now) && !await avenges(tx, raid)) return turnHome(tx, raid, raid.orbitExpiresAt, 'SHIELDED');
  return attackAlone(tx, locked, now, (alone) => openScout(alone, locked, now), (why) => turnHome(tx, raid, raid.orbitExpiresAt, why));
}

/**
 * Its commander looked and sent no plan: the fleet attacks on its own from that look (2026-12-26), so a dropped line does not
 * cost the raid. The target has been locked to it since the look and was told then; neither happens again.
 */
export async function scoutOver(tx: Tx, locked: LockedRaid, end: Date, now: Date): Promise<RaidRow> {
  const { raid, atk, target } = locked;
  const home = async (): Promise<RaidRow> => {
    await freeDefender(tx, raid, target, end);
    await keepLook(tx, locked, end);
    return turnHome(tx, raid, end, 'EXPIRED');
  };
  const { snapshot } = raid;
  if (!fleetAttacksAlone(atk.doc) || !snapshot) return home();
  return attackAlone(tx, locked, now, () => Promise.resolve({ ...raid, snapshot }), home);
}

export async function scoutRaid(db: Db, accountId: string, raidId: string, clock: Clock): Promise<ScoutView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const locked = await lockMine(tx, accountId, raidId, now);
    if (locked.raid.status !== 'ORBIT_READY') throw new GameError('NOT_IN_ORBIT', 'The fleet is not waiting in orbit', 409);
    if (underAttackIdOf(locked.target)) throw new GameError('TARGET_BUSY', 'Someone else is attacking that base', 409);
    const { snapshot } = await openScout(tx, locked, now);
    return { ...await raidView(tx, raidId, accountId), base: scoutBase(snapshot, locked.atk, now) };
  });
}

export async function commitRaid(db: Db, accountId: string, raidId: string, plan: BattlePlan, clock: Clock): Promise<BattleView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const locked = await lockMine(tx, accountId, raidId, now);
    if (locked.raid.status !== 'SCOUTING' || !locked.raid.snapshot) throw new GameError('NOT_SCOUTING', 'Scout the base first', 409);
    const next = await openBattle(tx, locked, plan, now);
    if (!next.snapshot) throw new Error('raid vanished under lock');
    return { ...await raidView(tx, next.id, accountId), seed: next.seed, base: battleBase(next.snapshot, locked.atk, now) };
  });
}

/** The whole base, its secrets open: what the battle is fought on. */
const battleBase = (snap: V2RaidSnapshot, atk: LockedRaid['atk'], now: Date): BattleView['base'] => ({
  layout: snap.layout, garrisons: snap.garrisons, formation: snap.formation ?? 'STANDARD', loot: snap.loot, hold: holdOf(atk, now),
  silenced: snap.silenced ?? false, ...(snap.fieldOnly ? { fieldOnly: true } : {}), ...(snap.boosts ? { boosts: snap.boosts } : {}),
  ...(snap.attackerCommander ? { attackerCommander: snap.attackerCommander } : {}),
  ...(snap.defenderCommander ? { defenderCommander: snap.defenderCommander } : {}),
});

/** The battle its commander leads: one the fleet began on its own must be joined (`resumeRaid`) first, or orders from its past would rewrite it. */
const led = (raid: RaidRow): boolean => raid.status === 'ACTIVE' && raid.lastHeartbeatAt !== null;

/** A scout or a battle again, after the page dropped or was refreshed: where it stands now on the server's clock. */
export type ResumeView = (ScoutView & { scoutMs: number }) | (BattleView & { battleMs: number; commands: BattleCommand[] });

export async function resumeRaid(db: Db, accountId: string, raidId: string, clock: Clock): Promise<ResumeView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid, atk } = await lockMine(tx, accountId, raidId, now);
    const snap = raid.snapshot;
    if (raid.status === 'SCOUTING' && snap && raid.scoutedAt) {
      return { ...await raidView(tx, raid.id, accountId), base: scoutBase(snap, atk, now), scoutMs: now.getTime() - raid.scoutedAt.getTime() };
    }
    if (raid.status !== 'ACTIVE' || !snap || !raid.committedAt) throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    // Till now its Commander Ship chose its own moments: they are written down as given, and from here on its commander does.
    const commands = raid.auto && raid.lastHeartbeatAt === null && snap.attackerCommander
      ? withSoloCasts(raid.commands, fightAgain({ ...raid, snapshot: snap }, null, 0), elapsed(raid, now))
      : raid.commands;
    // Coming back is a word heard: the battle is not resolved by the silence of a reload. One that began on its own is led by
    // hand from here on, so it may last as long as one.
    await tx.update(v2Raids).set({ commands, lastHeartbeatAt: now, ttlAt: new Date(raid.committedAt.getTime() + TTL_MS) }).where(eq(v2Raids.id, raid.id));
    return { ...await raidView(tx, raid.id, accountId), seed: raid.seed, base: battleBase(snap, atk, now), battleMs: now.getTime() - raid.committedAt.getTime(), commands };
  });
}

export async function checkpointRaid(db: Db, accountId: string, raidId: string, next: BattleCommand[], clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const { raid } = await lockMine(tx, accountId, raidId, now);
    if (!led(raid)) throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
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
    if (!led(raid)) throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    const commands = endCommands(raid, input, now);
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
  pirate?: true;
  seed?: number;
  layout?: LayoutItem[];
  garrisons?: { buildingId: string; ships: unknown[] }[];
  formation?: Formation;
  fleet?: unknown[];
  capsules?: CapsuleCounts;
  silenced?: boolean;
  fieldOnly?: true;
  boosts?: SiegeBoosts;
  attackerCommander?: BattleCommander;
  defenderCommander?: BattleCommander;
  commands?: BattleCommand[];
  /** Each side's ship skins (owner 2026-12-16), so a replay shows the ships as they fought. */
  skins?: RaidSkins;
}

/** A stored battle's inputs, as a replay is handed them. */
export const replayInputs = (battle: Pick<RaidRow, 'seed' | 'fleet' | 'capsules' | 'commands'> & { result?: RaidRow['result'] }, snap: Omit<V2RaidSnapshot, 'loot'>) => ({
  seed: battle.seed, layout: snap.layout, garrisons: snap.garrisons, formation: snap.formation ?? 'STANDARD', fleet: battle.fleet,
  ...(battle.capsules && Object.values(battle.capsules).some((n) => n > 0) ? { capsules: battle.capsules } : {}),
  silenced: snap.silenced ?? false, ...(snap.fieldOnly ? { fieldOnly: true as const } : {}), ...(snap.boosts ? { boosts: snap.boosts } : {}),
  ...(snap.attackerCommander ? { attackerCommander: snap.attackerCommander } : {}),
  ...(snap.defenderCommander ? { defenderCommander: snap.defenderCommander } : {}),
  commands: battle.commands,
}) satisfies Partial<ReplayView>;

/**
 * Everything a client needs to fight the siege again, for either side, from the first drop on —
 * live (the defender's "watch", plan §4.3-6) and after. Before the drop it would give the traps
 * away, so it is refused.
 */
export async function raidReplay(db: Db, accountId: string, raidId: string): Promise<ReplayView> {
  const [row] = await db.select({
    raid: v2Raids,
    planetName: planets.name,
    planetKind: planets.kind,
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
    result: resultFor(r, accountId),
    targetName,
    ...(neutral ? { neutral: true } : {}),
    ...(row.planetKind === 'PIRATE' ? { pirate: true as const } : {}),
  };
  if (r.engineVersion !== V2_ENGINE_VERSION) return { ...summary, replayable: false };
  return { ...summary, replayable: true, ...replayInputs(r, r.snapshot), skins: await raidSkins(db, r) };
}
