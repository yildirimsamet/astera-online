import type { Weight } from '../lib/haptics.js';
import type { SiegeMoment } from './siegeView.js';

/** My ships lost are felt at most this often (s): a crowd of losses must never buzz on (review E3). */
export const LOSS_FELT_GAP_S = 0.8;

const STRENGTH: Record<'thunk' | 'tap', number> = { thunk: 2, tap: 1 };

/**
 * What a frame's moments give the hand (review E3; HP-01/HP-03): a building's fall knocks (the Command Center's
 * hardest), one of my ships lost taps if none was felt for `LOSS_FELT_GAP_S`; shots and hits are never felt.
 */
export function battleHaptic(moments: readonly SiegeMoment[], sinceLossFelt: number): 'thunk' | 'tap' | null {
  let best: 'thunk' | 'tap' | null = null;
  const take = (w: 'thunk' | 'tap') => { if (!best || STRENGTH[w] > STRENGTH[best]) best = w; };
  for (const m of moments) {
    if (m.kind === 'FALL') take(m.by === 'COMMAND_CENTER' ? 'thunk' : 'tap');
    else if (m.kind === 'LOSS' && m.foe === false && sinceLossFelt >= LOSS_FELT_GAP_S) take('tap');
  }
  return best;
}

/** A star won is felt as a commit. */
export const starHaptic = (was: number, now: number): Weight | null => (now > was ? 'commit' : null);
