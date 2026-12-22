import { MULTI_WORLD } from '@astera/rules';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MiningRun, PendingThread } from '../../src/api/schemas.js';
import type { RaidView } from '../../src/api/v2Schemas.js';
import i18n from '../../src/i18n/index.js';
import { ToastProvider } from '../../src/ui/Toast.js';
import { FleetHost } from '../../src/v2/shell/FleetHost.js';
import { BaseGameContext, type BaseGame } from '../../src/v2base/baseGame.js';
import { planetView } from '../fixtures.js';

/**
 * THE FLEET PAGE, WIRED. Spec E4 (docs/ui-v2/gozlemevi.md).
 *
 * The same flights the strip lists (`useAirborne`), the active world's flight bays
 * and Hangar at the head, every world's garrison and room, and the two recalls: a
 * transfer or a raid through the flight recall (K8), a Prospector run through the
 * mining one. A row pressed closes the page before the camera moves.
 */

let rows: PendingThread[] = [];
let runs: MiningRun[] = [];
const recallFlight = vi.fn();
const recallMining = vi.fn();
const maintenance = vi.fn();

const capital = planetView({ fleet: { DART: 12 } }, { id: 'p-1', name: 'Thistle' });
const withRoom = {
  ...capital,
  fleetDamage: [{ hull: 'DART' as const, count: 2, damageBp: 5000, remainderBp: 0.25 }],
  flight: { used: 1, total: 4 },
  fleetAway: { DART: 6 },
  capacity: { hangar: 80, hangarUsed: 54, hangarCeiling: 180, ground: 20, groundUsed: 4 },
  // A season dealt the Repair Station (ruleset 14), with two Ballistas waiting in it.
  rulesetVersion: MULTI_WORLD.shipDamageRulesetVersion,
  fleetDocked: { BALLISTA: 2 },
  dock: {
    lots: [{ id: 'lot-1', hull: 'BALLISTA' as const, count: 2, damageBp: 6400, repairing: false, orderId: null, cost: { alloy: 10, crystal: 5, deuterium: 0 }, minutes: 3 }],
    waiting: { cost: { alloy: 10, crystal: 5, deuterium: 0 }, minutes: 3 },
    pct: 100,
  },
};

vi.mock('../../src/api/queries.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../src/api/queries.js');
  return {
    ...actual,
    // useAirborne reads the galaxy's moons to name hops and jumps (Ay §6.6); none here.
    useGalaxy: () => ({ data: undefined }),
    usePending: () => ({ data: { pending: rows } }),
    useMining: () => ({ data: { runs } }),
    useTraffic: () => ({ data: { contacts: [] } }),
    usePlanet: () => ({ data: withRoom }),
    useMonuments: () => ({ data: undefined }),
    useRecallMining: () => ({ mutate: recallMining, isPending: false }),
    useRecallFlight: () => ({ mutate: recallFlight, isPending: false }),
    useMySupport: () => ({ data: { waves: [] } }),
    useClanSupportActions: () => ({ recall: { mutate: vi.fn(), isPending: false } }),
    useMaintenance: () => ({ mutate: maintenance, isPending: false }),
  };
});

vi.mock('../../src/api/world.js', () => ({
  useWorld: () => ({ activePlanetId: 'p-1', capitalPlanetId: 'p-1', worlds: [withRoom], selectPlanet: vi.fn() }),
}));

const raid: PendingThread = {
  id: 'mission-1',
  kind: 'fleet',
  targetName: 'Kestrel',
  minutesRemaining: 12,
  arriveAt: new Date(Date.now() + 12 * 60_000),
  leg: 'outbound',
  recallable: true,
  pace: 0.5,
  fleet: { DART: 6 },
  path: {
    from: { x: 0, y: 0, z: 0 },
    to: { x: 1, y: 0, z: 0 },
    departAt: new Date(Date.now() - 60_000),
    arriveAt: new Date(Date.now() + 12 * 60_000),
  },
};

const host = (onFocus = vi.fn(), onClose = vi.fn(), onOpenRepairStation = vi.fn(), onFocusWorld = vi.fn()) => render(
  <ToastProvider>
    <FleetHost onFocus={onFocus} onClose={onClose} onOpenRepairStation={onOpenRepairStation} onFocusWorld={onFocusWorld} />
  </ToastProvider>,
);

