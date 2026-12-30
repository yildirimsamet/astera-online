import { describe, expect, it } from 'vitest';
import { topCover } from '../../src/lib/cover.js';
import { createTopCoverReader } from '../../src/galaxy/signalGuide.js';

/**
 * THE GALAXY RUNS UNDER THE TOP BAR, AS IT RUNS UNDER THE DOCK (owner 2026-12-08: the bar's painted
 * frame showed a flat dark band in its cut corners). What draws at the top edge of the canvas must
 * know how much of it the bar stands over.
 */
describe('what the top bar covers of the galaxy', () => {
  it('is the height the bar takes from a canvas that starts under it', () => {
    expect(topCover({ top: 0 }, { bottom: 58 })).toBe(58);
  });

  it('is nothing outside the shell, where there is no bar', () => {
    expect(topCover({ top: 0 }, null)).toBe(0);
  });

  it('is nothing when the canvas starts below the bar', () => {
    expect(topCover({ top: 58 }, { bottom: 58 })).toBe(0);
    expect(topCover({ top: 70 }, { bottom: 58 })).toBe(0);
  });
});

describe('the timer under the bar (owner 2026-12-29: a pirate mark at the edge lay under it)', () => {
  const bottomAt = (attribute: string, bottom: number) => {
    const el = document.createElement('div');
    el.setAttribute(attribute, '');
    el.getBoundingClientRect = () => ({ bottom }) as DOMRect;
    document.body.append(el);
    return el;
  };

  it('counts too, and is seen when it comes and goes with the canvas unchanged', () => {
    const size = { top: 0 }, read = createTopCoverReader();
    const bar = bottomAt('data-shell-top', 58);
    expect(read(size, 0)).toBe(58);
    const line = bottomAt('data-now-line', 96);
    expect(read(size, 100)).toBe(58);
    expect(read(size, 1_000)).toBe(96);
    line.remove();
    expect(read(size, 2_000)).toBe(58);
    bar.remove();
  });
});
