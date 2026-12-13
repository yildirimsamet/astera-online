import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FactGrid, PortraitTile, StatBar, UnitStage } from '../../src/game-ui/index.js';
import { clearRowsBelow } from '../../src/game-ui/info.js';

/**
 * THE PARTS AN INFO SHEET IS READ BY (owner 2026-12-04, D1): "the icons must each have their own colour; the
 * next-level comparison is hard to read". A figure is a coloured bar with its number written on it; the next level
 * is a brighter piece of the same bar; the unit stands big on a plinth; a lab list is a wall of pictures.
 */
describe('the stat bar', () => {
  it('writes the figure and the gain on the bar and sizes both against the figure at the last level', () => {
    const { container } = render(<StatBar hue="dps" label="Saniyede hasar" value="45" gain="+15" now={45} next={60} max={150} />);
    expect(screen.getByText('Saniyede hasar')).toBeInTheDocument();
    expect(screen.getByText('45')).toBeInTheDocument();
    expect(screen.getByText('+15')).toBeInTheDocument();
    const bar = container.querySelector<HTMLElement>('.gk-statbar')!;
    expect(bar.dataset.hue).toBe('dps');
    expect(bar.style.getPropertyValue('--fill')).toBe('30%');
    expect(bar.style.getPropertyValue('--gain')).toBe('10%');
    expect(container.querySelector('.gk-statbar__track')).toHaveAttribute('aria-hidden', 'true');
  });

  it('a figure at its top fills the bar and wears the maxed chip instead of a gain', () => {
    const { container } = render(<StatBar hue="hp" label="Dayanıklılık" value="900" now={900} next={null} max={900} maxed="Azami" />);
    const bar = container.querySelector<HTMLElement>('.gk-statbar')!;
    expect(bar.style.getPropertyValue('--fill')).toBe('100%');
    expect(bar.style.getPropertyValue('--gain')).toBe('0%');
    expect(screen.getByText('Azami')).toBeInTheDocument();
  });

  it('never draws past the end of the bar, nor a gain that is a loss', () => {
    const { container } = render(<StatBar hue="range" label="Menzil" value="9" now={9} next={4} max={6} />);
    const bar = container.querySelector<HTMLElement>('.gk-statbar')!;
    expect(bar.style.getPropertyValue('--fill')).toBe('100%');
    expect(bar.style.getPropertyValue('--gain')).toBe('0%');
  });

  // T-07 (review 2026-12-11): Lv1 capacity bars with wide Lv1..Lv12 ranges still show a visible fill stub and gain slice.
  it('shows a visible minimum fill and gain slice for tiny non-zero figures, while keeping true zero empty', () => {
    const { container, rerender } = render(
      <StatBar hue="storage" label="Alaşım kapasitesi" value="1.000" gain="+1.500" now={1000} next={2500} max={200_000} />,
    );
    const bar = container.querySelector<HTMLElement>('.gk-statbar')!;
    expect(parseFloat(bar.style.getPropertyValue('--fill'))).toBeGreaterThanOrEqual(5);
    expect(parseFloat(bar.style.getPropertyValue('--gain'))).toBeGreaterThanOrEqual(3);

    rerender(<StatBar hue="storage" label="Boş" value="0" now={0} next={null} max={200_000} />);
    expect(bar.style.getPropertyValue('--fill')).toBe('0%');
    expect(bar.style.getPropertyValue('--gain')).toBe('0%');
  });

  it('shows the painted icon and falls back to the glyph in its colour when the picture is missing', () => {
    const { container } = render(<StatBar hue="time" art="/stat-time.webp" glyph="clock" label="Süre" value="4 sa" now={1} next={null} max={1} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('/stat-time.webp');
    fireEvent.error(img!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.gk-statbar__icon svg')).not.toBeNull();
  });
});

describe('the unit stage', () => {
  it('stands the picture on its plinth and lays what it is given over it', () => {
    const { container } = render(<UnitStage art="/bomber.webp" label="Bombacı"><span data-over="">Seviye 2</span></UnitStage>);
    const img = container.querySelector('.gk-unitstage img');
    expect(img?.getAttribute('src')).toBe('/bomber.webp');
    expect(img?.getAttribute('alt')).toBe('Bombacı');
    expect(container.querySelector('.gk-unitstage__plinth')).not.toBeNull();
    expect(container.querySelector('[data-over]')).not.toBeNull();
  });
  it('stands a live figure (a 3D model) in place of the picture, named for the screen reader', () => {
    const { container } = render(<UnitStage art="/bomber.webp" label="Bombacı" figure={<span data-figure="" />} />);
    expect(container.querySelector('.gk-unitstage img')).toBeNull();
    expect(container.querySelector('.gk-unitstage [data-figure]')).not.toBeNull();
    expect(container.querySelector('.gk-unitstage [role="img"]')?.getAttribute('aria-label')).toBe('Bombacı');
  });
});

describe('the fact grid', () => {
  it('pairs each label with its value, two to a row', () => {
    const { container } = render(<FactGrid facts={[{ label: 'Hedef', value: 'Her şey' }, { label: 'Hasar türü', value: 'Alan' }, { label: 'Güçlü', value: 'Sürülere karşı', wide: true }]} />);
    const terms = [...container.querySelectorAll('dt')].map((n) => n.textContent);
    const values = [...container.querySelectorAll('dd')].map((n) => n.textContent);
    expect(terms).toEqual(['Hedef', 'Hasar türü', 'Güçlü']);
    expect(values).toEqual(['Her şey', 'Alan', 'Sürülere karşı']);
    expect(container.querySelectorAll('[data-wide]')).toHaveLength(1);
  });

  it('two facts may share a label (traits)', () => {
    const { container } = render(<FactGrid facts={[{ label: 'Özellik', value: 'Bir' }, { label: 'Özellik', value: 'İki' }]} />);
    expect([...container.querySelectorAll('dd')].map((n) => n.textContent)).toEqual(['Bir', 'İki']);
  });

  it('a fact may wear its figure’s painted icon', () => {
    const { container } = render(<FactGrid facts={[{ label: 'Menzil', value: '3 kare', art: '/stat-range.webp' }, { label: 'Hedef', value: 'Her şey' }]} />);
    const icons = container.querySelectorAll('.gk-factgrid__icon');
    expect(icons).toHaveLength(1);
    expect(icons[0]?.getAttribute('src')).toBe('/stat-range.webp');
  });
});

describe('the portrait tile', () => {
  it('is a picture with its level and price, and a press opens it', () => {
    const onPress = vi.fn();
    const { container } = render(<PortraitTile family="ships" art="/sniper.webp" name="Nişancı" level={3} price={{ art: '/crystal.webp', amount: '50K' }} onPress={onPress} />);
    expect(container.querySelector('.gk-portrait')).toHaveAttribute('data-family', 'ships');
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('50K')).toBeInTheDocument();
    const button = screen.getByRole('button');
    expect(button.getAttribute('aria-label')).toContain('Nişancı');
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a price the stock cannot pay is marked short', () => {
    const { container } = render(<PortraitTile family="ships" art="/a.webp" name="Kalkan" level={1} price={{ art: '/c.webp', amount: '2M', short: true }} onPress={vi.fn()} />);
    expect(container.querySelector('.gk-portrait__price')).toHaveAttribute('data-short');
  });

  it('a locked tile is grey and says what opens it, and still opens its information', () => {
    const onPress = vi.fn();
    const { container } = render(<PortraitTile family="ships" art="/emp.webp" name="EMP" locked="Laboratuvar 8" onPress={onPress} />);
    expect(container.querySelector('.gk-portrait')).toHaveAttribute('data-locked');
    expect(screen.getByText('Laboratuvar 8')).toBeInTheDocument();
    expect(container.querySelector('.gk-portrait__price')).toBeNull();
    expect(screen.getByRole('button').getAttribute('aria-label')).toContain('Laboratuvar 8');
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a tile with nothing left to buy says so in the price’s place, in colour', () => {
    const { container } = render(<PortraitTile family="ships" art="/s.webp" name="Sürü" level={5} note="Son seviye" onPress={vi.fn()} />);
    expect(screen.getByText('Son seviye')).toBeInTheDocument();
    expect(container.querySelector('.gk-portrait')).not.toHaveAttribute('data-locked');
  });

  it('a tile at work wears its timer band in place of the price', () => {
    const { container } = render(<PortraitTile family="ships" art="/b.webp" name="Bombacı" level={2} price={{ art: '/c.webp', amount: '120K' }} running="3 sa 12 dk" onPress={vi.fn()} />);
    expect(screen.getByText('3 sa 12 dk')).toBeInTheDocument();
    expect(container.querySelector('.gk-portrait__price')).toBeNull();
    expect(container.querySelector('.gk-portrait')).toHaveAttribute('data-running');
  });

  /** Owner 2026-12-05 (U5): the Shipyard's tiles, as CoC's Train screen draws them. */
  it('a shelf tile can carry how many stand ready, the time beside its price, and its own information key', () => {
    const onPress = vi.fn();
    const onInfo = vi.fn();
    const { container } = render(<PortraitTile tile="SWARM" family="ships" art="/s.webp" name="Sürü" level={1} count="×5" price={{ art: '/c.webp', amount: '200', time: '20 sn' }}
      facts={[{ glyph: 'shield', label: 'Dayanıklılık', value: '225' }, { glyph: 'attack', label: 'Hasar', value: '45' }]}
      info={{ label: 'Bilgi: Sürü', onPress: onInfo }} onPress={onPress} />);
    expect(screen.getByText('×5')).toBeInTheDocument();
    expect(container.querySelector('[data-tile="SWARM"]')?.textContent).toContain('225');
    expect(screen.getByRole('button', { name: /^Sürü/ }).getAttribute('aria-label')).toContain('Dayanıklılık 225');
    expect(screen.getByText('20 sn')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bilgi: Sürü' }));
    expect(onInfo).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /^Sürü/ }).getAttribute('aria-label')).toContain('×5');
  });
});

/**
 * A square icon centres its piece, so the clear rows under it differ from building to building; the stage drops each
 * piece by its own clear rows so every one stands on the plinth (owner 2026-12-07: "havada uçuyor gibi").
 */
describe('the clear rows under a piece', () => {
  const picture = (w: number, h: number, solidRows: readonly number[]): Uint8ClampedArray => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (const y of solidRows) data[(y * w + 1) * 4 + 3] = 255;
    return data;
  };
  it('counts the see-through rows under the lowest drawn row', () => {
    expect(clearRowsBelow(picture(4, 10, [2, 6]), 4, 10)).toBe(3);
  });
  it('is 0 when the piece reaches the bottom, and the whole height when nothing is drawn', () => {
    expect(clearRowsBelow(picture(4, 10, [9]), 4, 10)).toBe(0);
    expect(clearRowsBelow(picture(4, 10, []), 4, 10)).toBe(10);
  });
  it('takes faint edge pixels as clear', () => {
    const data = picture(4, 10, [3]);
    data[(8 * 4 + 2) * 4 + 3] = 20;
    expect(clearRowsBelow(data, 4, 10)).toBe(6);
  });
});
