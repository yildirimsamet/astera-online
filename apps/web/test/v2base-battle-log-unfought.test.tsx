import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import type { RaidLogEntry } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { BattleLogSheet } from '../src/v2base/BattleLogSheet.js';

/**
 * AN ATTACK THAT NEVER FOUGHT STILL LEAVES A LINE (owner 2026-12-21). Four raids went out on launch day and none was
 * fought: the fleets waited in orbit with nobody at the controls and flew home. The log said nothing, so the commander
 * never learnt where the attack went. Now the attacker's log names the target and why the fleet came home.
 */
const NOW = Date.UTC(2026, 11, 21, 18, 0, 0);
const iso = (ms: number) => new Date(ms).toISOString();
const entry = (over: Partial<RaidLogEntry>): RaidLogEntry => ({
  id: 'r', missionId: 'm', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p', opponent: 'Vega',
  arrivesAt: iso(NOW - 600_000), orbitExpiresAt: iso(NOW - 300_000), busy: false, aborted: null,
  result: { stars: 1, percent: 40, trophies: 10 }, resolvedAt: iso(NOW - 60_000), ...over,
});

function show(entries: RaidLogEntry[]) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queries.setQueryData(keys.v2RaidLog, entries);
  const api = new Api({ fetch: vi.fn(() => Promise.resolve(new Response('[]'))) });
  render(<QueryClientProvider client={queries}><ApiProvider api={api}><BattleLogSheet now={NOW} onWatch={vi.fn()} onClose={vi.fn()} /></ApiProvider></QueryClientProvider>);
}

describe('the battle log keeps the raids that never fought', () => {
  it('names the target and why the fleet came home, with nothing to watch', () => {
    show([
      entry({ id: 'gone', status: 'TURNED', opponent: 'Kestrel', aborted: 'EXPIRED', result: { aborted: 'EXPIRED' } }),
      entry({ id: 'fought' }),
    ]);
    expect(screen.getByText(i18n.t('base2.log.unfought', { name: 'Kestrel' }))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.raid.aborted.EXPIRED'))).toBeInTheDocument();
    expect(screen.queryByText(i18n.t('base2.log.attacked', { name: 'Kestrel' }))).toBeNull();
    // Only the fought raid has a replay to open.
    expect(screen.getAllByText(i18n.t('base2.log.watch'))).toHaveLength(1);
  });

  it('every reason a fleet turns home reads in all six languages', () => {
    for (const locale of [enBase2, trBase2, deBase2, esBase2, frBase2, jaBase2]) {
      expect(locale.log.unfought).toContain('{{name}}');
      for (const reason of ['SHIELDED', 'RESTING', 'RECALLED', 'EXPIRED'] as const) expect(locale.raid.aborted[reason]).toBeTruthy();
    }
    expect(trBase2.log.unfought).toBe('Filon {{name}} üssüne saldırmadan döndü');
  });
});
