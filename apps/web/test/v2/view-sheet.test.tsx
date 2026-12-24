import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import i18n from '../../src/i18n/index.js';
import { ViewChip, ViewSheet, type ViewSheetProps } from '../../src/v2/hud/ViewSheet.js';
import { GalaxyReadout } from '../../src/v2/hud/GalaxyCorners.js';

/**
 * THE VIEW CHIP. The "every surface's new place" table (docs/ui-v2/gozlemevi.md):
 * the sensor switches and the events guide move from the disc's corner into one
 * chip at top right, and the disc caption (`DiscReadout`) heads the sheet it
 * opens. The rules the old switches kept come with them.
 */

const props = (over: Partial<ViewSheetProps> = {}): ViewSheetProps => ({
  shard: 'EU-1',
  telescope: true,
  onToggleTelescope: vi.fn(),
  onOpenEvents: vi.fn(),
  onClose: vi.fn(),
  ...over,
});

describe('the view chip', () => {
  /** Owner, 2026-09-24: the telescope says it; the word beside it was the only word in the corner. */
  it('opens the view, and says so with its icon alone', async () => {
    const onOpen = vi.fn();
    render(<ViewChip layersOn onOpen={onOpen} />);
    const chip = screen.getByRole('button', { name: 'View' });
    expect(chip.textContent).toBe('');
    await userEvent.click(chip);
    expect(onOpen).toHaveBeenCalledTimes(1);
    // The Academy and the visual tools find it by its handle.
    expect(chip.closest('[data-view-chip]')).not.toBeNull();
  });
});

/**
 * G1-d2 (2026-11-14): the view is a painted telescope, as the bell and chat are painted; a
 * light at its foot says a sensor's reach is drawn on the map, as the old teal ring said.
 */
describe('the view chip on the kit', () => {
  it('is a painted telescope, lit while a reach is drawn', () => {
    const { rerender } = render(<ViewChip layersOn={false} onOpen={vi.fn()} />);
    const chip = screen.getByRole('button', { name: 'View' });
    expect(chip).toHaveClass('gk-round');
    expect(chip.querySelector('img')?.getAttribute('src')).toMatch(/hud-view\.webp$/);
    expect(chip).not.toHaveAttribute('data-lit');
    rerender(<ViewChip layersOn onOpen={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'View' })).toHaveAttribute('data-lit');
  });
});

/**
 * WHAT IS OUT THERE, AT A GLANCE (owner, 2026-09-24): who is in the galaxy and what it
 * holds, back at the top right where the disc's caption was — not a sheet away.
 */
