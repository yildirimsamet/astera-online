import { readFileSync } from 'node:fs';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { monumentsSchema, type Monuments, type NotificationView, type PendingThread, type PlanetView } from '../../src/api/schemas.js';
import { ToastProvider } from '../../src/ui/Toast.js';
import { SchoolPresentationContext } from '../../src/onboarding/flightSchool/presentation.js';
import { HudTop } from '../../src/v2/shell/HudTop.js';
import type { RaidView } from '../../src/api/v2Schemas.js';
import type { V2Hud } from '../../src/v2base/hudModel.js';
import { BaseGameContext } from '../../src/v2base/baseGame.js';
import { planetView } from '../fixtures.js';

/**
 * THE TOP OF THE v2 SHELL, WIRED. Spec B1, B2 (docs/ui-v2/gozlemevi.md).
 *
 * The top bar reads the ACTIVE world's stock, draws the world mark only once a
 * second world exists, counts news (never states) on the bell; the Now line under
 * it reads the flights and the shield.
 */

let planet: PlanetView = planetView();
let worlds: PlanetView[] = [planet];
let notifications: NotificationView[] = [];
let pending: PendingThread[] = [];
let monuments: Monuments | undefined;
let shieldUntil: Date | null = null;
let claimable = 0;
let maintenance: { startsAt: Date; endsAt: Date } | null = null;
const mutate = vi.fn();
let baseHud: V2Hud | null = null;
vi.mock('../../src/v2base/useBaseHud.js', () => ({ useBaseHud: () => baseHud }));

vi.mock('../../src/api/queries.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../src/api/queries.js');
  return {
    ...actual,
    usePlanet: () => ({ data: planet, dataUpdatedAt: Date.now() }),
    useSeason: () => ({ data: { shieldUntil, shieldKind: shieldUntil ? 'NEWCOMER' : null } }),
    useNotifications: () => ({ data: { notifications } }),
    useRewards: () => ({ data: { claimable } }),
    usePending: () => ({ data: { pending } }),
    useMonuments: () => ({ data: monuments }),
    useMining: () => ({ data: { runs: [] } }),
    useGalaxyEvents: () => ({ data: { events: [] } }),
    useMaintenanceNotice: () => ({ data: { window: maintenance } }),
    useTraffic: () => ({ data: { contacts: [] } }),
    useCollect: () => ({ mutate, isPending: false }),
  };
});

vi.mock('../../src/api/world.js', () => ({
  useWorld: () => ({
    activePlanetId: planet.planet.id,
    capitalPlanetId: 'p1',
    worlds,
    selectPlanet: vi.fn(),
  }),
}));

const handlers = () => ({
  onCommander: vi.fn(), onWorlds: vi.fn(), onEconomy: vi.fn(),
  nowOpen: false, onNow: vi.fn(), onFocusCraft: vi.fn(),
});

beforeEach(() => {
  planet = planetView();
  worlds = [planet];
  notifications = [];
  pending = [];
  monuments = undefined;
  shieldUntil = null;
  claimable = 0;
  maintenance = null;
  baseHud = null;
  mutate.mockReset();
});

