import { describe, expect, it } from 'vitest';
import { LAND } from '../src/v2base/moonLand.js';
import { WRECK_S, pieceAt, wreckPieces } from '../src/v2base/wreckPieces.js';

/**
 * A lost ship leaves its wreck on the floor (review 2026-12-15 C4): before, the field was bare 30 s into a battle, as if
 * nothing had died. Its torn pieces fall from where it flew, lie where they land for a while, then sink out.
 */
describe('v2 battle: a lost ship\'s wreck', () => {
  const pieces = wreckPieces(4, 6, 2.3, 1.5);

  it('breaks into a few pieces, starting where the ship flew', () => {
    expect(pieces.length).toBeGreaterThanOrEqual(3);
    expect(pieces.length).toBeLessThanOrEqual(5);
    for (const p of pieces) expect(pieceAt(p, 0)).toMatchObject({ x: 4, y: 2.3, z: 6 });
  });

  it('falls, lands on the floor and lies there, each in its own place', () => {
    for (const p of pieces) {
      const lying = pieceAt(p, 3);
      expect(lying.y).toBeCloseTo(pieceAt(p, 5).y, 6);
      expect(lying.y).toBeLessThan(0.2);
      expect(lying.x).toBeCloseTo(pieceAt(p, 5).x, 6);
      expect(Math.hypot(lying.x - 4, lying.z - 6)).toBeGreaterThan(0.2);
      expect(Math.hypot(lying.x - 4, lying.z - 6)).toBeLessThan(3);
    }
    const spots = pieces.map((p) => pieceAt(p, 3));
    expect(new Set(spots.map((s) => `${s.x.toFixed(2)},${s.z.toFixed(2)}`)).size).toBe(pieces.length);
  });

  it('lost over the sunken road, its pieces lie down on the road, not in the air over it', () => {
    for (const p of wreckPieces(10, 22, 2.3, 1)) {
      expect(pieceAt(p, 0).y).toBe(2.3);
      expect(pieceAt(p, 4).y).toBeCloseTo(LAND.level + 0.06, 6);
      expect(pieceAt(p, p.land).y).toBeCloseTo(pieceAt(p, 4).y, 1);
      expect(pieceAt(p, WRECK_S - 0.1).y).toBeLessThan(LAND.level);
    }
  });

  it('stays for several seconds, then sinks out and is gone', () => {
    expect(WRECK_S).toBeGreaterThanOrEqual(6);
    for (const p of pieces) {
      expect(pieceAt(p, WRECK_S - 1.5).gone).toBe(false);
      expect(pieceAt(p, WRECK_S - 0.1).y).toBeLessThan(pieceAt(p, 3).y);
      expect(pieceAt(p, WRECK_S).gone).toBe(true);
    }
  });

  it('a bigger hull leaves bigger pieces', () => {
    const big = wreckPieces(4, 6, 2.3, 1.5).reduce((a, p) => a + p.size, 0);
    const small = wreckPieces(4, 6, 2.3, 0.56).reduce((a, p) => a + p.size, 0);
    expect(big).toBeGreaterThan(small);
  });
});
