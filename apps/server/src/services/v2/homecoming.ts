import { eq } from 'drizzle-orm';
import { fleetCount, type Fleet, type HpDamageLot, type Resources } from '@astera/rules';
import { SHIP_TYPES, capsulesCount, landFleet, returnCapsules, storageCapacity, type ArmyShip, type BaseDoc, type CapsuleCounts, type StoredResource } from '@astera/rules/base2d';
import type { Tx } from '../../db/client.js';
import { missions, v2Bases } from '../../db/schema.js';
import { publishShard } from '../../stream/bus.js';
import { schedule } from '../../worker/queue.js';
import { clearMissionUnits } from '../mission.js';
import { addUnits, setUnits } from '../planet.js';
import { lockBases, saveBase, settleRow } from './base.js';
import { armyOf, tallyShips } from './world.js';

/**
 * THE WAY HOME FROM A BASE (notebook §11 G2): the galaxy's own return flight, as long as the way out, carrying the
 * ships that live, their wounds and the loot; and the landing, where light wounds mend, heavy ones wait for the
 * repair dock and the storages take what they have room for (CoC: the rest is lost).
 */
const LOOT = [['ALLOY', 'alloy'], ['CRYSTAL', 'crystal'], ['DEUTERIUM', 'deuterium']] as const;

export async function flyHome(
  tx: Tx,
  missionId: string,
  ships: readonly ArmyShip[],
  at: Date,
  loot?: Record<StoredResource, number>,
  capsules?: CapsuleCounts | null,
): Promise<Date | null> {
  const [out] = await tx.select().from(missions).where(eq(missions.id, missionId)).for('update');
  if (!out) throw new Error(`raid mission ${missionId} vanished`);
  await tx.update(missions).set({ status: 'resolved' }).where(eq(missions.id, missionId));
  await clearMissionUnits(tx, out.originPlanetId, missionId);
  const tally = tallyShips(ships);
  const fleet: Fleet = Object.fromEntries([...tally].map(([ship, r]) => [ship, r.count]));
  const damage = [...tally.values()].flatMap((r) => r.damage);
  const carries = loot !== undefined && LOOT.some(([r]) => loot[r] > 0);
  const hasCapsules = capsules !== undefined && capsules !== null && capsulesCount(capsules) > 0;
  const hasCommander = out.commander !== null;
  let arriveAt: Date | null = null;
  if (fleetCount(fleet) > 0 || carries || hasCapsules || hasCommander) {
    arriveAt = new Date(at.getTime() + out.arriveAt.getTime() - out.departAt.getTime());
    const [home] = await tx.insert(missions).values({
      fuelPaid: 0, seasonId: out.seasonId, kind: 'return', ownerPlayerId: out.ownerPlayerId, originPlanetId: out.targetPlanetId, targetPlanetId: out.originPlanetId,
      fleet, loot: loot ? { alloy: loot.ALLOY, crystal: loot.CRYSTAL, deuterium: loot.DEUTERIUM } : null, damage: damage.length > 0 ? damage : null,
      battleCapsules: hasCapsules ? capsules : null,
      commander: hasCommander ? out.commander : null,
      tech: out.tech, distance: out.distance, pace: out.pace, departAt: at, arriveAt, parentMissionId: out.id,
    }).returning();
    if (!home) throw new Error('return flight insert returned nothing');
    await setUnits(tx, out.originPlanetId, fleet, home.id, out.ownerPlayerId);
    await schedule(tx, { seasonId: out.seasonId, kind: 'mission_arrival', refId: home.id, resolveAt: arriveAt });
  }
  await publishShard(tx, out.seasonId, 'launch');
  return arriveAt;
}

/** What the storages have room for. */
function store(doc: BaseDoc, loot: Resources): { doc: BaseDoc; landed: Resources } {
  const cap = storageCapacity(doc.econ);
  const resources = { ...doc.econ.resources };
  const landed: Resources = { alloy: 0, crystal: 0, deuterium: 0 };
  for (const [r, key] of LOOT) {
    landed[key] = Math.max(0, Math.min(Math.floor(loot[key]), cap[r] - resources[r]));
    resources[r] += landed[key];
  }
  return { doc: { ...doc, econ: { ...doc.econ, resources } }, landed };
}

/** A fleet lands on its base. Returns what it brought that had room. */
export async function landOnBase(
  tx: Tx,
  planetId: string,
  fleet: Fleet,
  damage: readonly HpDamageLot[] | null,
  loot: Resources | null,
  at: Date,
  capsules?: CapsuleCounts | null,
): Promise<Resources> {
  const [found] = await tx.select({ accountId: v2Bases.accountId }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  const [row] = found ? await lockBases(tx, [found.accountId]) : [];
  if (!row) throw new Error(`no base on ${planetId} to land on`);
  const settled = await settleRow(tx, row, at);
  const ships = SHIP_TYPES.flatMap((ship) => {
    const count = fleet[ship] ?? 0;
    return count > 0 ? [{ ship, count, damage: (damage ?? []).filter((lot) => lot.hull === ship) }] : [];
  });
  const withCaps = returnCapsules(landFleet(settled, armyOf(settled, ships)), capsules);
  const { doc, landed } = store(withCaps, loot ?? { alloy: 0, crystal: 0, deuterium: 0 });
  await saveBase(tx, row, doc, at);
  const others: Fleet = Object.fromEntries(Object.entries(fleet).filter(([hull]) => !(SHIP_TYPES as readonly string[]).includes(hull)));
  if (fleetCount(others) > 0) await addUnits(tx, planetId, others);
  return landed;
}
