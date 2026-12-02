import { and, eq } from 'drizzle-orm';
import { COC_BUILDINGS, deployMask, layoutOf, lootTable, settleDoc, shieldAfterOwnAttack, type LayoutItem, type LootTable } from '@astera/rules/base2d';
import { validateDrops, type DropCommand } from '@astera/rules/siege2d';
import type { Clock } from '../../clock.js';
import type { Db, Tx } from '../../db/client.js';
import { v2Bases, v2Raids } from '../../db/schema.js';
import { GameError } from '../planet.js';
import { lockBases } from './base.js';
import { advanceRaid, protectedAt, raidView, type RaidRow, type RaidView } from './raids.js';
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

export interface ScoutView extends RaidView { base?: { layout: LayoutItem[]; loot: Record<'ALLOY' | 'CRYSTAL' | 'DEUTERIUM', number> } }
export interface BattleView extends RaidView { seed: number; base: { layout: LayoutItem[]; garrisons: { buildingId: string; ships: unknown[] }[]; loot: LootTable } }

const hidden = (i: LayoutItem): boolean =>
  i.kind === 'TRAP' || (i.kind === 'BUILDING' && i.type !== 'GARRISON_BAY' && COC_BUILDINGS[i.type].combat?.hidden === true);

async function lockMine(tx: Tx, accountId: string, raidId: string, now: Date): Promise<RaidRow> {
  const [found] = await tx.select().from(v2Raids).where(and(eq(v2Raids.id, raidId), eq(v2Raids.attackerAccountId, accountId))).for('update');
  if (!found) throw new GameError('NOT_FOUND', 'No such raid', 404);
  return advanceRaid(tx, found, now);
}

const badDrops = (index: number, code: string) => new GameError('BAD_DROPS', `Drop ${String(index)} refused: ${code}`, 409, { index, code });

export async function scoutRaid(db: Db, accountId: string, raidId: string, clock: Clock): Promise<ScoutView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const raid = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'ORBIT_READY') throw new GameError('NOT_IN_ORBIT', 'The fleet is not waiting in orbit', 409);
    const [def] = await lockBases(tx, [raid.defenderAccountId]);
    if (!def) throw new GameError('NOT_FOUND', 'That base is gone', 404);
    if (protectedAt(def, now)) {
      const [home] = await tx.update(v2Raids).set({ status: 'RETURNING', returnArrivesAt: new Date(now.getTime() + raid.flightSec * 1000), result: { aborted: 'SHIELDED' } })
        .where(eq(v2Raids.id, raid.id)).returning();
      return raidView(home ?? raid, accountId);
    }
    if (def.underAttackRaidId) throw new GameError('TARGET_BUSY', 'Someone else is attacking that base', 409);
    const doc = settleDoc(def.doc, now.getTime());
    const bay = doc.econ.buildings.find((b) => b.type === 'GARRISON_BAY' && b.level > 0);
    const hangar = doc.econ.buildings.find((b) => b.type === 'CLAN_HANGAR' && b.level > 0);
    const garrisons = [
      ...(bay && doc.garrisonPosture === 'DEFEND' && doc.garrison.length > 0 ? [{ buildingId: bay.id, ships: doc.garrison }] : []),
      ...(hangar && doc.clanHangar.length > 0 ? [{ buildingId: hangar.id, ships: doc.clanHangar }] : []),
    ];
    const [atk] = await tx.select({ km: v2Bases.km }).from(v2Bases).where(eq(v2Bases.accountId, accountId));
    const layout = layoutOf(doc);
    const loot = lootTable(doc.econ, atk?.km ?? 1);
    await tx.update(v2Bases).set({ underAttackRaidId: raid.id }).where(eq(v2Bases.accountId, def.accountId));
    const [next] = await tx.update(v2Raids).set({ status: 'SCOUTING', scoutedAt: now, snapshot: { layout, garrisons, loot } })
      .where(eq(v2Raids.id, raid.id)).returning();
    if (!next) throw new Error('raid vanished under lock');
    return { ...raidView(next, accountId), base: { layout: layout.filter((i) => !hidden(i)), loot: loot.total } };
  });
}

/** New drops checked against the clock and, with those already made, against the fleet and the field. */
function addDrops(raid: RaidRow, drops: readonly DropCommand[], elapsedTicks: number): DropCommand[] {
  const before = raid.commands.length;
  const late = drops.findIndex((d) => d.tick > elapsedTicks + SLACK_TICKS);
  if (late >= 0) throw badDrops(late, 'FUTURE');
  const all = [...raid.commands, ...drops];
  const checked = validateDrops(all, raid.fleet, deployMask(raid.snapshot?.layout ?? []));
  if (!checked.ok) throw badDrops(checked.index - before, checked.code);
  return all;
}
const elapsed = (raid: RaidRow, now: Date): number => Math.floor((now.getTime() - (raid.committedAt ?? now).getTime()) / TICK_MS);

