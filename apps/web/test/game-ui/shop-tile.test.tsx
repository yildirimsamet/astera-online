import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ShopTile } from '../../src/game-ui/index.js';

/**
 * A THING TO BUY (v2 step 4.4c, the base shop). Its picture, its name, how many stand of how
 * many, and its price; a thing that cannot be bought yet says why in the price's place and does
 * not act (a locked press is never silent: it names its reason).
 */
describe('the shop tile', () => {
  it('shows the picture, the name, the count and the price, and acts on a press', () => {
    const onPress = vi.fn();
    const { container } = render(<ShopTile tile="ALLOY_STORAGE" art="/a.webp" name="Alaşım Deposu" count="0/1" cost={<span data-cost="">300</span>} onPress={onPress} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/a.webp');
    expect(screen.getByText('Alaşım Deposu')).toBeInTheDocument();
    expect(screen.getByText('0/1')).toBeInTheDocument();
    expect(container.querySelector('[data-cost]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a locked tile names its reason instead of a price, and a press does nothing', () => {
    const onPress = vi.fn();
    const { container } = render(<ShopTile tile="MORTAR" art="/m.webp" name="Plazma Havanı" count="0/0" cost={<span data-cost="">8K</span>} locked="Komuta Merkezi 3" onPress={onPress} />);
    expect(container.querySelector('[data-cost]')).toBeNull();
    expect(screen.getByText('Komuta Merkezi 3')).toBeInTheDocument();
    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button.getAttribute('aria-label')).toContain('Komuta Merkezi 3');
    fireEvent.click(button);
    expect(onPress).not.toHaveBeenCalled();
  });
});
