import { eq } from 'drizzle-orm';
import { NEUTRAL_REST_MS, afterDefence, applyLootLoss, applyWideHold, capTaken, capsulesCount, cargoHold, deployMask, lootTaken, protectionAfterDefence, settleDoc, trophyOffer, trophyResult, type BaseDoc } from '@astera/rules/base2d';
import { capsulesAfter, createSiege, fleetAfter, garrisonsAfter, queueCapsuleDrops, queueDrops, siegeResult, splitCommands, stepSiege, surrender, validateCapsuleDrops, validateDrops } from '@astera/rules/siege2d';
import type { Tx } from '../../db/client.js';
import { v2Bases, v2NeutralBases, v2Raids } from '../../db/schema.js';
import { publishShard } from '../../stream/bus.js';
import { docOf, saveBase, settleRow, topLevel } from './base.js';
import { flyHome } from './homecoming.js';
import { clearTheSky, giveBackTime, type LockedRaid, type RaidRow } from './raids.js';

/**
 * THE SERVER FIGHTS THE SIEGE AGAIN (plan §4.3-7, EN-21). From the stored inputs only — the
 * layout frozen at the scout, the seed, the fleet, the validated drops — it runs the same
 * deterministic siege the client ran and settles what it says: loot out of the defender and
 * onto the fleet's flight home, trophies both ways, the defender's shield, guard and comeback
 * boost, the home fleet's dead (wrecks for the dock) and wounded, the attackers that live (wounded). A base
 * that comes under a shield by it has its sky cleared: every other fleet bound for it turns home.
 * Neutral targets (G4): loot only, no trophies or shield changes; >= 1 star puts the world to rest for 12 h
 * and clears its sky; 0 stars leaves it open at once.
 * `endTick`: the attacker surrendered there; null = no more drops, the battle plays out.
 */
const max = (a: Date | null, b: number | undefined): Date | null => b === undefined ? a : new Date(Math.max(a?.getTime() ?? 0, b));

export async function resolveRaid(tx: Tx, locked: LockedRaid, now: Date, endTick: number | null): Promise<RaidRow> {
  const { raid: r, atk, target } = locked;
  const snap = r.snapshot;
  if (!snap) throw new Error(`raid ${r.id} has no snapshot to fight on`);
  const { ships, capsules } = splitCommands(r.commands);
  const checked = validateDrops(ships, r.fleet, deployMask(snap.layout));
  if (!checked.ok) throw new Error(`raid ${r.id} stored an invalid drop: ${checked.code}`);
  const checkedCaps = validateCapsuleDrops(capsules, r.capsules ?? {}, checked.drops[0]?.tick ?? null);
  if (!checkedCaps.ok) throw new Error(`raid ${r.id} stored an invalid capsule drop: ${checkedCaps.code}`);
  const siege = createSiege({ layout: snap.layout, seed: r.seed, reserve: checked.drops.length, garrisons: snap.garrisons, silenced: snap.silenced ?? false, ...(snap.boosts ? { boosts: snap.boosts } : {}) });
  queueDrops(siege, checked.drops);
  queueCapsuleDrops(siege, checkedCaps.drops);
  while (!siege.finished) {
    if (endTick !== null && siege.tick >= endTick) surrender(siege);
    stepSiege(siege);
  }
  const fought = siegeResult(siege);
  const survivors = fleetAfter(r.fleet, ships, fought);
  const unusedCapsules = capsulesAfter(r.capsules, fought.capsulesUsed);
  const usedCaps = capsulesCount(fought.capsulesUsed) > 0 ? fought.capsulesUsed : undefined;
  const nowMs = now.getTime();
  const atkSettled = settleDoc(docOf(atk), nowMs);
  // The cargo rocket carries home what its pad's level holds (owner 2026-12-04, L10); the rest stays with the defender.
  const taken = capTaken(lootTaken(snap.loot, fought.destroyed), cargoHold(topLevel(atkSettled.econ.buildings, 'LAUNCH_PAD')));
  const payout = applyWideHold(taken.total, atkSettled.techs);

  if (target.kind === 'NEUTRAL') {
    const won = fought.stars >= 1;
    await tx.update(v2NeutralBases).set({
      underAttackRaidId: null,
      updatedAt: now,
      ...(won ? { restUntil: new Date(nowMs + NEUTRAL_REST_MS), raidsWon: target.row.raidsWon + 1 } : {}),
    }).where(eq(v2NeutralBases.planetId, target.planetId));
    const homeAt = await flyHome(tx, r.missionId, survivors, now, payout, unusedCapsules);
    const [next] = await tx.update(v2Raids).set({
      status: 'RESOLVED', resolvedAt: now,
      result: {
        survivors, stars: fought.stars, percent: fought.percent, commandCenterDestroyed: fought.commandCenterDestroyed,
        loot: payout, trophies: 0, defenderTrophies: 0, ticks: fought.ticks,
        ...(usedCaps ? { capsulesUsed: usedCaps } : {}),
        ...(homeAt ? { homeAt: homeAt.toISOString() } : {}),
      },
    }).where(eq(v2Raids.id, r.id)).returning();
    if (!next) throw new Error(`raid ${r.id} vanished under lock`);
    if (won) {
      await clearTheSky(tx, target.planetId, now, 'RESTING');
      await publishShard(tx, atk.home.seasonId, 'world');
    } else {
      await giveBackTime(tx, r, target.planetId, now);
    }
    return next;
  }

  const def = target.base;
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

  const homeAt = await flyHome(tx, r.missionId, survivors, now, payout, unusedCapsules);
  const [next] = await tx.update(v2Raids).set({
    status: 'RESOLVED', resolvedAt: now,
    result: { survivors, stars: fought.stars, percent: fought.percent, commandCenterDestroyed: fought.commandCenterDestroyed,
      loot: payout, trophies: atkTrophies - atk.trophies, defenderTrophies: defTrophies - def.trophies, ticks: fought.ticks,
      ...(usedCaps ? { capsulesUsed: usedCaps } : {}),
      ...(homeAt ? { homeAt: homeAt.toISOString() } : {}) },
  }).where(eq(v2Raids.id, r.id)).returning();
  if (!next) throw new Error(`raid ${r.id} vanished under lock`);
  if (guard.shieldUntil !== undefined || guard.guardUntil !== undefined) await clearTheSky(tx, def.planetId, now, 'SHIELDED');
  else await giveBackTime(tx, r, def.planetId, now);
  return next;
}
