import { describe, expect, it } from 'vitest';
import { beamRoot, motesOf, renumberRider, seenAt, type Mote, type Rider } from '../src/v2base/siegeFx.js';

/**
 * A BEAM LEAVES THE SHIP THAT FIRES IT (owner 2026-12-31): "ışın başka bir yerde, gemi başka bir yerde". A Colossus burns its
 * arc for 0.8 s while it flies on; every stroke of it starts at the ship's bow as it is now, and ends on the ground it was
 * fired at, where the rules strike.
 */
const fired = { x: 20, y: 30, h: 2.3 };
const at = { x: fired.x, y: fired.y, h: fired.h, yaw: 0, width: 2 };
const sweep = motesOf({ kind: 'SWEEP', by: 'COLOSSUS', from: 3, x0: 20, y0: 30, x1: 20, y1: 22, arc: [-2.1, -0.9], reach: 8, flight: 0.8 }, (idx) => (idx === 3 ? at : undefined));
const gap = (p: readonly number[], q: { x: number; y: number }): number => Math.hypot(p[0]! - q.x, p[1]! - q.y);

describe('a beam rides its ship', () => {
  const beams = sweep.filter((m) => m.reach === 'BEAM');
  it('starts at the bow of a Colossus that has flown on, as near to it as when it fired', () => {
    expect(beams.length).toBeGreaterThan(20);
    const now = { x: 21.5, y: 27.5, h: 2.6 };
    for (const m of beams) {
      const root = beamRoot(m, fired, now);
      expect(gap(root, now)).toBeCloseTo(gap(m.from, fired), 6);
      expect(root[2]).toBeCloseTo(m.from[2] + 0.3, 6);
    }
  });

  it('stays where it was while the ship stands', () => {
    for (const m of beams) expect(beamRoot(m, fired, fired)).toEqual(m.from);
  });

  it('ends where its ship was last seen once that is shot down, and does not jump back', () => {
    const rider: Rider = { idx: 3, ...fired, ends: true };
    const last = { x: 21, y: 28, h: 2.3 };
    expect(seenAt(rider, () => last)).toEqual({ at: last, gone: false });
    expect(seenAt(rider, () => undefined)).toEqual({ at: last, gone: true });
    expect(seenAt({ idx: 4, ...fired, ends: true }, () => undefined)).toMatchObject({ at: fired, gone: true });
  });

  it('keeps to its own ship when the battle numbers its ships anew, and never takes up the one that got its number', () => {
    // The siege begins: the Commander Ship goes on as 5, the number a lost foe had.
    const moved = new Map([[2, 5]]);
    const hero: Rider = { idx: 2, ...fired, ends: true }, foe: Rider = { idx: 5, ...fired, ends: true }, other: Rider = { idx: 1, ...fired, ends: true };
    for (const r of [hero, foe, other]) renumberRider(r, moved);
    const place = (idx: number) => ({ x: idx, y: 0, h: 2 });
    expect(seenAt(hero, place).at.x).toBe(5);
    expect(seenAt(foe, (idx) => (idx < 0 ? undefined : place(idx)))).toMatchObject({ at: fired, gone: true });
    expect(seenAt(other, place).at.x).toBe(1);
  });

  it('what burns on the ground, and a beam that starts at another hull, do not move with it', () => {
    const now = { x: 23, y: 27, h: 2.3 };
    const ground = sweep.filter((m) => m.reach !== 'BEAM');
    expect(ground.length).toBeGreaterThan(0);
    for (const m of ground) expect(beamRoot(m, fired, now)).toBe(m.from);
    const leg: Mote = { ...beams[0]!, from: [27, 30, 2.3] };
    expect(beamRoot(leg, fired, now)).toBe(leg.from);
  });
});
