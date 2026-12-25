import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProgress } from '@react-three/drei';
import { ArrivalCurtain, SCENE_HOLD_MS, SCENE_SETTLE_MS, useLoadingActive, useSettled } from '../src/v2base/sceneReady.js';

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
  /** Owner 2026-12-25: one loading screen everywhere, the dust with its hex; the caption and its bar (2026-12-22, D13-1) are gone. */
  it('writes nothing over the dust while a base loads: only the hex is traced', () => {
    act(() => { useProgress.setState({ active: true, loaded: 20, total: 80 }); });
    const { container } = render(<ArrivalCurtain />);
    expect(container.querySelectorAll('.gk-curtain__wait')).toHaveLength(1);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(container).toHaveTextContent('');
    act(() => { useProgress.setState({ active: false }); });
  });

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

  // T-08 / V-09 (review 2026-12-11): a loader calling useProgress.setState while another component renders must not warn.
  it('updates without cross-component setState warnings when a sibling starts loading during render', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let kicked = false;
    function SiblingLoader() {
      if (!kicked) {
        kicked = true;
        useProgress.setState({ active: true });
      }
      return null;
    }
    function Host() {
      const active = useLoadingActive();
      return <><span data-active={String(active)} /><SiblingLoader /></>;
    }
    const { container } = render(<Host />);
    await act(async () => { await Promise.resolve(); });
    expect(container.querySelector('[data-active]')?.getAttribute('data-active')).toBe('true');
    const reactWarnings = err.mock.calls.filter((args) => String(args[0]).includes('Cannot update a component'));
    expect(reactWarnings).toEqual([]);
    useProgress.setState({ active: false });
    err.mockRestore();
  });
});

/**
 * Optimisation 2026-12-18 (owner: "shader'ları yükleyip öyle ekranı açalım"): the dust also waits for the scene's shaders,
 * compiled together behind it instead of one by one in the first frames; a quiet hex turns at its foot while it waits.
 */
describe('ArrivalCurtain waiting for the shaders', () => {
  const curtain = (c: HTMLElement) => c.querySelector('.gk-curtain')?.getAttribute('data-open');

  it('stays closed while the shaders compile, though nothing is loading', () => {
    const { container } = render(<ArrivalCurtain warm={false} />);
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS * 4); });
    expect(curtain(container)).toBe('false');
  });

  it('parts as soon as the shaders are ready, with no second wait', () => {
    const { container, rerender } = render(<ArrivalCurtain warm={false} />);
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    rerender(<ArrivalCurtain warm />);
    expect(curtain(container)).toBe('true');
  });

  it('still parts at the hold limit if the shaders never finish', () => {
    const { container } = render(<ArrivalCurtain warm={false} />);
    act(() => { vi.advanceTimersByTime(SCENE_HOLD_MS - 1); });
    expect(curtain(container)).toBe('false');
    act(() => { vi.advanceTimersByTime(1); });
    expect(curtain(container)).toBe('true');
  });

  it('shows the waiting hex only while it holds closed', () => {
    const { container, rerender } = render(<ArrivalCurtain warm={false} />);
    expect(container.querySelector('.gk-curtain__wait')).not.toBeNull();
    rerender(<ArrivalCurtain warm />);
    act(() => { vi.advanceTimersByTime(SCENE_SETTLE_MS); });
    expect(container.querySelector('.gk-curtain__wait')).toBeNull();
  });
});
