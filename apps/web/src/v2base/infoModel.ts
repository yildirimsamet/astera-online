import type { TFunction } from 'i18next';
import type { GlyphId } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { COC_BUILDINGS, COC_TRAPS, collectorResource, isBaseItemType, isTrap, levelsOf, limitAt, type BaseItemType, type StoredResource } from '@astera/rules/base2d';

/**
 * A BUILDING'S INFORMATION (notebook 5.6): what it does at this level, what the next one changes
 * (`next` null: nothing changes, or there is no next level), and what a Command Center level unlocks.
 * Distances are in tiles.
 */
export type StatId = 'hp' | 'dps' | 'damage' | 'range' | 'deadZone' | 'splash' | 'perHour' | 'holds' | 'housing' | `storage.${StoredResource}`;
/** `max`: at the last level, for the bar it is drawn on. */
export interface Stat { id: StatId; now: number; next: number | null; max: number; resource?: StoredResource }
export interface Info { level: number; nextLevel: number | null; stats: Stat[]; unlocks: { type: BaseItemType; more: number }[] }

const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;

export function infoOf(type: BaseItemType, level: number): Info {
  const levels = levelsOf(type);
  const here = levels[level - 1];
  const next = levels[level];
  const last = levels.at(-1);
  const stats: Stat[] = [];
  const add = (id: StatId, now: number | undefined, then: number | undefined, most: number | undefined, resource?: StoredResource) => {
    if (!now) return;
    stats.push({ id, now, next: next && then !== undefined && then !== now ? then : null, max: Math.max(now, most ?? now), ...(resource ? { resource } : {}) });
  };
  add('hp', here?.hp, next?.hp, last?.hp);
  add('dps', here?.dps, next?.dps, last?.dps);
  add('damage', here?.trapDamage, next?.trapDamage, last?.trapDamage);
  if (isTrap(type)) {
    add('splash', COC_TRAPS[type].combat.damageRadius / 100, undefined, undefined);
  } else if (type !== 'GARRISON_BAY') {
    const combat = COC_BUILDINGS[type].combat;
    if (combat) {
      add('range', combat.range / 100, undefined, undefined);
      add('deadZone', combat.minRange / 100, undefined, undefined);
      add('splash', combat.splash / 100, undefined, undefined);
    }
  }
  const made = collectorResource(type);
  add('perHour', here?.perHour, next?.perHour, last?.perHour, made);
  add('holds', here?.collectorMax, next?.collectorMax, last?.collectorMax, made);
  for (const r of RESOURCES) add(`storage.${r}`, here?.storage?.[r], next?.storage?.[r], last?.storage?.[r], r);
  add('housing', here?.housing, next?.housing, last?.housing);
  const unlocks = type === 'COMMAND_CENTER' && next
    ? Object.keys({ ...COC_BUILDINGS, ...COC_TRAPS, GARRISON_BAY: null }).filter(isBaseItemType)
      .flatMap((t) => { const more = limitAt(t, level + 1) - limitAt(t, level); return more > 0 ? [{ type: t, more }] : []; })
    : [];
  return { level, nextLevel: next ? level + 1 : null, stats, unlocks };
}

/** The number a building is raised for, in order: what it makes, keeps, houses, hurts, then how much it takes. */
const HEADLINE: readonly StatId[] = ['perHour', 'storage.ALLOY', 'storage.CRYSTAL', 'storage.DEUTERIUM', 'housing', 'dps', 'damage', 'hp'];

/** The card's one line: that number now and at the next level; null when the next level changes none of them. */
export function headlineOf(type: BaseItemType, level: number): Stat | null {
  const { stats } = infoOf(type, level);
  for (const id of HEADLINE) {
    const s = stats.find((x) => x.id === id && x.next !== null);
    if (s) return s;
  }
  return null;
}

/** The mark a number wears when it is not a resource's. */
export const STAT_GLYPH: Partial<Record<StatId, GlyphId>> = { hp: 'shield', dps: 'attack', damage: 'attack', range: 'target', deadZone: 'target', splash: 'target', housing: 'bay' };
const TILES: readonly StatId[] = ['range', 'deadZone', 'splash'];

/** A number as a player reads it: distances in tiles. */
export const figureOf = (id: StatId, n: number, t: TFunction): string => (TILES.includes(id) ? t('base2.info.tiles', { n }) : full(n));
