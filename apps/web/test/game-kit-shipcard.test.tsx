import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShipCard } from '../src/game-ui/index.js';

/**
 * THE SHIP CARD (owner 2026-12-05): one button for the ship, its own ? key, the figures and one footer.
 */
afterEach(cleanup);

type Props = Parameters<typeof ShipCard>[0];
const base = (over: Partial<Props> = {}): Props => ({
  ship: 'HUNTER', art: '/x.png', name: 'Hunter', role: { label: 'Ship hunter', family: 'offence' },
  overWalls: false, overWallsLabel: 'Flies over walls', level: 3, maxLevel: 5, levelLabel: 'Lv 3', count: 2,
  stats: [{ glyph: 'hull', value: '120', label: 'Hit points' }, { glyph: 'attack', value: '14', label: 'Damage per second', gain: '+2' }, { glyph: 'clock', value: '0:30', label: 'Training time' }],
  footer: { kind: 'price', prices: [{ art: '/c.png', amount: '4K', short: false }], room: { value: '2', label: 'Hangar room 2' } },
  state: 'ready', info: { label: 'Information: Hunter', onPress: vi.fn() }, onPress: vi.fn(), ...over,
});

describe('ShipCard', () => {
  it('a locked card shows its lock text, no price, no level and no count', () => {
    render(<ShipCard {...base({ state: 'locked', footer: { kind: 'locked', text: 'Shipyard 4' }, count: 0 })} />);
    expect(screen.getByText('Shipyard 4')).toBeInTheDocument();
    expect(screen.queryByText('4K')).toBeNull();
    expect(screen.queryByText('Lv 3')).toBeNull();
    expect(screen.queryByText(/×/)).toBeNull();
  });

  /** Owner 2026-12-27: beside cards with slots the lock's line grew to fill the row; the lock takes the slots' own line instead. */
  it('a locked card beside ones with slots keeps their two lines: its price, then its lock where their slots are', () => {
    const { container } = render(<ShipCard {...base({ state: 'locked', lock: 'Shipyard 4', count: 0 })} />);
    expect(container.querySelector('.gk-shipcard__foot')).toHaveTextContent('4K');
    expect(container.querySelector('.gk-shipcard__lock')).toHaveTextContent('Shipyard 4');
    expect(container.querySelector('.gk-shipcard__foot + .gk-shipcard__lock')).not.toBeNull();
    expect(screen.getByRole('button', { name: /^Hunter.*Shipyard 4$/ })).toBeInTheDocument();
  });

  /** Owner 2026-12-09 M5: "Gemi kartlarında vs. gemilerin seviyeleri Lv: 1 gibi değil yıldızlar ile gösterilmeli". */
  it('shows its level as stars out of the ship\'s most, lit as far as it has come, and says it in words', () => {
    const { container } = render(<ShipCard {...base()} />);
    const level = container.querySelector('.gk-shipcard__level')!;
    expect(level.querySelectorAll('.gk-stars__star')).toHaveLength(5);
    expect(level.querySelectorAll('.gk-stars__star[data-on="true"]')).toHaveLength(3);
    expect(level).not.toHaveTextContent('Lv 3');
    expect(screen.getByLabelText('Lv 3')).toBe(level);
  });

  it('a card the player cannot pay marks its price as short', () => {
    const { container } = render(<ShipCard {...base({ state: 'short', footer: { kind: 'price', prices: [{ art: '/c.png', amount: '4K', short: true }], room: { value: '2', label: 'Hangar room 2' } } })} />);
    expect(container.querySelector('[data-price]')).toHaveAttribute('data-short');
    cleanup();
    const ready = render(<ShipCard {...base()} />);
    expect(ready.container.querySelector('[data-price]')).not.toHaveAttribute('data-short');
  });

  /** Owner 2026-12-27: a ship asks up to three resources. The room it takes shares the prices' grid, always its last cell. */
  it('shows every price of up to three, each short on its own, the hangar room after them, and says them all', () => {
    const prices = [{ art: '/a.png', amount: '1.1K', short: false }, { art: '/c.png', amount: '4K', short: false }, { art: '/d.png', amount: '7', short: true }];
    const { container } = render(<ShipCard {...base({ footer: { kind: 'price', prices, room: { value: '2', label: 'Hangar room 2' } } })} />);
    const shown = [...container.querySelectorAll('.gk-shipcard__foot [data-price]')];
    expect(shown.map((p) => [p.querySelector('img')?.getAttribute('src'), p.textContent, p.hasAttribute('data-short')])).toEqual([['/a.png', '1.1K', false], ['/c.png', '4K', false], ['/d.png', '7', true]]);
    expect(container.querySelector('.gk-shipcard__foot')).toHaveAttribute('data-prices', '3');
    expect(container.querySelector('.gk-shipcard__foot > :last-child')).toHaveClass('gk-shipcard__room');
    expect(screen.getByRole('button', { name: /1\.1K \+ 4K \+ 7\. Hangar room 2$/ })).toBeInTheDocument();
  });

  it('the over-walls badge is there only for a ship that flies over walls', () => {
    render(<ShipCard {...base({ overWalls: true })} />);
    expect(screen.getByLabelText('Flies over walls')).toBeInTheDocument();
    cleanup();
    const art = render(<ShipCard {...base({ overWalls: true, overWallsArt: '/wall.webp' })} />);
    expect(art.container.querySelector('.gk-shipcard__walls img')).toHaveAttribute('src', '/wall.webp');
    cleanup();
    render(<ShipCard {...base()} />);
    expect(screen.queryByLabelText('Flies over walls')).toBeNull();
  });

  it('shows ×N for a count above zero and nothing for zero', () => {
    render(<ShipCard {...base({ count: 2 })} />);
    expect(screen.getByText('×2')).toBeInTheDocument();
    cleanup();
    render(<ShipCard {...base({ count: 0 })} />);
    expect(screen.queryByText(/×/)).toBeNull();
  });

  it('the ? key opens the info and not the card; the card press is the card\'s', () => {
    const props = base();
    render(<ShipCard {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Information: Hunter' }));
    expect(props.info.onPress).toHaveBeenCalledTimes(1);
    expect(props.onPress).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Hunter/ }));
    expect(props.onPress).toHaveBeenCalledTimes(1);
    expect(props.info.onPress).toHaveBeenCalledTimes(1);
  });

  it('the card says its name, role, figures and footer to a screen reader', () => {
    render(<ShipCard {...base()} />);
    const card = screen.getByRole('button', { name: /^Hunter/ });
    const label = card.getAttribute('aria-label') ?? '';
    for (const part of ['Hunter', 'Ship hunter', 'Hit points 120', 'Damage per second 14', 'Training time 0:30']) expect(label).toContain(part);
    expect(within(card).getByText('Ship hunter')).toBeInTheDocument();
  });

  it('the footer can be a running time or a note, and a full card keeps its state', () => {
    const run = render(<ShipCard {...base({ footer: { kind: 'running', text: '3:12' } })} />);
    expect(screen.getByText('3:12')).toBeInTheDocument();
    run.unmount();
    const full = render(<ShipCard {...base({ state: 'full', footer: { kind: 'note', text: 'No room in the hangars' } })} />);
    expect(screen.getByText('No room in the hangars')).toBeInTheDocument();
    expect(full.container.querySelector('[data-state="full"]')).not.toBeNull();
  });
});

