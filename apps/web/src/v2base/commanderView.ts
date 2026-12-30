import {
  COMMANDER_HULLS, COMMANDER_HULL_SPECS, COMMAND_PAD_SPEC, commandCenterLevel, commanderEdge, commanderPromotionCost, commanderStatsAt, maxCommanderLevel, xpForNextCommanderLevel,
  type BaseDoc, type CommanderHull, type StoredResource,
} from '@astera/rules/base2d';
import type { StatHue } from '../game-ui/index.js';

/**
 * WHAT THE COMMANDER SHIP'S SHEET SAYS (phase 14D, owner 2026-12-29). All three ships open with the runway, one is chosen
 * for good, and each beats one of the others.
 */
export const beats = (hull: CommanderHull): CommanderHull => COMMANDER_HULLS.find((h) => commanderEdge(hull, h) > 1) ?? hull;
export const beatenBy = (hull: CommanderHull): CommanderHull => COMMANDER_HULLS.find((h) => commanderEdge(h, hull) > 1) ?? hull;

const STORED = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;
type Stores = Readonly<Record<StoredResource, number>>;

/** The next level: its price, and what is still missing for it (empty: it can be had now). */
export interface Promotion { next: number; cost: Stores; short: Partial<Record<StoredResource | 'XP', number>> }

export type SheetState =
  | { kind: 'NO_PAD'; building: boolean; needsKm: number | null }
  | { kind: 'CHOOSE' }
  /** Another ship was chosen: this one is read, for whom it beats. */
  | { kind: 'OTHER' }
  /** `xp` and `promotion` are null at the Command Center's ceiling, where no XP is gathered. */
  | { kind: 'MINE'; away: boolean; xp: { now: number; need: number } | null; promotion: Promotion | null };

export function sheetState(doc: BaseDoc, held: Stores, hull: CommanderHull): SheetState {
  const pad = doc.econ.buildings.find((b) => b.type === 'COMMAND_PAD');
  const km = commandCenterLevel(doc.econ);
  if (!pad || pad.level < 1) return { kind: 'NO_PAD', building: pad !== undefined, needsKm: km < COMMAND_PAD_SPEC.km ? COMMAND_PAD_SPEC.km : null };
  const own = doc.commander;
  if (!own) return { kind: 'CHOOSE' };
  if (own.hull !== hull) return { kind: 'OTHER' };
  const away = doc.commanderAway === true;
  if (own.level >= maxCommanderLevel(km)) return { kind: 'MINE', away, xp: null, promotion: null };
  const need = xpForNextCommanderLevel(own.level), cost = commanderPromotionCost(own.level + 1);
  const short: Promotion['short'] = {};
  if (own.xp < need) short.XP = need - own.xp;
  for (const r of STORED) if (held[r] < cost[r]) short[r] = cost[r] - held[r];
  return { kind: 'MINE', away, xp: { now: Math.min(own.xp, need), need }, promotion: { next: own.level + 1, cost, short } };
}

export type CommanderBarId = 'hp' | 'dps' | 'armor' | 'range' | 'speed' | 'ability';
export interface CommanderBar { id: CommanderBarId; hue: StatHue; now: number; next: number | null; max: number }

const HUE: Readonly<Record<CommanderBarId, StatHue>> = { hp: 'hp', dps: 'dps', armor: 'housing', range: 'range', speed: 'speed', ability: 'splash' };

function figures(hull: CommanderHull, level: number): Record<CommanderBarId, number> {
  const at = commanderStatsAt(hull, level), { range, speed } = COMMANDER_HULL_SPECS[hull];
  return { hp: at.hp, dps: at.dps, armor: at.armor, range, speed, ability: at.abilityScale };
}

/** The ship's figures at `level`, each against the best of the three at that level; `next` only where the promotion adds to it. */
export function commanderBars(hull: CommanderHull, level: number, next: number | null): CommanderBar[] {
  const now = figures(hull, level), then = next === null ? null : figures(hull, next);
  const three = COMMANDER_HULLS.map((h) => figures(h, level));
  return (Object.keys(HUE) as CommanderBarId[]).map((id) => ({
    id, hue: HUE[id], now: now[id], next: then && then[id] > now[id] ? then[id] : null, max: Math.max(...three.map((f) => f[id])),
  }));
}

/** The ship at the end of a battle it flew in: whole or `hurt`, what it earned, and its XP as the base holds it now. */
export interface CommanderEnd { hull: CommanderHull; level: number; hurt: boolean; gained: number; xp: { now: number; need: number } | null; promotable: boolean }

export function commanderEnd(doc: Pick<BaseDoc, 'commander' | 'econ'> | undefined, outcome: { commanderSurvived?: boolean | undefined; commanderXp?: number | undefined }): CommanderEnd | null {
  const own = doc?.commander;
  if (!own || outcome.commanderSurvived === undefined) return null;
  const top = own.level >= maxCommanderLevel(commandCenterLevel(doc.econ)), need = xpForNextCommanderLevel(own.level);
  return {
    hull: own.hull, level: own.level, hurt: !outcome.commanderSurvived, gained: top ? 0 : outcome.commanderXp ?? 0,
    xp: top ? null : { now: Math.min(own.xp, need), need }, promotable: !top && own.xp >= need,
  };
}
