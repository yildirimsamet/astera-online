import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { isRetiredCosmetic, skinGemPrice, type CosmeticId } from '@astera/rules';
import type { Db } from '../../db/client.js';
import { players } from '../../db/schema.js';
import type { Clock } from '../../clock.js';
import { publish } from '../../stream/bus.js';
import { GameError } from '../planet.js';
import { cosmeticsForItem, grantCosmeticsInTx } from '../revenuecat.js';
import { mutateBase } from './base.js';

/**
 * A LOOK BOUGHT WITH GEMS (owner 2026-12-24). The server's price is the only one: `shown` is what the buyer agreed to, and a
 * different figure is refused, never charged. The looks are granted first and the gems go after, in one transaction: a second
 * press waits for the first and finds them owned. The four together are sold only to a commander who owns none, as in the
 * money shop.
 */
export async function buySkinWithGems(db: Db, accountId: string, clock: Clock, itemId: CosmeticId | 'bundle', shown: number): Promise<void> {
  if (isRetiredCosmetic(itemId)) throw new GameError('ITEM_RETIRED', 'This look is no longer sold', 410);
  const price = skinGemPrice(itemId);
  if (price === null) throw new GameError('SKIN_ALREADY_OWNED', 'Every commander has this look', 409);
  if (price !== shown) throw new GameError('SKIN_PRICE_CHANGED', 'The price of this look has changed', 409, { price });
  const order = randomUUID();
  await mutateBase(db, accountId, clock, 'SKIN', (doc) => doc.econ.gems < price
    ? { ok: false, code: 'NOT_ENOUGH_GEMS', params: { price } }
    : { ok: true, doc: { ...doc, econ: { ...doc.econ, gems: doc.econ.gems - price } } }, {
    ref: order,
    before: async (tx) => {
      const granted = await grantCosmeticsInTx(tx, accountId, itemId, 'GEMS', order, clock.now());
      if (granted < cosmeticsForItem(itemId).length) throw new GameError('SKIN_ALREADY_OWNED', 'This account already owns part of this offer', 409);
      // Their other open games, and a phone that lost this answer, read their looks again.
      for (const { id } of await tx.select({ id: players.id }).from(players).where(eq(players.accountId, accountId))) await publish(tx, id, 'private:cosmetics');
    },
  });
}
