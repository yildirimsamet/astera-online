import { act, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MEYDAN, fieldToWorld, sampleKm5Base, sampleShips } from '@astera/rules/siege2d';
import { playSound } from '../src/lib/sound.js';
import { battleSprites, chosenRings } from '../src/v2base/battleView.js';
import { chooseSide, confirmSide, moveChosen, scoutSession, tapShip } from '../src/v2base/liveRaid.js';
import { FIELD } from '../src/v2base/terrain.js';
import { useBattleTouch } from '../src/v2base/useBattleTouch.js';

/**
 * EVERY TOUCH OF THE BATTLE IS HEARD (owner 2026-12-22, GF-01/GF-03). The touches shared one sound key, and a key is
 * heard once a minute: of a whole line-up only the first ship set down made a sound.
 */
vi.mock('../src/lib/sound.js', async (real) => ({ ...await real<object>(), playSound: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
beforeEach(() => { vi.mocked(playSound).mockClear(); });

describe('the line-up by finger', () => {
  it('sounds for each ship set down, by a tap or a held finger', () => {
    const s = scoutSession({ raidId: 'r', layout: sampleKm5Base(), fleet: sampleShips('SNIPER', 1, 4) });
    chooseSide(s, 'S');
    confirmSide(s);
    const { result } = renderHook(() => useBattleTouch(() => s, () => undefined));
    const at = (x: number) => {
      const p = fieldToWorld('S', x, MEYDAN.depth - MEYDAN.deploy / 2);
      return { wx: p.x - FIELD, wz: p.y - FIELD, sx: 0, sy: 0, eye: { x: p.x - FIELD, y: 100, z: p.y - FIELD } };
    };
    act(() => { result.current.hands.tap?.(at(10)); result.current.hands.tap?.(at(20)); result.current.hands.stream?.(at(30)); });
    expect(s.places.filter((p) => p !== null)).toHaveLength(3);
    expect(vi.mocked(playSound).mock.calls).toEqual([['tick'], ['tick'], ['tick']]);
  });

  /** Design audit A8: the card went out of hand on the hatched strip and nothing said why. */
  it('a tap where no ship goes, with a card in hand, says why once and asks the strip to show itself', () => {
    const s = scoutSession({ raidId: 'r', layout: sampleKm5Base(), fleet: sampleShips('SNIPER', 1, 4) });
    chooseSide(s, 'S');
    confirmSide(s);
    const told = vi.fn();
    const { result } = renderHook(() => useBattleTouch(() => s, told));
    const band = fieldToWorld('S', 20, MEYDAN.deploy + 3);
    const at = { wx: band.x - FIELD, wz: band.y - FIELD, sx: 0, sy: 0, eye: { x: band.x - FIELD, y: 100, z: band.y - FIELD } };
    act(() => { result.current.hands.tap?.(at); });
    expect(result.current.word?.text).toBe('base2.refuse.NOT_HERE');
    expect(s.stripAsked).toBe(1);
    expect(vi.mocked(playSound).mock.calls).toEqual([['refuse']]);
    // The card is let go as before (owner 2026-12-18), and the screen hears of it.
    expect(s.chosenType).toBeNull();
    expect(told).toHaveBeenCalledWith({ did: 'CLEARED' });
    // No card in hand: nothing was refused.
    act(() => { result.current.hands.tap?.(at); });
    expect(s.stripAsked).toBe(1);
  });

  /** Owner 2026-12-27: "hep elimin altında olmalı ancak bırakılamayacak bir noktada isem kırmızı şekilde uyarmalı". */
  it('a placed ship stays under the finger over the others, red there, and goes back to its last good place when let go', () => {
    const s = scoutSession({ raidId: 'r', layout: sampleKm5Base(), fleet: sampleShips('SNIPER', 1, 3) });
    chooseSide(s, 'S');
    confirmSide(s);
    const deep = MEYDAN.depth - MEYDAN.deploy / 2;
    s.places = [{ x: 10, y: deep }, { x: 20, y: deep }, { x: 30, y: deep }];
    tapShip(s, 0);
    const { result } = renderHook(() => useBattleTouch(() => s, () => undefined));
    // The eye straight above the place: every height is seen at the same tile.
    const at = (x: number) => {
      const p = fieldToWorld('S', x, deep);
      return { wx: p.x - FIELD, wz: p.y - FIELD, sx: 0, sy: 0, eye: { x: p.x - FIELD, y: 100, z: p.y - FIELD } };
    };
    const ship = () => battleSprites(s).find((u) => u.idx === 0)!;
    const drag = (x: number) => { act(() => { result.current.hands.drag?.(at(x)); }); return ship(); };
    act(() => { expect(result.current.hands.grip?.(at(10))).toBe(true); });
    for (const [x, barred] of [[14, false], [19.5, true], [20.5, true], [25, false], [30, true]] as const) {
      const u = drag(x), under = fieldToWorld('S', x, deep);
      expect(u.x, String(x)).toBeCloseTo(under.x, 6);
      expect(u.y, String(x)).toBeCloseTo(under.y, 6);
      expect(u.barred === true, String(x)).toBe(barred);
      expect(u.held === true, 'carried over the ship under it, not inside it').toBe(barred);
      expect(chosenRings(s).length, 'no ring promises a place it cannot have').toBe(barred ? 0 : 1);
      expect(battleSprites(s).filter((o) => o.team === 'ATTACK'), 'the others stand still').toHaveLength(3);
    }
    act(() => { result.current.hands.drop?.(at(30)); });
    expect(ship()).toMatchObject(fieldToWorld('S', 25, deep));
    expect(ship().barred).toBeUndefined();
  });

  it('a ship that lines up cloaked is red too where it cannot stand: the cloak would hide the warning', () => {
    const s = scoutSession({ raidId: 'r', layout: sampleKm5Base(), fleet: sampleShips('ASSASSIN', 1, 2) });
    chooseSide(s, 'S');
    confirmSide(s);
    const deep = MEYDAN.depth - MEYDAN.deploy / 2;
    s.places = [{ x: 10, y: deep }, { x: 20, y: deep }];
    expect(battleSprites(s)[0]).toMatchObject({ faded: true });
    expect(moveChosen(s, 0, 19.5, deep)).toBe(false);
    expect(battleSprites(s).find((u) => u.idx === 0)).toMatchObject({ barred: true, faded: false });
    // The card's ship in the hand, the same.
    s.dragged = null;
    s.places = [{ x: 10, y: deep }, null];
    s.held = { ship: 'ASSASSIN', x: 20, y: 5, ok: false };
    expect(battleSprites(s).find((u) => u.held)).toMatchObject({ barred: true, faded: false });
    s.held = { ship: 'ASSASSIN', x: 20, y: deep, ok: true };
    expect(battleSprites(s).find((u) => u.held)).toMatchObject({ faded: true });
  });

  it('no battle touch shares a once-a-minute key, dragged from a card included', () => {
    for (const file of ['useBattleTouch.ts', 'formationDrag.tsx']) expect(readFileSync(`src/v2base/${file}`, 'utf8'), file).not.toContain("key: 'battle-touch'");
  });
});

describe('the end of a battle', () => {
  it('is told by the result screen alone, which knows a win from a loss: no fanfare over a defeat', () => {
    for (const file of ['LiveRaidScreen.tsx', 'PracticeRaidScreen.tsx']) expect(readFileSync(`src/v2base/${file}`, 'utf8'), file).not.toContain("playSound('rankup')");
    const card = readFileSync('src/game-ui/BattleResult.tsx', 'utf8');
    expect(card).toContain("tone === 'win' ? 'rankup' : 'refuse'");
  });
});
