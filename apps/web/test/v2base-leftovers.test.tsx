import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { reachFloor } from '@astera/rules/base2d';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Api } from '../src/api/client.js';
import type { Contact } from '../src/api/schemas.js';
import { ApiProvider } from '../src/api/context.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import { levelWord } from '../src/galaxy/coreLevelUp.js';
import { ContactFocus } from '../src/galaxy/FocusPanel.js';
import { IntelScreen } from '../src/screens/IntelScreen.js';
import { RewardsScreen } from '../src/screens/RewardsScreen.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame } from '../src/v2base/baseGame.js';
import { planetView } from './fixtures.js';

const game: BaseGame = {
  raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(),
  openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn(),
};

const setup = () => {
  const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queries.setQueryData(['planet'], planetView({}, { alloy: 1950, alloyCap: 2000, crystal: 500, crystalCap: 1000 }));
  queries.setQueryData(['rewards'], {
    claimable: 1,
    chains: [{
      id: 'PROBE',
      metric: 'count',
      progress: 1,
      tiers: [{ id: 'PROBE:1', goal: 1, alloy: 200, crystal: 50, state: 'claimable' }],
    }],
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queries}>
      <ApiProvider api={api}><ToastProvider>{children}</ToastProvider></ApiProvider>
    </QueryClientProvider>
  );
  return Wrapper;
};

/** The capsule's prize is the key to the words; a reader hears them with its name. */
const said = (words: string) => screen.queryAllByRole('button').filter((button) => button.getAttribute('aria-label')?.includes(words));

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('v2 base season reward overflow copy', () => {
  it('shows the v2 collector sentence in a base season and keeps the v1 line in v1', async () => {
    await i18n.changeLanguage('tr');
    const Wrapper = setup();

    const { rerender } = render(
      <Wrapper>
        <BaseGameContext.Provider value={game}>
          <RewardsScreen commander="Vantage" />
        </BaseGameContext.Provider>
      </Wrapper>,
    );
    expect(said(i18n.t('rewards.overCapBase'))).toHaveLength(1);
    expect(said(i18n.t('rewards.overCap'))).toHaveLength(0);
    expect(i18n.t('rewards.overCapBase')).not.toBe('rewards.overCapBase');

    rerender(
      <Wrapper>
        <RewardsScreen commander="Vantage" />
      </Wrapper>,
    );
    expect(said(i18n.t('rewards.overCap'))).toHaveLength(1);
    expect(said(i18n.t('rewards.overCapBase'))).toHaveLength(0);
  });

  it('defines rewards.overCapBase in all six locales', () => {
    for (const lang of LANGUAGES) {
      const text = i18n.getFixedT(lang)('rewards.overCapBase');
      expect(text).not.toContain('rewards.overCapBase');
      expect(text.length).toBeGreaterThan(10);
    }
  });
});

/** Owner 2026-12-22 (D1-3): no tier, no telescope in the base game. */
describe('v2 words where the old game spoke of tiers and telescopes', () => {
  const up = (from: number, to: number) => ({ id: 'home', from, to, kind: 'level' as const, tier: 1, start: 0 });

  it('a Command Center level says its level, and the lowest base it may raid once one falls out of reach', () => {
    for (let km = 2; km <= 10; km++) {
      expect(levelWord(up(km - 1, km), false, true)).toEqual({ kind: 'base', level: km, floor: reachFloor(km) > 1 ? reachFloor(km) : null });
    }
    expect(levelWord(up(4, 5), false, false)).toBeNull();
    expect(levelWord({ ...up(3, 4), kind: 'tier', tier: 2 }, true, false)).toEqual({ kind: 'tier', tier: 2, peak: true });
  });

  it('the words are there in every language, with the numbers in them', () => {
    for (const lang of LANGUAGES) {
      const t = i18n.getFixedT(lang);
      expect(t('galaxy.baseLevelUp', { level: 5 }), lang).toContain('5');
      expect(t('galaxy.baseLevelUpLine', { km: 3 }), lang).toContain('3');
    }
  });

  const flight: Contact = {
    id: 'f', kind: 'fleet', from: { x: 0, y: 0, z: 0 }, to: { x: 100, y: 0, z: 0 }, startAt: new Date(), endAt: new Date(Date.now() + 60_000), fleet: { DART: 3 },
  };
  const TELESCOPE = /tele[sc]kop|telescop|t[ée]lescop|望遠鏡/i;
  it('the intel screen and a fleet on the galaxy never name a telescope, in any language', async () => {
    for (const lang of LANGUAGES) {
      await i18n.changeLanguage(lang);
      const api = new Api({ fetch: () => new Promise<Response>(() => undefined) });
      const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      queries.setQueryData(['planet'], planetView({}));
      queries.setQueryData(['intel'], { watching: [], probeReports: [], probeLosses: [], radarLog: [], probeCost: { alloy: 1, crystal: 1 } });
      const { unmount } = render(
        <QueryClientProvider client={queries}><ApiProvider api={api}><ToastProvider><BaseGameContext.Provider value={game}>
          <IntelScreen />
          {[{}, { engagement: { arriveAt: new Date(), endsAt: new Date(Date.now() + 60_000), target: { x: 100, y: 0, z: 0 } } }].map((over, i) => <ContactFocus key={i} contact={{ ...flight, ...over }} open onToggle={() => undefined} onClose={() => undefined} />)}
        </BaseGameContext.Provider></ToastProvider></ApiProvider></QueryClientProvider>,
      );
      const legend = document.querySelector<HTMLButtonElement>('.gk-intel__how');
      legend?.click();
      expect(document.body.textContent.length, lang).toBeGreaterThan(80);
      expect(document.body.textContent, lang).not.toMatch(TELESCOPE);
      unmount();
    }
  });
});
