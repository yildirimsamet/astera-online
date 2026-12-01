import type { EventRow } from './queue.js';

/**
 * THE EVENT KINDS AN ASTERA v2 WORKER RESOLVES (v2 plan §5.1). An allow-list, not a deny-list:
 * a v1 kind added later can never start running under v2 by being forgotten. Empty until the
 * v2 jobs exist — each is added with its handler (Faz 3), monuments when they fight in
 * FLEET_VS_FLEET (Faz 5). A v1 event left in the table is never claimed: it stays pending.
 */
export const V2_EVENT_KINDS: readonly EventRow['kind'][] = [];
