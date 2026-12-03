import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArrivalCurtain, SCENE_HOLD_MS, SCENE_SETTLE_MS, useSettled } from '../src/v2base/sceneReady.js';

/**
 * When the arrival curtain may part: the field's pictures have stopped loading for a moment (one
 * load can start the next), and never later than the hold limit, so a stuck picture cannot keep
 * the battle covered.
 */
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useSettled', () => {
  it('is ready once loading has stayed quiet for the settle time', () => {
    const { result } = renderHook(({ active }) => useSettled(active), { initialProps: { active: false } });
    expect(result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    expect(result.current).toBe(true);
  });

  it('waits again when a new load starts before it settles', () => {
    const { result, rerender } = renderHook(({ active }) => useSettled(active), { initialProps: { active: false } });
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS - 50); });
    rerender({ active: true });
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current).toBe(false);
    rerender({ active: false });
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS - 1); });
    expect(result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current).toBe(true);
  });

  it('gives up waiting at the hold limit', () => {
    const { result } = renderHook(({ active }) => useSettled(active), { initialProps: { active: true } });
    act(() => { vi.advanceTimersByTime(SCENE_HOLD_MS - 1); });
    expect(result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current).toBe(true);
  });

  it('stays ready when a later load starts', () => {
    const { result, rerender } = renderHook(({ active }) => useSettled(active), { initialProps: { active: false } });
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    rerender({ active: true });
    expect(result.current).toBe(true);
  });
});

describe('ArrivalCurtain', () => {
  it('parts once nothing is loading and says so once, so the scout clock starts when the base is seen', () => {
    const onReady = vi.fn();
    const { container, rerender } = render(<ArrivalCurtain onReady={onReady} />);
    expect(container.querySelector('.gk-curtain')?.getAttribute('data-open')).toBe('false');
    expect(onReady).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    expect(container.querySelector('.gk-curtain')?.getAttribute('data-open')).toBe('true');
    rerender(<ArrivalCurtain onReady={onReady} />);
    expect(onReady).toHaveBeenCalledTimes(1);
  });
});
