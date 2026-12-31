import { AD_COMEBACK_SHARE, AD_LOOT_SHARE } from '../ads.js';
import { settleDoc, type BaseDoc } from './doc.js';
import { collectorPerHour, collectorResource, storageCapacity, type StoredResource } from './settle.js';

/**
 * WHAT TWO WATCH-TO-EARN ADS PAY (owner 2026-12-19). Pure: the server's ad handlers call these.
 */

type Amounts = Record<StoredResource, number>;
const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;

/**
 * `v2.collector_boost`: every working collector's hour of output, straight into storage as far as it has
 * room. Collectors, their uncollected stock and the 24 h production clock stay as they were.
 */
export function collectorHour(input: BaseDoc, now: number): { doc: BaseDoc; gained: Amounts } {
  const doc = settleDoc(input, now);
  const econ = doc.econ;
  const made: Amounts = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const b of econ.buildings) {
    const resource = collectorResource(b.type);
    if (!resource || b.level < 1 || (b.upgradeEndsAt !== undefined && b.upgradeEndsAt > now)) continue;
    made[resource] += collectorPerHour(b.type, b.level, econ.tech);
  }
  const cap = storageCapacity(econ);
  const gained: Amounts = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const r of RESOURCES) gained[r] = Math.max(0, Math.min(made[r], cap[r] - econ.resources[r]));
  const resources = { ...econ.resources };
  for (const r of RESOURCES) resources[r] += gained[r];
  return { doc: { ...doc, econ: { ...econ, resources } }, gained };
}

/**
 * `v2.comeback_bonus`: a quarter of a won raid's `loot`, per resource never past the last day's net loss —
 * `stolen` from this commander minus what they `won` (this raid included) and the bonuses already `paid`.
 */
export function comebackBonus({ loot, stolen, won, paid }: { loot: Amounts; stolen: Amounts; won: Amounts; paid: Amounts }): Amounts {
  const out: Amounts = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const r of RESOURCES) {
    const room = Math.max(0, stolen[r] - won[r] - paid[r]);
    out[r] = Math.min(Math.floor(loot[r] * AD_COMEBACK_SHARE), room);
  }
  return out;
}

/**
 * What the ad at a raid's end pays (owner 2026-12-31): 15 % of its `loot`, or the `comeback` bonus where that is
 * larger, per resource never past the `room` the stores have for it.
 */
export function extraLoot({ loot, comeback, room }: { loot: Amounts; comeback: Amounts; room: Amounts }): Amounts {
  const out: Amounts = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  for (const r of RESOURCES) out[r] = Math.max(0, Math.min(Math.max(Math.floor(loot[r] * AD_LOOT_SHARE), comeback[r]), Math.floor(room[r])));
  return out;
}
