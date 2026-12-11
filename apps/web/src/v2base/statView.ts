import type { TFunction } from 'i18next';
import type { BaseItemType, ShipType, StoredResource, TreeLevels } from '@astera/rules/base2d';
import type { StatHue } from '../game-ui/index.js';
import { full, upTo } from '../lib/format.js';
import { RESOURCE_ART, STAT_ART } from '../ui/assets.js';
import { figureOf, infoOf, type StatId } from './infoModel.js';
import { shipStats, shipTraits, type ShipStat } from './shipInfo.js';

/**
 * WHAT AN INFO SHEET SHOWS AS A BAR AND WHAT AS A FACT (owner 2026-12-04, D1). A figure that grows with the level is a
 * bar in its own colour against its last level, with the next level's gain; a figure no level changes is a small fact
 * card with its icon. A ship's traits are wide facts.
 */
export interface BarView { id: string; hue: StatHue; art: string; label: string; value: string; gain?: string; now: number; next: number | null; max: number }
export interface FactView { id: string; label: string; value: string; art?: string; wide?: boolean }
export interface StatView { bars: BarView[]; facts: FactView[] }

/**
 * Whether the sheet weighs the next level (owner 2026-12-04, P1): only an upgrade does. Elsewhere a bar shows where a
 * thing stands: no gain and no next-level part (`next` is its own figure, or null at the top).
 */
export interface ViewOpts { ahead?: boolean }
const nextOf = (now: number, next: number | null, ahead: boolean): number | null => (next === null || ahead ? next : now);

const RESOURCE: Record<StoredResource, string> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };

/** A building's figures that no level changes. */
const FIXED: readonly StatId[] = ['range', 'deadZone', 'splash'];
const BUILDING_HUE: Partial<Record<StatId, StatHue>> = {
  hp: 'hp', dps: 'dps', damage: 'dps', charges: 'dps', range: 'range', deadZone: 'range', radarRange: 'range', splash: 'splash',
  housing: 'housing', capsuleSlots: 'housing', miners: 'housing', refill: 'time', mendSpeed: 'heal', perHour: 'storage', holds: 'storage',
};
const hueOf = (id: StatId): StatHue => (id.startsWith('storage.') || id.startsWith('cargo.') ? 'storage' : BUILDING_HUE[id] ?? 'hp');

export function buildingView(type: BaseItemType, level: number, tree: TreeLevels | undefined, t: TFunction, { ahead = false }: ViewOpts = {}): StatView {
  const info = infoOf(type, level, tree);
  const bars: BarView[] = [];
  const facts: FactView[] = [];
  for (const s of info.stats) {
    const hue = hueOf(s.id);
    const art = s.resource ? RESOURCE[s.resource] : STAT_ART[hue];
    const label = t(`base2.info.stats.${s.id}`);
    const value = figureOf(s.id, s.now, t);
    if (FIXED.includes(s.id)) {
      facts.push({ id: s.id, label, value, art });
      continue;
    }
    bars.push({
      id: s.id, hue, art, label, value, now: s.now, next: nextOf(s.now, s.next, ahead), max: s.max,
      ...(s.next !== null && ahead ? { gain: `+${figureOf(s.id, s.next - s.now, t)}` } : {}),
    });
  }
  // What the building is for leads; its hit points close the list (owner 2026-12-07: "can en alta gelebilir").
  return { bars: [...bars.filter((b) => b.id !== 'hp'), ...bars.filter((b) => b.id === 'hp')], facts };
}

/** A ship's fire (or mending) and hull grow, its job first and its hull last; the rest of its figures are facts. */
const SHIP_GROWS: readonly ShipStat['id'][] = ['dps', 'heal', 'hp'];
const SHIP_HUE: Record<ShipStat['id'], StatHue> = { hp: 'hp', dps: 'dps', heal: 'heal', range: 'range', splash: 'splash', speed: 'speed', housing: 'housing' };

export function shipView(ship: ShipType, level: number, t: TFunction, { ahead = false }: ViewOpts = {}): StatView {
  const figure = (s: ShipStat): string =>
    s.id === 'range' || s.id === 'splash' ? t('base2.info.tiles', { n: upTo(s.now, 1) })
      : s.id === 'speed' ? t('base2.shipInfo.perSecond', { n: upTo(s.now, 1) }) : full(s.now);
  const stats = shipStats(ship, level);
  const bars = SHIP_GROWS.flatMap((id) => stats.filter((s) => s.id === id)).map((s): BarView => ({
    id: s.id, hue: SHIP_HUE[s.id], art: STAT_ART[SHIP_HUE[s.id]], label: t(`base2.shipInfo.stats.${s.id}`), value: full(s.now),
    now: s.now, next: nextOf(s.now, s.next, ahead), max: s.max, ...(s.next !== null && ahead ? { gain: `+${full(s.next - s.now)}` } : {}),
  }));
  const facts: FactView[] = [
    ...stats.filter((s) => !SHIP_GROWS.includes(s.id)).map((s) => ({ id: s.id, label: t(`base2.shipInfo.stats.${s.id}`), value: figure(s), art: STAT_ART[SHIP_HUE[s.id]] })),
    ...shipTraits(ship, level).map((x) => ({ id: `trait.${x.key}`, label: t('base2.shipInfo.trait'), value: t(`base2.shipInfo.traits.${x.key}`, { n: x.n ?? 0 }), wide: true })),
  ];
  return { bars, facts };
}
