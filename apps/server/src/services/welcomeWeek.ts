import { cosmeticById, v2WelcomeBox, welcomeBox, welcomeNext, type CosmeticId } from '@astera/rules';
import { eq } from 'drizzle-orm';
import type { Clock } from '../clock.js';
import type { Db, Queryable, Tx } from '../db/client.js';
import { accounts, cosmeticEntitlements, planets, players, v2Bases, vessels, welcomeWeek } from '../db/schema.js';
import { publish, publishShard } from '../stream/bus.js';
import { capitalPlanet } from './ownership.js';
import { GameError, refreshWealth, saveResources, withPlanetLock } from './planet.js';
import { lockBases, saveBase, settleRow } from './v2/base.js';
import { creditSettledGems } from './v2/gems.js';
import { settleMyRaids } from './v2/raids.js';

/**
 * Where the box goes:
 *  - In v2 (owner 2026-12-20): every v2 base account is eligible immediately, with no starter vessel required.
 *  - In v1: the capital of a commander who came by colony ship and has landed (never aboard).
 */
async function destination(q: Queryable, accountId: string) {
  const [base] = await q.select({ planetId: v2Bases.planetId, seasonId: planets.seasonId })
    .from(v2Bases)
    .innerJoin(planets, eq(planets.id, v2Bases.planetId))
    .where(eq(v2Bases.accountId, accountId))
    .limit(1);
  if (base) return { planetId: base.planetId, seasonId: base.seasonId, v2: true as const };

  const [ship] = await q.select({ status: vessels.status }).from(vessels).where(eq(vessels.accountId, accountId));
  if (ship?.status !== 'DEPARTED') return null;
  const [player] = await q.select({ id: players.id, seasonId: players.seasonId }).from(players).where(eq(players.accountId, accountId)).limit(1);
  if (!player) return null;
  const capital = await capitalPlanet(q, player.id);
  return { planetId: capital.id, seasonId: player.seasonId, v2: false as const };
}

/** The welcome week as the panel draws it, or null for an account it is not for. */
export async function welcomeView(db: Db, accountId: string, now: Date) {
  const to = await destination(db, accountId);
  if (!to) return { welcome: null };
  const [row] = await db.select().from(welcomeWeek).where(eq(welcomeWeek.accountId, accountId));
  const opened = row?.opened ?? 0;
  const next = welcomeNext(opened, row ? row.lastOpenedAt.getTime() : null);
  return {
    welcome: {
      opened,
      box: next.box,
      // Already-ready boxes return epoch 0 so minor client/server clock skew never freezes Day 1 on "1 sn sonra".
      readyAt: next.readyAtMs === null ? null : next.readyAtMs <= now.getTime() ? new Date(0).toISOString() : new Date(next.readyAtMs).toISOString(),
      preview: next.box === null ? null : (to.v2 ? v2WelcomeBox(next.box) : welcomeBox(next.box)),
    },
  };
}

/** Counts the box under the row's lock: two presses at once open one. */
async function takeBox(tx: Tx, accountId: string, now: Date): Promise<number> {
  await tx.insert(welcomeWeek).values({ accountId, opened: 0, lastOpenedAt: now }).onConflictDoNothing();
  const [row] = await tx.select().from(welcomeWeek).where(eq(welcomeWeek.accountId, accountId)).for('update');
  const next = welcomeNext(row!.opened, row!.opened === 0 ? null : row!.lastOpenedAt.getTime());
  if (next.box === null) throw new GameError('WELCOME_DONE', 'Every welcome box is open', 409);
  if (next.readyAtMs! > now.getTime()) throw new GameError('WELCOME_NOT_READY', 'The next box is not ready yet', 409, { readyAt: new Date(next.readyAtMs!).toISOString() });
  await tx.update(welcomeWeek).set({ opened: next.box, lastOpenedAt: now }).where(eq(welcomeWeek.accountId, accountId));
  return next.box;
}

/** Grants a welcome-box cosmetic entitlement and auto-equips it if its slot is currently empty. */
async function grantWelcomeCosmetic(
  tx: Tx,
  accountId: string,
  seasonId: string,
  boxIndex: number,
  cosmeticId: CosmeticId,
  now: Date,
): Promise<void> {
  await tx.insert(cosmeticEntitlements).values({
    accountId,
    cosmeticId,
    source: 'WELCOME_WEEK',
    orderRef: `welcome:${accountId}:${String(boxIndex)}`,
    grantedAt: now,
  }).onConflictDoNothing();

  const item = cosmeticById(cosmeticId);
  if (!item || (item.category !== 'RING' && item.category !== 'ENGINE')) return;
  const [owner] = await tx.select({ equipment: accounts.cosmeticEquipment })
    .from(accounts).where(eq(accounts.id, accountId)).for('update');
  if (!owner || owner.equipment[item.category]) return;
  await tx.update(accounts)
    .set({ cosmeticEquipment: { ...owner.equipment, [item.category]: cosmeticId } })
    .where(eq(accounts.id, accountId));
  await publishShard(tx, seasonId, 'world');
}

/** Opens the next box into the capital's store (and gems/cosmetics in v2), in the transaction that counts it. */
export async function openWelcomeBox(db: Db, accountId: string, clock: Clock) {
  const to = await destination(db, accountId);
  if (!to) throw new GameError('WELCOME_NOT_ELIGIBLE', 'This account has no welcome week', 404);
  const now = clock.now();
  if (to.v2) {
    await settleMyRaids(db, accountId, clock);
    const granted = await db.transaction(async (tx) => {
      const [row] = await lockBases(tx, [accountId]);
      if (!row) throw new GameError('WELCOME_NOT_ELIGIBLE', 'This account has no welcome week', 404);
      if (row.underAttackRaidId !== null) throw new GameError('UNDER_ATTACK', 'Your base is under attack', 409);
      const boxIndex = await takeBox(tx, accountId, now);
      const box = v2WelcomeBox(boxIndex);
      const settled = await settleRow(tx, row, now);
      const withResources = {
        ...settled,
        econ: {
          ...settled.econ,
          resources: {
            ALLOY: settled.econ.resources.ALLOY + box.alloy,
            CRYSTAL: settled.econ.resources.CRYSTAL + box.crystal,
            DEUTERIUM: settled.econ.resources.DEUTERIUM + box.deuterium,
          },
        },
      };
      if (box.gems && box.gems > 0) {
        await creditSettledGems(tx, row, withResources, box.gems, 'WELCOME_BOX', `welcome:${accountId}:${String(boxIndex)}`, now);
      } else {
        await saveBase(tx, row, withResources, now);
        await publish(tx, row.home.playerId, 'build_complete');
      }
      if (box.cosmeticId) {
        await grantWelcomeCosmetic(tx, accountId, to.seasonId, boxIndex, box.cosmeticId, now);
      }
      return box;
    });
    return { granted, ...(await welcomeView(db, accountId, now)) };
  }
  const granted = await withPlanetLock(db, to.planetId, clock, async (tx, planet) => {
    const boxIndex = await takeBox(tx, accountId, now);
    const box = welcomeBox(boxIndex);
    planet.alloy += box.alloy;
    planet.crystal += box.crystal;
    planet.deuterium += box.deuterium;
    await saveResources(tx, to.planetId, { alloy: planet.alloy, crystal: planet.crystal, deuterium: planet.deuterium });
    await refreshWealth(tx, planet);
    if (box.cosmeticId) {
      await grantWelcomeCosmetic(tx, accountId, to.seasonId, boxIndex, box.cosmeticId, now);
    }
    return box;
  });
  return { granted, ...(await welcomeView(db, accountId, now)) };
}

