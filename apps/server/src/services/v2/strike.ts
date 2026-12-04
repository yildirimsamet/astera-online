import { eq } from 'drizzle-orm';
import { BASE_WEAPONS, rampCharges, shieldAfterOwnAttack, weaponsOf, woundFleet, type BaseWeapon } from '@astera/rules/base2d';
import type { RadiationBombLevel } from '@astera/rules';
import type { Queryable, Tx } from '../../db/client.js';
import { v2Bases } from '../../db/schema.js';
import { publish } from '../../stream/bus.js';
import { lockBases, saveBase, settleRow, topLevel } from './base.js';
import { assertBaseRaid, assertNotUnderAttack, protectedAt } from './raidRules.js';

/**
 * THE STRATEGIC WEAPONS ON BASES (owner 2026-12-03, G7b). The old game's Death Star and radiation bomb are made in
 * the Weapons Workshop and fly the galaxy as they always did; what they ask, and what they do, is the base's own.
 */

/** What the workshop standing on this world makes now. The worker writes a finished level at its moment. */
export async function workshopMakes(q: Queryable, planetId: string): Promise<ReturnType<typeof weaponsOf>> {
  const [base] = await q.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  return weaponsOf(base ? topLevel(base.doc.econ.buildings, 'WEAPONS_WORKSHOP') : 0);
}

/** How many interceptor charges the ramp standing on this world may hold now. */
export async function rampHolds(q: Queryable, planetId: string): Promise<number> {
  const [base] = await q.select({ doc: v2Bases.doc }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  return rampCharges(base ? topLevel(base.doc.econ.buildings, 'INTERCEPT_RAMP') : 0);
}

export const weaponPrice = (weapon: BaseWeapon) => BASE_WEAPONS[weapon];

/** The launch's gate, both worlds locked: a raid's own rules on who may be hit, and an attack's price on one's shield. */
export async function openBaseStrike(tx: Tx, originPlanetId: string, targetPlanetId: string, now: Date): Promise<void> {
  await assertNotUnderAttack(tx, originPlanetId);
  await assertBaseRaid(tx, originPlanetId, targetPlanetId, now, { allowNeutral: false });
  const [me] = await tx.select({ shieldUntil: v2Bases.shieldUntil }).from(v2Bases).where(eq(v2Bases.planetId, originPlanetId));
  if (!me?.shieldUntil) return;
  await tx.update(v2Bases).set({ shieldUntil: new Date(shieldAfterOwnAttack(me.shieldUntil.getTime(), now.getTime(), 0)) }).where(eq(v2Bases.planetId, originPlanetId));
}

/** The base a weapon reached is under a shield. */
export async function baseProtected(q: Queryable, planetId: string, at: Date): Promise<boolean> {
  const [base] = await q.select({ shieldUntil: v2Bases.shieldUntil, guardUntil: v2Bases.guardUntil }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  return base !== undefined && protectedAt(base, at);
}

/** A radiation bomb's hit, the target's world locked: the fleet at home is wounded at once. How many ships. */
export async function bombBase(tx: Tx, planetId: string, level: RadiationBombLevel, now: Date): Promise<number> {
  const [found] = await tx.select({ accountId: v2Bases.accountId }).from(v2Bases).where(eq(v2Bases.planetId, planetId));
  const [row] = found ? await lockBases(tx, [found.accountId]) : [];
  if (!row) return 0;
  const { doc, wounded } = woundFleet(await settleRow(tx, row, now), level);
  await saveBase(tx, row, doc, now);
  await publish(tx, row.home.playerId, 'build_complete');
  return wounded;
}
