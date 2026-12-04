import type { TFunction } from 'i18next';
import { SHIPS, type ShipType } from '@astera/rules/base2d';
import { damageVs, shipProfile } from '@astera/rules/siege2d';
import type { GlyphId, TileFact } from '../game-ui/index.js';
import { full } from '../lib/format.js';

/** WHAT A SHIP'S CARD SAYS (owner 2026-12-04, K4): the figures the battle fights with and what the next level adds. */
/** `max`: the figure at the ship's last level, the full length of its bar (D1). */
export interface ShipStat { id: 'hp' | 'dps' | 'heal' | 'range' | 'splash' | 'speed' | 'housing'; glyph: GlyphId; now: number; next: number | null; max: number }
export interface ShipTrait { key: 'bodies' | 'jumps' | 'defenses' | 'walls' | 'stealth' | 'emp' | 'vortex' | 'vsLight' | 'huntsShips' | 'weakVsBuildings' | 'vsHeavy' | 'aura'; n?: number }

const tenth = (n: number): number => Math.round(n * 10) / 10;

/** A ship's figures at a level; `next` where its next level changes one. */
export function shipStats(ship: ShipType, level: number): ShipStat[] {
  const now = shipProfile(ship, level);
  const then = level < SHIPS[ship].maxLevel ? shipProfile(ship, level + 1) : null;
  const top = shipProfile(ship, SHIPS[ship].maxLevel);
  const rows: [ShipStat['id'], GlyphId, number, number | undefined, number][] = [
    ['hp', 'shield', now.hp, then?.hp, top.hp], ['dps', 'attack', Math.round(now.dps), then ? Math.round(then.dps) : undefined, Math.round(top.dps)],
    ['heal', 'repair', Math.round(now.heal), then ? Math.round(then.heal) : undefined, Math.round(top.heal)],
    ['range', 'target', tenth(now.range), undefined, tenth(top.range)], ['splash', 'target', tenth(now.splash), undefined, tenth(top.splash)],
    ['speed', 'speed', tenth(now.speed), undefined, tenth(top.speed)], ['housing', 'bay', SHIPS[ship].housing, undefined, SHIPS[ship].housing],
  ];
  return rows.flatMap(([id, glyph, n, next, max]) => (n > 0 ? [{ id, glyph, now: n, next: next !== undefined && next !== n ? next : null, max: Math.max(n, max) }] : []));
}

/** What sets it apart from the others, read off the rules. */
export function shipTraits(ship: ShipType, level: number): ShipTrait[] {
  const p = shipProfile(ship, level);
  return [
    ...(p.bodies > 1 ? [{ key: 'bodies' as const, n: p.bodies }] : []),
    ...(p.jumper ? [{ key: 'jumps' as const }] : []),
    ...(p.prefersDefense ? [{ key: 'defenses' as const }] : []),
    ...(p.wallMult > 1 ? [{ key: 'walls' as const, n: p.wallMult }] : []),
    ...(p.stealthSeconds > 0 ? [{ key: 'stealth' as const, n: p.stealthSeconds }] : []),
    ...(p.effect === 'EMP' ? [{ key: 'emp' as const }] : p.effect === 'VORTEX' ? [{ key: 'vortex' as const }] : []),
    ...(damageVs(ship, 'LIGHT') > 1 ? [{ key: 'vsLight' as const }] : []),
    ...(p.prefersShips ? [{ key: 'huntsShips' as const }] : []),
    ...(damageVs(ship, 'BUILDING') < 1 ? [{ key: 'weakVsBuildings' as const }] : []),
    ...(damageVs(ship, 'HEAVY') > 1 ? [{ key: 'vsHeavy' as const }] : []),
    ...(p.auraReduction > 0 ? [{ key: 'aura' as const, n: Math.round(p.auraReduction * 100) }] : []),
  ];
}

const CARD: readonly ShipStat['id'][] = ['hp', 'dps', 'heal'];
/** The figures on its card: hull and fire (or mending), then the room it takes or, in the Lab, what the level adds. */
export function shipFacts(ship: ShipType, level: number, of: 'TRAIN' | 'RESEARCH', t: TFunction): TileFact[] {
  return shipStats(ship, level).filter((s) => CARD.includes(s.id) || (of === 'TRAIN' && s.id === 'housing')).map((s) => ({
    glyph: s.glyph, label: t(`base2.shipInfo.stats.${s.id}`), value: full(s.now),
    ...(of === 'RESEARCH' && s.next !== null ? { gain: `+${full(s.next - s.now)}` } : {}),
  }));
}
