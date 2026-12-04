import { eq } from 'drizzle-orm';
import { afterDefence, applyLootLoss, applyWideHold, deployMask, lootTaken, protectionAfterDefence, settleDoc, trophyOffer, trophyResult, type BaseDoc } from '@astera/rules/base2d';
import { createSiege, fleetAfter, garrisonsAfter, queueDrops, siegeResult, stepSiege, surrender, validateDrops } from '@astera/rules/siege2d';
import type { Tx } from '../../db/client.js';
import { v2Bases, v2Raids } from '../../db/schema.js';
import { docOf, saveBase, settleRow } from './base.js';
import { flyHome } from './homecoming.js';
import { clearTheSky, giveBackTime, type LockedRaid, type RaidRow } from './raids.js';

/**
 * THE SERVER FIGHTS THE SIEGE AGAIN (plan §4.3-7, EN-21). From the stored inputs only — the
 * layout frozen at the scout, the seed, the fleet, the validated drops — it runs the same
 * deterministic siege the client ran and settles what it says: loot out of the defender and
 * onto the fleet's flight home, trophies both ways, the defender's shield, guard and comeback
 * boost, the home fleet's dead (wrecks for the dock) and wounded, the attackers that live (wounded). A base
 * that comes under a shield by it has its sky cleared: every other fleet bound for it turns home.
 * `endTick`: the attacker surrendered there; null = no more drops, the battle plays out.
 */
const max = (a: Date | null, b: number | undefined): Date | null => b === undefined ? a : new Date(Math.max(a?.getTime() ?? 0, b));

export async function resolveRaid(tx: Tx, locked: LockedRaid, now: Date, endTick: number | null): Promise<RaidRow> {
  const { raid: r, atk, def } = locked;
  const snap = r.snapshot;
  if (!snap) throw new Error(`raid ${r.id} has no snapshot to fight on`);
  const checked = validateDrops(r.commands, r.fleet, deployMask(snap.layout));
  if (!checked.ok) throw new Error(`raid ${r.id} stored an invalid drop: ${checked.code}`);
  const siege = createSiege({ layout: snap.layout, seed: r.seed, reserve: checked.drops.length, garrisons: snap.garrisons, silenced: snap.silenced ?? false, ...(snap.boosts ? { boosts: snap.boosts } : {}) });
  queueDrops(siege, checked.drops);
  while (!siege.finished) {
    if (endTick !== null && siege.tick >= endTick) surrender(siege);
    stepSiege(siege);
  }
  const fought = siegeResult(siege);
  const survivors = fleetAfter(r.fleet, r.commands, fought);
  const taken = lootTaken(snap.loot, fought.destroyed);

  const nowMs = now.getTime();
  const delta = trophyResult(trophyOffer(atk.trophies, def.trophies), fought.stars);
  const atkTrophies = Math.max(0, atk.trophies + delta.attacker);
  const defTrophies = Math.max(0, def.trophies + delta.defender);
  const guard = protectionAfterDefence(nowMs, fought.percent, fought.commandCenterDestroyed);

  const settled = await settleRow(tx, def, now);
  const defended = afterDefence(settled, snap.garrisons, garrisonsAfter(siege, fought));
  const doc: BaseDoc = { ...defended, econ: { ...applyLootLoss(settled.econ, taken), boostUntil: Math.max(settled.econ.boostUntil, guard.boostUntil ?? 0) } };
  await saveBase(tx, def, doc, now, {
    trophies: defTrophies, underAttackRaidId: null, shieldUntil: max(def.shieldUntil, guard.shieldUntil), guardUntil: max(def.guardUntil, guard.guardUntil),
  });
  await tx.update(v2Bases).set({ trophies: atkTrophies, updatedAt: now }).where(eq(v2Bases.accountId, atk.accountId));

  const atkSettled = settleDoc(docOf(atk), nowMs);
  const payout = applyWideHold(taken.total, atkSettled.techs);
  const homeAt = await flyHome(tx, r.missionId, survivors, now, payout);
  const [next] = await tx.update(v2Raids).set({
    status: 'RESOLVED', resolvedAt: now,
    result: { survivors, stars: fought.stars, percent: fought.percent, commandCenterDestroyed: fought.commandCenterDestroyed,
      loot: payout, trophies: atkTrophies - atk.trophies, defenderTrophies: defTrophies - def.trophies, ticks: fought.ticks, ...(homeAt ? { homeAt: homeAt.toISOString() } : {}) },
  }).where(eq(v2Raids.id, r.id)).returning();
  if (!next) throw new Error(`raid ${r.id} vanished under lock`);
  if (guard.shieldUntil !== undefined || guard.guardUntil !== undefined) await clearTheSky(tx, def, now);
  else await giveBackTime(tx, r, now);
  return next;
}
