import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { starterBase, type BaseDoc } from '@astera/rules/base2d';
import type { FriendlyLogEntry, RaidLogEntry } from '../src/api/v2Schemas.js';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { BaseGameContext, type BaseGame, type MockFight } from '../src/v2base/baseGame.js';
import { mergeLog, unseenDefences } from '../src/v2base/battleLog.js';

/** A friendly battle's two doors on the base (C3 item 4): the sheet over a clan mate, and its line in the battle log. */
const NOW = Date.UTC(2026, 11, 24, 12);
const iso = (ago: number) => new Date(NOW - ago).toISOString();
const api = vi.hoisted(() => ({ v2Base: vi.fn(() => new Promise(() => undefined)), v2RaidLog: vi.fn(() => new Promise(() => undefined)), v2FriendlyLog: vi.fn(() => new Promise(() => undefined)) }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
const { FriendlySheet } = await import('../src/v2base/FriendlySheet.js');
const { BattleLogSheet } = await import('../src/v2base/BattleLogSheet.js');

const fight = vi.fn<(f: MockFight) => void>();
const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), fight, watchMock: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true,
  openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};
function show(node: ReactNode, seed: (client: QueryClient) => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  seed(client);
  render(<QueryClientProvider client={client}><BaseGameContext.Provider value={game}>{node}</BaseGameContext.Provider></QueryClientProvider>);
}
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(cleanup);

describe('the friendly battle\'s sheet', () => {
  const onClose = vi.fn();
  const open = (doc: Partial<BaseDoc>) => {
    const at = Date.now();
    show(<FriendlySheet mate={{ playerId: 'mira', name: 'Mira' }} onClose={onClose} />, (client) => {
      client.setQueryData(keys.v2Base, { planetId: 'p1', version: 1, serverNow: at, trophies: 0, doc: { ...starterBase(at), ...doc } });
    });
    return screen.getByRole('dialog', { name: 'Mira' });
  };
  const start = () => screen.getByRole('button', { name: new RegExp(i18n.t('base2.friendly.start')) });

  it('shows the whole home fleet and says what it costs: nothing, but a day without raids', () => {
    const sheet = open({ army: [{ ship: 'SWARM', level: 2, hpLost: 40 }, { ship: 'SWARM', level: 2, hpLost: 0 }, { ship: 'SNIPER', level: 1, hpLost: 0 }] });
    expect(within(sheet).getByText(i18n.t('base2.friendly.fleet'))).toBeInTheDocument();
    expect(within(sheet).getAllByRole('listitem').slice(0, 2).map((li) => li.getAttribute('aria-label'))).toEqual(expect.arrayContaining([
      `${i18n.t('base2.ships.SWARM')} ×2`, `${i18n.t('base2.ships.SNIPER')} ×1`,
    ]));
    for (const fact of [i18n.t('base2.friendly.lost'), i18n.t('base2.friendly.free'), i18n.t('base2.friendly.block', { hours: 24 })]) expect(sheet).toHaveTextContent(fact);
    fireEvent.click(start());
    expect(fight).toHaveBeenCalledWith({ kind: 'FRIENDLY', playerId: 'mira', name: 'Mira', capsules: {} });
    expect(onClose).toHaveBeenCalled();
  });
  it('takes capsules along as copies', () => {
    open({ army: [{ ship: 'SWARM', level: 1, hpLost: 0 }], capsules: { RAGE: 2 } });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('launch.more', { name: i18n.t('base2.capsules.items.RAGE.name') }) }));
    fireEvent.click(start());
    expect(fight).toHaveBeenCalledWith({ kind: 'FRIENDLY', playerId: 'mira', name: 'Mira', capsules: { RAGE: 1 } });
  });
  it('is locked without a ship at home, and says so', () => {
    open({ army: [] });
    expect(start()).toBeDisabled();
    expect(start()).toHaveTextContent(i18n.t('base2.refuse.NO_SHIPS'));
  });
});

