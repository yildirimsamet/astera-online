import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import { raidLogSchema, type RaidLogEntry } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { BattleLogSheet } from '../src/v2base/BattleLogSheet.js';

/**
 * WHAT AN ATTACK BROUGHT AND COST, AND THE WAY BACK TO A RAIDER (owner 2026-12-22, D12-5). The log said only stars and
 * percent: the loot and the ships lost stood nowhere on it, and a raided commander had no way to the raider's base.
 */
const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const iso = (ms: number) => new Date(ms).toISOString();
const entry = (over: Partial<RaidLogEntry>): RaidLogEntry => ({
  id: 'r', missionId: 'm', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Vega', opponentPlanetId: 'vega-base',
  arrivesAt: iso(NOW - 600_000), orbitExpiresAt: iso(NOW - 300_000), busy: false, aborted: null,
  result: { stars: 2, percent: 60, trophies: 10, loot: { ALLOY: 12_000, CRYSTAL: 8_000, DEUTERIUM: 0 } }, lost: { SWARM: 2, SHIELD: 1 }, resolvedAt: iso(NOW - 60_000), ...over,
});
function show(entries: RaidLogEntry[]) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queries.setQueryData(keys.v2RaidLog, entries);
  const api = new Api({ fetch: vi.fn(() => Promise.resolve(new Response('[]'))) });
  const onShowBase = vi.fn();
  render(<QueryClientProvider client={queries}><ApiProvider api={api}><BattleLogSheet now={NOW} onWatch={vi.fn()} onShowBase={onShowBase} onClose={vi.fn()} /></ApiProvider></QueryClientProvider>);
  return onShowBase;
}
const go = () => screen.queryByRole('button', { name: i18n.t('base2.log.toBaseSpoken', { name: 'Vega' }) });

describe('the battle log says what a raid brought and cost', () => {
  it('an attack shows its loot by resource and the ships lost', () => {
    show([entry({})]);
    const row = screen.getByText(i18n.t('base2.log.attacked', { name: 'Vega' })).closest('li')!;
    expect([...row.querySelectorAll('.gk-cost__part')].map((p) => p.textContent)).toEqual(['12K', '8K']);
    expect(within(row).getByText(i18n.t('base2.log.lost', { count: 3 }))).toBeInTheDocument();
  });

  it('nothing taken and nothing lost is said, not left out', () => {
    show([entry({ result: { stars: 0, percent: 5, trophies: -5, loot: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } }, lost: {} })]);
    expect(screen.getByText(i18n.t('base2.log.noLoot'))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.log.lostNone'))).toBeInTheDocument();
  });

  it('a server that does not send the ships lost leaves that line out', () => {
    show([entry({ lost: undefined })]);
    expect(screen.queryByText(i18n.t('base2.log.lostNone'))).toBeNull();
  });

  it('a defence leads to the raider\'s base; an attack does not, and a raider who left has no door', () => {
    const onShowBase = show([entry({ role: 'DEFENDER', lost: undefined })]);
    fireEvent.click(go()!);
    expect(onShowBase).toHaveBeenCalledWith('vega-base');
  });
  it('no door on an attack or without a base to go to', () => {
    show([entry({}), entry({ id: 'gone', role: 'DEFENDER', opponentPlanetId: null })]);
    expect(go()).toBeNull();
  });

  it('the client reads the new fields and still reads an older server', () => {
    const { opponentPlanetId: _o, lost: _l, ...old } = entry({});
    expect(raidLogSchema.parse([entry({})])[0]).toMatchObject({ opponentPlanetId: 'vega-base', lost: { SWARM: 2, SHIELD: 1 } });
    expect(raidLogSchema.parse([old])[0]?.opponentPlanetId).toBeUndefined();
  });
});
