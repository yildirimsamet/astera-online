import type { BattleShare } from '../../api/battleShareSchemas.js';

/** LINK: X was opened with a film, posted or not, and no link has come back. CHECKING: the day is over, the server has yet to look. */
export type ShareState = 'OPEN' | 'LINK' | 'WAITING' | 'CHECKING' | 'LOST' | 'DONE';

/** `sent`: this phone opened X with a battle (`sentPost.ts`). */
export function shareState(share: BattleShare, sent: boolean, now: number): ShareState {
  // An earlier week's post may still wait while this week is open: the open one is acted on.
  if (share.waiting && !share.open) return now < share.waiting.dueAt.getTime() ? 'WAITING' : 'CHECKING';
  if (!share.open) return 'DONE';
  if (sent) return 'LINK';
  return share.lost ? 'LOST' : 'OPEN';
}

/** SHARED: the post is out and this week pays nothing more, so its link is not asked for. */
export type StudioStep = 'FILMING' | 'FAILED' | 'READY' | 'SENDING' | 'LINK' | 'CHECKING' | 'WAITING' | 'SHARED';
export interface Studio {
  step: StudioStep;
  film: Blob | null;
  /** Why the last try did not go through: the server's code, or no app opened. */
  problem: string | null;
}
export type StudioEvent =
  | { kind: 'FILMED'; film: Blob | null } | { kind: 'AGAIN' }
  | { kind: 'SEND' } | { kind: 'OPENED'; reward: boolean } | { kind: 'NOT_OPENED' } | { kind: 'BACK' } | { kind: 'FILM' }
  | { kind: 'VISIT' } | { kind: 'HAND_IN' } | { kind: 'TAKEN' } | { kind: 'REFUSED'; code: string };

/** Where the studio opens: on a battle to film, or on a post whose link is still to come. */
export const STUDIO = {
  film: { step: 'FILMING', film: null, problem: null },
  link: { step: 'LINK', film: null, problem: null },
} as const satisfies Record<string, Studio>;

/** The studio's next state. An event its step does not know changes nothing: a second press, an answer that came late. */
export function studioNext(now: Studio, event: StudioEvent): Studio {
  switch (event.kind) {
    case 'FILMED': return now.step === 'FILMING' ? { step: event.film ? 'READY' : 'FAILED', film: event.film, problem: null } : now;
    case 'AGAIN': return now.step === 'FAILED' ? STUDIO.film : now;
    case 'SEND': return now.step === 'READY' ? { ...now, step: 'SENDING', problem: null } : now;
    case 'OPENED': return now.step === 'SENDING' ? { ...now, step: event.reward ? 'LINK' : 'SHARED' } : now;
    case 'NOT_OPENED': return now.step === 'SENDING' ? { ...now, step: 'READY', problem: 'NOT_OPENED' } : now;
    case 'BACK': return (now.step === 'LINK' || now.step === 'SHARED') && now.film ? { ...now, step: 'READY', problem: null } : now;
    case 'FILM': return now.step === 'LINK' ? STUDIO.film : now;
    // Off to X again: what was wrong has been read.
    case 'VISIT': return now.step === 'LINK' ? { ...now, problem: null } : now;
    case 'HAND_IN': return now.step === 'LINK' ? { ...now, step: 'CHECKING', problem: null } : now;
    case 'TAKEN': return now.step === 'CHECKING' ? { ...now, step: 'WAITING' } : now;
    case 'REFUSED': return now.step === 'CHECKING' ? { ...now, step: 'LINK', problem: event.code } : now;
  }
}
