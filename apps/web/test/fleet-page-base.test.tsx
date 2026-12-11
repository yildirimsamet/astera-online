import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import i18n from '../src/i18n/index.js';
import { roomOf } from '../src/lib/fleetPage.js';
import { FleetPage } from '../src/v2/hud/FleetPage.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

/** v2 G7a: in a base season ships stand in the base's Fleet Hangars and pirates are closed, so the Fleet page shows neither the old Hangar nor a pirate. */
const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };

describe('the fleet page in a base season', () => {
  it('has no old Hangar, and its empty line names no pirate', () => {
    render(
      <BaseGameContext.Provider value={game}>
        <FleetPage tab="air" onTab={vi.fn()} now={0} bays={{ used: 0, total: 5 }} hangar={{ used: 540, total: 80 }} flights={[]}
          worlds={[{ id: 'p', name: 'Quillon', capital: true, active: true, fleet: {}, away: 0, docked: 0,
            room: roomOf({ hangar: 80, hangarUsed: 540, hangarCeiling: 180, ground: 0, groundUsed: 0 }) }]}
          recalling={null} onFocus={vi.fn()} onRecall={vi.fn()} onOpenRepairStation={vi.fn()} onFocusWorld={vi.fn()} onClose={vi.fn()} />
      </BaseGameContext.Provider>,
    );
    expect(screen.queryByText(i18n.t('fleetPage.hangar'))).toBeNull();
    expect(screen.getByText(i18n.t('fleetPage.emptyAirBase'))).toBeInTheDocument();
    expect(i18n.t('fleetPage.emptyAirBase')).not.toMatch(/pirate|fleetPage/i);
  });
});
