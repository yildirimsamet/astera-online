import i18n from '../i18n/index.js';

/**
 * Number formatting. Every figure a player reads goes through here.
 *
 * LOCALE-AWARE, AND THE LOCALE IS A TRANSLATED STRING RATHER THAN THE LANGUAGE
 * TAG. `units.numberLocale` is `en-US` in English and `tr-TR` in Turkish, which
 * is what decides whether nine thousand two hundred and forty is `9,240` or
 * `9.240`. Reading it out of the resource tree rather than off `i18n.language`
 * means a future language can pick a grouping that is not its own default —
 * which is a real thing translators ask for and costs nothing to allow.
 *
 * These are plain functions, not hooks, because they are called from `dossier`,
 * `directives` and `notifications` as well as from components. Every surface that
 * renders one of these also renders translated text, so it is already subscribed
 * to `languageChanged` and re-formats with everything else.
 */

const locale = (): string => i18n.t('units.numberLocale');

export const full = (value: number): string => Math.round(value).toLocaleString(locale());

/**
 * Short form for tight columns: 12.4K, 1.8M — 12,4K and 1,8M in Turkish.
 *
 * Used where the exact figure is not the decision — a storage bar, a ladder row.
 * Anything a player spends or loses is shown in full.
 *
 * K AND M IN EVERY LANGUAGE, ONE DECIMAL AT EVERY SIZE (owner 2026-11-12, standard
 * 2.8). Turkish once wrote "B" and "Mn": "B" reads as billion to anyone who plays in
 * English, and players know K and M from other games. A bare ".0" is dropped, and a
 * figure that rounds to a thousand of its unit moves up one: 999,960 is 1M, never 1000K.
 *
 * The mantissa goes through `toLocaleString` rather than `toFixed` so the decimal
 * separator follows the language. `toFixed` is hard-wired to a full stop, which
 * put `12.4b` on a Turkish screen — an English number wearing a Turkish suffix.
 */
export function compact(value: number): string {
  const n = round(value);
  const thousands = round(n / 100) / 10;
  if (Math.abs(thousands) >= 1_000) return i18n.t('units.millions', { value: tenth(round(n / 100_000) / 10) });
  if (Math.abs(n) >= 1_000) return i18n.t('units.thousands', { value: tenth(thousands) });
  return n.toLocaleString(locale());
}

/** Halves away from zero, so a loss prints the size of the gain it mirrors (`Math.round` takes -42.5 to -42). */
const round = (value: number): number => (value < 0 ? -Math.round(-value) : Math.round(value));

const tenth = (value: number): string => value.toLocaleString(locale(), { maximumFractionDigits: 1 });

/**
 * A STORE ON THE TOP BAR (spec B1): whole up to 9,999, short above it.
 *
 * One look for every purse (visual audit 2026-12-22, G-28): "3M" stood beside a smaller "50.000". The economy
 * detail one tap away prints the full figure.
 */
export const stock = (value: number): string => (Math.round(value) < 10_000 ? full(value) : compact(value));

/**
 * A FIGURE TOO SMALL TO ROUND. Owner report — the per-craft fuel rate.
 *
 * `compact` rounds, which is right for everything a player spends and wrong for a
 * RATE: a Wasp burns a tenth of a deuterium per thousand units and `compact` prints
 * that as zero — a ship card stating that the most common hull in the game is free
 * to fly. Same locale notation as every other figure, so Turkish reads `0,1`.
 */
export const decimal = (value: number, digits = 1): string => decimals(value, digits);

/** An amount kept to its own precision: 42 stays 42, 83.75 stays 83.75 — never 42.000, which reads as forty-two thousand. */
export const upTo = (value: number, digits: number): string => value.toLocaleString(locale(), { maximumFractionDigits: digits });

/** A clock's seconds to the hundredth, two digits before the point: `05.30`. */
export const clockSeconds = (value: number): string => value.toLocaleString(locale(), { minimumIntegerDigits: 2, minimumFractionDigits: 2, maximumFractionDigits: 2 });

const decimals = (value: number, digits: number): string =>
  value.toLocaleString(locale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/**
 * A MULTIPLIER AS THE RULES STATE IT: every digit it has, none it does not. The counter
 * cycle's ×0.625 printed as ×0.6 would teach a rule the resolver does not apply.
 */
export const factor = (value: number): string =>
  `×${value.toLocaleString(locale(), { maximumFractionDigits: 3 })}`;

/** A probe report is a range, and it must never be shown as if it were a number. */
export const range = (low: number, high: number): string =>
  `${compact(low)}${i18n.t('units.rangeJoin')}${compact(high)}`;

export const signed = (value: number): string =>
  `${value > 0 ? i18n.t('units.plus') : value < 0 ? i18n.t('units.minus') : ''}${full(Math.abs(value))}`;

/**
 * A percentage, with the sign on the side the language puts it.
 *
 * English writes `40%` and Turkish writes `%40`, so this cannot be a template
 * literal at the call site — which is what it was, in four of them.
 *
 * A TENTH ON THE SMALL ONES, AND IT IS NOT A PRESENTATION PREFERENCE. Owner
 * report: *"Ne kadar arttırıyor anlaşılamıyor."* Rounded whole, the five rungs of
 * Ship Power — 2.26, 4.56, 6.92, 9.34, 11.80 — printed as 2, 5, 7, 9, 12: gaps of
 * three, two, two and three, which reads as rounding noise rather than as the even
 * ladder it is, and each rung on its own reads as "nothing". At this scale the
 * tenth is where the design lives.
 *
 * TWENTY PER CENT IS THE LINE, AND A WHOLE NUMBER STAYS WHOLE. Above it the tenth
 * IS the noise — nobody chooses between 25% and 25.4% of speed — and propulsion's
 * own ladder is 25/50/75/100, which must not grow a `.0`. Putting a decimal on
 * every figure in the game to serve four small ladders would be the wrong trade.
 *
 * THROUGH `decimals`, never `toFixed`. That is this file's own recorded bug: a
 * hard-wired full stop put `12.4b` on a Turkish screen, and `%2.3` would be the
 * same mistake in a smaller place.
 */
export const percent = (value: number): string => {
  const scaled = value * 100;
  const fine = Math.abs(scaled) < 20 && !Number.isInteger(Number(scaled.toFixed(1)));
  return i18n.t('units.percent', {
    value: fine ? decimals(scaled, 1) : full(scaled),
  });
};
