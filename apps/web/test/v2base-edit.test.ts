import { describe, expect, it } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { draftMoves, editedDoc, layoutTrouble } from '../src/v2base/editModel.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * v2 comparison row 20 (CoC's "edit layout"). In the layout editor things move on the phone only
 * (a draft), may stand on each other for a while (so two can trade places), and are saved together
 * in one LAYOUT command; what overlaps or stands outside is named until it is fixed.
 */
const T0 = Date.UTC(2026, 11, 3);
const base = (): BaseDoc => settleDoc(withStarterCollectors(starterBase(T0)), T0);

describe('v2 layout editor', () => {
  it('draws the base with the draft positions', () => {
    const d = editedDoc(base(), { ref1: { x: 24, y: 22 } });
    expect(d.placed.ref1).toEqual({ x: 24, y: 22 });
    expect(d.placed.cc).toEqual(base().placed.cc);
  });

  it('names every thing in trouble: both sides of an overlap', () => {
    expect(layoutTrouble(base(), {})).toEqual(new Set());
    expect(layoutTrouble(base(), { ref1: { x: 24, y: 22 } })).toEqual(new Set(['ref1', 'ext1']));
    expect(layoutTrouble(base(), { ref1: { x: 24, y: 22 }, ext1: { x: 24, y: 16 } })).toEqual(new Set());
  });

  it('saves only what moved', () => {
    const at = base().placed.ref1!;
    expect(draftMoves(base(), { ref1: { x: at.x, y: at.y }, ext1: { x: 24, y: 16 } })).toEqual([{ id: 'ext1', x: 24, y: 16 }]);
    expect(draftMoves(base(), {})).toEqual([]);
  });

  // Owner 2026-12-11: a turned rectangle dragged in the editor keeps its turn.
  it('keeps a turned rectangle turned when the draft moves it', () => {
    const doc: BaseDoc = { ...base(), placed: { ...base().placed, ref1: { x: 24, y: 16, turned: true } } };
    expect(editedDoc(doc, { ref1: { x: 9, y: 4 } }).placed.ref1).toEqual({ x: 9, y: 4, turned: true });
    expect(draftMoves(doc, { ref1: { x: 9, y: 4 } })).toEqual([{ id: 'ref1', x: 9, y: 4, turned: true }]);
  });
});
