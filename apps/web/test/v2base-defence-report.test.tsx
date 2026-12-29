import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { RAID_BOOST_PERCENT } from '@astera/rules/base2d';
import { Api } from '../src/api/client.js';
import { ApiProvider } from '../src/api/context.js';
import { keys } from '../src/api/keys.js';
import { raidViewSchema, type RaidLogEntry } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';
import { compact } from '../src/lib/format.js';
import { countdown, duration } from '../src/lib/time.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BattleLogSheet } from '../src/v2base/BattleLogSheet.js';

/**
 * Faz 5 G8 (docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md §3.5; DI-02 legible consequence): after a defence the log
 * says what the defender got (shield, guard, faster production, each with its time left) and what it cost (the ships shot
 * down with their rebuild price and time, and the loot lost as a share of the most the raid could take).
 */
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const DEFENCE = {
  shieldUntil: iso(NOW + 7 * H), guardUntil: iso(NOW + 8 * H), boostUntil: iso(NOW + 5 * H),
  wrecks: { SNIPER: 3, SHIELD: 1 },
  rebuild: { cost: { ALLOY: 0, CRYSTAL: 2400, DEUTERIUM: 12 }, seconds: 300 },
  lootLost: { ALLOY: 12_000, CRYSTAL: 8_000, DEUTERIUM: 0 },
  lootCap: { ALLOY: 40_000, CRYSTAL: 40_000, DEUTERIUM: 5_000 },
};

function entry(over: Partial<RaidLogEntry> & { defence?: unknown } = {}): RaidLogEntry {
  const { defence, ...rest } = 'defence' in over ? over : { ...over, defence: DEFENCE };
  return {
    id: 'r1', missionId: 'm1', role: 'DEFENDER', status: 'RESOLVED', planetId: 'p1', opponent: 'Sable',
    arrivesAt: iso(NOW - 900_000), orbitExpiresAt: iso(NOW - 600_000), busy: false, aborted: null,
    result: raidViewSchema.shape.result.parse({ stars: 2, percent: 62, trophies: 18, defenderTrophies: -18, defence }),
    resolvedAt: iso(NOW - 60_000),
    ...rest,
  };
}

function show(rows: RaidLogEntry[]) {
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queries.setQueryData(keys.v2RaidLog, rows);
  const api = new Api({ fetch: vi.fn(() => Promise.resolve(new Response('{}'))) });
  const ui: ReactNode = <BattleLogSheet now={NOW} onWatch={vi.fn()} onClose={vi.fn()} />;
  return render(<QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider>{ui}</ToastProvider></ApiProvider></QueryClientProvider>);
}

describe('the defence report on the battle log (G8)', () => {
  it('the client keeps the defence block the server sends', () => {
    expect(raidViewSchema.shape.result.parse({ stars: 1, defence: DEFENCE })?.defence).toEqual(DEFENCE);
  });

  it('a defender reads the shield and boost with their time left, the ships to rebuild and the loot against the cap', () => {
    show([entry()]);
    expect(screen.getByText(i18n.t('base2.log.defence.shield'))).toBeInTheDocument();
    expect(screen.getByText(countdown(7 * H))).toBeInTheDocument();
    // The guard follows the shield: while the shield holds, it is not a second clock.
    expect(screen.queryByText(i18n.t('base2.log.defence.guard'))).toBeNull();
    expect(screen.getByText(i18n.t('base2.log.defence.boost', { boostPct: RAID_BOOST_PERCENT }))).toBeInTheDocument();
    expect(screen.getByText(countdown(5 * H))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.log.defence.wrecks', { count: 4 }))).toBeInTheDocument();
    expect(screen.getByText(compact(2400))).toBeInTheDocument();
    expect(screen.getByText(duration(5))).toBeInTheDocument();
    // 20 000 of 85 000 the raid could take
    expect(screen.getByText(i18n.t('base2.log.defence.lootShare', { share: 24 }))).toBeInTheDocument();
    expect(screen.getByText(compact(12_000))).toBeInTheDocument();
    expect(screen.getByText(i18n.t('base2.log.defence.loot'))).toBeInTheDocument();
  });

  it('once the shield is down, the guard shows its time left', () => {
    show([entry({ defence: { ...DEFENCE, shieldUntil: iso(NOW - 10 * 60_000), guardUntil: iso(NOW + 50 * 60_000) } })]);
    expect(screen.queryByText(i18n.t('base2.log.defence.shield'))).toBeNull();
    expect(screen.getByText(i18n.t('base2.log.defence.guard'))).toBeInTheDocument();
    expect(screen.getByText(countdown(50 * 60_000))).toBeInTheDocument();
  });

  it('what has run out is not shown; nothing lost and no ships down say so plainly', () => {
    show([entry({ defence: { ...DEFENCE, shieldUntil: iso(NOW - H), guardUntil: undefined, boostUntil: undefined, wrecks: {},
      rebuild: { cost: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 }, seconds: 0 }, lootLost: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } })]);
    expect(screen.queryByText(i18n.t('base2.log.defence.shield'))).toBeNull();
    expect(screen.queryByText(i18n.t('base2.log.defence.guard'))).toBeNull();
    expect(screen.queryByText(i18n.t('base2.log.defence.boost', { boostPct: RAID_BOOST_PERCENT }))).toBeNull();
    expect(screen.queryByText(i18n.t('base2.log.defence.wrecks', { count: 0 }))).toBeNull();
    expect(screen.getByText(i18n.t('base2.log.defence.lootNone'))).toBeInTheDocument();
  });

  it('the raider\'s own row and an old raid without the block show none of it', () => {
    show([entry({ id: 'a', role: 'ATTACKER' }), entry({ id: 'b', defence: undefined })]);
    expect(screen.queryByText(i18n.t('base2.log.defence.shield'))).toBeNull();
    expect(screen.queryByText(i18n.t('base2.log.defence.wrecks', { count: 4 }))).toBeNull();
    expect(screen.queryByText(i18n.t('base2.log.defence.lootNone'))).toBeNull();
  });

  it('every language says it, with its figures, and never names a bot', () => {
    for (const [lang, b] of Object.entries({ en: enBase2, tr: trBase2, de: deBase2, fr: frBase2, es: esBase2, ja: jaBase2 })) {
      const d = b.log.defence;
      for (const k of ['granted', 'shield', 'guard', 'boost', 'loot', 'lootNone'] as const) expect(d[k], `${lang} ${k}`).toBeTruthy();
      expect(d.wrecks, `${lang} wrecks`).toContain('{{count}}');
      expect(d.lootShare, `${lang} lootShare`).toContain('{{share}}');
      expect(d.boost, `${lang} boost`).toContain('{{boostPct}}');
      expect(JSON.stringify(d)).not.toMatch(/(?<!\p{L})bots?(?!\p{L})/iu);
    }
  });
});