beforeEach(() => {
  rows = [];
  runs = [];
  recallFlight.mockReset();
  recallMining.mockReset();
});

describe('the wired Fleet page', () => {
  it('sends the fleet page’s explicit maintenance selection to the named world', async () => {
    host();
    await userEvent.click(screen.getByRole('tab', { name: 'At home' }));
    await userEvent.type(screen.getByRole('textbox'), '1');
    await userEvent.click(screen.getByRole('button', { name: 'Move to workshop' }));
    expect(maintenance).toHaveBeenCalledWith(expect.objectContaining({ planetId: 'p-1', action: 'DOCK',
      selection: { source: 'HOME', groups: [{ hull: 'DART', count: 1, damageBp: 5000, remainderBp: 0.25 }] } }), expect.any(Object));
    expect(maintenance.mock.calls[0]?.[0]).toHaveProperty('key', expect.any(String));
    const first: unknown = maintenance.mock.calls[0]?.[0];
    await userEvent.click(screen.getByRole('button', { name: 'Move to workshop' }));
    expect(maintenance.mock.calls[1]?.[0]).toEqual(first);
  });
  it('heads the page with the active world’s flight bays and Hangar', () => {
    host();
    expect(screen.getByRole('dialog', { name: 'Fleet' })).toBeInTheDocument();
    expect(screen.getByText('1 / 4')).toBeInTheDocument();
    expect(screen.getByText('54 / 80')).toBeInTheDocument();
  });

  it('lists the flights with the pace the server states', () => {
    rows = [raid];
    host();
    expect(screen.getByText(/Kestrel/)).toBeInTheDocument();
    expect(screen.getByText(/50% speed/)).toBeInTheDocument();
  });

  it('turns a raid through the flight recall', async () => {
    rows = [raid];
    host();
    // A recall is a short hold (G2-h2): Enter arms it, a second Enter commits.
    screen.getByRole('button', { name: /^recall/i }).focus();
    await userEvent.keyboard('{Enter}{Enter}');
    expect(recallFlight).toHaveBeenCalledWith({ missionId: 'mission-1' }, expect.any(Object));
    expect(recallMining).not.toHaveBeenCalled();
  });

  it('turns an entire outbound monument fleet with the native return forecast', async () => {
    rows = [{ ...raid, kind: 'monument', monumentId: 'monument-1',
      monumentRecall: { minutes: 9 } }];
    host();
    const button = screen.getByRole('button', { name: /^recall/i });
    expect(button).toHaveAccessibleName(/^Recall.*Home in 9m 00s$/);
    button.focus();
    await userEvent.keyboard('{Enter}{Enter}');
    const recalled: unknown = recallFlight.mock.lastCall?.[0];
    expect(recalled).toEqual({ missionId: 'mission-1', monument: true });
    expect(recallMining).not.toHaveBeenCalled();
  });

  it('turns a Prospector run through the mining recall', async () => {
    runs = [{
      id: 'run-1',
      planetId: 'p-1',
      targetKind: 'asteroid',
      asteroidId: 'mJt7YvxMZEC5S7yYQ32SYw',
      debrisFieldId: null,
      status: 'outbound',
      craft: 1,
      departAt: new Date(Date.now() - 60_000),
      arriveAt: new Date(Date.now() + 5 * 60_000),
      homeAt: null,
      intercept: { x: 1, y: 0, z: 2 },
      minedAlloy: 0,
      minedCrystal: 0,
      minedDeuterium: 0,
      recalledAt: null,
    }];
    host();
    // A recall is a short hold (G2-h2): Enter arms it, a second Enter commits.
    screen.getByRole('button', { name: /^recall/i }).focus();
    await userEvent.keyboard('{Enter}{Enter}');
    expect(recallMining).toHaveBeenCalledWith({ runId: 'run-1', originPlanetId: 'p-1' }, expect.any(Object));
  });

  it('closes itself and frames the craft when its row is pressed', async () => {
    rows = [raid];
    const onFocus = vi.fn();
    const onClose = vi.fn();
    host(onFocus, onClose);
    await userEvent.click(screen.getByRole('button', { name: /Kestrel/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it('shows every world’s garrison with what is away', async () => {
    host();
    await userEvent.click(screen.getByRole('tab', { name: /at home/i }));
    // The sheet's head names the world on top too (G2-h2); the card's door is the world's own.
    expect(screen.getByRole('button', { name: /show thistle in the galaxy/i })).toHaveTextContent('Thistle');
    expect(screen.getByText('6 away')).toBeInTheDocument();
  });

  /** The count is the door to that world's station, which lives in its Base (2026-09-30). */
  it('opens the Repair Station of the world whose ships wait there', async () => {
    const onOpenRepairStation = vi.fn();
    host(vi.fn(), vi.fn(), onOpenRepairStation);
    await userEvent.click(screen.getByRole('tab', { name: /at home/i }));
    await userEvent.click(screen.getByRole('button', { name: /2 in repair/i }));
    expect(onOpenRepairStation).toHaveBeenCalledWith('p-1');
  });

  /**
   * A WORLD'S NAME TAKES YOU TO IT (owner, 2026-10-07). The page covers the galaxy, so it
   * closes first and the world is framed behind it — the same order a flight row keeps.
   */
  it.each([['At home'], ['Hangar']])('closes itself and frames the world whose name is pressed (%s)', async (view) => {
    const order: string[] = [];
    const onClose = vi.fn(() => { order.push('close'); });
    const onFocusWorld = vi.fn(() => { order.push('focus'); });
    host(vi.fn(), onClose, vi.fn(), onFocusWorld);
    await userEvent.click(screen.getByRole('tab', { name: view }));
    await userEvent.click(screen.getByRole('button', { name: /show thistle in the galaxy/i }));
    expect(onFocusWorld).toHaveBeenCalledWith('p-1');
    expect(order).toEqual(['close', 'focus']);
  });
});

/**
 * OVER ITS TARGET, A FLEET'S OWN CLOCK IS SPENT (owner 2026-12-23): the list said "now" for the whole orbit. What
 * counts is the time left to attack, as the Now line says; with no clock running, the row shows none.
 */
describe('a fleet over a base, in the flights list', () => {
  const at = (ms: number) => new Date(Date.now() + ms);
  const over = (part: Partial<RaidView> = {}): RaidView => ({ id: 'r1', missionId: 'mission-1', role: 'ATTACKER', status: 'ORBIT_READY',
    planetId: 'p-9', opponent: 'Vega', arrivesAt: at(-60_000).toISOString(), orbitExpiresAt: at(240_000).toISOString(),
    busy: false, aborted: null, result: null, ...part });
  const game = (raids: RaidView[]): BaseGame => ({ raids, attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(),
    toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() });
  const list = (raids: RaidView[]) => render(
    <BaseGameContext.Provider value={game(raids)}>
      <ToastProvider>
        <FleetHost onFocus={vi.fn()} onClose={vi.fn()} onOpenRepairStation={vi.fn()} onFocusWorld={vi.fn()} />
      </ToastProvider>
    </BaseGameContext.Provider>,
  );
  const landed: PendingThread = { ...raid, overBase: true, arriveAt: at(-60_000), minutesRemaining: 0 };
  const row = () => screen.getByText(/Kestrel/).closest('.gk-trow')!;

  it('counts the orbit down, and says the fleet waits for its order', () => {
    rows = [landed];
    list([over()]);
    // The fixtures are dated as the file loads, so a second or two may have gone.
    expect(row().querySelector('.gk-trow__time')).toHaveTextContent(/^(4m 00s|3m 5\ds)$/);
    expect(row()).toHaveTextContent('Awaiting your order');
    expect(row()).toHaveTextContent('6 ships');
    // The flight is over: the pace it flew at says nothing here.
    expect(row()).not.toHaveTextContent('50%');
  });

  it.each([
    ['another commander fights there', { busy: true }, 'base2.raid.waiting'],
    ['the battle runs', { status: 'ACTIVE' }, 'base2.raid.phase.FIGHTING'],
  ] as const)('shows no clock while %s', (_, part, said) => {
    rows = [landed];
    list([over(part)]);
    expect(row()).toHaveTextContent(i18n.t(said));
    expect(row().querySelector('.gk-trow__time')).toBeNull();
    expect(row()).not.toHaveTextContent(/\bat \d/);
  });

  it('leaves a fleet still flying, and the enemy over your own base, to their own clocks', () => {
    rows = [raid];
    list([over({ role: 'DEFENDER' }), over({ id: 'r2', missionId: 'mission-2' })]);
    expect(row().querySelector('.gk-trow__time')).toHaveTextContent(/^(12m 00s|11m 5\ds)$/);
  });
});
