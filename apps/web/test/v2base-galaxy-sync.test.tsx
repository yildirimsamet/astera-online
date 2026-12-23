import { useEffect, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';

/**
 * THE GALAXY KNOWS WHAT THE BASE DID (state review 2026-12-23, MP-07). The galaxy's launch sheet reads the commander's world
 * by its own request; what was built and spent on the base reached it up to three minutes late, so ships just trained could
 * not be sent and deuterium just spent was still offered. Leaving the base reads that world again, once a visit.
 */
const T0 = Date.UTC(2026, 11, 23, 12);
const withHangar = (doc: BaseDoc): BaseDoc => ({
  ...doc, army: [], econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }] }, placed: { ...doc.placed, fh: { x: 2, y: 2 } },
});
const base = (doc: BaseDoc = settleDoc(starterBase(T0), T0), version = 1) => ({ km: 1, planetId: 'p1', version, serverNow: T0, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, doc });
const api = vi.hoisted(() => ({ v2Base: vi.fn(), v2RaidLog: vi.fn(), v2Command: vi.fn(), welcome: vi.fn(), openWelcome: vi.fn() }));
const readPlanet = vi.hoisted(() => vi.fn());
const fleet = vi.hoisted((): { parked: readonly unknown[] | null; land: ((from: DOMRect) => void) | null } => ({ parked: null, land: null }));
const flown = vi.hoisted(() => vi.fn());
vi.mock('../src/v2base/flyResource.js', () => ({ FLY_MS: 620, flyResource: flown }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/api/queries.js', async () => ({ ...await vi.importActual<Record<string, unknown>>('../src/api/queries.js'), usePending: () => ({ data: { pending: [] } }) }));
vi.mock('../src/v2base/BaseScene.js', () => ({
  BaseScene: ({ onWarm, children }: { onWarm?: () => void; children?: ReactNode }) => { useEffect(() => { onWarm?.(); }, [onWarm]); return <div data-testid="base-scene">{children}</div>; },
}));
vi.mock('../src/v2base/sceneReady.js', () => ({ ArrivalCurtain: () => null, ScenePending: () => null }));
vi.mock('../src/v2base/MachineLayer.js', () => ({ MachineLayer: () => null }));
vi.mock('../src/v2base/PadRocket.js', () => ({ PadRocket: ({ onLand }: { onLand?: (from: DOMRect) => void }) => { fleet.land = onLand ?? null; return null; } }));
vi.mock('../src/v2base/PlaceMarks.js', () => ({ PlaceMarks: () => null }));
vi.mock('../src/v2base/ParkedFleet.js', () => ({ ParkedFleet: ({ parked }: { parked: readonly unknown[] }) => { fleet.parked = parked; return null; } }));
const { V2Shell } = await import('../src/v2base/V2Shell.js');
const { heldHaul, releaseHaul } = await import('../src/v2base/haul.js');

const game: { -readonly [K in keyof BaseGame]: BaseGame[K] } = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true,
  openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};
const Galaxy = () => { useQuery({ queryKey: keys.planetById('p1'), queryFn: readPlanet, staleTime: Infinity }); return null; };
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const page = (shown: boolean, queries: QueryClient) => (
  <QueryClientProvider client={queries}><ToastProvider><BaseGameContext.Provider value={game}>
    <Galaxy />
    <V2Shell shown={shown} story={null} onStory={() => undefined} shopShelf={null} onShopShelf={() => undefined} onHands={() => undefined} />
  </BaseGameContext.Provider></ToastProvider></QueryClientProvider>
);
const rest = () => act(async () => { await new Promise((r) => { setTimeout(r, 20); }); });

beforeEach(() => {
  localStorage.setItem('astera.v2.tutorial', JSON.stringify({ skipped: true }));
  fleet.parked = null;
  readPlanet.mockResolvedValue({ planet: { id: 'p1' } });
  api.v2Base.mockResolvedValue(base());
  api.v2RaidLog.mockResolvedValue([]);
  api.welcome.mockResolvedValue({ welcome: null });
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('leaving the base for the galaxy', () => {
  it('reads the commander\'s world again, once a visit, and not while the base is only made ready', async () => {
    const queries = client();
    const v = render(page(false, queries));
    await waitFor(() => { expect(readPlanet).toHaveBeenCalledTimes(1); });
    await rest();
    expect(readPlanet).toHaveBeenCalledTimes(1);
    v.rerender(page(true, queries));
    await screen.findByTestId('base-scene');
    await rest();
    expect(readPlanet).toHaveBeenCalledTimes(1);
    v.rerender(page(false, queries));
    await waitFor(() => { expect(readPlanet).toHaveBeenCalledTimes(2); });
    await rest();
    expect(readPlanet).toHaveBeenCalledTimes(2);
  });

  it('reads it once more when an order was still on its way as the base was left', async () => {
    const answers: ((v: unknown) => void)[] = [];
    api.v2Command.mockImplementation(() => new Promise((r) => { answers.push(r); }));
    localStorage.setItem('astera.v2.tutorial', JSON.stringify({ skipped: true, collected: true }));
    const queries = client();
    const v = render(page(true, queries));
    await screen.findByTestId('base-scene');
    // The base keeps the lessons this phone passed: an order of its own, sent as it opens.
    await waitFor(() => { expect(answers.length).toBeGreaterThan(0); });
    v.rerender(page(false, queries));
    await waitFor(() => { expect(readPlanet).toHaveBeenCalledTimes(2); });
    await act(async () => { for (const answer of answers) answer(base(undefined, 2)); await Promise.resolve(); });
    await waitFor(() => { expect(readPlanet).toHaveBeenCalledTimes(3); });
  });
});

describe('the parked fleet\'s layer', () => {
  it('stands with the hangar, not with the ships: a fleet all out is seen coming home', async () => {
    api.v2Base.mockResolvedValue(base(withHangar(settleDoc(starterBase(T0), T0))));
    render(page(true, client()));
    await screen.findByTestId('base-scene');
    await waitFor(() => { expect(fleet.parked).toEqual([]); });
  });
  it('is not loaded before there is a hangar', async () => {
    render(page(true, client()));
    await screen.findByTestId('base-scene');
    await rest();
    expect(fleet.parked).toBeNull();
  });
});

describe('the rocket back with a haul', () => {
  const withPad = (doc: BaseDoc): BaseDoc => ({ ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'lp', type: 'LAUNCH_PAD', level: 1 }] }, placed: { ...doc.placed, lp: { x: 2, y: 2 } } });
  const raid = (homeAt: number) => ({
    id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Vega', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null,
    result: { stars: 2, percent: 60, loot: { ALLOY: 900, CRYSTAL: 0, DEUTERIUM: 40 }, homeAt: new Date(homeAt).toISOString() }, resolvedAt: new Date(T0 - 60_000).toISOString(),
  });
  const open = async (homeAt: number, shown = true) => {
    api.v2Base.mockResolvedValue(base(withPad(settleDoc(starterBase(T0), T0))));
    api.v2RaidLog.mockResolvedValue([raid(homeAt)]);
    game.raids = [raid(homeAt)] as unknown as BaseGame['raids'];
    render(page(shown, client()));
    await waitFor(() => { expect(fleet.land).not.toBeNull(); });
    await rest();
  };
  afterEach(() => { game.raids = []; flown.mockClear(); releaseHaul(); });

  it('sends each resource it brought from the pad to its pill, and lets the bar count', async () => {
    await open(T0 + 1_500);
    expect(heldHaul()?.id).toBe('r1');
    const pad = new DOMRect(10, 20, 0, 0);
    act(() => { fleet.land?.(pad); });
    // One after the other, so neither hides the other.
    expect(flown.mock.calls.map(([resource]) => resource as unknown)).toEqual(['alloy']);
    await waitFor(() => { expect(flown.mock.calls.map(([resource, from]) => [resource, from] as unknown)).toEqual([['alloy', pad], ['deuterium', pad]]); });
    await waitFor(() => { expect(heldHaul()).toBeNull(); }, { timeout: 2_000 });
  });

  it('a landing whose haul was already counted, unseen in the galaxy, flies nothing', async () => {
    await open(T0 - 60_000);
    act(() => { fleet.land?.(new DOMRect(10, 20, 0, 0)); });
    expect(flown).not.toHaveBeenCalled();
  });

  it('holds nothing while the base is out of sight', async () => {
    await open(T0 + 1_500, false);
    expect(heldHaul()).toBeNull();
  });
});
