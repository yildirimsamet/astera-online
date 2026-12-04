import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import type { RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

const T0 = Date.UTC(2026, 11, 4, 12);
const baseData = () => ({
  planetId: 'p1',
  version: 1,
  serverNow: T0,
  trophies: 100,
  doc: settleDoc(starterBase(T0), T0),
});

const api = vi.hoisted(() => ({
  v2Base: vi.fn(),
  v2RaidLog: vi.fn(),
  v2Command: vi.fn(),
}));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/api/queries.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../src/api/queries.js');
  return { ...actual, usePending: () => ({ data: { pending: [] } }) };
});
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: () => <div data-testid="base-scene" /> }));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null }));
vi.mock('../src/v2base/MachineLayer.js', () => ({ MachineLayer: () => null }));
vi.mock('../src/v2base/ParkedFleet.js', () => ({ ParkedFleet: () => null }));
vi.mock('../src/v2base/PlaceMarks.js', () => ({ PlaceMarks: () => null }));
vi.mock('../src/v2base/RaidSheet.js', () => ({
  RaidSheet: ({ raid, onClose }: { raid: RaidView; onClose: () => void }) => (
    <div role="dialog" aria-label={`raid orders ${raid.id}`}>
      <button type="button" onClick={onClose}>close raid</button>
    </div>
  ),
}));

const { V2Shell } = await import('../src/v2base/V2Shell.js');

const myRaid: RaidView = {
  id: 'r1',
  missionId: 'm1',
  role: 'ATTACKER',
  status: 'ORBIT_READY',
  planetId: 'p2',
  opponent: 'Vega',
  arrivesAt: new Date(T0 - 30_000).toISOString(),
  orbitExpiresAt: new Date(T0 + 270_000).toISOString(),
  busy: false,
  aborted: null,
  result: null,
};

function renderShell(raids: readonly RaidView[], onGalaxy = vi.fn()) {
  const game: BaseGame = {
    raids,
    attack: vi.fn(),
    abort: vi.fn(),
    aborting: null,
    watch: vi.fn(),
    openBase: vi.fn(),
    toGalaxy: onGalaxy,
    onBase: true,
    openStore: vi.fn(),
    handsOn: false,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <BaseGameContext.Provider value={game}>
        <V2Shell shown story={null} onStory={() => undefined} onGalaxy={onGalaxy} onHands={() => undefined} />
      </BaseGameContext.Provider>
    </QueryClientProvider>,
  );
}

describe('V2Shell base corners', () => {
  beforeEach(() => {
    api.v2Base.mockResolvedValue(baseData());
    api.v2RaidLog.mockResolvedValue([]);
  });
  afterEach(() => { cleanup(); });

  it('shows compact corner tiles for Galaxy and Build, and Galaxy always goes to the galaxy', async () => {
    const onGalaxy = vi.fn();
    renderShell([myRaid], onGalaxy);
    const galaxy = await screen.findByRole('button', { name: i18n.t('dock.galaxy') });
    expect(galaxy).toHaveClass('gk-act--corner');
    expect(galaxy).toHaveAttribute('data-tone', 'self');
    expect(galaxy.querySelector('img')?.getAttribute('src')).toMatch(/nav-galaxy\.webp$/);

    const build = screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.shop.open')}(?: ·|$)`) });
    expect(build).toHaveClass('gk-act--corner');
    expect(build).toHaveAttribute('data-tone', 'action');

    await userEvent.click(galaxy);
    expect(onGalaxy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'raid orders r1' })).toBeNull();
  });

  it('opens the raid orders sheet from the raid clock while a raid is active', async () => {
    renderShell([myRaid]);
    const clock = await screen.findByRole('button', { name: new RegExp(i18n.t('base2.raid.status')) });
    await userEvent.click(clock);
    expect(screen.getByRole('dialog', { name: 'raid orders r1' })).toBeInTheDocument();
  });
});