const raid = (id: string, ago: number, over: Partial<RaidLogEntry> = {}): RaidLogEntry => ({
  id, missionId: `m-${id}`, role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Vega', arrivesAt: iso(ago), orbitExpiresAt: iso(ago), busy: false, aborted: null,
  result: { stars: 2, percent: 60, trophies: 10 }, resolvedAt: iso(ago), ...over,
});
const friendly = (id: string, ago: number, over: Partial<FriendlyLogEntry> = {}): FriendlyLogEntry =>
  ({ id, role: 'ATTACKER', opponent: 'Mira', playerId: 'mira', stars: 1, percent: 52, ticks: 2700, at: iso(ago), ...over });

describe('friendly battles in the battle log', () => {
  it('stand among the raids by time, newest first', () => {
    expect(mergeLog([raid('r1', 1000), raid('r2', 5000)], [friendly('f1', 500), friendly('f2', 3000), friendly('f3', 9000)]).map((l) => l.entry.id)).toEqual(['f1', 'r1', 'f2', 'r2', 'f3']);
    expect(mergeLog([], [])).toEqual([]);
  });
  it('are named as friendly, with stars and percent, and are watched by their own way', () => {
    const onWatch = vi.fn(), onWatchMock = vi.fn();
    show(<BattleLogSheet now={NOW} onWatch={onWatch} onWatchMock={onWatchMock} onClose={vi.fn()} />, (client) => {
      client.setQueryData(keys.v2RaidLog, [raid('r1', 60_000)]);
      client.setQueryData(keys.v2FriendlyLog, [friendly('f1', 1000), friendly('f2', 120_000, { role: 'DEFENDER' })]);
    });
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(i18n.t('base2.friendly.attacked', { name: 'Mira' }));
    expect(rows[0]).toHaveTextContent(i18n.t('base2.log.outcomeNeutral', { stars: 1, percent: 52 }));
    expect(rows[2]).toHaveTextContent(i18n.t('base2.friendly.defended', { name: 'Mira' }));
    for (const said of [i18n.t('base2.log.noLoot'), i18n.t('base2.log.lostNone')]) expect(rows[0]).not.toHaveTextContent(said);
    fireEvent.click(within(rows[0]!).getByRole('button'));
    expect(onWatchMock).toHaveBeenCalledWith('f1');
    expect(onWatch).not.toHaveBeenCalled();
  });
  it('never count as unseen: only raids do, before and after the log is read', () => {
    const raids = [raid('d1', 60_000, { role: 'DEFENDER' })];
    expect(unseenDefences(raids, null)).toBe(1);
    show(<BattleLogSheet now={NOW} onWatch={vi.fn()} onClose={vi.fn()} />, (client) => {
      client.setQueryData(keys.v2RaidLog, raids);
      client.setQueryData(keys.v2FriendlyLog, [friendly('f1', 1000, { role: 'DEFENDER' })]);
    });
    // Read up to the raid, not up to the friendly battle after it: a raid between the two would still be news.
    expect(Number(localStorage.getItem('astera.v2.logSeenAt'))).toBe(NOW - 60_000);
  });
  it('a log with friendly battles alone is not empty, and one that cannot be read leaves the raids', () => {
    show(<BattleLogSheet now={NOW} onWatch={vi.fn()} onClose={vi.fn()} />, (client) => {
      client.setQueryData(keys.v2RaidLog, []);
      client.setQueryData(keys.v2FriendlyLog, [friendly('f1', 1000)]);
    });
    expect(screen.queryByText(i18n.t('base2.log.empty'))).toBeNull();
    cleanup();
    show(<BattleLogSheet now={NOW} onWatch={vi.fn()} onClose={vi.fn()} />, (client) => { client.setQueryData(keys.v2RaidLog, [raid('r1', 1000)]); });
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(1);
  });
});
