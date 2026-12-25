import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DustCurtain } from '../../src/game-ui/index.js';

/**
 * Arriving over a target (v2: the fleet lands on a base): the dust of the approach covers the screen,
 * then parts from the middle; once open it is gone, so nothing lies over the battle.
 */
afterEach(cleanup);
describe('DustCurtain', () => {
  it('covers the screen with dust that the reader does not hear', () => {
    const { container } = render(<DustCurtain ready={false} />);
    const curtain = container.querySelector('.gk-curtain');
    expect(curtain?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('.gk-curtain__puff').length).toBeGreaterThanOrEqual(8);
  });

  it('holds closed while the field is still loading, then parts', () => {
    const { container, rerender } = render(<DustCurtain ready={false} />);
    expect(container.querySelector('.gk-curtain')?.getAttribute('data-open')).toBe('false');
    rerender(<DustCurtain ready />);
    expect(container.querySelector('.gk-curtain')?.getAttribute('data-open')).toBe('true');
  });

  it('traces its hex only while it holds closed', () => {
    const { container, rerender } = render(<DustCurtain ready={false} />);
    expect(container.querySelector('.gk-curtain__wait')).not.toBeNull();
    rerender(<DustCurtain ready />);
    expect(container.querySelector('.gk-curtain__wait')).toBeNull();
  });

  it('is gone once it has opened', () => {
    const { container } = render(<DustCurtain ready />);
    const curtain = container.querySelector('.gk-curtain');
    if (!curtain) throw new Error('no curtain');
    fireEvent.animationEnd(curtain);
    expect(container.querySelector('.gk-curtain')).toBeNull();
  });
});
