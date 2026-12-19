/**
 * THE BATTLE'S NUMBERS (owner 2026-12-06 repair numbers; savaş okunabilirliği 2026-12-17 R4, owner: "an'larda çıksın").
 * A number rises 0.8 tile in 0.9 s and fades, landing a quarter big. Damage is told only in a big moment: one shooter's
 * hits inside `TALLY_S.HIT` add up into one number where its first hit struck, told once they took `BIG_SHARE`. A ship's mends inside `TALLY_S.HEAL` add
 * up, shown once they mended `HEAL_SHOWN` of it. Four damage numbers and three mends at most (UI-03, GF-15). Pure:
 * `BattleNumbers` draws them.
 */
export type FloatTone = 'HIT' | 'HEAL';
/** What adds to a number: who it belongs to (`key`), where, how much, and the share of the whole health it was. */
export interface Tallied { key: string; tone: FloatTone; x: number; y: number; h?: number; amount: number; weight: number; first?: boolean }
/** `h`: the height of the hull it rises from. */
export interface Float { key: string; tone: FloatTone; x: number; y: number; h?: number; total: number; weight: number; heavy: boolean; first: boolean; born: number }

export const FLOAT_S = 0.9;
export const FLOAT_RISE = 0.8;
/** How long a number takes in more of the same (s). */
export const TALLY_S = { HIT: 0.6, HEAL: 1 } as const satisfies Record<FloatTone, number>;
/** How many of each are in view at once. */
export const FLOAT_CAP = { HIT: 4, HEAL: 3 } as const satisfies Record<FloatTone, number>;
/** A ship's mends show once they gave back this share of its health. */
export const HEAL_SHOWN = 0.05;
/**
 * A moment is told once it took this share of a ship's health, summed over the ships it struck (playtest 2026-12-17:
 * every pierce and burst told drowned the fight); a first strike always.
 */
export const BIG_SHARE = 0.5;
/** A moment that took a whole ship's worth is heavy: it lands bigger, in pale gold. */
export const HEAVY_SHARE = 1;
const POP_S = 0.08;
const POP = 1.25;

/** Whether it is drawn: a moment once it took enough (or a first strike), a mend once it mended enough. */
export const floatShown = (f: Float): boolean => (f.tone === 'HIT' ? f.first || f.weight >= BIG_SHARE : f.weight >= HEAL_SHOWN);
/** Its words: "+12" for a mend, "42" for a moment, "74!" for a first strike. */
export const floatText = (f: Float): string => (f.tone === 'HEAL' ? `+${String(Math.round(f.total))}` : `${String(Math.round(f.total))}${f.first ? '!' : ''}`);

/** The list with `add` taken in at `now`: into its own number while that is still taking more, else as a new one. */
export function tally(list: readonly Float[], add: Tallied, now: number): Float[] {
  const open = list.find((f) => f.key === add.key && f.tone === add.tone && now - f.born < TALLY_S[add.tone]);
  const first = add.first === true;
  const out = open
    ? list.map((f) => (f === open ? grown(f, add, first) : f))
    : [...list, { key: add.key, tone: add.tone, x: add.x, y: add.y, ...(add.h !== undefined ? { h: add.h } : {}), total: add.amount, weight: add.weight, heavy: first || add.weight >= HEAVY_SHARE, first, born: now }];
  return capped(out);
}

function grown(f: Float, add: Tallied, first: boolean): Float {
  const weight = f.weight + add.weight;
  return { ...f, total: f.total + add.amount, weight, first: f.first || first, heavy: f.heavy || first || weight >= HEAVY_SHARE };
}

/** Over its cap a kind loses its smallest shown number, the older of two as small. */
function capped(list: readonly Float[]): Float[] {
  let out = [...list];
  for (const tone of ['HIT', 'HEAL'] as const) {
    for (;;) {
      const shown = out.filter((f) => f.tone === tone && floatShown(f));
      if (shown.length <= FLOAT_CAP[tone]) break;
      const least = shown.reduce((a, b) => (b.total < a.total || (b.total === a.total && b.born < a.born) ? b : a));
      out = out.filter((f) => f !== least);
    }
  }
  return out;
}

/** How far up it is, how clear and how big, `now` seconds on the clock it was born on; null when it is gone (or not yet born). */
export function floatAt(f: Float, now: number): { rise: number; alpha: number; pop: number } | null {
  const age = now - f.born;
  if (age < 0 || age >= FLOAT_S) return null;
  const k = age / FLOAT_S;
  // It climbs steadily, stays clear for the first half, then fades.
  return { rise: FLOAT_RISE * k, alpha: k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5, pop: age < POP_S ? POP - (POP - 1) * (age / POP_S) : 1 };
}
