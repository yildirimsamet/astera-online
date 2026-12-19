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

  /** Owner 2026-12-04: the cards held no information. */
  it('says what the thing does: its figures, what a level adds, and an information press of its own', () => {
    const onPress = vi.fn();
    const onInfo = vi.fn();
    render(<ShopTile tile="SWARM" art="/s.webp" name="Sürü" cost={null} onPress={onPress}
      facts={[{ glyph: 'shield', label: 'Dayanıklılık', value: '250', gain: '+40' }, { glyph: 'attack', label: 'Saniyede hasar', value: '50' }]}
      info={{ label: 'Bilgi: Sürü', onPress: onInfo }} />);
    expect(screen.getByRole('button', { name: /^Sürü\. Dayanıklılık 250 \+40\. Saniyede hasar 50/ })).toBeInTheDocument();
    expect(screen.getByText('+40')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bilgi: Sürü' }));
    expect(onInfo).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('a locked thing can still be read about', () => {
    const onInfo = vi.fn();
    render(<ShopTile tile="EMP" art="/e.webp" name="EMP" cost={null} locked="Tersane 8" onPress={() => undefined} info={{ label: 'Bilgi', onPress: onInfo }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bilgi' }));
    expect(onInfo).toHaveBeenCalledTimes(1);
  });

  /** Owner 2026-12-16: the cards were old, plain and ugly; the new card says its state at a glance, as the ship cards do. */
  it('wears its state and its shelf: ready, locked, or every one already built', () => {
    const { container, rerender } = render(<ShopTile tile="BASTION" family="defense" art="/b.webp" name="Bastiyon" count="0/1" cost={<span data-cost="">250</span>} onPress={() => undefined} />);
    const card = () => container.querySelector('[data-tile]');
    expect(card()).toHaveAttribute('data-state', 'ready');
    expect(card()).toHaveAttribute('data-family', 'defense');
    rerender(<ShopTile tile="BASTION" family="defense" art="/b.webp" name="Bastiyon" count="0/0" cost={null} locked="Komuta Merkezi 3" onPress={() => undefined} />);
    expect(card()).toHaveAttribute('data-state', 'locked');
  });

  it('a thing whose every one stands says so without a lock, and a press does nothing', () => {
    const onPress = vi.fn();
    const { container } = render(<ShopTile tile="ALLOY_REFINERY" art="/r.webp" name="Rafineri" count="1/1" cost={<span data-cost="">300</span>} locked="Hepsi kurulu" done onPress={onPress} />);
    expect(container.querySelector('[data-tile]')).toHaveAttribute('data-state', 'done');
    expect(screen.getByText('Hepsi kurulu')).toBeInTheDocument();
    expect(container.querySelector('[data-cost]')).toBeNull();
    expect(container.querySelector('.gk-lock')).toBeNull();
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('one that stands but may not have another yet shows its model, not an outline, and the level that opens the next as a small mark', () => {
    const { container } = render(<ShopTile tile="ALLOY_REFINERY" art="/r.webp" name="Rafineri" count="1/1" cost={null} locked="Komuta Merkezi 2" owned unlock={{ art: '/cc.webp', level: 2 }} onPress={() => undefined} />);
    expect(container.querySelector('[data-tile]')).toHaveAttribute('data-state', 'full');
    const mark = container.querySelector('.gk-bshop__unlock');
    expect(mark?.querySelector('img')?.getAttribute('src')).toBe('/cc.webp');
    expect(mark?.textContent).toBe('2');
    expect(screen.getByRole('button', { name: /Komuta Merkezi 2/ })).toHaveAttribute('aria-disabled', 'true');
  });

  /** Owner 2026-12-19: the gem store's packs are painted scenes (CoC), so the picture fills its bay. */
  it('a scene card lets its picture fill the bay and wears the gem shelf', () => {
    const { container } = render(<ShopTile tile="gems-80" family="gem" scene art="/g.webp" name="Bir avuç Elmas" cost={<span data-cost="">₺15</span>} onPress={() => undefined} />);
    const card = container.querySelector('[data-tile]');
    expect(card).toHaveAttribute('data-scene', '');
    expect(card).toHaveAttribute('data-family', 'gem');
  });

  it('a price given in words is spoken with the name', () => {
    render(<ShopTile tile="gems-80" art="/g.webp" name="Bir avuç Elmas" cost={<span>₺15</span>} costLabel="₺15" onPress={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Bir avuç Elmas. ₺15' })).toBeInTheDocument();
  });
});
