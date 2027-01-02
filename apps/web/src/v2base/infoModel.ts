import type { TFunction } from 'i18next';
import type { GlyphId, TileFact } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { RESOURCE_ART, STAT_ART } from '../ui/assets.js';
import { PROBE_DEFENCE, radarRange, radarRevealsOrigin, radarRevealsSize } from '@astera/rules';
import {
  ASTERA_BUILDINGS, CAPSULES, COC_BUILDINGS, COC_TRAPS, COMMANDER_HULLS, COMMAND_PAD_SPEC, MODULES, MODULE_IDS, SHIPS, SHIP_TYPES, SIGNAL, TREE_NODES, V2_HIDDEN_BUILDINGS, V2_HIDDEN_TREE_NODES, VISIBLE_LAB_CAPSULES, applyWideHold, buildingStorage, capsuleCapacity, cargoHold, collectorPerHour, collectorResource, isAsteraBuilding,
  isBaseItemType, isTrap, levelsOf, limitAt, miningDockCraft, miningDockDerrick, miningDockHold, moduleSlots, needsFor, nodeCost, raisedBy as raised, raisedHp, rampCharges, repairSpeed, researchStep, siegeBoosts,
  treeNodeMaxLevel, weaponsOf, type BaseItemType, type CommanderHull, type LabCapsuleType, type ModuleId, type ShipType, type StoredResource, type TreeLevels, type TreeNodeId,
} from '@astera/rules/base2d';

/**
 * A BUILDING'S INFORMATION (notebook 5.6): what it does at this level, what the next one changes
 * (`next` null: nothing changes, or there is no next level), and what a Command Center level unlocks.
 * Distances are in tiles.
 */
export type StatId = 'hp' | 'dps' | 'damage' | 'range' | 'deadZone' | 'splash' | 'perHour' | 'holds' | 'housing' | 'radarRange' | 'charges' | 'refill' | 'miners' | 'mendSpeed' | 'capsuleSlots' | 'partSlots' | `storage.${StoredResource}` | `cargo.${StoredResource}`;
/** `max`: at the last level, for the bar it is drawn on. */
export interface Stat { id: StatId; now: number; next: number | null; max: number; resource?: StoredResource }
/** A line of what a level does that is not a number; `level`: the level that brings it, when this one has not yet. */
export interface Note { key: 'radarWarns' | 'radarSize' | 'radarOrigin' | 'signalFound' | 'signalKind' | 'signalAmount' | 'batteryNeeds' | 'rampShoots' | 'dockDerrick' | 'makesBomb' | 'makesStar' | 'secondStar' | 'padCarries'; level?: number; params?: Record<string, number> }
/** A thing the next level brings: a building and how many more, a ship (the Lab: the level it may be raised to), a capsule, a ship part, a research. */
export type Unlock =
  | { kind: 'BUILDING'; type: BaseItemType; more: number }
  | { kind: 'SHIP'; ship: ShipType; level?: number }
  | { kind: 'COMMANDER'; hull: CommanderHull }
  | { kind: 'CAPSULE'; capsule: LabCapsuleType }
  | { kind: 'PART'; part: ModuleId }
  | { kind: 'NODE'; node: TreeNodeId; level: number };
export interface Info { level: number; nextLevel: number | null; stats: Stat[]; notes: Note[]; unlocks: Unlock[] }

const RESOURCES = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const;