describe('the galaxy readout', () => {
  const counts = { worlds: 212, fleetsAway: 3, rocks: 9, pirates: 0, wrecks: 1 };

  it('opens a compact rock list and focuses the chosen object', async () => {
    const onFocus = vi.fn();
    render(<GalaxyReadout counts={counts} targets={[
      { kind: 'asteroid', id: 'rock-1', label: 'Level 2 rock', detail: '2,400 ore' },
      { kind: 'debris', id: 'wreck-1', label: 'Wreck 1', detail: '600 resources' },
    ]} onFocusTarget={onFocus} />);

    const rockCount = screen.getByRole('button', { name: /9 rocks/i });
    expect(rockCount).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(rockCount);
    expect(rockCount).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('list', { name: /rocks/i })).toBeInTheDocument();
    expect(screen.queryByText('Wreck 1')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Level 2 rock/i }));
    expect(onFocus).toHaveBeenCalledWith({ kind: 'asteroid', id: 'rock-1' });
    expect(rockCount).toHaveAttribute('aria-expanded', 'false');
  });

  it('switches categories and never offers a dead pirate target', async () => {
    const onFocus = vi.fn();
    render(<GalaxyReadout counts={{ ...counts, pirates: 1 }} targets={[
      { kind: 'asteroid', id: 'rock-1', label: 'Level 2 rock', detail: '2,400 ore' },
      { kind: 'contact', id: 'pirate-1', label: 'Pirate L3-A1', detail: '12m left' },
    ]} onFocusTarget={onFocus} />);
    await userEvent.click(screen.getByRole('button', { name: /9 rocks/i }));
    await userEvent.click(screen.getByRole('button', { name: /1 pirate/i }));
    expect(screen.queryByText('Level 2 rock')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Pirate L3-A1/i }));
    expect(onFocus).toHaveBeenCalledWith({ kind: 'contact', id: 'pirate-1' });
  });

  it('dismisses the target list when the player returns to the map', async () => {
    render(<GalaxyReadout counts={counts} targets={[
      { kind: 'asteroid', id: 'rock-1', label: 'Level 2 rock', detail: '2,400 ore' },
    ]} onFocusTarget={vi.fn()} />);
    const rockCount = screen.getByRole('button', { name: /9 rocks/i });
    await userEvent.click(rockCount);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('list', { name: /rocks/i })).toBeNull();
    await userEvent.click(rockCount);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('list', { name: /rocks/i })).toBeNull();
  });

  it('does not reopen an old category when its targets vanish and later return', async () => {
    const first = { kind: 'asteroid' as const, id: 'rock-1', label: 'Rock 1', detail: '100 ore' };
    const second = { kind: 'asteroid' as const, id: 'rock-2', label: 'Rock 2', detail: '200 ore' };
    const onFocus = vi.fn();
    const view = render(<GalaxyReadout counts={{ ...counts, rocks: 1 }} targets={[first]} onFocusTarget={onFocus} />);
    await userEvent.click(screen.getByRole('button', { name: /1 rock/i }));
    expect(screen.getByRole('list', { name: /rock/i })).toBeInTheDocument();

    view.rerender(<GalaxyReadout counts={{ ...counts, rocks: 0 }} targets={[]} onFocusTarget={onFocus} />);
    view.rerender(<GalaxyReadout counts={{ ...counts, rocks: 1 }} targets={[second]} onFocusTarget={onFocus} />);
    const rockCount = within(screen.getByTestId('view-caption')).getByRole('button', { name: /1 rock/i });
    expect(rockCount).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: /rock/i })).toBeNull();
    expect(rockCount).not.toHaveAttribute('aria-controls');
  });

  it('shows only activity over the last 24 hours, even when a live count is available', () => {
    const population = { online: 6, onlineToday: 41 };
    render(<GalaxyReadout {...population} counts={counts} />);
    expect(screen.getByText(/online in 24h/)).toHaveTextContent('41 online in 24h');
    expect(screen.queryByText('6 online')).toBeNull();
  });

  it('shows the daily count independently of an instantaneous count', () => {
    render(<GalaxyReadout onlineToday={100} counts={counts} />);
    expect(screen.getByText(/online in 24h/)).toHaveTextContent('100 online in 24h');
  });

  it('preserves a measured daily zero', () => {
    render(<GalaxyReadout onlineToday={0} counts={counts} />);
    expect(screen.getByText(/online in 24h/)).toHaveTextContent('0 online in 24h');
  });

  it('omits unknown daily activity without falling back to a live count', () => {
    const population = { online: 6 };
    render(<GalaxyReadout {...population} counts={counts} />);
    expect(screen.queryByText(/online|24h/)).toBeNull();
  });

  it('counts what is out there, leaving out what is not', () => {
    render(<GalaxyReadout counts={counts} />);
    const caption = screen.getByTestId('view-caption');
    expect(caption).toHaveTextContent(/212 worlds/);
    expect(caption).toHaveTextContent(/rock/i);
    expect(caption).not.toHaveTextContent(/pirate/i);
  });
});

/**
 * ON THE GAME KIT (G1-d2, 2026-11-14). Who is here reads as a quiet line; what can be found is
 * a row of counts, each in the colour of what it counts with its mark, and a press drops the
 * list of them in that colour.
 */
describe('the galaxy readout on the kit', () => {
  const all = { worlds: 212, fleetsAway: 3, rocks: 9, pirates: 2, wrecks: 4, monuments: 8 };
  const paints = (container: HTMLElement) =>
    [...container.querySelectorAll('.gk-tally')].map((tally) => tally.getAttribute('data-paint'));

  it('counts what can be found in the colour of each, and who is here in a line of words', () => {
    const { container } = render(<GalaxyReadout counts={all} />);
    expect(paints(container)).toEqual(['crystal', 'hostile', 'alloy', 'deut']);
    const line = screen.getByText(/212 worlds/);
    expect(line).toHaveTextContent('212 worlds · 3 fleets away');
    expect(line.closest('button')).toBeNull();
  });

  it('drops the list in the colour of the count pressed', async () => {
    const { container } = render(<GalaxyReadout counts={all} targets={[
      { kind: 'debris', id: 'wreck-1', label: 'Wreck 1', detail: '600 resources' },
    ]} onFocusTarget={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: '4 wrecks' }));
    expect(container.querySelector('.gk-drop')).toHaveAttribute('data-paint', 'alloy');
    expect(screen.getByRole('list', { name: '4 wrecks' })).toBeInTheDocument();
  });
});

