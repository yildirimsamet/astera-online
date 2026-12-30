import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { StoredResource } from '@astera/rules/base2d';
import type { RaidLogEntry } from '../api/v2Schemas.js';
import { COUNT_UP_S, countUp } from '../game-ui/haulCount.js';
import type { WorksResource } from '../lib/collect.js';
import { STORE } from './hudModel.js';
import type { RocketHome } from './rocketHome.js';

/**
 * THE HAUL COMES IN WITH THE ROCKET (owner 2026-12-23; UI-06, UI-08). The stores hold a raid's loot the moment the fleet is
 * home, while the rocket that carries it is still coming down. So the top bar keeps the figures it showed from just before
 * the landing until the loot has flown from the pad to its pills, and then they roll up. Only what is shown waits: what
 * can be spent never does.
 */
export interface Haul { id: string; loot: Record<StoredResource, number> }

/** The bar starts waiting this long before the landing: longer than the base's one-second tick. */
const HOLD_LEAD_MS = 2_000;
/** A touchdown nobody saw (the base left, the scene stalled) lets the bar go after this long. */
export const HAUL_HOLD_MAX_MS = 8_000;

type Loot = Haul['loot'];
/** Each waits for its own: a reward let go never lets go of the rocket landing under it. */
let holds: { readonly haul: Haul | null; readonly reward: Loot | null } = { haul: null, reward: null };
let timer = 0;
const listeners = new Set<() => void>();
const set = (next: Partial<typeof holds>) => {
  holds = { ...holds, ...next };
  for (const tell of listeners) tell();
};
export const heldHaul = (): Haul | null => holds.haul;
export function holdHaul(haul: Haul): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(releaseHaul, HAUL_HOLD_MAX_MS);
  if (holds.haul !== haul) set({ haul });
}
export function releaseHaul(): void {
  window.clearTimeout(timer);
  if (holds.haul) set({ haul: null });
}
/** A reward's metal waits as long as its window is open: whoever opened it lets it go (`RewardGems`). */
export function holdReward(reward: Loot): void { set({ reward }); }
export function releaseReward(): void { if (holds.reward) set({ reward: null }); }
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/** What the rocket about to land brings into the stores: its raid's loot, as far as there is `room`; null when it is far, home or brings nothing. */
export function haulDue(home: RocketHome, log: readonly RaidLogEntry[], now: number, room: Record<StoredResource, number>): Haul | null {
  if (home.kind !== 'RETURNING' || home.homeAt - now > HOLD_LEAD_MS) return null;
  const raid = log.find((e) => e.role === 'ATTACKER' && e.result?.homeAt !== undefined && Math.abs(Date.parse(e.result.homeAt) - home.homeAt) < 1_000);
  if (!raid?.result?.loot) return null;
  const { loot: carried } = raid.result;
  const fits = (r: StoredResource): number => Math.max(0, Math.min(carried[r], Math.floor(room[r])));
  const loot = { ALLOY: fits('ALLOY'), CRYSTAL: fits('CRYSTAL'), DEUTERIUM: fits('DEUTERIUM') };
  return loot.ALLOY + loot.CRYSTAL + loot.DEUTERIUM > 0 ? { id: raid.id, loot } : null;
}

/** On the base's screen: keeps the bar waiting for the haul `due`, and lets it go when the base is left. */
export function HaulWatch({ due }: { due: Haul | null }): null {
  const latest = useRef(due);
  latest.current = due;
  const id = due?.id;
  useEffect(() => { if (id !== undefined && latest.current) holdHaul(latest.current); }, [id]);
  useEffect(() => releaseHaul, []);
  return null;
}

/** How many pieces fly for `amount`: four for a little, eight when it would fill the store. */
export const haulIcons = (amount: number, cap: number): number => 4 + Math.round(4 * (cap > 0 ? Math.min(1, amount / cap) : 1));

/** One store's figure as it is to be shown: what it was when it began to wait, then rolling up to `value` once let go. */
function useLanded(value: number, waits: boolean): number {
  const latest = useRef(value);
  latest.current = value;
  /** The figure the landing found; `seconds` into the roll once it is let go. */
  const [landing, setLanding] = useState<{ from: number; seconds: number } | null>(null);
  const waited = useRef(false);
  useEffect(() => {
    if (waits) {
      waited.current = true;
      setLanding({ from: latest.current, seconds: 0 });
      return undefined;
    }
    if (!waited.current) return undefined;
    waited.current = false;
    const began = performance.now();
    let frame = 0;
    const tick = (at: number): void => {
      const seconds = (at - began) / 1000;
      const done = seconds >= COUNT_UP_S;
      setLanding((was) => (was === null || done ? null : { ...was, seconds }));
      if (!done) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); };
  }, [waits]);
  if (landing === null || landing.from >= value) return value;
  return waits ? landing.from : countUp(landing.from, value, landing.seconds);
}

/** The bar's stores as they are to be shown: held while a haul lands or a reward is collected, then rolling up to the truth. */
export function useLandedStock<S extends Record<WorksResource, { value: number }>>(stock: S): S {
  const { haul, reward } = useSyncExternalStore(subscribe, () => holds);
  const waits = (r: WorksResource): boolean => (haul?.loot[STORE[r]] ?? 0) > 0 || (reward?.[STORE[r]] ?? 0) > 0;
  const alloy = useLanded(stock.alloy.value, waits('alloy'));
  const crystal = useLanded(stock.crystal.value, waits('crystal'));
  const deuterium = useLanded(stock.deuterium.value, waits('deuterium'));
  return { ...stock, alloy: { ...stock.alloy, value: alloy }, crystal: { ...stock.crystal, value: crystal }, deuterium: { ...stock.deuterium, value: deuterium } };
}
