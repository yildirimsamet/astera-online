import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyCommand, starterBase, storageCapacity, type BaseCommand } from '@astera/rules/base2d';
import { ApiError } from '../src/api/client.js';
import { keys } from '../src/api/keys.js';
import { raidLogSchema, type BaseViewWire, type RaidLogEntry, type RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { ThreadFocus } from '../src/galaxy/FocusPanel.js';
import { MOTHER_SHIP_ART } from '../src/galaxy/pirateArt.js';
import { planetArt } from '../src/ui/assets.js';
import { FoughtCall, OrbitCall, OrbitPill } from '../src/v2base/OrbitCall.js';
import { planetView } from './fixtures.js';

/**
 * AUTO ATTACK ON SCREEN (owner 2026-12-26): one switch in two places, the waiting fleet says what it will do, the same card
 * tells of its battle, and the result is the raid's own end screen with a way to watch it.
 */
const mockApi = vi.hoisted(() => ({ v2Base: vi.fn(), v2Raids: vi.fn(() => Promise.resolve([])), v2RaidLog: vi.fn(() => Promise.resolve([])), v2Command: vi.fn(), v2AbortRaid: vi.fn() }));
const say = vi.hoisted(() => vi.fn());
vi.mock('../src/api/context.js', () => ({ useApi: () => mockApi }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => say, describe: (e: unknown) => String(e) }));
const { BaseLaunchSheet } = await import('../src/v2base/BaseLaunchSheet.js');
const { RaidSheet } = await import('../src/v2base/RaidSheet.js');
const { AutoRaidEnd } = await import('../src/v2base/AutoRaidEnd.js');
const { RaidLogRow } = await import('../src/v2base/RaidLogRow.js');

const T0 = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();
const raid = (over: Partial<RaidView> = {}): RaidView => ({ id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Vega',
  arrivesAt: iso(T0), orbitExpiresAt: iso(T0 + 600_000), busy: false, aborted: null, result: null, fleet: [], ...over });
const ship = { ship: 'SHIELD' as const, level: 1, hpLost: 0 };
const entry = (over: Partial<RaidLogEntry> = {}): RaidLogEntry => ({ ...raid({ status: 'RESOLVED', auto: true }), resolvedAt: iso(T0 - 60_000), lost: { SHIELD: 1 },
  result: { stars: 2, percent: 64, trophies: 12, loot: { ALLOY: 900, CRYSTAL: 0, DEUTERIUM: 0 }, survivors: [ship, ship], homeAt: iso(T0 + 300_000) }, ...over });
const base = (over: object = {}): BaseViewWire => ({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, empUntil: null, planetId: 'p1', version: 1, serverNow: T0, doc: { ...starterBase(T0), ...over } });
/** The base as the server holds it: what a refused order falls back to. */
let held: BaseViewWire;
let queries: QueryClient;
const show = (node: ReactNode, doc: object = {}) => {
  held = base(doc);
  mockApi.v2Base.mockImplementation(() => Promise.resolve(held));
  queries = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  queries.setQueryData(keys.v2Base, held);
  queries.setQueryData(keys.v2RaidLog, []);
  return render(<QueryClientProvider client={queries}>{node}</QueryClientProvider>);
};
const launch = <BaseLaunchSheet planet={planetView({ fleet: { SWARM: 3 }, fleetCombatReady: { SWARM: 3 } }, { deuterium: 500 })}
  target={{ id: 'n1', position: { x: 500, y: 0, z: 0 } }} title="Target" onLaunched={() => undefined} onClose={() => undefined} />;
const orders = (over: Partial<RaidView> = {}) => <RaidSheet raid={raid(over)} now={T0} onRefused={vi.fn()} onAttack={onAttack} onClose={vi.fn()} />;
const onAttack = vi.fn();
const t = i18n.getFixedT('en');
const toggle = () => screen.getByRole('switch', { name: new RegExp(t('base2.auto.title')) });

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.v2Command.mockImplementation((cmd: BaseCommand) => {
    const r = applyCommand(held.doc, cmd, T0);
    if (!r.ok) throw new Error(r.code);
    held = { ...held, version: held.version + 1, doc: r.doc };
    return Promise.resolve(held);
  });
});
afterEach(cleanup);

