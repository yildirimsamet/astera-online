import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import type { RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { ToastProvider } from '../src/ui/Toast.js';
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
  welcome: vi.fn(),
  openWelcome: vi.fn(),
}));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/api/queries.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../src/api/queries.js');
  return { ...actual, usePending: () => ({ data: { pending: [] } }) };
});
/** What the shell last told the scene's camera, and how the scene tells the shell where it turned. */
const scene = vi.hoisted((): { home?: number; turned?: (away: boolean) => void } => ({}));
vi.mock('../src/v2base/BaseScene.js', () => ({
  BaseScene: ({ home, turned, onWarm }: { home?: number; turned?: (away: boolean) => void; onWarm?: () => void }) => {
    scene.home = home;
    scene.turned = turned;
    useEffect(() => { onWarm?.(); }, [onWarm]);
    return <div data-testid="base-scene" />;
  },
}));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null, ScenePending: () => null }));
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

function renderShell(
  raids: readonly RaidView[],
  onGalaxy = vi.fn(),
  ordersFor: string | null = null,
  closeOrders = vi.fn(),
  onShopShelf = vi.fn(),
) {
  const game: BaseGame = {
    raids,
    attack: vi.fn(),
    abort: vi.fn(),
    aborting: null,
    watch: vi.fn(),
    openBase: vi.fn(),
    toGalaxy: onGalaxy,
    onBase: true,
    openStore: vi.fn(), openShop: vi.fn(),
    handsOn: false, ordersFor, openOrders: vi.fn(), closeOrders,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BaseGameContext.Provider value={game}>
          <V2Shell shown story={null} onStory={() => undefined} shopShelf={null} onShopShelf={onShopShelf} onHands={() => undefined} />
        </BaseGameContext.Provider>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('V2Shell base corners', () => {
  beforeEach(() => {
    localStorage.clear();
    api.v2Base.mockResolvedValue(baseData());
    api.v2RaidLog.mockResolvedValue([]);
    api.welcome.mockResolvedValue({ welcome: null });
    api.openWelcome.mockResolvedValue({ box: 1, granted: { alloy: 1000, crystal: 1000, gems: 5 } });
  });
  afterEach(() => { cleanup(); localStorage.clear(); });

  it('keeps only the Build corner tile; the way to the galaxy is the dock (owner 2026-12-05)', async () => {
    renderShell([myRaid], vi.fn());
    const build = await screen.findByRole('button', { name: new RegExp(`^${i18n.t('base2.shop.open')}(?: ·|$)`) });
    expect(build).toHaveClass('gk-act--corner');
    expect(build).toHaveAttribute('data-tone', 'action');
    expect(screen.queryByRole('button', { name: i18n.t('dock.galaxy') })).toBeNull();
  });

  it('has no layout-edit button in the corner: a building is moved by dragging it (owner 2026-12-09 S4)', async () => {
    renderShell([myRaid], vi.fn());
    await screen.findByRole('button', { name: new RegExp(`^${i18n.t('base2.shop.open')}(?: ·|$)`) });
    expect(screen.queryByRole('button', { name: i18n.t('base2.edit.open') })).toBeNull();
  });

  it('draws no raid clock of its own: the fleet strip under the bar says it (owner 2026-12-06, 74.png)', async () => {
    const { container } = renderShell([myRaid]);
    await screen.findByTestId('base-scene');
    expect(container.querySelector('.v2-base__raid')).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.raid.status')) })).toBeNull();
  });

  it('says production stopped as a chip in the top row, not a banner over the base; a press says why (owner 2026-12-18)', async () => {
    const long = T0 - 25 * 3_600_000;
    api.v2Base.mockResolvedValue({ ...baseData(), doc: settleDoc(starterBase(long), long) });
    const { container } = renderShell([]);
    const chip = await screen.findByRole('button', { name: i18n.t('base2.stopped.title') });
    expect(container.querySelector('.v2-base__chips')).toContainElement(chip);
    expect(container.querySelector('.v2-base__stopped')).toBeNull();
    expect(screen.queryByText(i18n.t('base2.stopped.body'))).toBeNull();
    await userEvent.click(chip);
    expect(await screen.findByText(i18n.t('base2.stopped.body'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: i18n.t('base2.stopped.start') })).toBeInTheDocument();
  });

  it('shows the raid orders sheet when the shell is told to open them, and closes it through the game', async () => {
    const close = vi.fn();
    renderShell([myRaid], vi.fn(), 'r1', close);
    expect(await screen.findByRole('dialog', { name: 'raid orders r1' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'close raid' }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  /** Owner 2026-12-09: the base turns round under two fingers; a compass, only while turned, brings it back. */
  it('shows a compass only while the base is turned away from its first facing; it turns the view back', async () => {
    renderShell([]);
    await screen.findByTestId('base-scene');
    const label = i18n.t('base2.view.home');
    expect(screen.queryByRole('button', { name: label })).toBeNull();
    act(() => { scene.turned?.(true); });
    const compass = await screen.findByRole('button', { name: label });
    const before = scene.home ?? 0;
    await userEvent.click(compass);
    expect(scene.home).toBe(before + 1);
    act(() => { scene.turned?.(false); });
    expect(screen.queryByRole('button', { name: label })).toBeNull();
  });

  it('shows no orders sheet for a raid that has gone', async () => {
    renderShell([myRaid], vi.fn(), 'gone');
    await screen.findByTestId('base-scene');
    expect(screen.queryByRole('dialog', { name: /raid orders/ })).toBeNull();
  });

  it('shows Faz 5 onboarding Step 1 (TOWER) with Build cue, opens Defense shelf, and respects Skip', async () => {
    const onShopShelf = vi.fn();
    const { container } = renderShell([], vi.fn(), null, vi.fn(), onShopShelf);
    const banner = await screen.findByTestId('v2-tutorial-banner');
    expect(banner).toHaveAttribute('data-step', 'TOWER');
    expect(container.querySelector('[data-tutorial-cue="build"]')).not.toBeNull();

    await userEvent.click(screen.getByRole('button', { name: i18n.t('base2.tutorial.openBuild') }));
    expect(onShopShelf).toHaveBeenCalledWith('DEFENSE');

    await userEvent.click(screen.getByRole('button', { name: i18n.t('base2.tutorial.skip') }));
    expect(screen.queryByTestId('v2-tutorial-banner')).toBeNull();
    expect(container.querySelector('[data-tutorial-cue]')).toBeNull();
  });

  it('auto-opens the 7-day Welcome Rewards showcase on Step 6 (WELCOME)', async () => {
    const d = settleDoc(starterBase(T0), T0);
    const readyDoc = {
      ...d,
      econ: {
        ...d.econ,
        buildings: [
          ...d.econ.buildings,
          { id: 'b1', type: 'BASTION', level: 1 },
          { id: 'sy1', type: 'SHIPYARD', level: 1 },
          { id: 'fh1', type: 'FLEET_HANGAR', level: 1 },
          { id: 'dock2', type: 'BUILDER_DOCK', level: 1 },
        ],
      },
      army: [{ ship: 'SWARM' as const, level: 1, hpLost: 0 }],
    };
    localStorage.setItem('astera.v2.tutorial', JSON.stringify({ practiced: true, collected: true }));
    api.v2Base.mockResolvedValue({ ...baseData(), doc: readyDoc });
    api.welcome.mockResolvedValue({
      welcome: {
        opened: 0,
        box: 1,
        readyAt: new Date(T0 - 1_000),
        payout: { alloy: 1000, crystal: 1000, deuterium: 0, gems: 5 },
        daysLeft: 7,
      },
    });
    renderShell([]);
    expect(await screen.findByText(i18n.t('base2.tutorial.welcomeTitle'))).toBeInTheDocument();
    expect(screen.getByTestId('welcome-week')).toBeInTheDocument();
  });
});
