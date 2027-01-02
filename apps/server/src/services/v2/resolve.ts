import { eq } from 'drizzle-orm';
import { SHIP_TYPES, afterDefence, applyLootLoss, lootLost, applyWideHold, capTaken, capsulesCount, cargoHold, commandCenterLevel, commanderBattleXp, grantCommanderXp, lootTaken, isEarlyQuit, neutralKm, neutralRestMs, protectionAfterDefence, quitTrophies, rebuildBill, settleDoc, trophyOffer, trophyResult, type BaseDoc, type ShipType } from '@astera/rules/base2d';
import { battleResult, capsulesAfter, fleetAfterBattle, heldAfterBattle } from '@astera/rules/siege2d';
import type { Tx } from '../../db/client.js';
import { v2Bases, v2NeutralBases, v2PirateFleets, v2Raids, type V2DefenceReport } from '../../db/schema.js';
import { publishShard } from '../../stream/bus.js';
import { docOf, saveBase, settleRow, topLevel } from './base.js';
import { storedDoc } from './world.js';
import { fightAgain, withSoloCasts } from './battleClock.js';
import { tellClanOfDeed } from './deeds.js';
import { RAID_FOUGHT_KIND, scheduleDefenderPush } from './defenderPush.js';
import { flyHome } from './homecoming.js';
import { closePirates, pirateKm } from './pirates.js';
import { scheduleAutoFoughtPush } from './raidPush.js';
import { avenges, clearTheSky, giveBackTime, keepLook, tellSides, type LockedRaid, type RaidRow } from './raids.js';

/**
 * THE SERVER FIGHTS THE BATTLE AGAIN (plan §4.3-7, EN-21; meydan plan 2026-12-06). From the stored inputs only —
 * the layout, home fleet and formation frozen at the scout, the seed, the fleet, the validated plan, orders and
 * capsules — it runs the same deterministic field and siege the client ran and settles what it says: loot out of the defender and
 * onto the fleet's flight home, trophies both ways, the defender's shield, guard and comeback
 * boost, the home fleet's dead (wrecks for the dock) and wounded, the attackers that live (wounded). A base
 * that comes under a shield by it has its sky cleared: every other fleet bound for it turns home.
 * The defender's report (Faz 5 G8) carries what they got and lost: shield, guard, boost, wrecks with their rebuild
 * bill, and the loot lost against the most the raid could take.
 * Neutral targets (G4): loot only, no trophies or shield changes; >= 1 star puts the world to rest
 * (`neutralRestMs`) and clears its sky; 0 stars leaves it open at once.
 * Either way the attacker keeps a look at the base as the battle left it (owner 2026-12-26, `keepLook`).
 * `endTick`: the attacker surrendered there; null = no more commands, the battle plays out. Surrendering in the first
 * 30 s without a star is an early quit (owner 2026-12-08): the loss trophies, none to the defender, and bans at launch.
 */
const max = (a: Date | null, b: number | undefined): Date | null => b === undefined ? a : new Date(Math.max(a?.getTime() ?? 0, b));

/** Wrecks this defence added: the home ships shot down. */
function newWrecks(before: BaseDoc, after: BaseDoc): Partial<Record<ShipType, number>> {
  const out: Partial<Record<ShipType, number>> = {};
  for (const ship of SHIP_TYPES) {
    const n = (after.wrecks?.[ship] ?? 0) - (before.wrecks?.[ship] ?? 0);
    if (n > 0) out[ship] = n;
  }
  return out;
}

