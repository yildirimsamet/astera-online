import { eq } from 'drizzle-orm';
import {
  applyLootLoss, commandCenterLevel, deployMask, lootTaken, protectionAfterDefence, trophyOffer, trophyResult, type BaseDoc,
} from '@astera/rules/base2d';
import { createSiege, fleetAfter, garrisonsAfter, queueDrops, siegeResult, stepSiege, surrender, validateDrops } from '@astera/rules/siege2d';
import type { Tx } from '../../db/client.js';
import { v2Bases, v2Raids } from '../../db/schema.js';
import { lockBases, settleRow } from './base.js';

/**
 * THE SERVER FIGHTS THE SIEGE AGAIN (plan §4.3-7, EN-21). From the stored inputs only — the
 * layout frozen at the scout, the seed, the fleet, the validated drops — it runs the same
 * deterministic siege the client ran and settles what it says: loot out of the defender and
 * onto the fleet's flight home, trophies both ways, the defender's shield, guard and comeback
 * boost, the held ships that died or came back wounded, the attackers that live (wounded).
 * `endTick`: the attacker surrendered there; null = no more drops, the battle plays out.
 */
export type RaidRow = typeof v2Raids.$inferSelect;
const max = (a: Date | null, b: number | undefined): Date | null => b === undefined ? a : new Date(Math.max(a?.getTime() ?? 0, b));

export async function resolveRaid(tx: Tx, r: RaidRow, now: Date, endTick: number | null): Promise<RaidRow> {
  const snap = r.snapshot;
  if (!snap) throw new Error(`raid ${r.id} has no snapshot to fight on`);
  const checked = validateDrops(r.commands, r.fleet, deployMask(snap.layout));
  if (!checked.ok) throw new Error(`raid ${r.id} stored an invalid drop: ${checked.code}`);
  const siege = createSiege({ layout: snap.layout, seed: r.seed, reserve: checked.drops.length, garrisons: snap.garrisons });
  queueDrops(siege, checked.drops);
  while (!siege.finished) {
    if (endTick !== null && siege.tick >= endTick) surrender(siege);
    stepSiege(siege);
  }
  const fought = siegeResult(siege);
  const survivors = fleetAfter(r.fleet, r.commands, fought);
  const held = garrisonsAfter(siege, fought);
  const taken = lootTaken(snap.loot, fought.destroyed);

  const bases = await lockBases(tx, [r.attackerAccountId, r.defenderAccountId]);
  const atk = bases.find((b) => b.accountId === r.attackerAccountId);
  const def = bases.find((b) => b.accountId === r.defenderAccountId);
  if (!atk || !def) throw new Error(`raid ${r.id} lost a base`);
  const nowMs = now.getTime();
  const delta = trophyResult(trophyOffer(atk.trophies, def.trophies), fought.stars);
  const atkTrophies = Math.max(0, atk.trophies + delta.attacker);
  const defTrophies = Math.max(0, def.trophies + delta.defender);
  const guard = protectionAfterDefence(nowMs, fought.percent, fought.commandCenterDestroyed);

  const settled = await settleRow(tx, def, now);
  const typeOf = (id: string) => settled.econ.buildings.find((b) => b.id === id)?.type;
  let doc: BaseDoc = { ...settled, econ: { ...applyLootLoss(settled.econ, taken), boostUntil: Math.max(settled.econ.boostUntil, guard.boostUntil ?? 0) } };
  for (const g of held) {
    if (typeOf(g.buildingId) === 'GARRISON_BAY') doc = { ...doc, garrison: g.ships };
    if (typeOf(g.buildingId) === 'CLAN_HANGAR') doc = { ...doc, clanHangar: g.ships };
  }
  await tx.update(v2Bases).set({
    doc, km: Math.max(1, commandCenterLevel(doc.econ)), trophies: defTrophies, underAttackRaidId: null,
    shieldUntil: max(def.shieldUntil, guard.shieldUntil), guardUntil: max(def.guardUntil, guard.guardUntil), version: def.version + 1, updatedAt: now,
  }).where(eq(v2Bases.accountId, def.accountId));
  await tx.update(v2Bases).set({ trophies: atkTrophies, updatedAt: now }).where(eq(v2Bases.accountId, atk.accountId));

  const [next] = await tx.update(v2Raids).set({
    status: 'RETURNING', resolvedAt: now, returnArrivesAt: new Date(nowMs + r.flightSec * 1000),
    result: { survivors, stars: fought.stars, percent: fought.percent, commandCenterDestroyed: fought.commandCenterDestroyed,
      loot: taken.total, trophies: atkTrophies - atk.trophies, defenderTrophies: defTrophies - def.trophies, ticks: fought.ticks },
  }).where(eq(v2Raids.id, r.id)).returning();
  if (!next) throw new Error(`raid ${r.id} vanished under lock`);
  return next;
}