export async function commitRaid(db: Db, accountId: string, raidId: string, drops: DropCommand[], clock: Clock): Promise<BattleView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const raid = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'SCOUTING' || !raid.snapshot) throw new GameError('NOT_SCOUTING', 'Scout the base first', 409);
    const commands = addDrops(raid, drops, 0);
    const [atk] = await lockBases(tx, [accountId]);
    if (atk?.shieldUntil) {
      await tx.update(v2Bases).set({ shieldUntil: new Date(shieldAfterOwnAttack(atk.shieldUntil.getTime(), now.getTime(), 0)) })
        .where(eq(v2Bases.accountId, accountId));
    }
    const [next] = await tx.update(v2Raids).set({ status: 'ACTIVE', committedAt: now, ttlAt: new Date(now.getTime() + TTL_MS), lastHeartbeatAt: now, commands })
      .where(eq(v2Raids.id, raid.id)).returning();
    if (!next?.snapshot) throw new Error('raid vanished under lock');
    return { ...raidView(next, accountId), seed: next.seed, base: { layout: next.snapshot.layout, garrisons: next.snapshot.garrisons, loot: next.snapshot.loot } };
  });
}

export async function checkpointRaid(db: Db, accountId: string, raidId: string, drops: DropCommand[], clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const raid = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'ACTIVE') throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    const commands = addDrops(raid, drops, elapsed(raid, now));
    const [next] = await tx.update(v2Raids).set({ commands, lastHeartbeatAt: now }).where(eq(v2Raids.id, raid.id)).returning();
    return raidView(next ?? raid, accountId);
  });
}

export async function finishRaid(db: Db, accountId: string, raidId: string, input: { drops: DropCommand[]; endTick?: number }, clock: Clock): Promise<RaidView> {
  return db.transaction(async (tx) => {
    const now = clock.now();
    const raid = await lockMine(tx, accountId, raidId, now);
    if (raid.status !== 'ACTIVE') throw new GameError('NOT_ACTIVE', 'This battle is over', 409);
    const clockTicks = elapsed(raid, now);
    const commands = addDrops(raid, input.drops, clockTicks);
    const lastDrop = commands[commands.length - 1]?.tick ?? 0;
    if (input.endTick !== undefined && (input.endTick < lastDrop || input.endTick > clockTicks + SLACK_TICKS)) {
      throw new GameError('BAD_END', 'The battle cannot end at that moment', 409);
    }
    const [saved] = await tx.update(v2Raids).set({ commands, lastHeartbeatAt: now }).where(eq(v2Raids.id, raid.id)).returning();
    return raidView(await resolveRaid(tx, saved ?? raid, now, input.endTick ?? null), accountId);
  });
}

/** The siege rules this server fights with; a replay saved under another cannot be re-fought (plan §4.3-8). */
export const V2_ENGINE_VERSION = 'v2.1';

export interface ReplayView {
  engineVersion: string;
  replayable: boolean;
  status: string;
  result: RaidView['result'];
  seed?: number;
  layout?: LayoutItem[];
  garrisons?: { buildingId: string; ships: unknown[] }[];
  fleet?: unknown[];
  commands?: DropCommand[];
}

/**
 * Everything a client needs to fight the siege again, for either side, from the first drop on —
 * live (the defender's "watch", plan §4.3-6) and after. Before the drop it would give the traps
 * away, so it is refused.
 */
export async function raidReplay(db: Db, accountId: string, raidId: string): Promise<ReplayView> {
  const [r] = await db.select().from(v2Raids).where(eq(v2Raids.id, raidId));
  if (!r || (r.attackerAccountId !== accountId && r.defenderAccountId !== accountId)) throw new GameError('NOT_FOUND', 'No such raid', 404);
  if (!r.committedAt || !r.snapshot) throw new GameError('NOT_STARTED', 'The battle has not started', 409);
  const summary = { engineVersion: r.engineVersion, status: r.status, result: r.resolvedAt ? r.result : null };
  if (r.engineVersion !== V2_ENGINE_VERSION) return { ...summary, replayable: false };
  return { ...summary, replayable: true, seed: r.seed, layout: r.snapshot.layout, garrisons: r.snapshot.garrisons, fleet: r.fleet, commands: r.commands };
}
