import { useRef } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Api } from '../api/client.js';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { serverNow } from '../lib/clock.js';
import { roomOf } from './hudModel.js';

/** An answer replaces what the phone holds unless the phone already holds a later version of the same base. */
export const newer = (held: BaseViewWire | undefined, incoming: BaseViewWire): boolean =>
  incoming.planetId !== held?.planetId || incoming.version >= held.version;

/** An order holds reads back this long: a request has no time limit, and a hung line must not freeze the base. */
export const ORDER_HOLD_MS = 15_000;

/** The orders sent and not answered yet (`at`: when), and whether a read was held back for them. */
interface OrdersOut { orders: Set<{ at: number }>; heldBack: boolean }
const out = new WeakMap<QueryClient, OrdersOut>();
export function ordersOut(client: QueryClient): OrdersOut {
  let mine = out.get(client);
  if (!mine) { mine = { orders: new Set(), heldBack: false }; out.set(client, mine); }
  return mine;
}

/**
 * THE ONE READ OF THE BASE (state review 2026-12-23, MP-02). Every screen that shows it asks through here. An answer older
 * than the base held, or one that comes while an order is out, knows nothing of what was just paid for: what is held
 * stays, on its own running clock, and `useBaseCommand` asks again once the orders are answered.
 */
export const v2BaseQuery = (api: Api, client: QueryClient) => ({
  queryKey: keys.v2Base,
  queryFn: async (): Promise<BaseViewWire> => {
    const incoming = await api.v2Base();
    const held = client.getQueryData<BaseViewWire>(keys.v2Base);
    const sent = ordersOut(client);
    const waiting = [...sent.orders].some((o) => Date.now() - o.at < ORDER_HOLD_MS);
    if (waiting) sent.heldBack = true;
    if (held === undefined || (!waiting && newer(held, incoming))) return incoming;
    return { ...held, serverNow: held.serverNow + (Date.now() - (client.getQueryState(keys.v2Base)?.dataUpdatedAt ?? Date.now())) };
  },
});

export function useV2Base(enabled = true) {
  const api = useApi();
  const client = useQueryClient();
  return useQuery({ ...v2BaseQuery(api, client), enabled });
}

/**
 * What the stores had room for before a battle's loot could come in. From `sealed` on the last answer stays: the base read
 * after that may hold the loot already, and its room would be taken off a second time (2026-12-29).
 */
export function useRoomBefore(sealed: boolean): ReturnType<typeof roomOf> | undefined {
  const base = useV2Base().data;
  const room = useRef<ReturnType<typeof roomOf>>(undefined);
  if (base && !sealed) room.current = roomOf(base, serverNow());
  return room.current;
}
