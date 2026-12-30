import type { Weight } from '../lib/haptics.js';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { heftOf } from './siegeFx.js';
import type { SiegeMoment } from './siegeView.js';

/** My ships lost are felt at most this often (s): a crowd of losses must never buzz on (review E3). */
export const LOSS_FELT_GAP_S = 0.8;

/**
 * What a frame's moments give the hand (review E3; HP-01/HP-03): a building's fall knocks (the Command Center's
 * hardest), one of my ships lost taps if none was felt for `LOSS_FELT_GAP_S`; shots and hits are never felt.
 */
export function battleHaptic(moments: readonly SiegeMoment[], sinceLossFelt: number): 'quake' | 'tap' | null {
  if (moments.some((m) => (m.kind === 'FALL' && m.by === 'COMMAND_CENTER') || (m.kind === 'LOSS' && m.commander === true))) return 'quake';
  return moments.some((m) => m.kind === 'FALL' || m.kind === 'HERO_ACTIVE' || m.kind === 'HERO_SHOCK' || (m.kind === 'LOSS' && m.foe === false && sinceLossFelt >= LOSS_FELT_GAP_S)) ? 'tap' : null;
}

/** Heavy hulls set down in a row are felt at most this often (s). */
export const LAND_FELT_GAP_S = 0.35;
/** A heavy hull set down in the line-up knocks as it touches down (owner 2026-12-22); a light one is only heard. */
export const landHaptic = (moments: readonly SiegeMoment[], sinceLandFelt: number): Weight | null => (
  sinceLandFelt >= LAND_FELT_GAP_S && moments.some((m) => m.kind === 'LAND' && SHIP_TYPES.some((t) => t === m.by && heftOf(t) === 'HEAVY')) ? 'thunk' : null);