describe('the view sheet', () => {
  it('names the galaxy by its code, and leaves the counts to the corner', () => {
    render(<ViewSheet {...props()} />);
    expect(screen.getByText('EU-1')).toBeInTheDocument();
    expect(screen.queryByTestId('view-caption')).toBeNull();
  });

  it('always offers the Telescope layer and reports its switch', async () => {
    const onToggleTelescope = vi.fn();
    render(<ViewSheet {...props({ onToggleTelescope })} />);
    const telescope = screen.getByRole('switch', { name: /Telescope reach/ });
    expect(telescope).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(telescope);
    expect(onToggleTelescope).toHaveBeenCalledTimes(1);
  });

  it('offers no Radar layer to a commander with no Radar — absent, not dead', () => {
    render(<ViewSheet {...props()} />);
    expect(screen.queryByRole('switch', { name: /Radar/ })).toBeNull();
  });

  it('offers the Radar layer once a Radar is running', async () => {
    const onToggleRadar = vi.fn();
    render(<ViewSheet {...props({ radar: false, onToggleRadar })} />);
    const radar = screen.getByRole('switch', { name: /Radar reach/ });
    expect(radar).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(radar);
    expect(onToggleRadar).toHaveBeenCalledTimes(1);
  });

  /**
   * A LAYER IS SWITCHED TO BE SEEN. The sheet closes on the press so the circle it
   * just drew is on screen at once — and the Academy's Telescope exercise, which
   * offers no close button, is not left under a sheet.
   */
  /** Owner 2026-12-24: the lever read as the Radar's own power switch; it only draws the area. */
  it('says the Radar lever only shows the area and the Radar works either way', () => {
    render(<ViewSheet {...props({ radar: false, onToggleRadar: vi.fn() })} />);
    expect(screen.getByRole('switch', { name: /Radar reach/ })).toHaveTextContent('Only shows the area. Your radar works even when this is off.');
  });

  it('closes itself once a layer is switched, so the result shows on the map', async () => {
    const onClose = vi.fn();
    const onToggleTelescope = vi.fn();
    render(<ViewSheet {...props({ onClose, onToggleTelescope })} />);
    await userEvent.click(screen.getByRole('switch', { name: /Telescope reach/ }));
    expect(onToggleTelescope).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('marks each layer by its instrument, for the Academy to point at', () => {
    render(<ViewSheet {...props({ radar: false, onToggleRadar: vi.fn() })} />);
    expect(screen.getByRole('switch', { name: /Telescope reach/ }).closest('[data-sensor-toggle]')).toHaveAttribute('data-sensor-toggle', 'telescope');
    expect(screen.getByRole('switch', { name: /Radar reach/ }).closest('[data-sensor-toggle]')).toHaveAttribute('data-sensor-toggle', 'radar');
  });

  /** C10: a layer is switched with the kit's lever switch, its instrument pictured beside it. */
  it('switches each layer with the kit switch, beside its instrument', () => {
    render(<ViewSheet {...props({ radar: false, onToggleRadar: vi.fn() })} />);
    for (const name of [/Telescope reach/, /Radar reach/]) {
      const layer = screen.getByRole('switch', { name });
      expect(layer).toHaveClass('gk-toggle');
      expect(layer.querySelector('img.gk-toggle__art')).not.toBeNull();
    }
  });

  it('opens the events guide from a kit door', () => {
    render(<ViewSheet {...props()} />);
    expect(screen.getByRole('button', { name: 'Galaxy events guide' })).toHaveClass('gk-ledger__row');
  });

  it('opens the galaxy events guide', async () => {
    const onOpenEvents = vi.fn();
    render(<ViewSheet {...props({ onOpenEvents })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Galaxy events guide' }));
    expect(onOpenEvents).toHaveBeenCalledTimes(1);
  });

  it('speaks Turkish, and so does the readout', async () => {
    render(<><ViewSheet {...props()} /><GalaxyReadout onlineToday={100} counts={{ worlds: 212, fleetsAway: 0, rocks: 0, pirates: 0, wrecks: 0 }} /></>);
    await act(async () => { await i18n.changeLanguage('tr'); });
    expect(screen.getByText(/24 saatte/)).toHaveTextContent('24 saatte 100 çevrimiçi');
    expect(within(screen.getByRole('dialog')).getByRole('switch', { name: /Teleskop menzili/ })).toBeInTheDocument();
    await act(async () => { await i18n.changeLanguage('en'); });
  });
});

/** H1 (owner 2026-11-16): "28 world yazısını da kaldır, online section tamamen kalksın" — the finds alone lead the corner. */
describe('the readout without its census', () => {
  it('leaves out who is here and keeps what can be found', () => {
    const view = render(<GalaxyReadout census={false} counts={{ worlds: 28, fleetsAway: 3, rocks: 9, pirates: 2, wrecks: 4, monuments: 8 }} />);
    expect(screen.queryByText(/28 worlds/)).toBeNull();
    expect(view.container.querySelectorAll('.gk-tally')).toHaveLength(4);
  });
});


/**
 * NO RADAR, A WAY TO ONE (owner 2026-12-07: "radar'ım yoksa bu modal'a radar kur gibi bir buton eklemek lazım"): the
 * layers list has no radar switch until a Radar Station stands, so the sheet offers to build one instead; the press
 * closes the sheet and goes there.
 */
describe('the view sheet without a radar', () => {
  it('offers to build a Radar Station, and goes there on the press', async () => {
    const onBuildRadar = vi.fn();
    const onClose = vi.fn();
    render(<ViewSheet {...props({ onBuildRadar, onClose })} />);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(i18n.t('view.buildRadar')) }));
    expect(onBuildRadar).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows the radar switch instead once a radar stands', () => {
    render(<ViewSheet {...props({ radar: false, onToggleRadar: vi.fn(), onBuildRadar: vi.fn() })} />);
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('view.buildRadar')) })).toBeNull();
  });
});