/** The highest level, of those up to `max`, that a Lab at exactly `lab` opens; 0: it opens none. */
const raisedBy = (max: number, lab: number, needs: (toLevel: number) => number | undefined): number => {
  for (let l = max; l >= 1; l--) if (needs(l) === lab) return l;
  return 0;
};
/** What `level` of a building brings, read from the rules that hold it shut below. */
function unlocksOf(type: BaseItemType, level: number): Unlock[] {
  switch (type) {
    case 'COMMAND_CENTER':
      return [
        ...Object.keys({ ...COC_BUILDINGS, ...COC_TRAPS, ...ASTERA_BUILDINGS }).filter(isBaseItemType).filter((t) => !V2_HIDDEN_BUILDINGS.has(t))
          .flatMap((t): Unlock[] => { const more = limitAt(t, level) - limitAt(t, level - 1); return more > 0 ? [{ kind: 'BUILDING', type: t, more }] : []; }),
        ...(level === COMMAND_PAD_SPEC.km ? COMMANDER_HULLS.map((hull): Unlock => ({ kind: 'COMMANDER', hull })) : []),
      ];
    case 'SHIPYARD':
      return SHIP_TYPES.filter((ship) => SHIPS[ship].shipyardLevel === level).map((ship) => ({ kind: 'SHIP', ship }));
    case 'CAPSULE_LAB':
      return VISIBLE_LAB_CAPSULES.filter((capsule) => CAPSULES[capsule].labLevel === level).map((capsule) => ({ kind: 'CAPSULE', capsule }));
    case 'MODULE_WORKSHOP':
      return MODULE_IDS.filter((part) => MODULES[part].workshopLevel === level).map((part) => ({ kind: 'PART', part }));
    case 'RESEARCH_LAB':
      return [
        ...SHIP_TYPES.flatMap((ship): Unlock[] => { const to = raisedBy(SHIPS[ship].maxLevel, level, (l) => researchStep(ship, l - 1)?.lab); return to > 0 ? [{ kind: 'SHIP', ship, level: to }] : []; }),
        ...TREE_NODES.filter((n) => !V2_HIDDEN_TREE_NODES.has(n.id))
          .flatMap((n): Unlock[] => { const to = raisedBy(treeNodeMaxLevel(n.id), level, (l) => nodeCost(n.id, l).lab); return to > 0 ? [{ kind: 'NODE', node: n.id, level: to }] : []; }),
      ];
    default: return [];
  }
}