describe('the switch', () => {
  /** Owner 2026-12-31: on the launch sheet it tells the whole of it, from the flight to what happens if nobody comes. */
  const told = (key: 'on' | 'off', flight: boolean) => t(`base2.auto.${flight ? (key === 'on' ? 'launchOn' : 'launchOff') : key}`, { minutes: 10, time: '@' });
  /** The line, whatever time of flight stands in it. */
  const says = (line: string) => new RegExp(`^${line.split('@').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`);
  it.each([['the launch sheet', launch, {}, true], ['the orders of a waiting fleet', orders(), { autoAttack: true }, false]])('stands in %s, on until it is turned off, and changes at once', async (_, node, doc, flight) => {
    show(node, doc);
    expect(toggle()).toBeChecked();
    expect(screen.getByText(says(told('on', flight)))).toBeInTheDocument();
    let answer = (): void => undefined;
    mockApi.v2Command.mockImplementation(() => new Promise((done) => { answer = () => { held = { ...held, version: 2, doc: { ...held.doc, autoAttack: false } }; done(held); }; }));
    await userEvent.click(toggle());
    expect(toggle(), 'before any answer').not.toBeChecked();
    expect(screen.getByText(says(told('off', flight)))).toBeInTheDocument();
    await waitFor(() => { expect(mockApi.v2Command).toHaveBeenCalledWith({ kind: 'AUTO_ATTACK', on: false }); });
    answer();
    await waitFor(() => { expect(toggle()).not.toBeChecked(); });
    expect(say).not.toHaveBeenCalled();
  });
  it('is off for a fleet that left before there was a switch: that one comes home', () => {
    show(orders());
    expect(toggle()).not.toBeChecked();
  });
  it('is off where the base says so', () => {
    show(launch, { autoAttack: false });
    expect(toggle()).not.toBeChecked();
  });
  it('goes back, with the usual notice, when the server does not know it', async () => {
    show(launch);
    mockApi.v2Command.mockRejectedValue(new ApiError('NOT_FOUND', 'Route not found', 404));
    await userEvent.click(toggle());
    await waitFor(() => { expect(toggle()).toBeChecked(); });
    expect(say).toHaveBeenCalledOnce();
    expect(say.mock.calls[0]).toEqual([t('base2.refuse.OTHER'), 'warn']);
  });
  it('is gone from the orders once the battle is on', () => {
    show(orders({ status: 'ACTIVE' }));
    expect(screen.queryByRole('switch')).toBeNull();
  });
});

describe('the fleet\'s card', () => {
  it.each([[true, 'willAttack'], [false, 'willReturn']] as const)('says beside the clock what happens when the time is up (auto: %s)', (auto, key) => {
    render(<OrbitCall raid={raid()} auto={auto} now={T0} onAttack={onAttack} onLook={vi.fn()} />);
    expect(screen.getByText(t(`base2.auto.${key}`))).toBeInTheDocument();
  });
  it('while it fights alone it says so and lets the commander join', async () => {
    render(<OrbitCall raid={raid({ status: 'ACTIVE', auto: true })} auto now={T0} onAttack={onAttack} onLook={vi.fn()} />);
    expect(screen.getByText(t('base2.auto.fighting'))).toBeInTheDocument();
    expect(screen.queryByText(t('base2.auto.willAttack'))).toBeNull();
    expect(screen.queryByRole('button', { name: t('base2.live.attack') })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: t('base2.auto.join') }));
    expect(onAttack).toHaveBeenCalledOnce();
  });
  it('behind a selection the chip joins too', async () => {
    render(<OrbitPill raid={raid({ status: 'ACTIVE', auto: true })} now={T0} onPress={onAttack} />);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(t('base2.auto.join')) }));
    expect(onAttack).toHaveBeenCalledOnce();
  });
  it('the orders on the base let them join as well', async () => {
    show(orders({ status: 'ACTIVE', auto: true }));
    await userEvent.click(screen.getByRole('button', { name: t('base2.auto.join') }));
    expect(onAttack).toHaveBeenCalledOnce();
  });
  it('the fleet\'s own card in the galaxy says what it will do, and joins', async () => {
    const thread = { id: 'm1', kind: 'fleet' as const, targetName: 'Halcyon-458', leg: 'outbound' as const, arriveAt: new Date(T0 - 60_000), minutesRemaining: 0, fleet: { SWARM: 4 }, overBase: true as const };
    const props = { open: true, onToggle: vi.fn(), onClose: vi.fn(), thread, minutesRemaining: 0 };
    const view = render(<ThreadFocus {...props} orbit={{ phase: 'ORBIT', endsAt: T0 + 240_000, waiting: false, auto: true, onAttack, onRecall: vi.fn() }} />);
    expect(screen.getByText(t('base2.auto.willAttack'))).toBeInTheDocument();
    view.rerender(<ThreadFocus {...props} orbit={{ phase: 'ORBIT', endsAt: T0 + 240_000, waiting: false, auto: false, onAttack, onRecall: vi.fn() }} />);
    expect(screen.getByText(t('base2.auto.willReturn'))).toBeInTheDocument();
    view.rerender(<ThreadFocus {...props} orbit={{ phase: 'FIGHTING', endsAt: null, waiting: false, auto: true, onJoin: onAttack }} />);
    await userEvent.click(screen.getByRole('button', { name: t('base2.auto.join') }));
    expect(onAttack).toHaveBeenCalledOnce();
  });
});

