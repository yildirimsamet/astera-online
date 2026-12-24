import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Contact } from '../src/api/schemas.js';
import { ContactFocus } from '../src/galaxy/FocusPanel.js';
import i18n from '../src/i18n/index.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(),
  openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};
const card = (patch: Partial<Contact>) => {
  const contact: Contact = {
    id: 'c', kind: 'fleet', fleet: { DART: 4 }, from: { x: 0, y: 0, z: 0 }, to: { x: 100, y: 0, z: 0 },
    startAt: new Date(Date.now() - 60_000), endAt: new Date(Date.now() + 60_000), ...patch,
  };
  render(<BaseGameContext.Provider value={game}><ContactFocus contact={contact} open onToggle={vi.fn()} onClose={vi.fn()} /></BaseGameContext.Provider>);
};

beforeEach(async () => { await i18n.changeLanguage('en'); });

/** Owner 2026-12-24: the others' cargo rockets fly in the galaxy, and a fleet over a base wears a sign; the card must say the same. */
describe('the card of a fleet somebody else flies', () => {
  it('says that it waits in orbit, not that its arrival is unknown', () => {
    card({ orbiting: true });
    expect(screen.getByText('Waiting in orbit')).toBeInTheDocument();
    expect(screen.getByText('In orbit')).toBeInTheDocument();
    expect(screen.queryByText('Arrival unknown')).toBeNull();
    expect(screen.queryByText('Somebody is moving')).toBeNull();
  });

  it('still says it is under fire once the battle is on', () => {
    card({ orbiting: true, engagement: { arriveAt: new Date(), endsAt: new Date(Date.now() + 60_000), target: { x: 100, y: 0, z: 0 } } });
    expect(screen.getByText('Under fire')).toBeInTheDocument();
    expect(screen.queryByText('Waiting in orbit')).toBeNull();
  });

  it('calls a cargo rocket flying alone by its name', () => {
    card({ fleet: {}, capsule: true });
    expect(screen.getByText('Cargo rocket')).toBeInTheDocument();
    expect(screen.queryByText('Squadron')).toBeNull();
    expect(screen.getByText('No ships left with it')).toBeInTheDocument();
    expect(screen.queryByText('0 ships')).toBeNull();
  });

  it('stays the fleet\'s card while ships fly with the rocket', () => {
    card({ capsule: true });
    expect(screen.getByText('Squadron')).toBeInTheDocument();
    expect(screen.getByText('4 ships')).toBeInTheDocument();
  });
});