export function infoOf(type: BaseItemType, level: number, tree?: TreeLevels): Info {
  const levels = levelsOf(type);
  const here = levels[level - 1];
  const next = levels[level];
  const last = levels.at(-1);
  const top = levels.length;
  const stats: Stat[] = [];
  const add = (id: StatId, now: number | undefined, then: number | undefined, most: number | undefined, resource?: StoredResource) => {
    if (!now) return;
    stats.push({ id, now, next: next && then !== undefined && then !== now ? then : null, max: Math.max(now, most ?? now), ...(resource ? { resource } : {}) });
  };
  // What it does in this commander's own base: their research is in the figures, as in a battle (audit 2026-12-24).
  const boosts = siegeBoosts({ tree }) ?? {};
  const own = (id: StatId, of: (l: (typeof levels)[number]) => number | undefined, by: (n: number) => number) => {
    const at = (l: (typeof levels)[number] | undefined) => { const n = l && of(l); return n === undefined ? undefined : by(n); };
    add(id, at(here), at(next), at(last));
  };
  own('hp', (l) => l.hp, (n) => raisedHp(n, type === 'ENERGY_WALL' ? boosts.wallHp : boosts.buildingHp));
  own('dps', (l) => l.dps, (n) => raised(n, boosts.turretDmg));
  own('damage', (l) => l.trapDamage, (n) => raised(n, boosts.trapDmg));
  if (isTrap(type)) {
    add('splash', COC_TRAPS[type].combat.damageRadius / 100, undefined, undefined);
  } else if (!isAsteraBuilding(type)) {
    const combat = COC_BUILDINGS[type].combat;
    if (combat) {
      add('range', combat.range / 100, undefined, undefined);
      add('deadZone', combat.minRange / 100, undefined, undefined);
      add('splash', combat.splash / 100, undefined, undefined);
    }
  }
  const made = collectorResource(type);
  const rate = (l: number): number | undefined => (l >= 1 && l <= top ? collectorPerHour(type, l, tree) || undefined : undefined);
  add('perHour', rate(level), next ? rate(level + 1) : undefined, rate(top), made);
  add('holds', here?.collectorMax, next?.collectorMax, last?.collectorMax, made);
  const cap = (l: number, r: StoredResource): number | undefined => (l >= 1 && l <= top ? buildingStorage(type, l, r, tree) || undefined : undefined);
  for (const r of RESOURCES) add(`storage.${r}`, cap(level, r), next ? cap(level + 1, r) : undefined, cap(top, r), r);
  add('housing', here?.housing, next?.housing, last?.housing);
  const notes: Note[] = [];
  if (type === 'RADAR_STATION') {
    add('radarRange', radarRange(level), next ? radarRange(level + 1) : undefined, radarRange(top));
    notes.push({ key: 'radarWarns' });
    const from = (reveals: (l: number) => boolean) => levels.findIndex((_, i) => reveals(i + 1)) + 1;
    notes.push(radarRevealsSize(level) ? { key: 'radarSize' } : { key: 'radarSize', level: from(radarRevealsSize) });
    notes.push(radarRevealsOrigin(level) ? { key: 'radarOrigin' } : { key: 'radarOrigin', level: from(radarRevealsOrigin) });
    // The signals it finds near the base, and how much of each it reads (owner 2026-12-26).
    notes.push({ key: 'signalFound' });
    notes.push({ key: 'signalKind', ...(level < SIGNAL.kindFrom ? { level: SIGNAL.kindFrom } : {}) }, { key: 'signalAmount', ...(level < SIGNAL.amountFrom ? { level: SIGNAL.amountFrom } : {}) });
  }
  if (type === 'PROBE_BATTERY') {
    const battery = (l: number) => PROBE_DEFENCE.levels[l - 1];
    add('charges', battery(level)?.capacity, battery(level + 1)?.capacity, battery(top)?.capacity);
    add('refill', battery(level)?.refillMinutes, battery(level + 1)?.refillMinutes, battery(1)?.refillMinutes);
    const needs = needsFor(type, next ? level + 1 : level);
    if (needs) notes.push({ key: 'batteryNeeds', params: { level: needs.level, for: next ? level + 1 : level } });
  }
  if (type === 'INTERCEPT_RAMP') {
    add('charges', rampCharges(level), next ? rampCharges(level + 1) : undefined, rampCharges(top));
    notes.push({ key: 'rampShoots' });
    const needs = next ? needsFor(type, level + 1) : null;
    if (needs) notes.push({ key: 'batteryNeeds', params: { level: needs.level, for: level + 1 } });
  }
  if (type === 'MINING_DOCK') {
    add('holds', miningDockHold(level), next ? miningDockHold(level + 1) : undefined, miningDockHold(top));
    add('miners', miningDockCraft(level), next ? miningDockCraft(level + 1) : undefined, miningDockCraft(top));
    notes.push(miningDockDerrick(level) ? { key: 'dockDerrick' } : { key: 'dockDerrick', level: levels.findIndex((_, i) => miningDockDerrick(i + 1)) + 1 });
  }
  if (type === 'REPAIR_YARD') {
    const speed = (l: number) => Math.round(repairSpeed(l) * 100);
    add('mendSpeed', speed(level), next ? speed(level + 1) : undefined, speed(top));
  }
  if (type === 'WEAPONS_WORKSHOP') {
    levels.forEach((_, i) => {
      const [was, now] = [weaponsOf(i), weaponsOf(i + 1)];
      const at = i + 1 > level ? { level: i + 1 } : {};
      if (now.bomb > was.bomb) notes.push({ key: 'makesBomb', ...at, params: { bomb: now.bomb } });
      if (now.deathStars > was.deathStars) notes.push({ key: now.deathStars > 1 ? 'secondStar' : 'makesStar', ...at });
    });
  }
  if (type === 'LAUNCH_PAD') {
    // What the cargo rocket carries home from a raid (owner 2026-12-04, L10).
    const hold = (l: number) => applyWideHold(cargoHold(l), tree);
    for (const r of RESOURCES) add(`cargo.${r}`, hold(level)[r], next ? hold(level + 1)[r] : undefined, hold(top)[r], r);
    notes.push({ key: 'padCarries' });
  }
  if (type === 'CAPSULE_LAB') {
    const slots = (l: number) => capsuleCapacity([{ type, level: l }], tree);
    add('capsuleSlots', slots(level), next ? slots(level + 1) : undefined, slots(top));
  }
  if (type === 'MODULE_WORKSHOP') add('partSlots', moduleSlots(level), next ? moduleSlots(level + 1) : undefined, moduleSlots(top));
  return { level, nextLevel: next ? level + 1 : null, stats, notes, unlocks: next ? unlocksOf(type, level + 1) : [] };
}

