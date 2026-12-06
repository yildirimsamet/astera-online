import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COUNT_UP_S, HaulList, countUp } from '../../src/game-ui/index.js';

/** THE HAUL TICKS WITH THE CARGO (owner 2026-12-06): a figure rolls up to its new value instead of jumping. */
describe('the count-up', () => {
  it('runs from the old figure to the new in 0.9 s, fast first and settling, whole numbers all the way', () => {
    expect(COUNT_UP_S).toBe(0.9);
    expect(countUp(100, 300, 0)).toBe(100);
    expect(countUp(100, 300, COUNT_UP_S)).toBe(300);
    expect(countUp(100, 300, 5)).toBe(300);
    const half = countUp(100, 300, 0.45);
    expect(half).toBeGreaterThan(200); // ease-out: more than half the way in half the time
    expect(half).toBeLessThan(300);
    for (const t of [0.1, 0.33, 0.5, 0.71]) expect(Number.isInteger(countUp(100, 333, t))).toBe(true);
    let last = 100;
    for (let t = 0; t <= 0.9; t += 0.05) { const v = countUp(100, 300, t); expect(v).toBeGreaterThanOrEqual(last); last = v; }
  });
  it('also runs down, and stays put when nothing changed or time has not started', () => {
    expect(countUp(300, 100, 0.45)).toBeLessThan(200);
    expect(countUp(7, 7, 0.3)).toBe(7);
    expect(countUp(10, 20, -1)).toBe(10);
  });
});

describe('the haul list with figures that roll', () => {
  let now = 0;
  const frames: ((t: number) => void)[] = [];
  beforeEach(() => {
    now = 1000;
    frames.length = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => { frames.push(fn); return frames.length; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
  });
  afterEach(() => { vi.restoreAllMocks(); });
  const play = (ms: number) => { now += ms; const run = frames.splice(0); act(() => { for (const f of run) f(now); }); };
  const row = (amount: number) => <HaulList title="Ganimet" rows={[{ art: '/a.webp', label: 'Alaşım', value: String(amount), amount, format: (n) => `${String(n)}!` }]} />;
  const figure = () => screen.getByRole('list').querySelector('.gk-num')!.textContent;

  it('shows the first figure as it is, without counting up from nothing', () => {
    render(row(500));
    expect(figure()).toBe('500!');
  });

  it('rolls to a bigger figure and lands exactly on it', () => {
    const { rerender } = render(row(500));
    rerender(row(900));
    expect(figure()).toBe('500!');
    play(450);
    const mid = Number(figure().slice(0, -1));
    expect(mid).toBeGreaterThan(500);
    expect(mid).toBeLessThan(900);
    play(600);
    expect(figure()).toBe('900!');
  });

  it('speaks the new figure at once, not the one still rolling', () => {
    const { rerender } = render(row(500));
    rerender(row(900));
    expect(screen.getByRole('listitem')).toHaveAttribute('aria-label', 'Alaşım 900');
  });

  it('punches the picture each time the figure grows, and not when it stays or falls', () => {
    const { rerender, container } = render(row(500));
    const img = () => container.querySelector('li img')!;
    expect(img()).not.toHaveAttribute('data-grew');
    rerender(row(900));
    expect(img().getAttribute('data-grew')).toBe('1');
    rerender(row(900));
    expect(img().getAttribute('data-grew')).toBe('1');
    rerender(row(1200));
    expect(img().getAttribute('data-grew')).toBe('2');
    rerender(row(1000));
    expect(img().getAttribute('data-grew')).toBe('2');
  });

  it('a row without an amount stays a plain figure', () => {
    render(<HaulList title="Ganimet" rows={[{ art: '/a.webp', label: 'Alaşım', value: '1.200' }]} />);
    expect(figure()).toBe('1.200');
  });
});