/** Owner 2026-12-15: "attachment sistemi gibi" — the part slots under a ship card; a tap on a part tells what it is. */
describe('ShipCard part slots', () => {
  it('shows each slot under the card: a worn part as its picture and level, an empty one, a shut one; a part opens on its own press', () => {
    const open = vi.fn();
    const fit = vi.fn();
    const onPress = vi.fn();
    const { container } = render(<ShipCard {...base({ onPress, parts: [
      { kind: 'part', art: '/core.png', level: 2, label: 'Power Core, level 2', onPress: open },
      { kind: 'empty', label: 'Empty slot', onPress: fit },
      { kind: 'locked', label: 'Opens at Module Workshop 3' },
    ] })} />);
    const slots = container.querySelectorAll('.gk-parts__slot');
    expect(slots).toHaveLength(3);
    expect([...slots].map((x) => x.getAttribute('data-kind'))).toEqual(['part', 'empty', 'locked']);
    expect(within(slots[0] as HTMLElement).getByText('2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Power Core, level 2' }));
    expect(open).toHaveBeenCalledOnce();
    expect(onPress).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Empty slot' }));
    expect(fit).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Opens at Module Workshop 3' })).toBeNull();
    expect(screen.getByLabelText('Opens at Module Workshop 3')).toBeInTheDocument();
  });

  /** Owner 2026-12-27: one lone chip under the card said nothing; the only slot says in a word what a press does. */
  it('a single open slot says its word; beside another one only the marks stand', () => {
    const open = { kind: 'empty' as const, label: 'Empty slot', text: 'Fit part', onPress: vi.fn() };
    const { container, rerender } = render(<ShipCard {...base({ parts: [open] })} />);
    expect(within(container.querySelector<HTMLElement>('.gk-parts')!).getByText('Fit part')).toBeInTheDocument();
    rerender(<ShipCard {...base({ parts: [open, open] })} />);
    expect(screen.queryByText('Fit part')).toBeNull();
  });

  it('a card without slots draws no slot row', () => {
    const { container } = render(<ShipCard {...base()} />);
    expect(container.querySelector('.gk-parts')).toBeNull();
  });
});
