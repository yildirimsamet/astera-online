import { describe, expect, it } from 'vitest';
import { GRID, applyCommand, settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { turnCarry } from '../src/v2base/carry.js';
import { beginCarry, carriedAt, carryCommand, carryFits, carryTo } from '../src/v2base/carry.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * MOVING A THING AS IN COC (owner 2026-12-03, item 10: no MOVE button, no teleport to a tapped tile, no mode).
 * The chosen thing is dragged by the finger that holds it, keeps its place under the finger, stays inside the land
 * that can be built on, and is where it is let go. Let go where it does not fit, it waits there in red.
 */
const T0 = Date.UTC(2026, 11, 3);
const base = (): BaseDoc => settleDoc(withStarterCollectors(starterBase(T0)), T0);
const at = (doc: BaseDoc, id: string) => doc.placed[id]!;

describe('v2 carrying a building', () => {
  it('keeps the point the finger took it by: a move of two tiles moves it two tiles', () => {
    const doc = base();
    const was = at(doc, 'ref1');
    const c = carryTo(doc, beginCarry(['ref1'], { tx: was.x + 2, ty: was.y }), { tx: was.x + 4, ty: was.y + 1 });
    expect(carriedAt(doc, c)).toEqual([{ id: 'ref1', x: was.x + 2, y: was.y + 1 }]);
  });

  it('stays inside the land that can be built on, however far the finger goes', () => {
    const doc = base();
    const was = at(doc, 'ref1');
    const c = carryTo(doc, beginCarry(['ref1'], { tx: was.x, ty: was.y }), { tx: -50, ty: 400 });
    const [p] = carriedAt(doc, c);
    expect(p?.x).toBe(GRID.buildMin);
    expect(p?.y).toBe(GRID.buildMax - 2);
  });

  it('fits only where the server would let it stand', () => {
    const doc = base();
    const was = at(doc, 'ref1');
    const other = at(doc, 'ext1');
    const start = beginCarry(['ref1'], { tx: was.x, ty: was.y });
    expect(carryFits(doc, start)).toBe(true);
    expect(carryFits(doc, carryTo(doc, start, { tx: other.x, ty: other.y }))).toBe(false);
  });

  it('one thing is a MOVE, the same place is nothing, and a bad place is nothing', () => {
    const doc = base();
    const was = at(doc, 'ref1');
    const other = at(doc, 'ext1');
    const start = beginCarry(['ref1'], { tx: was.x, ty: was.y });
    expect(carryCommand(doc, start)).toBeNull();
    expect(carryCommand(doc, carryTo(doc, start, { tx: other.x, ty: other.y }))).toBeNull();
    const moved = carryTo(doc, beginCarry(['ext1'], { tx: other.x, ty: other.y }), { tx: 28, ty: 14 });
    expect(carryCommand(doc, moved)).toEqual({ kind: 'MOVE', id: 'ext1', x: 28, y: 14 });
    expect(applyCommand(doc, carryCommand(doc, moved)!, T0).ok).toBe(true);
  });

  it('taken again after it was let go in a bad place, it goes on from there', () => {
    const doc = base();
    const was = at(doc, 'ref1');
    const first = carryTo(doc, beginCarry(['ref1'], { tx: was.x, ty: was.y }), { tx: was.x + 3, ty: was.y });
    const again = beginCarry(['ref1'], { tx: was.x + 4, ty: was.y + 1 }, first);
    expect(carriedAt(doc, again)).toEqual([{ id: 'ref1', x: was.x + 3, y: was.y }]);
    expect(carriedAt(doc, carryTo(doc, again, { tx: was.x + 5, ty: was.y + 1 }))).toEqual([{ id: 'ref1', x: was.x + 4, y: was.y }]);
  });

  it('a row moves as one, stops at the edge as one, and is saved in one command', () => {
    const doc = base();
    const two: BaseDoc = { ...doc, placed: { ...doc.placed, ref1: { x: GRID.buildMin, y: 10 }, ext1: { x: GRID.buildMin + 3, y: 10 } } };
    const start = beginCarry(['ref1', 'ext1'], { tx: 10, ty: 10 });
    const left = carryTo(two, start, { tx: 0, ty: 13 });
    expect(carriedAt(two, left)).toEqual([{ id: 'ref1', x: GRID.buildMin, y: 13 }, { id: 'ext1', x: GRID.buildMin + 3, y: 13 }]);
    const cmd = carryCommand(two, carryTo(two, start, { tx: 10, ty: 9 }));
    expect(cmd).toEqual({ kind: 'LAYOUT', moves: [{ id: 'ref1', x: GRID.buildMin, y: 9 }, { id: 'ext1', x: GRID.buildMin + 3, y: 9 }] });
  });

  // Owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum": a rectangle being carried turns a quarter about its middle.
  describe('turning a rectangle', () => {
    const withHangar = (): BaseDoc => {
      const r = applyCommand(base(), { kind: 'PLACE', type: 'FLEET_HANGAR', x: 9, y: 4 }, T0);
      if (!r.ok) throw new Error(r.code);
      return r.doc;
    };
    const hangarOf = (doc: BaseDoc) => doc.econ.buildings.find((b) => b.type === 'FLEET_HANGAR')!.id;

    it('turns about its middle, is saved as a MOVE with its turn, and turned back it is nothing', () => {
      const doc = withHangar();
      const id = hangarOf(doc);
      const turned = turnCarry(doc, beginCarry([id], { tx: 10, ty: 5 }));
      expect(carriedAt(doc, turned)).toEqual([{ id, x: 9, y: 4, turned: true }]);
      expect(carryCommand(doc, turned)).toEqual({ kind: 'MOVE', id, x: 9, y: 4, turned: true });
      expect(carryCommand(doc, turnCarry(doc, turned))).toBeNull();
    });

    it('near the edge a turned one is kept inside the land', () => {
      const doc = withHangar();
      const id = hangarOf(doc);
      const c = carryTo(doc, beginCarry([id], { tx: 10, ty: 5 }), { tx: 10, ty: -40 });
      expect(carriedAt(doc, c)).toEqual([{ id, x: 9, y: GRID.buildMin }]);
      expect(carriedAt(doc, turnCarry(doc, c))).toEqual([{ id, x: 9, y: GRID.buildMin, turned: true }]);
      const far = carryTo(doc, beginCarry([id], { tx: 10, ty: 5 }), { tx: 10, ty: 400 });
      expect(carriedAt(doc, turnCarry(doc, far))).toEqual([{ id, x: 9, y: GRID.buildMax - 3, turned: true }]);
    });

    it('only one rectangle turns: a square or a row does not', () => {
      const doc = withHangar();
      const square = beginCarry(['ref1'], { tx: 25, ty: 17 });
      expect(turnCarry(doc, square)).toBe(square);
      const row = beginCarry([hangarOf(doc), 'ref1'], { tx: 25, ty: 17 });
      expect(turnCarry(doc, row)).toBe(row);
    });
  });
});
