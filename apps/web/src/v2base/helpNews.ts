import type { TFunction } from 'i18next';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { duration } from '../lib/time.js';

/** One mate's help with one upgrade, as the server tells it. */
export type Help = NonNullable<BaseViewWire['helpNews']>[number];

/** Helps that come this close after one another make one line. */
export const GATHER_MS = 3_000;

const SEEN_KEY = 'astera.v2.helpSeenAt';
/** The newest help told on this phone (server time); null: none yet, or a broken entry. */
export function readHelpSeen(): number | null {
  try {
    const at = Number(localStorage.getItem(SEEN_KEY));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch { return null; }
}
export function writeHelpSeen(at: number): void {
  try { localStorage.setItem(SEEN_KEY, String(at)); } catch { /* A blocked store keeps the mark for this visit only. */ }
}

export const unseenHelps = (helps: readonly Help[], seenAt: number): Help[] => helps.filter((h) => h.at > seenAt);

/** "Selin, Mira and 1 more shortened your upgrades by 12m": names in the order they helped, minutes over every building. */
export function helpLine(t: TFunction, locale: string, helps: readonly Help[]): string {
  const names = [...new Set(helps.map((h) => h.name))];
  const told = names.length > 2 ? [...names.slice(0, 2), t('base2.helpNews.more', { count: names.length - 2 })] : names;
  return t(new Set(helps.map((h) => h.building)).size === 1 ? 'base2.helpNews.upgrade' : 'base2.helpNews.upgrades', {
    count: names.length,
    names: new Intl.ListFormat(locale, { type: 'conjunction' }).format(told),
    time: duration(helps.reduce((sum, h) => sum + h.ms, 0) / 60_000),
  });
}
