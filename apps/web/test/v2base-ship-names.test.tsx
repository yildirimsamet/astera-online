import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHIP_TYPES, starterBase } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import type { GalaxyPlanet, IntelView, Report } from '../src/api/schemas.js';
import { PlanetFocus } from '../src/galaxy/FocusPanel.js';
import i18n from '../src/i18n/index.js';
import { hullLabel, hullName, setBaseSeason } from '../src/i18n/names.js';
import { roomOf } from '../src/lib/fleetPage.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { FleetPage } from '../src/v2/hud/FleetPage.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { planetView } from './fixtures.js';

const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(),
  openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};

afterEach(async () => {
  setBaseSeason(false);
  await i18n.changeLanguage('en');
});

describe('one set of ship names in a base season', () => {
  it('picks v1 names in a v1 season and base2 ship names in a base season', async () => {
    await i18n.changeLanguage('tr');
    setBaseSeason(false);
    expect(hullLabel('SHIELD')).toBe('Öncü');
    expect(hullName('REPAIR')).toBe('Şifacı');
    expect(hullName('EMP')).toBe('Bozucu');
    expect(hullName('UNKNOWN_HULL')).toBeNull();

    setBaseSeason(true);
    for (const ship of SHIP_TYPES) {
      expect(hullLabel(ship)).toBe(i18n.t(`base2.ships.${ship}`));
      expect(hullName(ship)).toBe(i18n.t(`base2.ships.${ship}`));
    }
    expect(hullLabel('SHIELD')).toBe('Kalkan');
    expect(hullName('REPAIR')).toBe('Tamirci');
    expect(hullName('EMP')).toBe('EMP');
    // Non-base hulls keep their vocabulary names.
    expect(hullLabel('PROSPECTOR')).toBe('Kazıcı');
    expect(hullName('UNKNOWN_HULL')).toBeNull();
  });

  it('fleet page renders v2 ship names in a base season and v1 names otherwise', async () => {
    await i18n.changeLanguage('tr');
    const worlds = [{
      id: 'p1', name: 'Quillon', capital: true, active: true,
      fleet: { SHIELD: 3, REPAIR: 2, EMP: 1 }, away: 0, docked: 0,
      room: roomOf({ hangar: 80, hangarUsed: 20, hangarCeiling: 180, ground: 0, groundUsed: 0 }),
    }];
    const props = {
      tab: 'home' as const, onTab: vi.fn(), now: 0, bays: { used: 0, total: 5 }, hangar: { used: 20, total: 80 },
      flights: [], worlds, recalling: null, onFocus: vi.fn(), onRecall: vi.fn(),
      onOpenRepairStation: vi.fn(), onFocusWorld: vi.fn(), onClose: vi.fn(),
    };

    const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const doc = {
      ...starterBase(0),
      army: [
        { ship: 'SHIELD' as const, level: 1, hpLost: 0 },
        { ship: 'REPAIR' as const, level: 1, hpLost: 0 },
        { ship: 'EMP' as const, level: 1, hpLost: 0 },
      ],
    };
    queries.setQueryData(keys.v2Base, { doc, serverTime: new Date(0).toISOString() });
    const wrap = (children: ReactNode) => (
      <QueryClientProvider client={queries}>
        <ApiProvider api={api}>{children}</ApiProvider>
      </QueryClientProvider>
    );

    const { rerender } = render(wrap(
      <BaseGameContext.Provider value={game}>
        <FleetPage {...props} />
      </BaseGameContext.Provider>,
    ));
    expect(screen.getByText('Kalkan')).toBeInTheDocument();
    expect(screen.getByText('Tamirci')).toBeInTheDocument();
    expect(screen.getByText('EMP')).toBeInTheDocument();
    expect(screen.queryByText('Öncü')).toBeNull();
    expect(screen.queryByText('Şifacı')).toBeNull();
    expect(screen.queryByText('Bozucu')).toBeNull();

    rerender(wrap(<FleetPage {...props} />));
    expect(screen.getByText('Öncü')).toBeInTheDocument();
    expect(screen.getByText('Şifacı')).toBeInTheDocument();
    expect(screen.getByText('Bozucu')).toBeInTheDocument();
  });

  it('planet card renders v2 ship names in a base season', async () => {
    await i18n.changeLanguage('tr');
    window.localStorage.setItem('astera.accordion.dossier', JSON.stringify(['public', 'probe', 'battle']));
    const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
    const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queries}>
        <ApiProvider api={api}><ToastProvider>{children}</ToastProvider></ApiProvider>
      </QueryClientProvider>
    );
    const target: GalaxyPlanet = {
      id: 'p2', name: 'Grimhold', owner: 'Sable', position: { x: 200, y: 0, z: 0 }, coreTier: 2, coreLevel: 6,
      intel: 'RESOLVED', state: { kind: 'NORMAL' }, satellites: [], shielded: false, isSelf: false,
    };
    const origin = planetView({ buildings: { CORE: 4, SHIPYARD: 1 }, fleet: { SHIELD: 4 } }, { alloy: 4000, crystal: 2000 });
    const intel: IntelView = { watching: [], probeReports: [], probeCooldowns: [], radarLog: [], probeCost: { alloy: 25, crystal: 25, deuterium: 0 } };
    const report: Report = {
      id: 'r1', missionId: 'm1', kind: 'BATTLE', grade: 'DECISIVE', rounds: [], attacking: true,
      at: new Date(-60_000), opponentName: 'Sable', opponentPlanetId: 'p2', opponentPlanet: 'Grimhold',
      neutral: false, yourPlanet: origin.planet.name, yourPlanetId: origin.planet.id,
      yourFleet: {}, theirFleet: {}, yourLosses: {}, theirLosses: { SHIELD: 2, REPAIR: 1 },
      lootAlloy: 0, lootCrystal: 0, lootDeuterium: 0, dominion: null,
      shieldAbsorbed: 0, cargoLimited: false, defenceSalvage: {},
      yourDamage: [], disruptedMinutes: 0, wreckValue: 0,
    };
    render(
      <Wrapper>
        <BaseGameContext.Provider value={game}>
          <PlanetFocus target={target} planet={origin} intel={intel} reports={[report]} now={0}
            onClose={vi.fn()} onAttack={vi.fn()} onInstallTelescope={vi.fn()} onLaunched={vi.fn()} open onToggle={vi.fn()} />
        </BaseGameContext.Provider>
      </Wrapper>,
    );
    expect(document.body.textContent).toContain('2 Kalkan · 1 Tamirci');
    expect(document.body.textContent).not.toContain('Öncü');
    expect(document.body.textContent).not.toContain('Şifacı');
  });
});
