import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { DockBadges } from '../../src/lib/dock.js';
import { Dock } from '../../src/v2/hud/Dock.js';

/**
 * THE DOCK. Spec B4 (docs/ui-v2/gozlemevi.md), decision K1.
 *
 * Five labelled tabs in one order — a place with no name cannot be reached — and
 * each one says what is waiting behind it without being opened.
 */

const quiet: DockBadges = { base: false, raided: 0, signals: 0, fleet: { airborne: 0, progress: null }, intel: 0, clan: 0 };

describe('the dock', () => {
  /** Owner 2026-12-04 (L4): no see-through dock any more; it stands on its own plate everywhere and takes every tap. */
  it('is a plate wherever it stands, galaxy or base, and the desk bar stays a bar', () => {
    const { rerender } = render(<Dock active="galaxy" badges={quiet} onSelect={vi.fn()} />);
    const plain = () => {
      const nav = screen.getByRole('navigation');
      expect(nav).not.toHaveAttribute('data-clear');
      expect(nav).not.toHaveAttribute('data-on-base');
      expect(nav.closest('.pointer-events-none')).toBeNull();
    };
    plain();
    rerender(<Dock active="base" badges={quiet} onSelect={vi.fn()} />);
    plain();
    rerender(<Dock active="base" badges={quiet} onSelect={vi.fn()} bar />);
    expect(screen.getByRole('navigation')).toHaveAttribute('data-bar');
  });

  /** G1-a (2026-11-14): the game's dock is the kit's bottom bar, painted art and all. */
  it('is the kit\u2019s bottom bar, with a painting for each place', () => {
    render(<Dock active="galaxy" badges={quiet} onSelect={vi.fn()} />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(nav).toHaveClass('gk-nav');
    expect(nav.querySelectorAll('img.gk-nav__art')).toHaveLength(4);
  });

  /** The tutorial hand measures the dock's top, and a lesson points at a tab by its handle. */
  it('keeps the handles the lessons find it by', () => {
    const { container } = render(<Dock active="galaxy" badges={quiet} onSelect={vi.fn()} />);
    expect(container.querySelector('[data-dock]')).toContainElement(screen.getByRole('navigation'));
    expect(screen.getByRole('button', { name: /Intel/ })).toHaveAttribute('data-guide', 'dock-intel');
  });

  /** Owner 2026-12-04 (night): Galaxy and Base are one key that always names the other place. */
  it('names four places in the one order, the first the place you are not on', () => {
    const { rerender } = render(<Dock active="galaxy" badges={quiet} onSelect={vi.fn()} />);
    const names = () => within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button').map((tab) => tab.textContent);
    expect(names()).toEqual(['Base', 'Fleet', 'Intel', 'Clan']);
    rerender(<Dock active="base" badges={quiet} onSelect={vi.fn()} onBase />);
    expect(names()).toEqual(['Galaxy', 'Fleet', 'Intel', 'Clan']);
    rerender(<Dock active="fleet" badges={quiet} onSelect={vi.fn()} onBase />);
    expect(names()).toEqual(['Galaxy', 'Fleet', 'Intel', 'Clan']);
  });

  it('the place key goes to the other place and is never lit as where you are', async () => {
    const onSelect = vi.fn();
    const { rerender } = render(<Dock active="galaxy" badges={quiet} onSelect={onSelect} />);
    expect(screen.getByRole('button', { name: /Base/ })).not.toHaveAttribute('aria-current');
    await userEvent.click(screen.getByRole('button', { name: /Base/ }));
    rerender(<Dock active="base" badges={quiet} onSelect={onSelect} onBase />);
    expect(screen.getByRole('button', { name: /Galaxy/ })).not.toHaveAttribute('aria-current');
    await userEvent.click(screen.getByRole('button', { name: /Galaxy/ }));
    expect(onSelect.mock.calls.map(([tab]) => tab as string)).toEqual(['base', 'galaxy']);
  });

  it('marks the tab you are on', () => {
    render(<Dock active="intel" badges={quiet} onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Intel/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: /Base/ })).not.toHaveAttribute('aria-current');
  });

  it('hands the pressed tab to its host, the active one included', async () => {
    const onSelect = vi.fn();
    render(<Dock active="clan" badges={quiet} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /Clan/ }));
    await userEvent.click(screen.getByRole('button', { name: /Fleet/ }));
    expect(onSelect.mock.calls.map(([tab]) => tab as string)).toEqual(['clan', 'fleet']);
  });

  it('says nothing when nothing is waiting', () => {
    const { container } = render(<Dock active={null} badges={quiet} onSelect={vi.fn()} />);
    expect(container.querySelector('.gk-dot, [data-tally], [data-warn], [data-ring]')).toBeNull();
  });

  it('dots the base and counts intel and clan', () => {
    render(<Dock active={null} badges={{ ...quiet, base: true, intel: 3, clan: 12 }} onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Base · Something to repair' }).querySelector('[data-warn]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Intel · New reports: 3' })).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: 'Clan · Waiting for you: 12' })).toHaveTextContent('12');
  });

  it('rings the fleet toward its next landing and counts what is up', () => {
    const { container } = render(
      <Dock active={null} badges={{ ...quiet, fleet: { airborne: 2, progress: 0.4 } }} onSelect={vi.fn()} />,
    );
    expect(container.querySelector('[data-ring]')).toHaveAttribute('data-progress', '0.4');
    expect(screen.getByRole('button', { name: 'Fleet · In the air: 2' })).toHaveTextContent('2');
  });

  /** A season with no clan layer: the tab keeps its place (the order never moves) and does nothing. */
  it('keeps an unavailable tab in its place, inert', async () => {
    const onSelect = vi.fn();
    render(<Dock active="galaxy" badges={quiet} onSelect={onSelect} disabled={['clan']} />);
    const clan = screen.getByRole('button', { name: /Clan/ });
    expect(clan).toBeDisabled();
    await userEvent.click(clan);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('counts craft up even when none of them has a path to ring', () => {
    const { container } = render(
      <Dock active={null} badges={{ ...quiet, fleet: { airborne: 1, progress: null } }} onSelect={vi.fn()} />,
    );
    expect(container.querySelector('[data-ring]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Fleet · In the air: 1' })).toBeInTheDocument();
  });
});

/** E11 · K10: on a desk the dock is a tab bar in the top bar, and says which key opens each tab. */
describe('the dock as the desk tab bar', () => {
  it('keeps the four names in the one order, each with its own tab’s key', () => {
    render(<Dock active="galaxy" badges={quiet} onSelect={vi.fn()} bar />);
    const tabs = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('button');
    expect(tabs.map((tab) => tab.getAttribute('aria-keyshortcuts'))).toEqual(['2', '3', '4', '5']);
    expect(tabs.map((tab) => tab.querySelector('kbd')?.textContent)).toEqual(['2', '3', '4', '5']);
  });

  it('is never the see-through phone dock: it sits in the top bar, which has its own ground', () => {
    render(<Dock active="galaxy" badges={quiet} onSelect={vi.fn()} bar />);
    const nav = screen.getByRole('navigation');
    expect(nav).not.toHaveAttribute('data-clear');
    expect(nav).toHaveAttribute('data-bar');
  });

  it('carries the same badges and the same routing', async () => {
    const onSelect = vi.fn();
    render(<Dock active="galaxy" badges={{ ...quiet, intel: 3 }} onSelect={onSelect} bar />);
    await userEvent.click(screen.getByRole('button', { name: 'Intel · New reports: 3' }));
    expect(onSelect).toHaveBeenCalledWith('intel');
  });
});
