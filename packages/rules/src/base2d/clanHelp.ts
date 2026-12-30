import { buildSeconds, type BaseBuilding } from './settle.js';
import type { TreeLevels } from './tech.js';
import type { BaseItemType } from './grid.js';

/**
 * CLAN HELP (owner 2026-12-26, v2 growth phase 12). An upgrade that takes longer than ten minutes shows itself to the clan;
 * each mate's touch takes a little off it, once. The helper gains nothing: a price on it would make the touch a duty.
 */
export const HELP = {
  /** Of the upgrade's whole time, as it was when it began. */
  share: 0.03, minMs: 60_000, maxMs: 3_600_000,
  /** Mates that may touch one upgrade; the touches a commander has in one UTC day grow with the clan's level (`clanHelpTaps`). */
  helpers: 4,
  longerThanMs: 600_000,
} as const;

/** What one touch takes off an upgrade that takes `totalMs` from its start. */
export const helpMs = (totalMs: number): number => Math.min(HELP.maxMs, Math.max(HELP.minMs, Math.round(totalMs * HELP.share)));

/** `level`: the one it is going up to. A building is raised to a level once and never sinks, so with it the level names the upgrade. */
export interface OpenUpgrade { id: string; type: BaseItemType; level: number; endsAt: number; totalMs: number }

/** What a touch takes off this upgrade at `now`: never more than is left of it. */
export const helpCut = (up: Pick<OpenUpgrade, 'endsAt' | 'totalMs'>, now: number): number => Math.min(helpMs(up.totalMs), Math.max(0, up.endsAt - now));

/** The upgrades of a base that its clan sees at `now`. */
export const openToHelp = (buildings: readonly BaseBuilding[], tree: TreeLevels | undefined, now: number): OpenUpgrade[] => buildings.flatMap(({ id, type, level, upgradeEndsAt }) => {
  if (upgradeEndsAt === undefined || upgradeEndsAt <= now) return [];
  const totalMs = buildSeconds(type, level + 1, tree) * 1000;
  return totalMs > HELP.longerThanMs ? [{ id, type, level: level + 1, endsAt: upgradeEndsAt, totalMs }] : [];
});
