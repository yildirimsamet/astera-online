import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ActionRow, ActionTile, GainStat } from '../../src/game-ui/index.js';

/**
 * A CHOSEN THING'S PRESSES (owner 2026-12-03, item 10; the pattern players know from CoC): its name large, and a
 * row of square presses under it, each a picture and a word, with a price on its top edge. Details live behind them.
 */
describe('the action row', () => {
  it('names the thing and holds its presses', () => {
    render(<ActionRow title="Tershane (5. seviye)"><ActionTile glyph="help" label="Bilgi" onPress={() => undefined} /></ActionRow>);
    expect(screen.getByRole('region', { name: 'Tershane (5. seviye)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bilgi' })).toBeInTheDocument();
  });

  /** Owner 2026-12-09 S1: the chosen building's name stands over it; the row under it does not say it twice. */
  it('a quiet row keeps its name for the ear but does not draw it', () => {
    render(<ActionRow title="Tershane (5. seviye)" quiet><ActionTile glyph="help" label="Bilgi" onPress={() => undefined} /></ActionRow>);
    expect(screen.getByRole('region', { name: 'Tershane (5. seviye)' })).toBeInTheDocument();
    expect(screen.queryByText('Tershane (5. seviye)')).toBeNull();
  });

  it('a running job shows its clock under the name', () => {
    render(<ActionRow title="Tabya" timer={{ remaining: 5000, total: 10000, text: '5 sn' }}>{null}</ActionRow>);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getByText('5 sn')).toBeInTheDocument();
  });

  it('says why a thing waits, in one line', () => {
    render(<ActionRow title="Tabya" note="Komuta Merkezi 3 gerekir">{null}</ActionRow>);
    expect(screen.getByText('Komuta Merkezi 3 gerekir')).toBeInTheDocument();
  });
});

describe('the action tile', () => {
  it('shows its price and acts once', () => {
    const onPress = vi.fn();
    const { container } = render(<ActionTile glyph="repair" label="Yükselt" spoken="Yükselt, 250 alaşım" cost={<span data-cost="">250</span>} onPress={onPress} />);
    expect(container.querySelector('[data-cost]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Yükselt, 250 alaşım' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a picture stands in for the glyph, and a lit tile says it is on', () => {
    const { container } = render(<ActionTile art="/a.webp" label="Ordu" lit onPress={() => undefined} />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/a.webp');
    expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  });

  it('a corner key never grows with its word: a long one is set smaller (owner 2026-12-30)', () => {
    render(<><ActionTile size="corner" art="/g.webp" label="CONSTRUIRE" onPress={() => undefined} /><ActionTile size="corner" art="/g.webp" label="İnşa et" onPress={() => undefined} /></>);
    expect(screen.getByRole('button', { name: 'CONSTRUIRE' }).querySelector('.gk-act__name')).toHaveAttribute('data-long');
    expect(screen.getByRole('button', { name: 'İnşa et' }).querySelector('.gk-act__name')).not.toHaveAttribute('data-long');
  });

  it('supports the compact corner size for base HUD tiles, with its tone and news badge', () => {
    const onPress = vi.fn();
    render(<ActionTile size="corner" art="/g.webp" tone="self" label="Galaksi" news={3} onPress={onPress} />);
    const tile = screen.getByRole('button', { name: 'Galaksi' });
    expect(tile).toHaveClass('gk-act--corner');
    expect(tile).toHaveAttribute('data-size', 'corner');
    expect(tile).toHaveAttribute('data-tone', 'self');
    expect(tile.querySelector('.gk-dot')).toHaveTextContent('3');
    fireEvent.click(tile);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('what a level gives', () => {
  it('shows the number now, what is gained, and both on one bar', () => {
    const { container } = render(<GainStat glyph="shield" label="Dayanıklılık" now="4 600" gain="+900" from={0.5} to={0.6} />);
    expect(screen.getByText('4 600')).toBeInTheDocument();
    expect(screen.getByText('+900')).toBeInTheDocument();
    const bar = container.querySelector('.gk-gain__bar');
    expect(bar?.getAttribute('style')).toContain('--from: 50%');
    expect(bar?.getAttribute('style')).toContain('--to: 60%');
  });

  it('a number the level leaves alone has no gain', () => {
    const { container } = render(<GainStat glyph="target" label="Menzil" now="9 kare" from={1} to={1} />);
    expect(container.querySelector('.gk-gain__more')).toBeNull();
  });
});
