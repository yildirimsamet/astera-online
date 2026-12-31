import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BayCard } from '../../src/game-ui/index.js';

/** A PICTURE CARD IN A LIT BAY (owner 2026-12-31): the shop's card for anything a page offers, one press over the whole of it. */
describe('the bay card', () => {
  it('is one press over the whole card, named by what it says aloud', () => {
    const onPress = vi.fn();
    render(<BayCard art="/gem.webp" look="var(--gk-gem)" title="Free gems" foot="Watch" spoken="Watch an ad: +5 gems" onPress={onPress} />);
    fireEvent.click(screen.getByRole('button', { name: 'Watch an ad: +5 gems' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is a plain plate with no press where there is nothing to do', () => {
    render(<BayCard art="/gem.webp" look="var(--gk-gem)" title="Send a probe" foot="Taken" tone="taken" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('Taken')).toBeInTheDocument();
  });

  it('swallows a press while it works or rests, and says it is working', () => {
    const onPress = vi.fn();
    const { rerender } = render(<BayCard art="/gem.webp" look="var(--gk-gem)" title="Raid" foot="Take" spoken="Take" onPress={onPress} pending />);
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(screen.getByRole('button'));
    rerender(<BayCard art="/gem.webp" look="var(--gk-gem)" title="Raid" foot="0:28" spoken="Take" onPress={onPress} resting />);
    expect(screen.getByRole('button')).toBeDisabled();
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
