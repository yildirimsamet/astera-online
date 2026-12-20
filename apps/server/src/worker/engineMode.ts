import type { EventRow } from './queue.js';

/**
 * THE EVENT KINDS AN ASTERA v2 WORKER RESOLVES (v2 plan §5.1). An allow-list, not a deny-list:
 * a v1 kind added later can never start running under v2 by being forgotten. Each is added as its
 * mechanic is bound to the base (notebook §11). A v1 event left in the table is never claimed: it stays pending.
 */
export const V2_EVENT_KINDS: readonly EventRow['kind'][] = ['base_due', 'ad_settle', 'mission_arrival', 'radar_warning', 'asteroid_hour', 'mining_arrival', 'mining_return', 'probe_defence',
  // G7b: the strategic weapons.
  'death_star_ready', 'strategic_intercept', 'strategic_intercept_impact', 'radiation_bomb_arrival', 'radiation_bomb_intercept', 'radiation_bomb_intercept_impact'];