export async function resolveRaid(tx: Tx, locked: LockedRaid, now: Date, endTick: number | null, aloneFrom: number | null = null): Promise<RaidRow> {
  const { raid: r, atk, target } = locked;
  const snap = r.snapshot;
  if (!snap) throw new Error(`raid ${r.id} has no snapshot to fight on`);
  const battle = fightAgain({ ...r, snapshot: snap }, endTick, aloneFrom);
  const commands = withSoloCasts(r.commands, battle);
  const fought = battleResult(battle);
  const quit = isEarlyQuit(battle.surrendered ? fought.ticks : null, fought.stars);
  const unusedCapsules = capsulesAfter(r.capsules, fought.capsulesUsed);
  const usedCaps = capsulesCount(fought.capsulesUsed) > 0 ? fought.capsulesUsed : undefined;
  if (!quit) await tellClanOfDeed(tx, atk.home.playerId);
  const nowMs = now.getTime();
  const atkSettled = settleDoc(docOf(atk), nowMs);
  const survivors = fleetAfterBattle(r.fleet, fought);
  // The cargo rocket carries home what its pad's level holds (owner 2026-12-04, L10); the rest stays with the defender.
  const room = cargoHold(topLevel(atkSettled.econ.buildings, 'LAUNCH_PAD'));
  const hold = applyWideHold(room, atkSettled.tree);
  const taken = capTaken(lootTaken(snap.loot, fought.destroyed), room);

  // Undefined: none came, or its commander kept it back from the battle (owner 2026-12-31): no XP, and no damage either.
  const commanderSurvived = fought.attackerCommanderSurvived;
  const attackerKm = commandCenterLevel(atkSettled.econ);
  const defenderKm = target.kind === 'NEUTRAL' ? neutralKm(target.tier) : target.kind === 'PIRATE' ? pirateKm(target.fleet) : commandCenterLevel(docOf(target.base).econ);
  const earnedXp = commanderSurvived !== undefined
    ? commanderBattleXp({
      mode: target.kind === 'PLAYER' ? (await avenges(tx, r) ? 'REVENGE' : 'PLAYER_RAID') : target.kind,
      attackerKm,
      defenderKm,
      // A pirate fleet has no base to destroy: beating it counts as a base brought down for one star.
      ...(target.kind === 'PIRATE' ? { destructionPct: fought.won === true ? 100 : 0, stars: 1 } : { destructionPct: fought.percent, stars: fought.stars }),
      commanderSurvived,
      quit,
    })
    : undefined;
  // Update ONLY `commander` on raw `atk.doc` so unfinished training/collectors are never settled without `writeHome`.
  const atkNextDoc = earnedXp !== undefined && earnedXp > 0 && atk.doc.commander
    ? { ...atk.doc, commander: grantCommanderXp(atk.doc.commander, attackerKm, earnedXp) }
    : null;
  // What it could keep (phase 14, B2): nothing at its level cap, no more than the next level asks.
  const commanderXp = earnedXp === undefined ? undefined : Math.max(0, (atkNextDoc?.commander.xp ?? 0) - (atk.doc.commander?.xp ?? 0));
  const commanderResultFields = {
    ...(commanderSurvived !== undefined ? { commanderSurvived } : {}),
    ...(commanderXp !== undefined ? { commanderXp } : {}),
  };

  if (target.kind === 'PIRATE') {
    const won = fought.won === true;
    // The mother ship drops its whole hold and runs; the rocket takes what it can.
    const payout = applyWideHold(won ? capTaken(snap.loot, room).total : { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, atkSettled.tree);
    // What it lost stays lost, for the next commander too; what lives has mended by then.
    const left = heldAfterBattle(snap.garrisons, fought).flatMap((h) => h.ships.map(({ ship, level }) => ({ ship, level, hpLost: 0 })));
    if (atkNextDoc) {
      await tx.update(v2Bases).set({ doc: storedDoc(atkNextDoc), version: atk.version + 1, updatedAt: now })
        .where(eq(v2Bases.accountId, atk.accountId));
    }
    const homeAt = await flyHome(tx, r.missionId, survivors, now, payout, unusedCapsules, commanderSurvived === false);
    const [next] = await tx.update(v2Raids).set({
      status: 'RESOLVED', resolvedAt: now, commands,
      result: {
        survivors, won, loot: payout, hold, ticks: fought.ticks, ...(quit ? { quit } : {}),
        ...(usedCaps ? { capsulesUsed: usedCaps } : {}), homeAt: homeAt.toISOString(),
        ...commanderResultFields,
      },
    }).where(eq(v2Raids.id, r.id)).returning();
    if (!next) throw new Error(`raid ${r.id} vanished under lock`);
    await tellSides(tx, next);
    await scheduleAutoFoughtPush(tx, next, atk.home.seasonId, now);
    if (left.length === 0) await closePirates(tx, target.fleet, target.planetId, 'BEATEN', now);
    else {
      await tx.update(v2PirateFleets).set({ ships: left }).where(eq(v2PirateFleets.id, target.fleet.id));
      await publishShard(tx, atk.home.seasonId, 'world');
    }
    return next;
  }

  if (target.kind === 'NEUTRAL') {
    const payout = applyWideHold(taken.total, atkSettled.tree);
    const won = fought.stars >= 1;
    await tx.update(v2NeutralBases).set({
      underAttackRaidId: null,
      updatedAt: now,
      ...(won ? { restUntil: new Date(nowMs + neutralRestMs(target.tier)), raidsWon: target.row.raidsWon + 1 } : {}),
    }).where(eq(v2NeutralBases.planetId, target.planetId));
    if (atkNextDoc) {
      await tx.update(v2Bases).set({ doc: storedDoc(atkNextDoc), version: atk.version + 1, updatedAt: now })
        .where(eq(v2Bases.accountId, atk.accountId));
    }
    const homeAt = await flyHome(tx, r.missionId, survivors, now, payout, unusedCapsules, commanderSurvived === false);
    const [next] = await tx.update(v2Raids).set({
      status: 'RESOLVED', resolvedAt: now, commands,
      result: {
        survivors, stars: fought.stars, percent: fought.percent, commandCenterDestroyed: fought.commandCenterDestroyed,
        ...(fought.ccDamagePct !== undefined ? { ccDamagePct: fought.ccDamagePct } : {}),
        loot: payout, hold, trophies: 0, defenderTrophies: 0, ticks: fought.ticks, ...(quit ? { quit } : {}),
        ...(usedCaps ? { capsulesUsed: usedCaps } : {}),
        homeAt: homeAt.toISOString(),
        ...commanderResultFields,
      },
    }).where(eq(v2Raids.id, r.id)).returning();
    if (!next) throw new Error(`raid ${r.id} vanished under lock`);
    await keepLook(tx, locked, now);
    await tellSides(tx, next);
    await scheduleAutoFoughtPush(tx, next, atk.home.seasonId, now);
    if (won) {
      await clearTheSky(tx, target.planetId, now, 'RESTING');
      await publishShard(tx, atk.home.seasonId, 'world');
    } else {
      await giveBackTime(tx, r, target.planetId, now);
    }
    return next;
  }

  const def = target.base;
  const offer = trophyOffer(atk.trophies, def.trophies);
  const delta = quit ? quitTrophies(offer) : trophyResult(offer, fought.stars, atk.trophies);
  const atkTrophies = Math.max(0, atk.trophies + delta.attacker);
  const defTrophies = Math.max(0, def.trophies + delta.defender);
  const guard = protectionAfterDefence(nowMs, fought.percent, fought.commandCenterDestroyed);

  const settled = await settleRow(tx, def, now);
  const defended = afterDefence(settled, snap.garrisons, heldAfterBattle(snap.garrisons, fought));
  const robbed = applyLootLoss(settled.econ, taken);
  const doc: BaseDoc = { ...defended, econ: { ...robbed, boostUntil: Math.max(settled.econ.boostUntil, guard.boostUntil ?? 0) } };
  // The raider is paid what the defender really lost (B-03): loot frozen at the scout never mints what is gone.
  const lost = lootLost(settled.econ, robbed);
  const paid = applyWideHold(lost, atkSettled.tree);
  const wrecks = newWrecks(settled, defended);
  const { shieldUntil, guardUntil, boostUntil } = guard;
  const defence: V2DefenceReport = {
    ...(shieldUntil !== undefined ? { shieldUntil: new Date(shieldUntil).toISOString() } : {}),
    ...(guardUntil !== undefined ? { guardUntil: new Date(guardUntil).toISOString() } : {}),
    ...(boostUntil !== undefined ? { boostUntil: new Date(boostUntil).toISOString() } : {}),
    wrecks, rebuild: rebuildBill(defended, wrecks), lootLost: lost, lootCap: snap.loot.total,
  };
  await saveBase(tx, def, doc, now, {
    trophies: defTrophies, peakTrophies: Math.max(def.peakTrophies, defTrophies), underAttackRaidId: null, shieldUntil: max(def.shieldUntil, guard.shieldUntil), guardUntil: max(def.guardUntil, guard.guardUntil),
  });
  await tx.update(v2Bases).set({
    trophies: atkTrophies, peakTrophies: Math.max(atk.peakTrophies, atkTrophies), updatedAt: now,
    ...(atkNextDoc ? { doc: storedDoc(atkNextDoc), version: atk.version + 1 } : {}),
  }).where(eq(v2Bases.accountId, atk.accountId));

  const homeAt = await flyHome(tx, r.missionId, survivors, now, paid, unusedCapsules, commanderSurvived === false);
  const [next] = await tx.update(v2Raids).set({
    status: 'RESOLVED', resolvedAt: now, commands,
    result: { survivors, stars: fought.stars, percent: fought.percent, commandCenterDestroyed: fought.commandCenterDestroyed,
      ...(fought.ccDamagePct !== undefined ? { ccDamagePct: fought.ccDamagePct } : {}),
      loot: paid, hold, trophies: atkTrophies - atk.trophies, defenderTrophies: defTrophies - def.trophies, ticks: fought.ticks, ...(quit ? { quit } : {}),
      ...(usedCaps ? { capsulesUsed: usedCaps } : {}),
      homeAt: homeAt.toISOString(), ...commanderResultFields, defence },
  }).where(eq(v2Raids.id, r.id)).returning();
  if (!next) throw new Error(`raid ${r.id} vanished under lock`);
  await keepLook(tx, locked, now);
  await tellSides(tx, next);
  await scheduleAutoFoughtPush(tx, next, atk.home.seasonId, now);
  await scheduleDefenderPush(tx, RAID_FOUGHT_KIND, { seasonId: atk.home.seasonId, missionId: r.missionId, at: now });
  if (guard.shieldUntil !== undefined || guard.guardUntil !== undefined) await clearTheSky(tx, def.planetId, now, 'SHIELDED');
  else await giveBackTime(tx, r, def.planetId, now);
  // the galaxy reads the defender's new shield as the world's attack protection (`publicGalaxy`)
  await publishShard(tx, atk.home.seasonId, 'world');
  return next;
}
