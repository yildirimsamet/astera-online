import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { haulAtBase } from '../src/lib/collect.js';
import { readsForPlayerEvent, readsForPrivateEvent } from '../src/session/shardEvents.js';
import { MenuPanel } from '../src/shell/MenuPanel.js';
import { ProfilePage } from '../src/shell/ProfilePage.js';
import { GalaxyEventsGuide } from '../src/screens/GalaxyEventsGuide.js';
import { CommanderCard } from '../src/v2/hud/CommanderCard.js';
import { ViewChip } from '../src/v2/hud/ViewSheet.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

vi.mock('../src/legacy/snapshot.js', () => ({ useAwardSnapshot: () => null }));

const BASE_GAME: BaseGame = {
  raids: [],
  attack: () => undefined,
  abort: () => undefined,
  aborting: null,
  watch: () => undefined,
  openBase: () => undefined,
  toGalaxy: () => undefined,
  onBase: false,
  openStore: () => undefined,
  openShop: () => undefined,
  handsOn: false,
  ordersFor: null,
  openOrders: () => undefined,
  closeOrders: () => undefined,
};

function wrap(v2: boolean) {
  const api = new Api({
    fetch: () => Promise.resolve(new Response('{}', { headers: { 'content-type': 'application/json' } })),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>
        {v2 ? <BaseGameContext.Provider value={BASE_GAME}>{children}</BaseGameContext.Provider> : children}
      </ApiProvider>
    </QueryClientProvider>
  );
}

beforeEach(async () => { await i18n.changeLanguage('en'); });

describe('Faz 3B: v2 mining B-05, stream HUD invalidation and v1 UI cleanup', () => {
  it('computes v2 mining haul room from base storage capacity instead of v1 0-cap buffers', () => {
    const fits = haulAtBase(
      { resources: { ALLOY: 400, CRYSTAL: 300, DEUTERIUM: 10 }, caps: { ALLOY: 1_500, CRYSTAL: 1_500, DEUTERIUM: 500 } },
      { alloy: 500, crystal: 400, deuterium: 0 },
    );
    expect(fits).toEqual({ room: 2_300, lost: { alloy: 0, crystal: 0, deuterium: 0 } });

    const overflows = haulAtBase(
      { resources: { ALLOY: 1_400, CRYSTAL: 1_500, DEUTERIUM: 0 }, caps: { ALLOY: 1_500, CRYSTAL: 1_500, DEUTERIUM: 500 } },
      { alloy: 300, crystal: 200, deuterium: 0 },
    );
    expect(overflows).toEqual({ room: 100, lost: { alloy: 200, crystal: 200, deuterium: 0 } });
  });

  it('invalidates keys.v2Base on mining_return, mining_arrival, fleet_returned and private:mining in v2', () => {
    expect(readsForPlayerEvent('mining_return', true)).toContain(keys.v2Base);
    expect(readsForPlayerEvent('mining_arrival', true)).toContain(keys.v2Base);
    expect(readsForPlayerEvent('fleet_returned', true)).toContain(keys.v2Base);
    expect(readsForPrivateEvent('private:mining', true)).toContain(keys.v2Base);
    expect(readsForPrivateEvent('private:mining', false)).not.toContain(keys.v2Base);
  });

  it('hides season countdown, wipe note, Legacy card and Vacation door on ProfilePage in v2', () => {
    render(<ProfilePage name="Orion" onBack={() => undefined} onSignOut={() => undefined} />, { wrapper: wrap(true) });
    expect(document.querySelector('[data-menu-season]')).toBeNull();
    expect(screen.queryByText(i18n.t('galaxy.commander.wipeNote'))).toBeNull();
    expect(screen.queryByRole('button', { name: i18n.t('legacy.profile.mine') })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Vacation mode\./ })).toBeNull();
    // Account essentials remain visible
    expect(screen.getByRole('button', { name: i18n.t('galaxy.commander.signOut') })).toBeVisible();
  });

  it('omits the 1/4 worlds cell on CommanderCard when worlds is undefined', () => {
    render(
      <CommanderCard
        name="Orion"
        clan={null}
        galaxy="EU-1"
        seasonDay={null}
        rank={{ place: 2, of: 40 }}
        shield={null}
        now={Date.now()}
      />,
      { wrapper: wrap(true) },
    );
    expect(screen.queryByText(i18n.t('menu.profile.worlds'))).toBeNull();
    expect(screen.getByText('2 / 40')).toBeVisible();
  });

  it('hides the v1 Academy (Wiki/Simulator/Replay) tile on MenuPanel when seasonless is true', () => {
    render(
      <MenuPanel
        page="home"
        galaxy="EU-1"
        shard="EU-1"
        endsAt={null}
        onPageChange={() => undefined}
        onOpen={() => undefined}
        onSignOut={() => undefined}
        onReplayAcademy={() => undefined}
        seasonless
      />,
      { wrapper: wrap(true) },
    );
    expect(document.querySelector('[data-menu-tile="academy"]')).toBeNull();
  });

  it('renders compass glyph instead of telescope art on ViewChip in v2', () => {
    const { container } = render(<ViewChip layersOn={false} onOpen={() => undefined} baseGame />);
    expect(container.querySelector('img[src*="hud-view"]')).toBeNull();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('hides closed v1 events (Trade, Convoy, Signals) on GalaxyEventsGuide in v2', () => {
    render(<GalaxyEventsGuide onClose={() => undefined} />, { wrapper: wrap(true) });
    expect(screen.getByText(i18n.t('galaxy.eventsGuide.asteroid.title'))).toBeVisible();
    expect(screen.queryByText(i18n.t('galaxy.eventsGuide.trade.title'))).toBeNull();
    expect(screen.queryByText(i18n.t('galaxy.eventsGuide.convoy.title'))).toBeNull();
    expect(screen.queryByText(i18n.t('galaxy.eventsGuide.rift.title'))).toBeNull();
    expect(screen.queryByText(i18n.t('galaxy.eventsGuide.storm.title'))).toBeNull();
  });
});
