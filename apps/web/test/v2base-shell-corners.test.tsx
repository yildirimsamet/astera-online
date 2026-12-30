import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase } from '@astera/rules/base2d';
import type { RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, OpenChatContext, type BaseGame } from '../src/v2base/baseGame.js';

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
  return {
    ...actual,
    usePending: () => ({ data: { pending: [] } }),
    useChatUnread: () => ({ data: { count: 2 } }),
    useDmUnread: () => ({ data: { count: 1 } }),
    useClanBadge: () => ({ data: { clanChatUnread: 4 } }),
  };
});
/** What the shell last told the scene's camera, and how the scene tells the shell where it turned. */
const scene = vi.hoisted((): { home?: number; turned?: (away: boolean) => void; selected?: { id: string } | null } => ({}));
vi.mock('../src/v2base/BaseScene.js', () => ({
  BaseScene: ({ home, turned, selected, onWarm }: { home?: number; turned?: (away: boolean) => void; selected?: { id: string } | null; onWarm?: () => void }) => {
    scene.home = home;
    scene.selected = selected;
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
  openChat: (() => void) | null = null,
  asked: { buildingAsk?: string; onBuildingAsk?: (id: string | null) => void } = {},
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
          <OpenChatContext.Provider value={openChat}>
            <V2Shell shown story={null} onStory={() => undefined} shopShelf={null} onShopShelf={onShopShelf} onHands={() => undefined} {...asked} />
          </OpenChatContext.Provider>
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
  afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });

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

  /** Owner 2026-12-25: "ekranın ortasına doğru çıkan düşman yörüngede uyarısını kaldır, zaten en üstte aynı bildirim var." */
  it.each(['ORBIT_READY', 'SCOUTING', 'ACTIVE'] as const)('says nothing of its own over the base about an enemy there (%s): the top line does', async (status) => {
    renderShell([{ ...myRaid, role: 'DEFENDER', status }], vi.fn());
    await screen.findByRole('button', { name: new RegExp(`^${i18n.t('base2.shop.open')}(?: ·|$)`) });
    expect(screen.queryByRole('alert')).toBeNull();
    for (const phase of ['ORBIT', 'SCOUTING', 'FIGHTING'] as const) expect(screen.queryByText(i18n.t(`base2.raid.incoming.${phase}`))).toBeNull();
  });

  /** Owner 2026-12-23: "Üs ekranındaki chat icon'u -> inşa butonunun üstüne taşı." */
  it('opens the chat from right over Build, counting every unread line as the galaxy does', async () => {
    localStorage.setItem('astera.v2.tutorial', JSON.stringify({ skipped: true }));
    const openChat = vi.fn();
    renderShell([], vi.fn(), null, vi.fn(), vi.fn(), openChat);
    const chat = await screen.findByRole('button', { name: `${i18n.t('bell.chat')} · ${i18n.t('bell.chatUnread', { count: 7 })}` });
    const build = screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.shop.open')}(?: ·|$)`) });
    expect(chat.closest('.v2-base__right')).toContainElement(build);
    expect(chat.compareDocumentPosition(build) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(chat);
    expect(openChat).toHaveBeenCalledTimes(1);
  });

  it('keeps the chat shut while the first lessons run, and draws none where there is no chat to open', async () => {
    const openChat = vi.fn();
    const { unmount } = renderShell([], vi.fn(), null, vi.fn(), vi.fn(), openChat);
    await screen.findByTestId('v2-tutorial-coach');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${i18n.t('bell.chat')}`) }));
    expect(openChat).not.toHaveBeenCalled();
    unmount();
    renderShell([]);
    await screen.findByTestId('base-scene');
    expect(screen.queryByRole('button', { name: new RegExp(`^${i18n.t('bell.chat')}`) })).toBeNull();
  });

  /** Owner 2026-12-22: "Saat varken dakika yazmaya gerek yok, son 59 dk kala yazsın": as on the galaxy. */
  it.each([
    [7 * 60 + 20, () => i18n.t('units.hours', { h: 7 })],
    [59, () => i18n.t('units.minutes', { m: 59 })],
  ])('says a shield of %i minutes without minutes beside an hour', async (minutes, said) => {
    vi.spyOn(Date, 'now').mockReturnValue(T0);
    api.v2Base.mockResolvedValue({ ...baseData(), shieldUntil: new Date(T0 + minutes * 60_000 + 30_000).toISOString() });
    renderShell([]);
    await screen.findByTestId('base-scene');
    const words = await screen.findByText(i18n.t('base2.shield', { time: said() }));
    expect(words.parentElement).toHaveTextContent(new RegExp(`${said()}$`));
  });

  /** Owner 2026-12-29: whoever is raided sees the shield and the boost on the base, and a press says what the boost is. */
  it('the boost a raid left stands beside the shield, and a press says why it is there', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(T0);
    const until = T0 + 7 * 3_600_000 + 30_000;
    const plain = baseData();
    api.v2Base.mockResolvedValue({ ...plain, shieldUntil: new Date(until).toISOString(), doc: { ...plain.doc, econ: { ...plain.doc.econ, boostUntil: until } } });
    renderShell([]);
    await screen.findByTestId('base-scene');
    const time = i18n.t('units.hours', { h: 7 });
    expect(await screen.findByText(i18n.t('base2.shield', { time }))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `${i18n.t('base2.boost.name')} · +10%` }));
    expect(screen.getByRole('status')).toHaveTextContent(i18n.t('base2.boost.body', { boostPct: 10, time }));
  });

  it('stopped collectors are not said to run faster: the boost chip stands down while they are stopped', async () => {
    const plain = baseData();
    const now = Date.now();
    api.v2Base.mockResolvedValue({ ...plain, serverNow: now, doc: { ...plain.doc, econ: { ...plain.doc.econ, settledAt: now, collectedAt: now - 25 * 3_600_000, boostUntil: now + 3_600_000 } } });
    renderShell([]);
    await screen.findByTestId('base-scene');
    expect(await screen.findByRole('button', { name: i18n.t('base2.stopped.title') })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.boost.name')) })).toBeNull();
  });

  it('no boost, no chip', async () => {
    api.v2Base.mockResolvedValue(baseData());
    renderShell([]);
    await screen.findByTestId('base-scene');
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.boost.name')) })).toBeNull();
  });

  it('draws no raid clock of its own: the fleet strip under the bar says it (owner 2026-12-06, 74.png)', async () => {
    const { container } = renderShell([myRaid]);
    await screen.findByTestId('base-scene');
    expect(container.querySelector('.v2-base__raid')).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(i18n.t('base2.raid.status')) })).toBeNull();
  });

  it('says production stopped as a chip in the top row, not a banner over the base; a press says why (owner 2026-12-18)', async () => {
    const long = T0 - 25 * 3_600_000;
    const s = settleDoc(starterBase(long), long);
    const withRef = {
      ...s,
      econ: { ...s.econ, buildings: [...s.econ.buildings, { id: 'ref1', type: 'ALLOY_REFINERY' as const, level: 1 }] },
      placed: { ...s.placed, ref1: { x: 24, y: 16 } },
    };
    api.v2Base.mockResolvedValue({ ...baseData(), doc: withRef });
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
    localStorage.setItem('astera.v2.tutorial', JSON.stringify({ skipped: true }));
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

  it('shows CoC-style onboarding INTRO -> REFINERY with Build cue and opens Resources shelf', async () => {
    const onShopShelf = vi.fn();
    const { container } = renderShell([], vi.fn(), null, vi.fn(), onShopShelf);
    const coach = await screen.findByTestId('v2-tutorial-coach');
    expect(coach).toHaveAttribute('data-step', 'INTRO');
    await userEvent.click(screen.getByTestId('v2-tutorial-cta-INTRO'));
    expect(await screen.findByTestId('v2-tutorial-coach')).toHaveAttribute('data-step', 'REFINERY');
    expect(container.querySelector('[data-tutorial-cue="build"]')).not.toBeNull();

    const buildBtn = screen.getByRole('button', { name: new RegExp(`^${i18n.t('base2.shop.open')}(?: ·|$)`) });
    await userEvent.click(buildBtn);
    expect(onShopShelf).toHaveBeenCalledWith('RESOURCES');
  });

  it('auto-opens the 7-day Welcome Rewards showcase on WELCOME step without redundant Back to Base footer', async () => {
    const d = settleDoc(starterBase(T0), T0);
    const readyDoc = {
      ...d,
      econ: {
        ...d.econ,
        buildings: [
          ...d.econ.buildings,
          { id: 'ref1', type: 'ALLOY_REFINERY' as const, level: 1 },
          { id: 'ext1', type: 'CRYSTAL_EXTRACTOR' as const, level: 1 },
          { id: 'b1', type: 'BASTION' as const, level: 1 },
          { id: 'sy1', type: 'SHIPYARD' as const, level: 1 },
          { id: 'fh1', type: 'FLEET_HANGAR' as const, level: 1 },
          { id: 'dock2', type: 'BUILDER_DOCK' as const, level: 1 },
        ],
      },
      army: [
        { ship: 'SWARM' as const, level: 1, hpLost: 0 },
        { ship: 'SWARM' as const, level: 1, hpLost: 0 },
        { ship: 'SWARM' as const, level: 1, hpLost: 0 },
        { ship: 'SHIELD' as const, level: 1, hpLost: 0 },
        { ship: 'SNIPER' as const, level: 1, hpLost: 0 },
      ],
    };
    localStorage.setItem('astera.v2.tutorial', JSON.stringify({ practiced: true, collected: true }));
    api.v2Base.mockResolvedValue({ ...baseData(), doc: readyDoc });
    api.welcome.mockResolvedValue({
      welcome: {
        opened: 0,
        box: 1,
        readyAt: new Date(0),
        payout: { alloy: 1000, crystal: 1000, deuterium: 0, gems: 5 },
        daysLeft: 7,
      },
    });
    renderShell([]);
    expect(await screen.findByText(i18n.t('base2.tutorial.welcomeTitle'))).toBeInTheDocument();
    expect(screen.getByTestId('welcome-week')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back to base|Üssüne Dön/i })).toBeNull();
  });
});

/** The line that tells of a mate's help leads to its building (owner 2026-12-29), also when the base has still to be read. */
describe('a building asked for from outside', () => {
  it('is selected once the base is there, and the ask is taken', async () => {
    localStorage.setItem('astera.v2.tutorial', JSON.stringify({ skipped: true }));
    api.v2Base.mockResolvedValue(baseData());
    const onBuildingAsk = vi.fn();
    const id = baseData().doc.econ.buildings.find((b) => b.id !== 'cc')!.id;
    renderShell([], undefined, null, undefined, undefined, null, { buildingAsk: id, onBuildingAsk });
    await screen.findByTestId('base-scene');
    expect(scene.selected?.id).toBe(id);
    expect(onBuildingAsk).toHaveBeenCalledWith(null);
  });
});
