import type { TFunction } from 'i18next';
import { SIGNAL, type SignalKind } from '@astera/rules/base2d';
import type { MiningRun } from '../api/schemas.js';
import type { BaseSignal } from '../api/v2Schemas.js';
import type { GlyphId } from '../game-ui/index.js';
import { compact } from './format.js';

/** SIGNALS NEAR THE BASE (owner 2026-12-26): what the radar has told of one, in words. What it has not told is not here to say. */
export const SIGNAL_GLYPH: Record<SignalKind, GlyphId> = { CARGO: 'crate', FUEL: 'fuel', WRECK: 'damaged', EMPTY: 'target' };

/** What stands in the galaxy for it: what the radar has made of it, or its echo while it has not. An echo known to be empty is nothing. */
export type SignalLook = 'ECHO' | Exclude<SignalKind, 'EMPTY'>;
export const signalLook = ({ kind }: Pick<BaseSignal, 'kind'>): SignalLook | null => (kind === 'EMPTY' ? null : kind ?? 'ECHO');
/** Its picture on the card. */
export const SIGNAL_ART: Record<SignalLook, string> = {
  ECHO: '/assets/v2base/signals/echo.webp', CARGO: '/assets/v2base/signals/cargo.webp', FUEL: '/assets/v2base/signals/fuel.webp', WRECK: '/assets/v2base/signals/wreck.webp',
};

export const signalName = (t: TFunction, signal: Pick<BaseSignal, 'kind'>): string =>
  (signal.kind ? t(`base2.signal.kind.${signal.kind}`) : t('unknownSignal.title'));

/** The amount as one figure, for the marker: a tank's deuterium, a cargo's whole load, a derelict's name. */
export function signalAmount(t: TFunction, { amount }: Pick<BaseSignal, 'amount'>): string | null {
  if (!amount) return null;
  if ('ship' in amount) return t(`base2.ships.${amount.ship}`);
  return compact('deuterium' in amount ? amount.deuterium : amount.alloy + amount.crystal);
}

/** The radar level that shows the next thing about this signal; null when all there is to know is known. */
export function radarShowsMore(signal: BaseSignal): { key: 'showsKind' | 'showsAmount'; level: number } | null {
  if (!signal.kind) return { key: 'showsKind', level: SIGNAL.kindFrom };
  return signal.kind === 'EMPTY' || signal.amount ? null : { key: 'showsAmount', level: SIGNAL.amountFrom };
}

/** Still to be drawn: open and not over, or with the Prospector on its way to it. */
export const signalStands = (signal: BaseSignal, now: number): boolean =>
  signal.status === 'outbound' || (signal.status === 'open' && signal.expiresAt.getTime() > now);

const roundTrip = (departAt: Date | undefined, arriveAt: Date | undefined): Date[] =>
  (departAt && arriveAt ? [new Date(2 * arriveAt.getTime() - departAt.getTime())] : []);

/** When the one Prospector is home again, from a rock or a signal; null when it is not away. It flies home at the pace it went. */
export function minerBackAt(runs: readonly MiningRun[], signals: readonly BaseSignal[]): Date | null {
  const back = [
    ...runs.flatMap((run) => (run.status === 'done' ? [] : run.homeAt ? [run.homeAt] : roundTrip(run.departAt, run.arriveAt))),
    ...signals.flatMap((signal) => (signal.status === 'open' ? [] : signal.returnAt ? [signal.returnAt] : roundTrip(signal.departAt, signal.arriveAt))),
  ];
  return back.length > 0 ? new Date(Math.max(...back.map((at) => at.getTime()))) : null;
}

const OPENED_KEY = 'astera:signal-opened';
/** The card of this signal has been opened: the way to the galaxy no longer counts it. One id is enough, no two are open at once. */
export function signalOpened(id: string): void {
  try { localStorage.setItem(OPENED_KEY, id); } catch { /* A blocked store: the count stays until the signal goes. */ }
}
/** Signals that wait for the Prospector at home and whose card has not been opened yet. */
export function signalsWaiting(signals: readonly BaseSignal[], now: number): number {
  let opened: string | null = null;
  try { opened = localStorage.getItem(OPENED_KEY); } catch { /* Nothing is known to be opened. */ }
  return signals.filter((signal) => signal.status === 'open' && signalStands(signal, now) && signal.id !== opened).length;
}

const FIRST_KEY = 'astera:first-signal';
const MET = 'met';
/** Whether this is the first signal this commander ever saw, and they have not opened it yet: it explains itself in one line. */
export function firstSignal(id: string): boolean {
  try {
    const kept = localStorage.getItem(FIRST_KEY);
    if (kept === null) localStorage.setItem(FIRST_KEY, id);
    return kept === null || kept === id;
  } catch { return false; }
}
export function firstSignalMet(): void {
  try { localStorage.setItem(FIRST_KEY, MET); } catch { /* A blocked store never showed the line. */ }
}
