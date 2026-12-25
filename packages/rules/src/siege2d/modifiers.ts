import { MODULES, type ModuleEffect, type WornModule } from '../base2d/modules.js';

/**
 * ONE PIPELINE FOR EVERY PART (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4.3; SB-04 apply each bonus once).
 * Worn parts sum into named buckets here; the field and the siege read only the buckets, never a part's name, so a new
 * part is a table row in base2d/modules.ts and never another `if` in a battle engine.
 */
const BUCKETS = [
  'dmgPct', 'hpPct', 'vsBrokenPct', 'deathBlastPct', 'ricochetPct', 'plates', 'runUpPct', 'tetherPct', 'evadeAt', 'avengePct',
] as const satisfies readonly (keyof ModuleEffect)[];
export type ModuleEffects = Record<(typeof BUCKETS)[number], number>;

export function moduleEffects(worn: readonly WornModule[] | undefined): ModuleEffects {
  const sum: ModuleEffects = {
    dmgPct: 0, hpPct: 0, vsBrokenPct: 0, deathBlastPct: 0, ricochetPct: 0, plates: 0, runUpPct: 0, tetherPct: 0, evadeAt: 0, avengePct: 0,
  };
  for (const m of worn ?? []) {
    const level = Math.min(3, Math.max(1, m.level));
    for (const k of BUCKETS) sum[k] += MODULES[m.id].effect[k]?.[level - 1] ?? 0;
  }
  return sum;
}

/** Research and part percents share one additive bucket (never multiplied); undefined when neither adds anything. */
export const withPart = (research: number | undefined, part: number): number | undefined =>
  research === undefined && part === 0 ? undefined : (research ?? 0) + part;

/** Death Shrapnel's thermal shock: field tiles of reach (the close band), siege tiles (CoC Balloon death radius), the damage floor, and the share of armor it ignores. */
export const DEATH_BLAST = { radius: 6, siegeRadius: 1.2, min: 22, armorIgnore: 0.5 } as const;
/** One body's share of the blast: worked out from the whole ship (`bodies` × body hp), then split evenly over its bodies. */
export const deathBlastOf = (bodyMaxHp: number, pct: number, bodies: number): number =>
  (pct > 0 ? Math.max(DEATH_BLAST.min, (bodyMaxHp * bodies * pct) / 100) / bodies : 0);

// The mid and end game parts (docs/orta-son-oyun-savas-plani-2026-12-24.md §5): lengths in field tiles, and in the base's
// own (`siege…`), where ships stand closer and fly shorter ways.
/** Ricochet: how far from the struck hull's middle the next foe may stand; over the base, how far from edge to edge. */
export const RICOCHET = { radius: 5, siegeRadius: 3 } as const;
/** Run-up: the way flown that fills it. */
export const RUN_UP = { tiles: 9, siegeTiles: 4 } as const;
/** Tether: how far apart linked ships still share, and with how many (the nearest). */
export const TETHER = { radius: 7, siegeRadius: 4, partners: 2 } as const;
/** Evade: how far a ship leaps, and how long it takes; it fires nothing on the way, and shots flying at it miss. */
export const EVADE = { tiles: 8, siegeTiles: 3, seconds: 0.5 } as const;
/** Avenger: allies that must fall within `radius` of the ship to load its blow (a Swarm's drones count as one together). */
export const AVENGE = { pips: 3, radius: 9, siegeRadius: 5 } as const;

/** What a ship's parts have left to spend, alike in both battles: it goes over from the field to the base with the ship. */
export interface PartState { plates: number; evadeAt: number; runUpPct: number; run: number; avengePct: number; grief: number }
/** Enough of its side have fallen near it: its next blow is the heavy one. */
export const avenges = (u: PartState): boolean => u.avengePct > 0 && u.grief >= AVENGE.pips;
/** What its Run-up (`full`: the tiles that fill it) and a loaded Avenger add to its next blow, percent. */
export const partLift = (u: PartState, full: number): number =>
  (u.runUpPct > 0 ? u.runUpPct * Math.min(1, u.run / full) : 0) + (avenges(u) ? u.avengePct : 0);
