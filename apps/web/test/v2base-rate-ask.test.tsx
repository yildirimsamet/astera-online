import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { starterBase, type BaseDoc } from '@astera/rules/base2d';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import '../src/i18n/index.js';
import { newVisit } from '../src/lib/pushAsk.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

/** THE BASE ASKS FOR A RATING AFTER A GREAT WIN (owner 2027-01-01): the whole shell, only the 3D scene is stubbed. */
const api = vi.hoisted(() => ({ v2Base: vi.fn(), v2RaidLog: vi.fn(), v2Command: vi.fn(), welcome: vi.fn(), comebackQuote: vi.fn() }));
const host = vi.hoisted(() => ({ runtime: 'android', alerts: 'prompt' }));
const observe = vi.hoisted(() => vi.fn());
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/platform/runtime.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), runtime: () => host.runtime }));
vi.mock('../src/lib/playerAnalytics/runtime.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), observe }));
vi.mock('../src/platform/push.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), pushAvailable: () => true, connectPush: vi.fn(() => Promise.resolve('on')) }));
vi.mock('../src/platform/localNotifications.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), usePhonePermission: () => ({ display: host.alerts, exact: 'unknown' }) }));
vi.mock('../src/api/queries.js', async (actual) => ({
  ...await actual<Record<string, unknown>>(),
  usePending: () => ({ data: { pending: [] } }), useChatUnread: () => ({ data: { count: 0 } }), useDmUnread: () => ({ data: { count: 0 } }), useClanBadge: () => ({ data: { clanChatUnread: 0 } }),
}));
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: ({ onWarm }: { onWarm?: () => void }) => { useEffect(() => { onWarm?.(); }, [onWarm]); return null; } }));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null, ScenePending: () => null }));
vi.mock('../src/v2base/MachineLayer.js', () => ({ MachineLayer: () => null }));
vi.mock('../src/v2base/ParkedFleet.js', () => ({ ParkedFleet: () => null }));
vi.mock('../src/v2base/PlaceMarks.js', () => ({ PlaceMarks: () => null }));
vi.mock('../src/v2base/BattleLogSheet.js', () => ({ BattleLogSheet: () => <div>battle log</div> }));
const { V2Shell } = await import('../src/v2base/V2Shell.js');
const { RATE_PAUSE_MS } = await import('../src/v2base/RateAsk.js');

const MIN = 60_000, DAY = 86_400_000;
const learned = (): BaseDoc => ({ ...starterBase(Date.now()), tutorial: { skipped: true } });
const fight = (id: string, ago: number, over: Partial<RaidLogEntry> = {}): RaidLogEntry => {
  const at = new Date(Date.now() - ago).toISOString();
  return { id, missionId: id, role: 'ATTACKER', status: 'RESOLVED', planetId: 'p2', opponent: 'Vega', arrivesAt: at, orbitExpiresAt: at, busy: false, aborted: null,
    result: { stars: 3, percent: 100, loot: { ALLOY: 60_000, CRYSTAL: 40_000, DEUTERIUM: 0 } }, resolvedAt: at, ...over };
};
const wins = () => [fight('a', MIN), fight('b', DAY + MIN), fight('c', 2 * DAY)];
const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(),
  handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
