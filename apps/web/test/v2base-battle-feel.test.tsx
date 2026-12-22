import { act, renderHook } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MEYDAN, fieldToWorld, sampleKm5Base, sampleShips } from '@astera/rules/siege2d';
import { playSound } from '../src/lib/sound.js';
import { chooseSide, confirmSide, scoutSession } from '../src/v2base/liveRaid.js';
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
