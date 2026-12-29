import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../src/i18n/index.js';
import { duration } from '../../src/lib/time.js';
import { CommanderHost } from '../../src/v2/shell/CommanderHost.js';
import { BaseGameContext, type BaseGame } from '../../src/v2base/baseGame.js';
import type { V2Hud } from '../../src/v2base/hudModel.js';

/** G-07 (visual audit 2026-12-22): the profile said "Shield: None" while the base counted down 23 hours of it. */
let baseHud: V2Hud | null = null;
let shieldUntil: Date | null = null;
vi.mock('../../src/v2base/useBaseHud.js', () => ({ useBaseHud: (enabled: boolean) => (enabled ? baseHud : null) }));
vi.mock('../../src/api/queries.js', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('../../src/api/queries.js')),
  useSeason: () => ({ data: { shardName: 'Vantage', shieldUntil, shieldKind: 'NEWCOMER', players: 2, status: 'live', startsAt: new Date() } }),
  useLeaderboard: () => ({ data: undefined }),
}));
vi.mock('../../src/api/world.js', () => ({ useWorld: () => ({ worlds: [] }) }));

const game: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: true, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
const cell = () => screen.getByText(i18n.t('menu.profile.shield')).nextElementSibling?.textContent;

afterEach(() => { baseHud = null; shieldUntil = null; });

describe('the commander card\'s shield', () => {
  it('is the base\'s own on a base season', () => {
    baseHud = { resources: [], gems: 0, builders: { idle: 1, total: 1 }, shieldLeftMs: 23 * 3_600_000 + 31 * 60_000, boostLeftMs: 0, empLeftMs: 0, trophies: 0, km: 1 };
    render(<BaseGameContext.Provider value={game}><CommanderHost name="Kestrel" /></BaseGameContext.Provider>);
    expect(cell()).toBe(duration(23 * 60 + 31));
  });

  it('is none once the base\'s has run out, whatever the old season says', () => {
    shieldUntil = new Date(Date.now() + 3_600_000);
    baseHud = { resources: [], gems: 0, builders: { idle: 1, total: 1 }, shieldLeftMs: 0, boostLeftMs: 0, empLeftMs: 0, trophies: 0, km: 1 };
    render(<BaseGameContext.Provider value={game}><CommanderHost name="Kestrel" /></BaseGameContext.Provider>);
    expect(cell()).toBe(i18n.t('menu.profile.shieldNone'));
  });

  it('stays the season\'s on a v1 server', () => {
    shieldUntil = new Date(Date.now() + 2 * 3_600_000 + 30_000);
    render(<CommanderHost name="Kestrel" />);
    expect(cell()).not.toBe(i18n.t('menu.profile.shieldNone'));
  });
});