const show = (doc = learned()) => {
  api.v2Base.mockResolvedValue({ planetId: 'p1', version: 1, serverNow: Date.now(), trophies: 1_240, doc });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider><BaseGameContext.Provider value={game}>
      <V2Shell shown story={null} onStory={() => undefined} shopShelf={null} onShopShelf={() => undefined} onHands={() => undefined} />
    </BaseGameContext.Provider></ToastProvider></QueryClientProvider>,
  );
};
const asked = () => document.querySelector<HTMLElement>('[data-rate-ask]');
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('the base asks for a rating', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
    localStorage.clear(); newVisit(); observe.mockClear(); host.runtime = 'android'; host.alerts = 'prompt';
    api.v2RaidLog.mockResolvedValue(wins()); api.welcome.mockResolvedValue({ welcome: null }); api.comebackQuote.mockResolvedValue(null);
  });
  afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); });

  it('once the base has stood calm for a moment, with the commander\'s own figures and no question', async () => {
    show();
    await pass(200);
    expect(asked()).toBeNull();
    await pass(RATE_PAUSE_MS + 200);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Recent wins3');
    expect(dialog.textContent).toContain('Loot300K');
    // Google (in-app review guide): no question about the player's opinion or their stars before the store's own.
    expect(dialog.textContent).not.toContain('?');
    expect(observe).toHaveBeenCalledWith('surface_visible', { surface: 'rate_ask' }, 'live');
  });

  it('sends everyone who says yes to the same store page; the stars there are a picture, none is chosen here', async () => {
    show();
    await pass(RATE_PAUSE_MS + 400);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const links = [...asked()!.closest('[role="dialog"]')!.querySelectorAll('a')];
    expect(new Set(links.map((a) => a.getAttribute('href')))).toEqual(new Set(['https://play.google.com/store/apps/details?id=space.asteraonline.app']));
    await pass(500);
    fireEvent.click(screen.getByRole('link', { name: /Rate on Google Play/ }));
    expect(asked()).toBeNull();
    expect(observe).toHaveBeenCalledWith('surface_closed', { surface: 'rate_ask', code: 'store' }, 'live');
    expect(JSON.parse(localStorage.getItem('astera:rate-ask:v1') ?? '{}')).toMatchObject({ asked: 1, went: true });
  });

  it('a press already on its way when it opened does not leave the game', async () => {
    show();
    await pass(RATE_PAUSE_MS + 400);
    const link = screen.getByRole('link', { name: /Rate on Google Play/ });
    const early = vi.spyOn(performance, 'now').mockReturnValue(0);
    const went = fireEvent.click(link);
    early.mockRestore();
    expect(went).toBe(false);
    expect(asked()).not.toBeNull();
  });

  it('"Not now" closes it and it stays closed', async () => {
    show();
    await pass(RATE_PAUSE_MS + 400);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(asked()).toBeNull();
    expect(observe).toHaveBeenCalledWith('surface_closed', { surface: 'rate_ask', code: 'later' }, 'live');
    await pass(3 * RATE_PAUSE_MS);
    expect(asked()).toBeNull();
  });

  it('a long build running does not hold it back from a player whose alerts are on', async () => {
    host.alerts = 'granted';
    const doc = learned();
    show({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b, i) => (i === 0 ? { ...b, upgradeEndsAt: Date.now() + 3_600_000 } : b)) } });
    await pass(RATE_PAUSE_MS + 400);
    expect(asked()).not.toBeNull();
  });

  it('a player without alerts is asked about those, and not for a rating in the same visit', async () => {
    const doc = learned();
    show({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b, i) => (i === 0 ? { ...b, upgradeEndsAt: Date.now() + 3_600_000 } : b)) } });
    await pass(3 * RATE_PAUSE_MS);
    expect(document.querySelector('[data-push-ask]')).not.toBeNull();
    expect(asked()).toBeNull();
  });

  it('lets another window finish first', async () => {
    const other = document.body.appendChild(document.createElement('div'));
    other.setAttribute('role', 'dialog');
    show();
    await pass(3 * RATE_PAUSE_MS);
    expect(asked()).toBeNull();
    other.remove();
    await pass(RATE_PAUSE_MS + 200);
    expect(asked()).not.toBeNull();
  });

  it('never in a browser', async () => {
    host.runtime = 'web';
    show();
    await pass(3 * RATE_PAUSE_MS);
    expect(asked()).toBeNull();
  });

  it('never during the first lessons, nor over a raid on the base nobody has read', async () => {
    const lesson = show({ ...learned(), tutorial: {} });
    await pass(3 * RATE_PAUSE_MS);
    expect(asked()).toBeNull();
    lesson.unmount();
    api.v2RaidLog.mockResolvedValue([...wins(), fight('d', 30 * MIN, { role: 'DEFENDER', result: { stars: 3 } })]);
    show();
    await pass(3 * RATE_PAUSE_MS);
    expect(asked()).toBeNull();
  });
});
