import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ForceBalance } from '../src/game-ui/index.js';

/** THE BALANCE OF FORCE (owner 2026-12-05): two bars from the centre, ours to the left, theirs to the right. */
afterEach(cleanup);

describe('ForceBalance', () => {
  it('is one picture that says its label', () => {
    render(<ForceBalance ours={0.5} theirs={0.5} label="Your fleet 50% · Defence 50%" />);
    expect(screen.getByRole('img', { name: 'Your fleet 50% · Defence 50%' })).toBeInTheDocument();
  });

  it('draws each side as its share of half the track', () => {
    const { container } = render(<ForceBalance ours={0.6} theirs={0.25} label="x" />);
    expect(container.querySelector('[data-side="ours"]')).toHaveStyle({ width: '30%' });
    expect(container.querySelector('[data-side="theirs"]')).toHaveStyle({ width: '12.5%' });
  });

  it('keeps a wild figure on the track', () => {
    const { container } = render(<ForceBalance ours={1.4} theirs={-1} label="x" />);
    expect(container.querySelector('[data-side="ours"]')).toHaveStyle({ width: '50%' });
    expect(container.querySelector('[data-side="theirs"]')).toHaveStyle({ width: '0%' });
  });

  it('marks a side under a quarter as low, and no other', () => {
    const { container } = render(<ForceBalance ours={0.24} theirs={0.25} label="x" />);
    expect(container.querySelector('[data-side="ours"]')).toHaveAttribute('data-low');
    expect(container.querySelector('[data-side="theirs"]')).not.toHaveAttribute('data-low');
  });
});