describe('the result', () => {
  it('is one card: whose attack, how it went, a way in and a way out', async () => {
    const onOpen = vi.fn(), onClose = vi.fn();
    render(<FoughtCall entry={entry()} onOpen={onOpen} onClose={onClose} />);
    const card = screen.getByRole('region', { name: t('base2.auto.fought') });
    expect(card).toHaveTextContent('Vega');
    expect(card).toHaveTextContent(t('base2.raid.stars', { stars: 2, percent: 64 }));
    await userEvent.click(within(card).getByRole('button', { name: t('base2.auto.result') }));
    expect(onOpen).toHaveBeenCalledOnce();
    await userEvent.click(within(card).getByRole('button', { name: t('slot.dismiss') }));
    expect(onClose).toHaveBeenCalledOnce();
  });
  /** Design audit 2026-12-30 (B11): it was words alone. */
  it('shows whose base or fleet it was and how it went: the world and its stars, or the mother ship and who won', () => {
    const face = () => {
      const card = screen.getByRole('region', { name: t('base2.auto.fought') });
      return { art: card.querySelector('img')?.getAttribute('src'), stars: [...card.querySelectorAll('.gk-stars__star')].map((s) => s.getAttribute('data-on')), won: card.querySelector('[data-won]')?.getAttribute('data-won') };
    };
    render(<FoughtCall entry={entry()} onOpen={vi.fn()} onClose={vi.fn()} />);
    expect(face()).toEqual({ art: planetArt('p1'), stars: ['true', 'true', 'false'], won: 'true' });
    cleanup();
    render(<FoughtCall entry={entry({ result: { stars: 0, percent: 31 } })} onOpen={vi.fn()} onClose={vi.fn()} />);
    expect(face()).toMatchObject({ stars: ['false', 'false', 'false'], won: 'false' });
    for (const won of [true, false]) {
      cleanup();
      render(<FoughtCall entry={entry({ pirate: true, neutral: true, result: { won } })} onOpen={vi.fn()} onClose={vi.fn()} />);
      expect(face()).toEqual({ art: MOTHER_SHIP_ART, stars: [], won: String(won) });
      expect(document.body).toHaveTextContent(t(won ? 'base2.pirate.logWon' : 'base2.pirate.logLost'));
    }
  });
  it('opens on the raid\'s own end screen: stars, loot, ships, and the battle to watch', async () => {
    const onWatch = vi.fn(), onDone = vi.fn();
    show(<AutoRaidEnd entry={entry()} onWatch={onWatch} onWatchMoment={vi.fn()} onDone={onDone} />);
    const end = screen.getByRole('dialog', { name: t('base2.live.victory') });
    expect(end).toHaveTextContent(t('base2.live.destroyed', { percent: 64 }));
    expect(end).toHaveTextContent(t('base2.live.fleetBack', { back: 2, sent: 3 }));
    await userEvent.click(within(end).getByRole('button', { name: t('base2.log.watch') }));
    expect(onWatch).toHaveBeenCalledOnce();
    await userEvent.click(within(end).getByRole('button', { name: t('base2.live.home') }));
    expect(onDone).toHaveBeenCalledOnce();
  });
  it('what does not fit the stores is said while the haul is on its way, and stays said once it is in', async () => {
    const start = starterBase(T0), cap = storageCapacity(start.econ).ALLOY;
    const holding = (alloy: number) => ({ econ: { ...start.econ, resources: { ALLOY: alloy, CRYSTAL: 0, DEUTERIUM: 0 } } });
    const clock = vi.spyOn(Date, 'now').mockReturnValue(T0);
    const node = (e: RaidLogEntry) => <AutoRaidEnd entry={e} onWatch={vi.fn()} onWatchMoment={vi.fn()} onDone={vi.fn()} />;
    const land = async (alloy: number) => {
      clock.mockReturnValue(T0 + 300_001);
      await act(async () => { queries.setQueryData(keys.v2Base, { ...base(holding(alloy)), version: 2 }); await new Promise((done) => { setTimeout(done, 5); }); });
    };
    // A warning is an icon; its words are in its name, and in a box on a press (owner 2026-12-29).
    const warned = (words: string) => screen.getByRole('button', { name: new RegExp(`${words.replace(/[.]/g, '\\.')}$`) });
    show(node(entry()), holding(cap - 500));
    await userEvent.click(warned(t('base2.live.fits', { amount: '500' })));
    expect(screen.getByText(t('base2.live.fits', { amount: '500' }))).toBeInTheDocument();
    await land(cap);
    expect(warned(t('base2.live.fits', { amount: '500' }))).toBeInTheDocument();
    cleanup();
    clock.mockReturnValue(T0);
    show(node(entry()), holding(cap - 1_000));
    const quiet = () => { expect(document.querySelector('.gk-result__row .gk-warnpress')).toBeNull(); };
    quiet();
    await land(cap - 100);
    quiet();
    // Opened when the haul is in: nothing is known of the room it found.
    cleanup();
    show(node(entry()), holding(cap - 100));
    quiet();
    clock.mockRestore();
  });
  /** The same end as a battle fought by hand (owner 2026-12-29): bars against the rocket's room, and what it had to leave. */
  it('draws the haul against the rocket\'s room and says when it filled; an older server names no room, and the haul stands as chips', () => {
    const hold = { ALLOY: 1_000, CRYSTAL: 1_000, DEUTERIUM: 20 };
    const empty = { econ: { ...starterBase(T0).econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } };
    const warnings = () => document.querySelectorAll('.gk-result__row .gk-warnpress').length;
    const end = (loot: typeof hold, room?: typeof hold) => {
      const sent = raidLogSchema.parse([{ ...entry(), result: { ...entry().result, loot, ...(room ? { hold: room } : {}) } }])[0]!;
      show(<AutoRaidEnd entry={sent} onWatch={vi.fn()} onWatchMoment={vi.fn()} onDone={vi.fn()} />, empty);
    };
    const bars = () => screen.queryByRole('list', { name: t('base2.live.cargo') });
    end({ ALLOY: 900, CRYSTAL: 0, DEUTERIUM: 5 }, hold);
    expect([...bars()!.querySelectorAll('li')].map((li) => li.getAttribute('aria-label'))).toEqual(['Alloy +900/1,000', 'Crystal 0/1,000', 'Deuterium +5/20']);
    expect(warnings()).toBe(0);
    cleanup();
    end(hold, hold);
    expect(screen.getAllByRole('button', { name: new RegExp(t('base2.live.cargoLeft')) })).toHaveLength(3);
    cleanup();
    end(hold);
    expect(bars()).toBeNull();
    expect(screen.getByRole('listitem', { name: 'Alloy +1,000' })).toBeInTheDocument();
    expect(warnings()).toBe(0);
  });
  it('the log\'s row says that nobody led it; the defender\'s and an older server\'s rows say nothing', () => {
    const row = (e: RaidLogEntry) => { const { container } = render(<RaidLogRow entry={e} now={T0} onWatch={vi.fn()} />); const said = container.textContent; cleanup(); return said; };
    expect(row(entry())).toContain(t('base2.auto.mark'));
    expect(row(entry({ auto: undefined }))).not.toContain(t('base2.auto.mark'));
  });
});
