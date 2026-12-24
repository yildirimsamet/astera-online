import { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { starterBase, type BaseDoc } from '@astera/rules/base2d';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import '../src/i18n/index.js';
import { newVisit } from '../src/lib/pushAsk.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

/** THE BASE ASKS FOR THE PHONE'S PERMISSION AT ITS OWN MOMENTS (owner 2026-12-24): the whole shell, only the 3D scene is stubbed. */
const api = vi.hoisted(() => ({ v2Base: vi.fn(), v2RaidLog: vi.fn(), v2Command: vi.fn(), welcome: vi.fn(), comebackQuote: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/platform/push.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), pushAvailable: () => true, connectPush: vi.fn(() => Promise.resolve('on')) }));
vi.mock('../src/platform/localNotifications.js', async (actual) => ({ ...await actual<Record<string, unknown>>(), usePhonePermission: () => ({ display: 'prompt', exact: 'unknown' }) }));
vi.mock('../src/api/queries.js', async (actual) => ({
  ...await actual<Record<string, unknown>>(),
  usePending: () => ({ data: { pending: [] } }), useChatUnread: () => ({ data: { count: 0 } }), useDmUnread: () => ({ data: { count: 0 } }), useClanBadge: () => ({ data: { clanChatUnread: 0 } }),
}));
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: ({ onWarm }: { onWarm?: () => void }) => { useEffect(() => { onWarm?.(); }, [onWarm]); return null; } }));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null, ScenePending: () => null }));
vi.mock('../src/v2base/MachineLayer.js', () => ({ MachineLayer: () => null }));
vi.mock('../src/v2base/ParkedFleet.js', () => ({ ParkedFleet: () => null }));
vi.mock('../src/v2base/PlaceMarks.js', () => ({ PlaceMarks: () => null }));
// The board has its own tests, and a 3D stage no test page can draw.
vi.mock('../src/screens/WelcomeWeek.js', () => ({ WelcomeWeek: ({ onOpened }: { onOpened?: (box: number) => void }) => <button type="button" onClick={() => { onOpened?.(1); }}>open the gift</button> }));
vi.mock('../src/v2base/BattleLogSheet.js', () => ({ BattleLogSheet: () => <div>battle log</div> }));
const { V2Shell } = await import('../src/v2base/V2Shell.js');

const MIN = 60_000;
const learned = (): BaseDoc => { const doc = starterBase(Date.now()); return { ...doc, tutorial: { skipped: true } }; };
const building = (leftMs: number): BaseDoc => {
  const doc = learned();
  return { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, upgradeEndsAt: Date.now() + leftMs } : b)) } };
};
const raided: RaidLogEntry = { id: 'r9', missionId: 'm9', role: 'DEFENDER', status: 'RESOLVED', planetId: 'p1', opponent: 'Vega', arrivesAt: new Date(Date.now() - 60 * MIN).toISOString(),
  orbitExpiresAt: new Date(Date.now() - 55 * MIN).toISOString(), busy: false, aborted: null, result: null, resolvedAt: new Date(Date.now() - 50 * MIN).toISOString() };
const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(),
  handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
const show = (doc: BaseDoc, over: { logAsk?: boolean; onLogAsk?: (open: boolean) => void } = {}) => {
  api.v2Base.mockResolvedValue({ planetId: 'p1', version: 1, serverNow: Date.now(), trophies: 100, doc });
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ToastProvider><BaseGameContext.Provider value={game}>
      <V2Shell shown story={null} onStory={() => undefined} shopShelf={null} onShopShelf={() => undefined} onHands={() => undefined} {...over} />
    </BaseGameContext.Provider></ToastProvider></QueryClientProvider>,
  );
};
const asked = () => document.querySelector<HTMLElement>('[data-push-ask]')?.dataset.pushAsk;
const settle = () => act(async () => { await new Promise((done) => { setTimeout(done, 60); }); });

describe('the base asks', () => {
  beforeEach(() => {
    localStorage.clear(); newVisit();
    api.v2RaidLog.mockResolvedValue([]); api.welcome.mockResolvedValue({ welcome: null }); api.comebackQuote.mockResolvedValue(null);
  });
  afterEach(() => { cleanup(); localStorage.clear(); });

  it('when a build of a quarter of an hour or more runs, and not for a short one', async () => {
    const short = show(building(5 * MIN));
    await waitFor(() => { expect(screen.getAllByRole('button', { name: /^Build/ }).length).toBeGreaterThan(0); });
    await settle();
    expect(asked()).toBeUndefined();
    short.unmount();
    show(building(30 * MIN));
    await waitFor(() => { expect(asked()).toBe('job'); });
  });

  it('when the player comes back to a base raided meanwhile', async () => {
    api.v2RaidLog.mockResolvedValue([raided]);
    show(learned());
    await waitFor(() => { expect(asked()).toBe('raided'); });
  });

  it('never during the first lessons', async () => {
    const doc = building(30 * MIN);
    show({ ...doc, tutorial: {} });
    await settle();
    expect(asked()).toBeUndefined();
  });

  it('after the first gift, once its board is put away', async () => {
    const at = (type: 'ALLOY_REFINERY' | 'CRYSTAL_EXTRACTOR' | 'BASTION' | 'SHIPYARD' | 'FLEET_HANGAR' | 'BUILDER_DOCK', id: string) => ({ id, type, level: 1 });
    const ship = (type: 'SWARM' | 'SHIELD' | 'SNIPER') => ({ ship: type, level: 1, hpLost: 0 });
    const doc = starterBase(Date.now());
    const done: BaseDoc = { ...doc, army: [ship('SWARM'), ship('SWARM'), ship('SWARM'), ship('SHIELD'), ship('SNIPER')],
      econ: { ...doc.econ, buildings: [...doc.econ.buildings, at('ALLOY_REFINERY', 'a'), at('CRYSTAL_EXTRACTOR', 'c'), at('BASTION', 'b'), at('SHIPYARD', 's'), at('FLEET_HANGAR', 'h'), at('BUILDER_DOCK', 'dock2')] } };
    localStorage.setItem('astera.v2.tutorial', JSON.stringify({ practiced: true, collected: true }));
    api.welcome.mockResolvedValue({ welcome: { opened: 0, box: 1, readyAt: new Date(0), preview: null } });
    show(done);
    fireEvent.click(await screen.findByText('open the gift'));
    await settle();
    // The board is still up with what it gave: the question waits for it to be put away.
    expect(asked()).toBeUndefined();
    fireEvent.click(await screen.findByRole('button', { name: /close/i }));
    await waitFor(() => { expect(asked()).toBe('welcome'); });
  });

  it('opens its battle log when a tapped push asks for it, and takes the ask once', async () => {
    const onLogAsk = vi.fn();
    show(learned(), { logAsk: true, onLogAsk });
    expect(await screen.findByText('battle log')).toBeInTheDocument();
    expect(onLogAsk).toHaveBeenCalledWith(false);
  });
});
