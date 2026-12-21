import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyCommand, starterBase } from '@astera/rules/base2d';
import { useCleared } from '../src/v2base/useCleared.js';
import { useRaised } from '../src/v2base/useRaised.js';
import { withStarterCollectors } from './starterCollectors';

vi.mock('../src/lib/sound.js', () => ({ playSound: vi.fn() }));
vi.mock('../src/lib/haptics.js', () => ({ haptic: vi.fn() }));

// V-12 (review 2026-12-11): timers in useCleared and useRaised must be cleaned up on unmount without cancelling across 1s ticks.
describe('v2 base transient celebration timers (V-12)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  it('clears pending useCleared timeout on unmount and still expires across moment ticks while mounted', () => {
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const t0 = Date.UTC(2026, 11, 2);
    const start = withStarterCollectors(starterBase(t0));
    const ob = start.obstacles[0]!;
    const clearing = applyCommand(start, { kind: 'CLEAR', id: ob.id }, t0);
    if (!clearing.ok) throw new Error('expected CLEAR to succeed');
    const doneAt = clearing.doc.obstacles[0]!.clearEndsAt!;

    const { result, rerender, unmount } = renderHook(
      ({ moment }) => useCleared(clearing.doc, moment),
      { initialProps: { moment: t0 } },
    );
    expect(result.current).toEqual([]);
    // Obstacle finishes: celebration pops up.
    rerender({ moment: doneAt + 100 });
    expect(result.current).toHaveLength(1);
    // 1-second tick must NOT cancel the 2200ms timer.
    rerender({ moment: doneAt + 1100 });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(1300); });
    expect(result.current).toHaveLength(0);

    // Trigger another clear on a second hook and unmount before timeout fires: timer must be cancelled.
    const h2 = renderHook(({ moment }) => useCleared(clearing.doc, moment), { initialProps: { moment: t0 } });
    h2.rerender({ moment: doneAt + 100 });
    expect(h2.result.current).toHaveLength(1);
    clearSpy.mockClear();
    h2.unmount();
    expect(clearSpy).toHaveBeenCalled();
    unmount();
    clearSpy.mockRestore();
  });

  it('clears pending useRaised timeout on unmount and still expires across moment ticks while mounted', () => {
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    const t0 = Date.UTC(2026, 11, 2);
    const base = withStarterCollectors(starterBase(t0));
    base.econ.resources.ALLOY = 100_000;
    base.econ.resources.CRYSTAL = 100_000;
    // A refinery at Command Center 2 (the Command Center itself waits for its base, owner 2026-12-15).
    base.econ.buildings = base.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 2 } : b));
    const up = applyCommand(base, { kind: 'UPGRADE', id: 'ref1' }, t0);
    if (!up.ok) throw new Error('expected UPGRADE to succeed');
    const doneAt = up.doc.econ.buildings.find((b) => b.id === 'ref1')!.upgradeEndsAt!;

    const { result, rerender, unmount } = renderHook(
      ({ moment }) => useRaised(up.doc, moment),
      { initialProps: { moment: t0 } },
    );
    rerender({ moment: doneAt + 100 });
    expect(result.current).toHaveLength(1);
    rerender({ moment: doneAt + 1100 });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(1500); });
    expect(result.current).toHaveLength(0);

    const h2 = renderHook(({ moment }) => useRaised(up.doc, moment), { initialProps: { moment: t0 } });
    h2.rerender({ moment: doneAt + 100 });
    expect(h2.result.current).toHaveLength(1);
    clearSpy.mockClear();
    h2.unmount();
    expect(clearSpy).toHaveBeenCalled();
    unmount();
    clearSpy.mockRestore();
  });
});
