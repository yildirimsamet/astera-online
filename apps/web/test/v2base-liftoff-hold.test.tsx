import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIFTOFF_HOLD_MS, useLiftoffHold } from '../src/v2base/useLiftoffHold.js';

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

  it('starts over when a new battle begins', () => {
    const { result, rerender } = renderHook(({ over }) => useLiftoffHold(over), { initialProps: { over: true } });
    act(() => { vi.advanceTimersByTime(LIFTOFF_HOLD_MS + 5); });
    expect(result.current).toBe(true);
    rerender({ over: false });
    expect(result.current).toBe(false);
  });
});
