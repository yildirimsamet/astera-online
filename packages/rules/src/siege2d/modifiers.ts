import { MODULES, type ModuleEffect, type WornModule } from '../base2d/modules.js';

/**
 * ONE PIPELINE FOR EVERY PART (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4.3; SB-04 apply each bonus once).
 * Worn parts sum into named buckets here; the field and the siege read only the buckets, never a part's name, so a new
 * part is a table row in base2d/modules.ts and never another `if` in a battle engine.
 */
export interface ModuleEffects { dmgPct: number; hpPct: number; vsBrokenPct: number; deathBlastPct: number }
const BUCKETS = ['dmgPct', 'hpPct', 'vsBrokenPct', 'deathBlastPct'] as const satisfies readonly (keyof ModuleEffect)[];

export function moduleEffects(worn: readonly WornModule[] | undefined): ModuleEffects {
  const sum: ModuleEffects = { dmgPct: 0, hpPct: 0, vsBrokenPct: 0, deathBlastPct: 0 };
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
