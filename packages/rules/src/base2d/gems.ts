import { COC_GLOBALS as G } from './cocData.generated.js';

/**
 * GEMS (v2 plan §3.4; owner 2026-12-02: CoC monetization). Prices are CoC's breakpoints; between
 * two breakpoints the price runs on a straight line and drops the fraction, and past the last one
 * it keeps the last slope.
 */
type Curve = readonly (readonly [amount: number, gems: number])[];

const SPEED_UP: Curve = [[60, G.SPEED_UP_DIAMOND_COST_1_MIN], [3600, G.SPEED_UP_DIAMOND_COST_1_HOUR],
  [86_400, G.SPEED_UP_DIAMOND_COST_24_HOURS], [604_800, G.SPEED_UP_DIAMOND_COST_1_WEEK]];
const RESOURCE: Curve = [[100, G.RESOURCE_DIAMOND_COST_100], [1000, G.RESOURCE_DIAMOND_COST_1000],
  [10_000, G.RESOURCE_DIAMOND_COST_10000], [100_000, G.RESOURCE_DIAMOND_COST_100000],
  [1_000_000, G.RESOURCE_DIAMOND_COST_1000000], [10_000_000, G.RESOURCE_DIAMOND_COST_10000000]];

function priceOn(curve: Curve, amount: number): number {
  if (!(amount > 0)) return 0;
  const [first] = curve;
  if (first === undefined || amount <= first[0]) return first?.[1] ?? 0;
  let i = 1;
  while (i < curve.length - 1 && amount > curve[i]![0]) i++;
  const [a0, g0] = curve[i - 1]!;
  const [a1, g1] = curve[i]!;
  return g0 + Math.floor(((g1 - g0) * (amount - a0)) / (a1 - a0));
}

/** Gems to finish `seconds` of remaining work now (building, research, ship production). */
export const speedUpGems = (seconds: number): number => priceOn(SPEED_UP, seconds);
/** Gems to buy `amount` of a missing resource. */
export const resourceGems = (amount: number): number => priceOn(RESOURCE, amount);

/** A new commander's gems: CoC's 500, of which the tutorial spends 250 on the second dock (plan §3.4). */
export const STARTING_GEMS = 500;
/** Price of the 1st..5th builder dock (CoC Builder's Hut). */
export const BUILDER_DOCK_PRICES: readonly number[] = [0, 250, 500, 1000, 2000];

/** Price of the next dock for a commander who owns `owned`, or null at five. */
export function nextDockPrice(owned: number): number | null {
  return BUILDER_DOCK_PRICES[owned] ?? null;
}

/** Docks not tied to an unfinished job at `now`. */
export function freeBuilders(docks: number, jobs: readonly { endsAt: number }[], now: number): number {
  return Math.max(0, docks - jobs.filter((job) => job.endsAt > now).length);
}