describe('the wired top of the shell', () => {
  it.each([false, true])('shows the signal factor, and the collector reminder on a press, with recovery=%s', async recovery => {
    planet.planet.signalBoostUntil = new Date(Date.now() + 3_600_000);
    planet.planet.productionBoostUntil = recovery ? new Date(Date.now() + 3_600_000) : null;
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^Signal production · ×${recovery ? '2\\.5' : '2'} · `) }));
    expect(await screen.findByText(/collect during the boost/i)).toBeInTheDocument();
  });
  /** H1 (owner 2026-11-16): the shop's door and the gift stand with the galaxy's tools on the right now. */
  it('carries neither the shop door nor the gift: they stand with the galaxy’s tools', () => {
    claimable = 2;
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(screen.queryByRole('button', { name: 'Shop' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Rewards/ })).toBeNull();
  });

  /**
   * H1 (owner 2026-11-16): "geliyor, gidiyor olaylarını gösteren modal en üstte çıksın, StatusBar'ın
   * hemen altında". The Now line leads what floats; the status chips hang under it in their own
   * column on the left, which publishes its height so the galaxy's events stack under it.
   */
  it('leads with the Now line and hangs the status chips under it in a column of their own', () => {
    shieldUntil = new Date(Date.now() + 2.5 * 3_600_000);
    pending = [{ kind: 'incoming', targetName: 'Kestrel-12', targetPlanetId: 'p1', minutesRemaining: 9, arriveAt: new Date(Date.now() + 9 * 60_000) }];
    const { container } = render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    const line = container.querySelector('[data-now-line]')!;
    const chips = container.querySelector('[data-status-line]')!;
    expect(line.compareDocumentPosition(chips) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(chips.closest('[data-hud-badges]')).toHaveClass('gk-hudcol');
  });

  /** Visual audit 2026-12-22: over the base two shields stood on one line, the bar's covering the trophies. */
  it('says the shield over the galaxy, and leaves it to the base\'s own line on the base', () => {
    shieldUntil = new Date(Date.now() + 2.5 * 3_600_000);
    const { container, rerender } = render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(container.querySelector('[data-status-line]')).not.toBeNull();
    rerender(<HudTop commander="Samet" {...handlers()} onBase />);
    expect(container.querySelector('[data-status-line]')).toBeNull();
  });

  it('includes native monument flights on the Now line without a planet mission', () => {
    planet = { ...planet, rulesetVersion: 16 };
    const now = Date.now(), arriveAt = new Date(now + 9 * 60_000), id = '00000000-0000-4000-8000-000000000001';
    monuments = monumentsSchema.parse({ serverNow: new Date(now), monuments: [{ id, ordinal: 2,
      position: { x: 6000, y: 0, z: 0 }, controller: { kind: 'NEUTRAL' }, capacity: 7270, used: 0, reserved: 0, productionPerMinute: 60, emptySince: null }],
      probes: [], probeReports: [], waves: [{ id, monumentId: id, playerId: id, originPlanetId: 'p1', rootWaveId: null, jointOperationId: null,
        purpose: 'ATTACK', status: 'OUTBOUND', sentAt: new Date(now), arriveAt, heldAt: null, position: { x: 0, y: 0, z: 0 },
        tech: {}, fleet: { CITADEL: 1 }, lots: [], deuterium: 0, productionPerMinute: 0, fillsAt: null, nextLossAt: null,
        route: [{ from: { x: 0, y: 0, z: 0 }, to: { x: 6000, y: 0, z: 0 }, startMs: now, endMs: arriveAt.getTime() }],
        returnForecast: { homePlanetId: 'p1', arriveAt, minutes: 9, doseHp: 0, destroyed: 0, deuterium: 0, lostDeuterium: 0, lots: [] } }] });
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(screen.getByRole('button', { name: /Most urgent timer/ })).toHaveTextContent('Abandoned Station');
  });
  it('reads the active world’s stores', () => {
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(screen.getByRole('button', { name: /^Alloy: 500 of 2,000 · / })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Crystal: 120 of 600 · / })).toBeInTheDocument();
  });

  it('draws the world mark only once there is a second world', () => {
    const { rerender } = render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(screen.queryByRole('button', { name: /^CAPITAL/ })).toBeNull();
    worlds = [planet, planetView({}, { id: 'p2', name: 'Hollow' })];
    rerender(<HudTop commander="Samet" {...handlers()} />);
    expect(screen.getByRole('button', { name: 'CAPITAL · Kestrel-12' })).toBeInTheDocument();
  });

  it('carries no bell: it sits on the galaxy, beside the chat (owner 2026-11-14)', () => {
    notifications = [{ id: 'n1', kind: 'fleet_returned', payload: {}, seen: false, at: new Date() }];
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(screen.queryByRole('button', { name: /^Signals/ })).toBeNull();
  });

  it('puts an attack on its way on the Now line', () => {
    pending = [{ kind: 'incoming', targetName: 'Kestrel-12', targetPlanetId: 'p1', minutesRemaining: 9, arriveAt: new Date(Date.now() + 9 * 60_000) }];
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(screen.getByRole('button', { name: /Most urgent timer/ })).toHaveAttribute('data-tone', 'hostile');
  });

  it('warns of a planned maintenance window on the Now line', () => {
    maintenance = { startsAt: new Date(Date.now() + 2 * 3_600_000), endsAt: new Date(Date.now() + 2.75 * 3_600_000) };
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    const line = screen.getByRole('button', { name: /Most urgent timer/ });
    expect(line).toHaveAttribute('data-tone', 'warn');
    expect(line).toHaveTextContent(/Maintenance/);
    expect(line).toHaveTextContent(/No attack can land during it/);
  });

  it('passes a timer flight to the shell craft focus', async () => {
    const arriveAt = new Date(Date.now() + 9 * 60_000);
    pending = [{
      kind: 'probe', id: 'probe-1', targetName: 'Hollow', minutesRemaining: 9, arriveAt,
      path: { from: { x: 0, y: 0, z: 0 }, to: { x: 1, y: 0, z: 1 }, departAt: new Date(), arriveAt },
    }];
    const on = { ...handlers(), nowOpen: true };
    render(<HudTop commander="Samet" {...on} />, { wrapper: ToastProvider });
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Timers' })).getByRole('button', { name: /Your probe/ }));
    expect(on.onNow).toHaveBeenCalledWith(false);
    expect(on.onFocusCraft).toHaveBeenCalledWith({ kind: 'thread', key: 'probe-1' });
  });

  it('wears the shield as a chip of its own while it holds', () => {
    // Half an hour off the hour, so the shell's clock may sit a few seconds either side of the test's.
    shieldUntil = new Date(Date.now() + 2.5 * 3_600_000);
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    expect(screen.getByRole('button', { name: /^Newcomer shield · 2h/ })).toBeInTheDocument();
  });

  it('publishes how far it floats over the galaxy, and takes it back when it goes', () => {
    const fire: (() => void)[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { fire.push(callback); }
      observe(): void { /* jsdom lays nothing out */ }
      disconnect(): void { /* nothing held */ }
    });
    claimable = 2;
    const { unmount } = render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    act(() => { for (const each of fire) each(); });
    expect(document.documentElement.style.getPropertyValue('--v2-float-h')).toBe('0px');
    expect(document.documentElement.style.getPropertyValue('--v2-badges-h')).toBe('0px');
    unmount();
    expect(document.documentElement.style.getPropertyValue('--v2-float-h')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--v2-badges-h')).toBe('');
    vi.unstubAllGlobals();
  });

  it('starts the galaxy\u2019s top corners under what floats over it, so neither covers the other', () => {
    expect(readFileSync('src/screens/GalaxyView.tsx', 'utf8')).toMatch(/data-galaxy-top-corners=""[^>]*var\(--v2-float-h/);
  });

  it('ends the top bar with the commander\u2019s medallion, wearing their initials', () => {
    render(<HudTop commander="samet yıldız" {...handlers()} />, { wrapper: ToastProvider });
    const medal = screen.getByRole('button', { name: /^Commander samet yıldız/ });
    expect(medal.closest('header.gk-hudbar')?.lastElementChild).toBe(medal);
    expect(medal).toHaveTextContent('SY');
  });

  it('routes its controls to the shell', async () => {
    claimable = 2;
    const on = handlers();
    render(<HudTop commander="Samet" {...on} />, { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: /^Commander Samet/ }));
    await userEvent.click(screen.getByRole('button', { name: /^Alloy/ }));
    expect(on.onCommander).toHaveBeenCalledTimes(1);
    expect(on.onEconomy).toHaveBeenCalledTimes(1);
  });

  /**
   * THE WORKS, ON THE TOP BAR (owner, 2026-09-25). They are read at a glance under the stores
   * and collected in one press, with the same request and toast the bubble and the Base's pool
   * used — which they replace.
   */
  it('shows what waits in the works and collects it in one request', async () => {
    planet = planetView({}, { bufferAlloy: 400, bufferCrystal: 30 });
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: /^Alloy: 500 of 2,000 · 400 in the Works · Collect$/ }));
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  /** v2 G5: a base world has no works; its collectors are in the base, and the bar says only what is stored. */
  it('a base world shows no works pool under its stores', () => {
    planet = planetView({}, { bufferAlloy: 400, bufferCrystal: 30 });
    const game = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    render(<BaseGameContext.Provider value={game}><HudTop commander="Samet" {...handlers()} /></BaseGameContext.Provider>, { wrapper: ToastProvider });
    expect(screen.getByRole('button', { name: /^Alloy: 500 of 2,000/ })).not.toHaveAccessibleName(/in the Works/);
    expect(screen.queryByText('+400')).toBeNull();
  });

  /** K5: one bar on the galaxy and on the base, reading the base's own stores and gems. */
  it('reads the base’s stores and gems, and a store opens its own page on the base', async () => {
    const game = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    baseHud = { resources: [{ id: 'ALLOY', amount: 750, cap: 1000, perHour: 0 }], gems: 321, builders: { idle: 1, total: 1 }, shieldLeftMs: 0, boostLeftMs: 0, empLeftMs: 0, trophies: 0, km: 1 };
    const { container } = render(<BaseGameContext.Provider value={game}><HudTop commander="Samet" onBase {...handlers()} /></BaseGameContext.Provider>, { wrapper: ToastProvider });
    expect(screen.getByRole('group', { name: /321/ })).toBeInTheDocument();
    expect(container.querySelector('[data-now-float]')).not.toHaveAttribute('hidden');
    await userEvent.click(screen.getByRole('button', { name: /^Alloy: 750 of 1,000/ }));
    expect(game.openStore).toHaveBeenCalledWith('ALLOY');
    baseHud = null;
  });

  /** G-07 (visual audit 2026-12-22): the galaxy said nothing of the shield the base was counting down. */
  it('on a base season the shield is the base’s own, not the old season’s', () => {
    shieldUntil = null;
    const game = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    baseHud = { resources: [], gems: 0, builders: { idle: 1, total: 1 }, shieldLeftMs: 5 * 3_600_000 + 60_000, boostLeftMs: 0, empLeftMs: 0, trophies: 0, km: 1 };
    const { container } = render(<BaseGameContext.Provider value={game}><HudTop commander="Samet" galaxy {...handlers()} /></BaseGameContext.Provider>, { wrapper: ToastProvider });
    expect(container.querySelector('[data-status-line]')).toHaveTextContent('5h');
    baseHud = null;
  });

  /** G-08: the strip on the base carries the attack itself, beside the line that opens the orders. */
  it('a fleet waiting for its order can be sent in from the strip', async () => {
    const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p9', opponent: 'Vega',
      arrivesAt: new Date(Date.now() - 1000).toISOString(), orbitExpiresAt: new Date(Date.now() + 200_000).toISOString(), busy: false, aborted: null, result: null };
    const game = { raids: [raid], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    const top = (view: RaidView) => <BaseGameContext.Provider value={{ ...game, raids: [view] }}><HudTop commander="Samet" onBase {...handlers()} /></BaseGameContext.Provider>;
    const { rerender } = render(top(raid), { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: 'Attack' }));
    expect(game.attack).toHaveBeenCalledWith(raid);
    expect(game.openOrders).not.toHaveBeenCalled();
    rerender(top({ ...raid, busy: true }));
    expect(screen.queryByRole('button', { name: 'Attack' })).toBeNull();
  });

  /** v2 H1: on the galaxy the fleet over its target has its own card; the Now line does not say the same clock twice. */
  it('leaves the fleet over its target to its card on the galaxy, and says it on a page', () => {
    const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p9', opponent: 'Vega',
      arrivesAt: new Date(Date.now() - 1000).toISOString(), orbitExpiresAt: new Date(Date.now() + 200_000).toISOString(), busy: false, aborted: null, result: null };
    const game = { raids: [raid], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    const top = (galaxy: boolean) => <BaseGameContext.Provider value={game}><HudTop commander="Samet" galaxy={galaxy} {...handlers()} /></BaseGameContext.Provider>;
    const { container, rerender } = render(top(true), { wrapper: ToastProvider });
    expect(container.querySelector('[data-now-line]')).toBeNull();
    rerender(top(false));
    expect(container.querySelector('[data-now-line]')).not.toBeNull();
  });

  /** Owner 2026-12-06 (74.png): the fleet strip is the same on the base as on the galaxy; its fleet opens the raid orders. */
  it('shows the fleet strip on the base too, and its raid opens the orders there instead of the timers board', async () => {
    const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p9', opponent: 'Vega',
      arrivesAt: new Date(Date.now() - 1000).toISOString(), orbitExpiresAt: new Date(Date.now() + 200_000).toISOString(), busy: false, aborted: null, result: null };
    const game = { raids: [raid], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    const onNow = vi.fn();
    const { container } = render(<BaseGameContext.Provider value={game}><HudTop commander="Samet" onBase {...handlers()} onNow={onNow} /></BaseGameContext.Provider>, { wrapper: ToastProvider });
    expect(container.querySelector('[data-now-line]')).not.toBeNull();
    await userEvent.click(within(container.querySelector<HTMLElement>('[data-now-line]')!).getByRole('button', { name: /Most urgent timer/ }));
    expect(game.openOrders).toHaveBeenCalledWith('r1');
    expect(onNow).not.toHaveBeenCalled();
  });

  it('shows your fleet flying home on the base strip too (the return leg is a flight, not a raid)', () => {
    pending = [{ kind: 'fleet', leg: 'return', targetName: 'Vega', minutesRemaining: 2, arriveAt: new Date(Date.now() + 120_000), id: 'm7' }];
    const game = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    const { container } = render(<BaseGameContext.Provider value={game}><HudTop commander="Samet" onBase {...handlers()} /></BaseGameContext.Provider>, { wrapper: ToastProvider });
    const line = container.querySelector<HTMLElement>('[data-now-line]');
    expect(line).not.toBeNull();
    expect(line).toHaveTextContent(/Vega/);
    pending = [];
  });

  it('keeps the timers board for a line that is not a raid of yours, on the base too', async () => {
    const raid: RaidView = { id: 'r2', missionId: 'm2', role: 'DEFENDER', status: 'ORBIT_READY', planetId: 'p9', opponent: 'Vega',
      arrivesAt: new Date(Date.now() - 1000).toISOString(), orbitExpiresAt: new Date(Date.now() + 90_000).toISOString(), busy: false, aborted: null, result: null };
    const game = { raids: [raid], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    const onNow = vi.fn();
    const { container } = render(<BaseGameContext.Provider value={game}><HudTop commander="Samet" onBase {...handlers()} onNow={onNow} /></BaseGameContext.Provider>, { wrapper: ToastProvider });
    await userEvent.click(within(container.querySelector<HTMLElement>('[data-now-line]')!).getByRole('button'));
    expect(onNow).toHaveBeenCalledWith(true);
    expect(game.openOrders).not.toHaveBeenCalled();
  });

  /** Owner 2026-12-25: the base's own band said the same enemy a second time, half way down the screen; its Watch stands on the line now. */
  it('an enemy fighting over your base can be watched from the line on the base, only while it fights', async () => {
    const raid: RaidView = { id: 'r2', missionId: 'm2', role: 'DEFENDER', status: 'ACTIVE', planetId: 'p9', opponent: 'Vega',
      arrivesAt: new Date(Date.now() - 1000).toISOString(), orbitExpiresAt: new Date(Date.now() + 90_000).toISOString(), busy: false, aborted: null, result: null };
    const game = { raids: [raid], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
    const top = (view: RaidView, onBase = true) => <BaseGameContext.Provider value={{ ...game, raids: [view] }}><HudTop commander="Samet" onBase={onBase} {...handlers()} /></BaseGameContext.Provider>;
    const { rerender } = render(top(raid), { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: 'Watch' }));
    expect(game.watch).toHaveBeenCalledWith('r2');
    rerender(top({ ...raid, status: 'ORBIT_READY' }));
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
    rerender(top({ ...raid, role: 'ATTACKER' }));
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
    rerender(top(raid, false));
    expect(screen.queryByRole('button', { name: 'Watch' })).toBeNull();
  });

  it('says what came in', async () => {
    planet = planetView({}, { bufferAlloy: 400 });
    mutate.mockImplementation((_input: undefined, options: { onSuccess: (r: unknown) => void }) => {
      planet = planetView({}, { alloy: 900 });
      options.onSuccess({ planet, moved: { alloy: 400, crystal: 0, deuterium: 0 }, blocked: { alloy: 0, crystal: 0, deuterium: 0 } });
    });
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: /^Alloy/ }));
    expect(await screen.findByText('Collected 400')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Alloy: 900 of 2,000 · / })).toHaveTextContent('900');
  });

  it('warns, rather than refuses, when the store keeps some of it back', async () => {
    planet = planetView({}, { bufferAlloy: 400 });
    mutate.mockImplementation((_input: undefined, options: { onSuccess: (r: unknown) => void }) => {
      planet = planetView({}, { alloy: 2000 });
      options.onSuccess({ planet, moved: { alloy: 100, crystal: 0, deuterium: 0 }, blocked: { alloy: 300, crystal: 0, deuterium: 0 } });
    });
    render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: /^Alloy/ }));
    const toast = (await screen.findByRole('status')).querySelector('.gk-banner');
    expect(toast).toHaveClass('gk-banner--warn');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps a collection effect on its originating world when selection changes in flight', async () => {
    planet = planetView({}, { bufferAlloy: 400 });
    let finish = (_answer: unknown): void => undefined;
    mutate.mockImplementation((_input: undefined, options: { onSuccess: (r: unknown) => void }) => {
      finish = options.onSuccess;
    });
    const { container, rerender } = render(<HudTop commander="Samet" {...handlers()} />, { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: /^Alloy/ }));
    const collected = planetView({}, { alloy: 900 });
    planet = planetView({}, { id: 'p2', alloy: 536, deuterium: 2 });
    worlds = [collected, planet];
    rerender(<HudTop commander="Samet" {...handlers()} />);
    act(() => { finish({ planet: collected, moved: { alloy: 400, crystal: 0, deuterium: 0 }, blocked: { alloy: 0, crystal: 0, deuterium: 0 } }); });
    expect(screen.getByRole('button', { name: /^Alloy: 536 of 2,000 · / })).toHaveTextContent('536');
    expect(container.querySelector('[data-collect-particle]')).toBeNull();
  });

  it('sends a full store to the economy instead of collecting nothing', async () => {
    const on = handlers();
    planet = planetView({}, { bufferAlloy: 400, alloy: 2000, crystal: 600, deuterium: 300 });
    render(<HudTop commander="Samet" {...on} />, { wrapper: ToastProvider });
    await userEvent.click(screen.getByRole('button', { name: /^Alloy: .* · Store full$/ }));
    expect(on.onEconomy).toHaveBeenCalledTimes(1);
    expect(mutate).not.toHaveBeenCalled();
  });
});

it('holds only the training incoming countdown while preparations are paused', () => {
  vi.useFakeTimers();
  const start = Date.now();
  pending = [{ kind: 'incoming', targetName: 'Aurora', minutesRemaining: .1, arriveAt: new Date(start + 6_500) }];
  const { rerender } = render(<SchoolPresentationContext.Provider value={{ orderSeconds: 3, legSeconds: 6.5, pausedIncoming: true }}><HudTop commander="Aurora" {...handlers()} /></SchoolPresentationContext.Provider>, { wrapper: ToastProvider });
  const timer = () => screen.getByRole('button', { name: /Most urgent timer/ }).textContent;
  const held = timer();
  act(() => { vi.advanceTimersByTime(60_000); });
  expect(timer()).toBe(held);
  pending = [{ ...pending[0]!, arriveAt: new Date(Date.now() + 6_500) }];
  rerender(<SchoolPresentationContext.Provider value={{ orderSeconds: 3, legSeconds: 6.5, pausedIncoming: false }}><HudTop commander="Aurora" {...handlers()} /></SchoolPresentationContext.Provider>);
  act(() => { vi.advanceTimersByTime(3_000); });
  expect(timer()).not.toBe(held);
  vi.useRealTimers();
});
