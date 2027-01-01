/**
 * WHEN THE GAME MAY ASK FOR THE PHONE'S PERMISSION (owner 2026-12-24). Android shows its own question twice at most, so ours
 * goes first and only a yes spends one. Three moments, each once per phone and never two in one visit: the first gift at
 * the end of the onboarding, the first long build or fleet, and the first return to a base that was raided meanwhile.
 */
export type AskMoment = 'welcome' | 'job' | 'fleet' | 'raided';
const STORE = 'astera:push-asked:v2';
/** The question before this one, asked once after a first fleet (2026-12-21). */
const OLD_STORE = 'astera:fleet-push-asked';

/** A long build and a first fleet are one moment. */
const slotOf = (moment: AskMoment): string => (moment === 'fleet' ? 'job' : moment);

function asked(): string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    const slots = Array.isArray(kept) ? kept.filter((slot) => typeof slot === 'string') : [];
    return localStorage.getItem(OLD_STORE) === null ? slots : [...slots, 'job'];
  } catch { return []; }
}

let askedThisVisit = false;
export function newVisit(): void { askedThisVisit = false; }
/** The question for a rating (`v2base/rateAsk.ts`) shares the visit: one of the two, never both. */
export const visitTaken = (): boolean => askedThisVisit;
export function takeVisit(): void { askedThisVisit = true; }

/** Android keeps the page alive for days, so coming back after this long is a new visit (`PushAsk`). */
export const VISIT_GAP_MS = 30 * 60_000;

export const askDue = (moment: AskMoment): boolean => !askedThisVisit && !asked().includes(slotOf(moment));

/** A build this long is worth leaving the game over. */
export const LONG_JOB_MS = 15 * 60_000;

/** What the base has to ask about now, the most telling first. The fleet's moment is the galaxy's. */
export function baseMoment({ gifted, unseenRaids, jobLeftMs }: { gifted: boolean; unseenRaids: number; jobLeftMs: number }): AskMoment | null {
  const now: AskMoment[] = [];
  if (gifted) now.push('welcome');
  if (unseenRaids > 0) now.push('raided');
  if (jobLeftMs >= LONG_JOB_MS) now.push('job');
  return now.find(askDue) ?? null;
}

export function markAsked(moment: AskMoment): void {
  takeVisit();
  try { localStorage.setItem(STORE, JSON.stringify([...new Set([...asked(), slotOf(moment)])])); } catch { /* This visit still remembers. */ }
}