/** The number a building is raised for, in order: what it makes, keeps, houses, hurts, then how much it takes. */
const HEADLINE: readonly StatId[] = ['perHour', 'storage.ALLOY', 'storage.CRYSTAL', 'storage.DEUTERIUM', 'housing', 'capsuleSlots', 'partSlots', 'holds', 'miners', 'mendSpeed', 'dps', 'damage', 'hp'];

/** The card's one line: that number now and at the next level; null when the next level changes none of them. */
export function headlineOf(type: BaseItemType, level: number, tree?: TreeLevels): Stat | null {
  const { stats } = infoOf(type, level, tree);
  for (const id of HEADLINE) {
    const s = stats.find((x) => x.id === id && x.next !== null);
    if (s) return s;
  }
  return null;
}

/** The mark a number wears when it is not a resource's. */
export const STAT_GLYPH: Partial<Record<StatId, GlyphId>> = { hp: 'heart', dps: 'attack', damage: 'attack', range: 'target', deadZone: 'target', splash: 'target', housing: 'bay', capsuleSlots: 'bay', partSlots: 'bay', holds: 'bay', radarRange: 'eye', charges: 'target', refill: 'clock', miners: 'bay', mendSpeed: 'repair' };
const TILES: readonly StatId[] = ['range', 'deadZone', 'splash'];

/** A number as a player reads it: distances in tiles. */
export const figureOf = (id: StatId, n: number, t: TFunction): string =>
  (TILES.includes(id) ? t('base2.info.tiles', { n }) : id === 'radarRange' ? t('base2.info.units', { n: full(n) }) : id === 'refill' ? t('base2.info.minutes', { n }) : id === 'mendSpeed' ? t('base2.info.percent', { n }) : full(n));

const tileFigure = (id: StatId, n: number, t: TFunction): string =>
  (id === 'perHour' ? `${full(n)}${t('planetHero.perHourSuffix')}` : id === 'radarRange' ? full(n) : figureOf(id, n, t));

const ART: Record<StoredResource, string> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };
/** A store or a hold is one word whatever it keeps: the resource is drawn beside it. */
type CardStat = Exclude<StatId, 'range' | 'deadZone' | 'splash'>;
const onCard = (s: Stat): s is Stat & { id: CardStat } => !TILES.includes(s.id);
const isStore = (id: CardStat): id is `storage.${StoredResource}` => id.startsWith('storage.');
const isCargo = (id: CardStat): id is `cargo.${StoredResource}` => id.startsWith('cargo.');
const shortId = (id: CardStat) => (isStore(id) ? 'storage' : isCargo(id) ? 'cargo' : id);
/** The figures on its card in the shop: what it does first, its hull last (a wall or a hangar is chosen by what it holds). */
export function tileFacts(type: BaseItemType, t: TFunction, tree?: TreeLevels): TileFact[] {
  const { stats } = infoOf(type, 1, tree);
  const shown = stats.filter(onCard);
  const told = [...shown.filter((s) => s.id !== 'hp'), ...shown.filter((s) => s.id === 'hp')].slice(0, 3);
  // T-04: use STAT_ART.hp (heart) on shop tiles just like InfoSheet, and mark perHour with /h or /sa.
  return told.map((s) => ({
    label: t(`base2.info.stats.${s.id}`),
    short: t(`base2.info.short.${shortId(s.id)}`, { count: s.now }),
    value: tileFigure(s.id, s.now, t),
    ...(s.resource ? { art: ART[s.resource] } : s.id === 'hp' ? { art: STAT_ART.hp } : { glyph: STAT_GLYPH[s.id] ?? 'shield' as const }),
  }));
}
