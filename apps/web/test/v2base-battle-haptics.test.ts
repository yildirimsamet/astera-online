import { describe, expect, it } from 'vitest';
import { LOSS_FELT_GAP_S, battleHaptic, starHaptic } from '../src/v2base/battleHaptics.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * WHAT THE HAND FEELS IN A BATTLE (review E3, 2026-12-15; handbook HP-01/HP-03: haptics mark what matters, never a
 * buzz for every shot). A building's fall, one of my ships lost (at most every so often), a star won.
 */
const m = (kind: SiegeMoment['kind'], extra: Partial<SiegeMoment> = {}): SiegeMoment => ({ kind, x0: 0, y0: 0, x1: 0, y1: 0, ...extra });

describe('battle haptics', () => {
  it('a fall knocks; the Command Center\'s hardest', () => {
    expect(battleHaptic([m('FALL', { by: 'COMMAND_CENTER' })], Infinity)).toBe('thunk');
    expect(battleHaptic([m('FALL', { by: 'BASTION' })], Infinity)).toBe('tap');
  });

  it('one of my ships lost taps, a foe lost does not', () => {
    expect(battleHaptic([m('LOSS', { by: 'HUNTER', foe: false })], Infinity)).toBe('tap');
    expect(battleHaptic([m('LOSS', { by: 'HUNTER', foe: true })], Infinity)).toBeNull();
  });

  it(`my losses tap at most once every ${LOSS_FELT_GAP_S} s, so a crowd of them never buzzes on`, () => {
    expect(battleHaptic([m('LOSS', { by: 'HUNTER', foe: false })], LOSS_FELT_GAP_S - 0.01)).toBeNull();
    expect(battleHaptic([m('LOSS', { by: 'HUNTER', foe: false })], LOSS_FELT_GAP_S)).toBe('tap');
  });

  it('the strongest of a frame wins; shots and hits are never felt', () => {
    expect(battleHaptic([m('LOSS', { by: 'HUNTER', foe: false }), m('FALL', { by: 'COMMAND_CENTER' })], Infinity)).toBe('thunk');
    expect(battleHaptic([m('SHOT'), m('BLOW'), m('HIT'), m('HURT')], Infinity)).toBeNull();
  });

  it('a star won commits; none new, nothing', () => {
    expect(starHaptic(0, 1)).toBe('commit');
    expect(starHaptic(1, 1)).toBeNull();
    expect(starHaptic(2, 1)).toBeNull();
  });
});
