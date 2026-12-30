import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** THE WIRE BETWEEN A SCENE AND THE GOVERNOR (v2 growth phase 3): who is measured, when, and how a step is applied. */
const frames = vi.hoisted(() => ({ run: new Set<() => void>() }));
const record = vi.hoisted(() => vi.fn<(surface: string, at: number, wanted: number) => void>());
vi.mock('@react-three/fiber', async () => {
  const { useEffect, useRef } = await import('react');
  return {
    useFrame: (told: () => void) => {
      const latest = useRef(told);
      latest.current = told;
      useEffect(() => { const run = () => { latest.current(); }; frames.run.add(run); return () => { frames.run.delete(run); }; }, []);
    },
  };
});
vi.mock('../src/v2base/sceneReady.js', () => ({ useLoadingActive: () => loading }));
vi.mock('../src/lib/playerAnalytics/runtime.js', () => ({ recordFramePace: record }));
import { FramePace } from '../src/lib/FramePace.js';
import { autoStep, moveAutoStep, setRenderQuality } from '../src/lib/quality.js';

let loading = false;
let now = 0;
/** Draws for `ms` at what the step in force allows; the timers run between frames, as in a browser. */
const draw = (ms: number, fps: (step: number) => number): void => {
  const until = now + ms;
  while (now < until) {
    for (const run of frames.run) run();
    act(() => { vi.advanceTimersByTime(1); });
    now += 1_000 / fps(autoStep());
  }
};
const slow = (step: number): number => [20, 30, 45, 60][step] ?? 60;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  now += 100_000;
  loading = false;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  localStorage.clear(); record.mockClear(); setRenderQuality('auto'); moveAutoStep(0, 0);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('a scene that is measured', () => {
  it('leaves a player\'s own choice alone, and still records its pace', () => {
    setRenderQuality('high');
    render(<FramePace surface="battle" active />);
    draw(30_000, () => 20);
    expect(autoStep()).toBe(0);
    expect(record).toHaveBeenCalledWith('battle', expect.any(Number), 60);
  });
  it('is neither fed nor recorded while it is not drawn, or while it loads', () => {
    const { rerender } = render(<FramePace surface="base" active={false} />);
    draw(30_000, () => 20);
    loading = true;
    rerender(<FramePace surface="base" active />);
    draw(30_000, () => 20);
    expect(autoStep()).toBe(0);
    expect(record).not.toHaveBeenCalled();
  });
  it('is compared with the rate the galaxy asks for', () => {
    render(<FramePace surface="galaxy" active wanted={() => 24} />);
    draw(30_000, () => 24);
    expect(autoStep()).toBe(0);
    expect(record).toHaveBeenLastCalledWith('galaxy', expect.any(Number), 24);
  });
  /** Between two frames, never inside one: a canvas resized inside its frame is shown empty until the next. */
  it('changes the picture after the frame is on screen, and keeps the step that helped', () => {
    render(<FramePace surface="battle" active />);
    const stepIn = vi.fn();
    const run = (): void => { if (autoStep() > 0) stepIn(); };
    frames.run.add(run);
    const until = now + 7_200;
    while (now < until && autoStep() === 0) {
      for (const each of frames.run) each();
      act(() => { vi.advanceTimersByTime(1); });
      now += 50;
    }
    frames.run.delete(run);
    expect(stepIn).not.toHaveBeenCalled();
    expect(autoStep()).toBe(1);
    draw(30_000, slow);
    expect(autoStep()).toBe(3);
    expect(localStorage.getItem('astera.quality.auto')).toMatch(/^3:/);
  });
});
