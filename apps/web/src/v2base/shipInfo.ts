import type { TFunction } from 'i18next';
import { MODULES, SHIPS, V2_WALLS_ENABLED, type ModuleId, type ShipType, type TreeNodeId } from '@astera/rules/base2d';
import { CABLE, FIELD_ROLE, PULSE, SWEEP, WELL, shipProfile, type ShipLift } from '@astera/rules/siege2d';
import type { GlyphId, TileFact } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { partEffect } from './armyModel.js';

/** WHAT A SHIP'S CARD SAYS (owner 2026-12-04, K4): the figures the battle fights with and what the next level adds. */
/** The commander's own research or a fitted part that raises a figure, in percent of what the ship has without them. */
export interface StatSource { id: TreeNodeId | ModuleId; pct: number }
/** `max`: the figure at the ship's last level, the full length of its bar (D1). `base`: the ship's own share of `now`; `from`: what the rest comes from. */
export interface ShipStat { id: 'hp' | 'dps' | 'heal' | 'range' | 'splash' | 'speed' | 'housing'; glyph: GlyphId; now: number; base: number; from: StatSource[]; next: number | null; max: number }
export interface ShipTrait { key: 'bodies' | 'jumps' | 'defenses' | 'walls' | 'stealth' | 'emp' | 'vortex' | 'crush' | 'lance' | 'hook' | 'mirror' | 'sweep' | 'burns' | 'huntsShips' | 'armor' | 'shield' | 'dome'; n?: number }

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** What raises a figure (`deployShip`): Hull Plate and Ship Guns, then the parts; a mender's healing only its parts. */
function sourcesOf(id: ShipStat['id'], { boosts, worn = [] }: ShipLift): StatSource[] {
  if (id !== 'hp' && id !== 'dps' && id !== 'heal') return [];
  const research = id === 'hp' ? { id: 'HULL_PLATE' as const, pct: boosts?.shipHp } : id === 'dps' ? { id: 'SHIP_GUNS' as const, pct: boosts?.shipDmg } : undefined;
  const bucket = id === 'hp' ? 'hpPct' : 'dmgPct';
  return [
    ...(research?.pct ? [{ id: research.id, pct: research.pct }] : []),
    ...worn.filter((w) => MODULES[w.id].effect[bucket]).map((w) => ({ id: w.id, pct: partEffect(w.id, w.level) })),
  ];
}

/** A ship's figures at a level, with what the commander's research and parts add (`lift`); `next` where its next level changes one. */
export function shipStats(ship: ShipType, level: number, lift: ShipLift = {}): ShipStat[] {
  const own = shipProfile(ship, level);
  const now = shipProfile(ship, level, lift);
  const then = level < SHIPS[ship].maxLevel ? shipProfile(ship, level + 1, lift) : null;
  const top = shipProfile(ship, SHIPS[ship].maxLevel, lift);
  const rows: [ShipStat['id'], GlyphId, number, number, number | undefined, number][] = [
    ['hp', 'heart', now.hp, own.hp, then?.hp, top.hp], ['dps', 'attack', Math.round(now.dps), Math.round(own.dps), then ? Math.round(then.dps) : undefined, Math.round(top.dps)],
    ['heal', 'repair', Math.round(now.heal), Math.round(own.heal), then ? Math.round(then.heal) : undefined, Math.round(top.heal)],
    ['range', 'target', tenth(now.range), tenth(own.range), undefined, tenth(top.range)], ['splash', 'target', tenth(now.splash), tenth(own.splash), undefined, tenth(top.splash)],
    ['speed', 'speed', tenth(now.speed), tenth(own.speed), undefined, tenth(top.speed)], ['housing', 'bay', SHIPS[ship].housing, SHIPS[ship].housing, undefined, SHIPS[ship].housing],
  ];
  return rows.flatMap(([id, glyph, n, base, next, max]) => (n > 0
    ? [{ id, glyph, now: n, base, from: sourcesOf(id, lift), next: next !== undefined && next !== n ? next : null, max: Math.max(n, max) }] : []));
}

/** What sets it apart from the others, read off the rules (what it does to walls only while walls are shown, `V2_WALLS_ENABLED`). */
export function shipTraits(ship: ShipType, level: number): ShipTrait[] {
  const p = shipProfile(ship, level);
  return [
    ...(p.bodies > 1 ? [{ key: 'bodies' as const, n: p.bodies }] : []),
    ...(V2_WALLS_ENABLED && p.jumper ? [{ key: 'jumps' as const }] : []),
    ...(p.prefersDefense ? [{ key: 'defenses' as const }] : []),
    ...(V2_WALLS_ENABLED && p.wallMult > 1 ? [{ key: 'walls' as const, n: p.wallMult }] : []),
    ...(p.stealthSeconds > 0 ? [{ key: 'stealth' as const, n: p.stealthSeconds }] : []),
    ...(p.effect === 'EMP' ? [{ key: 'emp' as const, n: PULSE.ticks / 30 }] : []),
    ...(p.effect === 'VORTEX' ? [{ key: 'crush' as const, n: WELL.crush }, { key: 'vortex' as const, n: WELL.ticks / 30 }] : []),
    ...(ship === 'LANCER' ? [{ key: 'lance' as const }] : []),
    ...(p.effect === 'CABLE' ? [{ key: 'hook' as const, n: CABLE.holdSeconds }] : []),
    ...(p.effect === 'MIRROR' ? [{ key: 'mirror' as const }] : []),
    ...(p.effect === 'SWEEP' ? [{ key: 'sweep' as const, n: FIELD_ROLE[ship].aim }, { key: 'burns' as const, n: SWEEP.buildings }] : []),
    ...(p.prefersShips ? [{ key: 'huntsShips' as const }] : []),
    ...(p.armor > 1 ? [{ key: 'armor' as const, n: p.armor }] : []),
    ...(p.barrier > 0 ? [{ key: 'shield' as const, n: Math.round(p.barrier) }] : []),
    ...(p.dome > 0 ? [{ key: 'dome' as const, n: Math.round(p.dome) }] : []),
  ];
}

const SPEAKS_OF_WALLS = ['BOMBER', 'ASSASSIN', 'EMP'] as const;
const speaksOfWalls = (ship: ShipType): ship is (typeof SPEAKS_OF_WALLS)[number] => (SPEAKS_OF_WALLS as readonly ShipType[]).includes(ship);
/** The line that says what a ship is for: while walls are hidden (owner 2026-12-17), one that does not speak of them. */
export const shipLineKey = (ship: ShipType) =>
  (!V2_WALLS_ENABLED && speaksOfWalls(ship) ? `base2.shipInfo.roleNoWalls.${ship}` as const : `base2.shipInfo.role.${ship}` as const);

const CARD: readonly ShipStat['id'][] = ['hp', 'dps', 'heal'];
/** The figures on its card: hull and fire (or mending), then the room it takes or, in the Lab, what the level adds. `lit`: research or a part raises it. */
export function shipFacts(ship: ShipType, level: number, of: 'TRAIN' | 'RESEARCH', t: TFunction, lift?: ShipLift): (TileFact & { lit: boolean })[] {
  return shipStats(ship, level, lift).filter((s) => CARD.includes(s.id) || (of === 'TRAIN' && s.id === 'housing')).map((s) => ({
    glyph: s.glyph, label: t(`base2.shipInfo.stats.${s.id}`), value: full(s.now), lit: s.now > s.base,
    ...(of === 'RESEARCH' && s.next !== null ? { gain: `+${full(s.next - s.now)}` } : {}),
  }));
}
