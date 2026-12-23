import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { reportsSchema } from '../src/api/schemas.js';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { BattleReports } from '../src/screens/BattleReports.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { readLogSeen, unseenDefences } from '../src/v2base/battleLog.js';

/**
 * INTEL › BATTLES TELLS OF THE BASE'S RAIDS (state review 2026-12-23). On a base season every fight is a raid with a log of its
 * own; this tab read only the old reports, so a commander who had fought all day was told nothing had been fought.
 */
const NOW = Date.now();
const iso = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();
const raid = (over: Partial<RaidLogEntry>): RaidLogEntry => ({
  id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Vega', opponentPlanetId: 'vega-base',
  arrivesAt: iso(40), orbitExpiresAt: iso(35), busy: false, aborted: null,
  result: { stars: 2, percent: 60, trophies: 10, loot: { ALLOY: 12_000, CRYSTAL: 8_000, DEUTERIUM: 0 } }, lost: { SWARM: 2 }, resolvedAt: iso(30), ...over,
});
const strike = reportsSchema.parse({ rivals: [], reports: [{
  kind: 'STRATEGIC', id: 's1', missionId: 'ms1', at: iso(60), attacking: true, opponentName: 'Sable', opponentPlanet: 'Tharsis', opponentPlanetId: 'p2',
  yourPlanet: 'Thistle', yourPlanetId: 'p-1', outcome: 'FIRST_STRIKE', damage: 18_400, destroyedFleet: {}, destroyedResources: { alloy: 0, crystal: 0, deuterium: 0 },
  levelChanges: [], destroyedOrders: [], shieldDestroyed: 1_800, trigger: null, loyalty: { before: 18, after: 0 },
}] });

function show({ log = [], reports = { rivals: [], reports: [] }, v2 = true }: { log?: RaidLogEntry[] | Error; reports?: unknown; v2?: boolean } = {}) {
  const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  vi.spyOn(api, 'reports').mockResolvedValue(reports as Awaited<ReturnType<Api['reports']>>);
  const readLog = vi.spyOn(api, 'v2RaidLog').mockImplementation(() => (log instanceof Error ? Promise.reject(log) : Promise.resolve(log)));
  const watch = vi.fn();
  const focus = vi.fn();
  const game: BaseGame = {
    raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch, openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(),
    handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
  };
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ApiProvider api={api}>
      <BaseGameContext.Provider value={v2 ? game : null}><BattleReports onFocusPlanet={focus} /></BaseGameContext.Provider>
    </ApiProvider></QueryClientProvider>,
  );
  return { watch, focus, readLog };
}
const list = () => screen.findByRole('list', { name: i18n.t('reports.heading') });

beforeEach(async () => { await i18n.changeLanguage('en'); localStorage.clear(); });
afterEach(cleanup);

describe('the battles tab on a base season', () => {
  it('lists the raids both ways with the strategic strikes, newest first', async () => {
    show({ log: [raid({}), raid({ id: 'r2', role: 'DEFENDER', opponent: 'Rook', opponentPlanetId: 'rook-base', resolvedAt: iso(90), lost: undefined })], reports: strike });
    const rows = within(await list()).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(i18n.t('base2.log.attacked', { name: 'Vega' }));
    expect(rows[1]).toHaveTextContent('Sable');
    expect(rows[2]).toHaveTextContent(i18n.t('base2.log.defended', { name: 'Rook' }));
  });

  it('a raid says what it brought and cost, plays again, and a defence leads to the raider\'s base', async () => {
    const { watch, focus } = show({ log: [raid({}), raid({ id: 'r2', role: 'DEFENDER', opponent: 'Rook', opponentPlanetId: 'rook-base', resolvedAt: iso(90), lost: undefined })] });
    const [mine, theirs] = within(await list()).getAllByRole('listitem');
    expect([...mine!.querySelectorAll('.gk-cost__part')].map((p) => p.textContent)).toEqual(['12K', '8K']);
    fireEvent.click(within(mine!).getByRole('button', { name: i18n.t('base2.log.watch') }));
    expect(watch).toHaveBeenCalledWith('r1');
    fireEvent.click(within(theirs!).getByRole('button', { name: i18n.t('base2.log.toBaseSpoken', { name: 'Rook' }) }));
    expect(focus).toHaveBeenCalledWith('rook-base');
  });

  it('says nothing was fought only when both lists are empty', async () => {
    show();
    await screen.findByText(i18n.t('reports.emptyTitle'));
  });

  it('a log that cannot be read is said, never passed off as no battles', async () => {
    show({ log: new Error('offline') });
    expect(await screen.findByRole('button', { name: i18n.t('surface.retry') })).toBeInTheDocument();
    expect(screen.queryByText(i18n.t('reports.emptyTitle'))).toBeNull();
  });

  it('read here, the base\'s log button has no news left of it', async () => {
    show({ log: [raid({ role: 'DEFENDER', lost: undefined })] });
    await list();
    await waitFor(() => { expect(unseenDefences([{ role: 'DEFENDER', resolvedAt: iso(30) }], readLogSeen())).toBe(0); });
  });

  it('an old season asks for no raid log', async () => {
    const { readLog } = show({ v2: false, reports: strike });
    await list();
    expect(readLog).not.toHaveBeenCalled();
  });
});
