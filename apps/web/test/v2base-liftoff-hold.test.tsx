import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { sampleKm5Base, sampleShips } from '@astera/rules/siege2d';
import { LAST_KILL } from '../src/v2base/battleTime.js';
import { useBattleShot, useLiftoffShot } from '../src/v2base/battleShot.js';
import type { Focus } from '../src/v2base/CameraRig.js';
import { advanceLive, beginBattle, chooseSide, endBattle, scoutSession } from '../src/v2base/liveRaid.js';
import { rocketSpotOf } from '../src/v2base/rocket.js';
import { FIELD } from '../src/v2base/terrain.js';
import { FIELD_HOLD_MS, LIFTOFF_HOLD_MS, useLiftoffHold } from '../src/v2base/useLiftoffHold.js';
import { commitWhole } from './wholeFleet.js';

/** THE RESULT WAITS FOR THE ROCKET (owner 2026-12-05): the end screen shows only after the rocket has had time to lift off. */
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('useLiftoffHold', () => {
  it('is false until the battle has been over for the whole hold, then true', () => {
    const { result, rerender } = renderHook(({ over }) => useLiftoffHold(over), { initialProps: { over: false } });
    expect(result.current).toBe(false);
    rerender({ over: true });
    act(() => { vi.advanceTimersByTime(LIFTOFF_HOLD_MS - 1); });
    expect(result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(2); });
    expect(result.current).toBe(true);
  });

  it('a battle that ended on the field has no rocket to wait for: the last blast is seen, then the result (owner 2026-12-22)', () => {
    expect(FIELD_HOLD_MS).toBeLessThan(LIFTOFF_HOLD_MS / 2);
    const { result, rerender } = renderHook(({ over }) => useLiftoffHold(over, null), { initialProps: { over: false } });
    rerender({ over: true });
    act(() => { vi.advanceTimersByTime(FIELD_HOLD_MS - 1); });
    expect(result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(2); });
    expect(result.current).toBe(true);
  });

  it('starts over when a new battle begins', () => {
    const { result, rerender } = renderHook(({ over }) => useLiftoffHold(over), { initialProps: { over: true } });
    act(() => { vi.advanceTimersByTime(LIFTOFF_HOLD_MS + 5); });
    expect(result.current).toBe(true);
    rerender({ over: false });
    expect(result.current).toBe(false);
  });
});

/** THE CAMERA GOES TO THE ROCKET (owner 2026-12-22): once, as it lifts off, and stays there while it climbs away. */
describe('useLiftoffShot', () => {
  const siege = () => {
    const layout = sampleKm5Base();
    const s = scoutSession({ raidId: 'r', layout, fleet: sampleShips('SNIPER', 1, 4) });
    chooseSide(s, 'E');
    commitWhole(s);
    beginBattle(s, { seed: 7, layout, garrisons: [], formation: 'STANDARD' });
    for (let i = 0; i < 600 && s.battle!.phase === 'FIELD'; i++) advanceLive(s, 1000 / 30);
    expect(s.battle!.phase).toBe('SIEGE');
    return s;
  };
  const LAST_BLAST_MS = LAST_KILL.seconds * 1000;

  it('aims at the rocket once, after the last blast has played slowly, and never again', () => {
    const s = siege();
    const aim = vi.fn<(focus: Focus) => void>();
    const { rerender } = renderHook(({ over }) => {
      const shoot = useBattleShot(() => s, aim);
      useLiftoffShot(over, shoot);
    }, { initialProps: { over: false } });
    act(() => { vi.advanceTimersByTime(5000); });
    expect(aim).not.toHaveBeenCalled();
    endBattle(s);
    rerender({ over: true });
    act(() => { vi.advanceTimersByTime(LAST_BLAST_MS - 1); });
    expect(aim).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2); });
    const spot = rocketSpotOf('E');
    expect(aim).toHaveBeenCalledTimes(1);
    expect(aim.mock.calls[0]![0]).toMatchObject({ x: spot.x - FIELD, z: spot.y - FIELD });
    act(() => { vi.advanceTimersByTime(10_000); });
    rerender({ over: true });
    expect(aim).toHaveBeenCalledTimes(1);
  });

  it('is there well before the rocket has left the picture', () => {
    expect(LAST_BLAST_MS).toBeLessThan(LIFTOFF_HOLD_MS / 4);
  });

  it('a siege shot still on its way when the battle is given up no longer pulls the camera off the rocket', () => {
    const s = siege();
    const aim = vi.fn<(focus: Focus) => void>();
    const { result } = renderHook(() => useBattleShot(() => s, aim));
    act(() => { result.current('SIEGE'); });
    expect(aim).toHaveBeenCalledTimes(1);
    endBattle(s);
    act(() => { result.current('SIEGE'); });
    expect(aim).toHaveBeenCalledTimes(1);
  });

  it('every screen a battle ends on calls it, the replay at the battle\'s own pace by then', () => {
    for (const file of ['LiveRaidScreen', 'PracticeRaidScreen', 'ReplayScreen']) expect(readFileSync(`src/v2base/${file}.tsx`, 'utf8'), file).toContain('useLiftoffShot(');
    expect(readFileSync('src/v2base/ReplayScreen.tsx', 'utf8')).toContain('done ? 1 : Number(speed)');
  });
});
