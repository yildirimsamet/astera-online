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

let held: Haul | null = null;
let timer = 0;
const listeners = new Set<() => void>();
const set = (next: Haul | null) => {
  window.clearTimeout(timer);
  if (next) timer = window.setTimeout(releaseHaul, HAUL_HOLD_MAX_MS);
  if (held === next) return;
  held = next;
  for (const tell of listeners) tell();
};
export const heldHaul = (): Haul | null => held;
export function holdHaul(haul: Haul): void { set(haul); }
export function releaseHaul(): void { set(null); }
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

const RESOURCES = Object.keys(STORE) as WorksResource[];
type Figures = Record<WorksResource, number>;

/** The bar's stores as they are to be shown: held while a haul lands, then rolling up to the truth. */
export function useLandedStock<S extends Record<WorksResource, { value: number }>>(stock: S): S {
  const haul = useSyncExternalStore(subscribe, heldHaul);
  const values = useRef<Figures>({ alloy: 0, crystal: 0, deuterium: 0 });
  values.current = { alloy: stock.alloy.value, crystal: stock.crystal.value, deuterium: stock.deuterium.value };
  /** The figures the landing found, for the resources it brings; `seconds` into the roll once it is let go. */
  const [landing, setLanding] = useState<{ from: Partial<Figures>; seconds: number } | null>(null);
  const waited = useRef(false);
  useEffect(() => {
    if (haul) {
      waited.current = true;
      setLanding({ from: Object.fromEntries(RESOURCES.filter((r) => haul.loot[STORE[r]] > 0).map((r) => [r, values.current[r]])), seconds: 0 });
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
  }, [haul]);
  if (landing === null) return stock;
  const shown = (r: WorksResource) => {
    const { value } = stock[r];
    const from = landing.from[r];
    return from === undefined || from >= value ? stock[r] : { ...stock[r], value: haul ? from : countUp(from, value, landing.seconds) };
  };
  return { ...stock, alloy: shown('alloy'), crystal: shown('crystal'), deuterium: shown('deuterium') };
}
