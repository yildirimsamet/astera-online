import type { ReactElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render as mount, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../../src/api/client.js';
import { ApiProvider } from '../../src/api/context.js';
import type { BaseSignal } from '../../src/api/v2Schemas.js';
import type { NotificationView, PlanetView } from '../../src/api/schemas.js';
import { HudDock } from '../../src/v2/shell/HudDock.js';
import { signalOpened } from '../../src/lib/baseSignal.js';
import { BaseGameContext, type BaseGame } from '../../src/v2base/baseGame.js';
import { planetView } from '../fixtures.js';

/**
 * THE DOCK, WIRED. Spec B4 (docs/ui-v2/gozlemevi.md).
 *
 * Base dots for an unpaid fault. Intel counts unseen battle and probe reports
 * until opened; Clan carries actionable attention while chat unread stays on Chat.
 */

let planet: PlanetView = planetView();
let notifications: NotificationView[] = [];
let signals: BaseSignal[] = [];
let clanAttention = 0;
let clanChatUnread = 0;
let clanHelp = 0;
let clanAvailable = true;
const markSeen = vi.fn();

vi.mock('../../src/api/queries.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../src/api/queries.js');
  return {
    ...actual,
    usePlanet: () => ({ data: planet, dataUpdatedAt: Date.now() }),
    usePending: () => ({ data: { pending: [] } }),
    useMining: () => ({ data: { runs: [] } }),
    useNotifications: () => ({ data: { notifications } }),
    useClanBadge: () => ({ data: { available: clanAvailable, attentionCount: clanAttention, clanChatUnread, help: clanHelp } }),
    useBaseSignals: () => ({ data: { radar: 1, signals } }),
    useMarkSeen: () => ({ mutate: markSeen }),
  };
});

const note = (kind: string, seen = false): NotificationView => ({
  id: `${kind}-${String(seen)}`, kind, payload: {}, seen, at: new Date(),
});

const render = (ui: ReactElement) => mount(ui, {
  wrapper: ({ children }) => <QueryClientProvider client={client}><ApiProvider api={api}>{children}</ApiProvider></QueryClientProvider>,
});
const client = new QueryClient();
const api = new Api();

beforeEach(() => {
  planet = planetView();
  notifications = [];
  signals = [];
  localStorage.clear();
  clanAttention = 0;
  clanChatUnread = 0;
  clanHelp = 0;
  clanAvailable = true;
  markSeen.mockClear();
});

/** A signal waits in the galaxy and the commander is on the base (2026-12-27): the way there counts it. */
describe('a signal near the base', () => {
  const signal = (over: Partial<BaseSignal> = {}): BaseSignal => ({ id: 's-1', at: { x: 400, y: 0, z: 0 }, status: 'open', appearedAt: new Date(), expiresAt: new Date(Date.now() + 6_000_000), minutes: 8, ...over });
  const home = planetView({ fleet: { PROSPECTOR: 1 } });
  const galaxy = () => {
    const { unmount } = render(<BaseGameContext.Provider value={{} as BaseGame}><HudDock active={null} onSelect={vi.fn()} onBase /></BaseGameContext.Provider>);
    const key = screen.getByRole('button', { name: /^Galaxy/ });
    const told = [key.getAttribute('aria-label') ?? key.textContent, key.querySelector('[data-tally]')?.textContent ?? null];
    unmount();
    return told;
  };

  it('is counted on the Galaxy key while it stands and the Prospector is at home', () => {
    planet = home;
    signals = [signal()];
    expect(galaxy()).toEqual(['Galaxy · Signal waiting: 1', '1']);
    signals = [signal({ expiresAt: new Date(Date.now() - 1_000) })];
    expect(galaxy()[1]).toBeNull();
    signals = [signal({ status: 'outbound' })];
    expect(galaxy()[1]).toBeNull();
    signals = [signal()];
    planet = planetView({ fleet: { PROSPECTOR: 0 } });
    expect(galaxy()[1]).toBeNull();
  });

  it('no longer once its card has been opened, and again for the next one', () => {
    planet = home;
    signals = [signal()];
    signalOpened('s-1');
    expect(galaxy()[1]).toBeNull();
    signals = [signal({ id: 's-2' })];
    expect(galaxy()[1]).toBe('1');
  });
});

describe('the wired dock', () => {
  it('is quiet on a quiet world', () => {
    render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Base' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Intel' })).toBeInTheDocument();
  });

  /** The works are read and collected on the top bar (owner, 2026-09-25); the Base's dot is for repairs. */
  it('leaves the base undotted for the works', () => {
    planet = planetView({}, { bufferAlloy: 400 });
    render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Base' })).toBeInTheDocument();
  });

  it('dots the base for a fault nobody has paid to repair, and not for one being repaired', () => {
    const fault = { id: 'f1', kind: 'REFINERY_OUTAGE', startedAt: new Date(), cost: { alloy: 10, crystal: 0, deuterium: 0 } } as const;
    planet = planetView({ faults: [{ ...fault, repair: { slot: 0, readyAt: new Date(Date.now() + 60_000) } }] });
    const { rerender } = render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Base' })).toBeInTheDocument();
    planet = planetView({ faults: [{ ...fault, repair: null }] });
    rerender(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: /^Base · / })).toBeInTheDocument();
  });

  it('counts unseen reports on Intel and nothing else from the feed', () => {
    notifications = [note('raid_result'), note('probe_report'), note('probe_report', true), note('fleet_returned')];
    render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Intel · New reports: 2' })).toBeInTheDocument();
  });

  it('keeps report badges unread when Intel opens without a visible report list', () => {
    notifications = [{ ...note('probe_report'), id: 'probe-1' }];
    const { rerender } = render(<HudDock active="intel" onSelect={vi.fn()} />);
    expect(markSeen).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Intel · New reports: 1' })).toBeInTheDocument();
    notifications = [...notifications, { ...note('raid_result'), id: 'battle-2' }];
    rerender(<HudDock active="intel" onSelect={vi.fn()} />);
    expect(markSeen).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Intel · New reports: 2' })).toBeInTheDocument();
  });

  it('keeps clan chat unread on the chat button instead of duplicating it on Clan', () => {
    clanAttention = 3;
    clanChatUnread = 3;
    const { rerender } = render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clan' })).toBeInTheDocument();

    clanAttention = 4;
    rerender(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clan · Waiting for you: 1' })).toBeInTheDocument();
  });

  it('counts the clan mates’ upgrades one press would help (v2 growth phase 12)', () => {
    clanAttention = 1;
    clanHelp = 3;
    render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clan · Waiting for you: 4' })).toBeInTheDocument();
  });

  it('leaves Clan inert in a season with no clan layer', () => {
    clanAvailable = false;
    render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clan' })).toBeDisabled();
  });

  it('carries the clan’s attention', () => {
    clanAttention = 3;
    render(<HudDock active="galaxy" onSelect={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Clan · Waiting for you: 3' })).toBeInTheDocument();
  });
});
