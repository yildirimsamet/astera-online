import type { RaidLogEntry } from '../api/v2Schemas.js';
import { takeVisit, visitTaken } from '../lib/pushAsk.js';
import { readCrashes } from '../shell/crashReport.js';
import { attackWon } from './outcome.js';

/**
 * WHEN THE GAME MAY ASK FOR A RATING ON GOOGLE PLAY (owner 2027-01-01). Google forbids a question about the player's opinion
 * before its stars, and forbids sending only the happy ones there; it asks for the best moment instead. So only the moment
 * is chosen: a three-star win just fought, on a day nothing went wrong. Whoever is asked goes to the same store page.
 * The numbers are starting points, not measured on our players.
 */
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** The joy of a win is this fresh. */
const FRESH_MS = HOUR_MS / 4;
const WINS_FIRST = 3;
/** The server's log holds this many battles and the day's own (`LOG_SIZE`): full, it may no longer reach back to another day. */
const LOG_FULL = 20;
/** A crash is remembered longer than a loss: one app that waited a week after a crash measured a better average (Phiture). */
const CRASH_QUIET_MS = 7 * DAY_MS;
export const RATE_GAP_MS = 60 * DAY_MS;
export const RATE_MAX = 3;

const STORE = 'astera:rate-ask:v1';
const PAYMENT_STORE = 'astera:payment-failed';

/** `went`: the player opened the store page. The store does not say what was done there. */
interface Kept { asked: number; at: number; went: boolean }
function kept(): Kept {
  const none: Kept = { asked: 0, at: 0, went: false };
  try {
    const read: unknown = JSON.parse(localStorage.getItem(STORE) ?? 'null');
    if (typeof read !== 'object' || read === null) return none;
    return {
      asked: 'asked' in read && typeof read.asked === 'number' ? read.asked : 0,
      at: 'at' in read && typeof read.at === 'number' ? read.at : 0,
      went: 'went' in read && read.went === true,
    };
  } catch { return none; }
}
function keep(next: Kept): void {
  try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* This visit still remembers. */ }
}
export function markRateAsked(now: number): void {
  takeVisit();
  const was = kept();
  keep({ ...was, asked: was.asked + 1, at: now });
}
export function markRateWent(): void { keep({ ...kept(), went: true }); }

/** The store refused a payment: no day to ask for a rating. */
export function markPaymentFailed(now: number): void {
  try { localStorage.setItem(PAYMENT_STORE, String(now)); } catch { /* A blocked store only means the day counts as any other. */ }
}
function paymentFailedAt(): number {
  try { return Number(localStorage.getItem(PAYMENT_STORE)) || 0; } catch { return 0; }
}

const at = (e: { resolvedAt: string }): number => Date.parse(e.resolvedAt);
const sameDay = (a: number, b: number): boolean => new Date(a).toDateString() === new Date(b).toDateString();
const attacks = (log: readonly RaidLogEntry[]): RaidLogEntry[] => log.filter((e) => e.role === 'ATTACKER' && e.status === 'RESOLVED');

/** Whether now is the moment, by the battle log and what this phone remembers. */
export function rateDue(log: readonly RaidLogEntry[], now: number): boolean {
  const fought = log.filter((e) => e.status === 'RESOLVED').sort((a, b) => at(b) - at(a));
  const last = fought[0];
  if (last?.role !== 'ATTACKER' || last.result?.stars !== 3 || last.result.auto === true || now - at(last) > FRESH_MS) return false;
  const mine = attacks(log);
  if (mine.filter((e) => attackWon(e.result)).length < WINS_FIRST) return false;
  if (fought.length < LOG_FULL && !fought.some((e) => !sameDay(at(e), now))) return false;
  if (mine.some((e) => !attackWon(e.result) && sameDay(at(e), now)) || sameDay(paymentFailedAt(), now)) return false;
  if (visitTaken()) return false;
  const { asked, at: askedAt, went } = kept();
  if (went || asked >= RATE_MAX || now - askedAt < RATE_GAP_MS) return false;
  return !readCrashes().some((crash) => now - Date.parse(crash.at) < CRASH_QUIET_MS);
}

/** The commander's own wins in the log, and all the resources those brought home. */
export function rateFigures(log: readonly RaidLogEntry[]): { wins: number; loot: number } {
  const wins = attacks(log).filter((e) => attackWon(e.result));
  return { wins: wins.length, loot: wins.reduce((n, { result }) => n + (result?.loot?.ALLOY ?? 0) + (result?.loot?.CRYSTAL ?? 0) + (result?.loot?.DEUTERIUM ?? 0), 0) };
}
