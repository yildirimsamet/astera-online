import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keys } from '../src/api/keys.js';
import i18n from '../src/i18n/index.js';
import { ERROR_DWELL_MS, ToastProvider } from '../src/ui/Toast.js';
import { GATHER_MS, helpLine, unseenHelps, type Help } from '../src/v2base/helpNews.js';
import { HelpNews } from '../src/v2base/HelpNews.js';

/** A mate's help is told inside the game, in one line, once (owner 2026-12-29). */
const api = vi.hoisted(() => ({ v2Base: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/lib/sound.js', async (real) => ({ ...await real<object>(), playSound: vi.fn() }));

const T0 = Date.UTC(2026, 11, 29, 10), MIN = 60_000;
const SEEN = 'astera.v2.helpSeenAt';
const help = (name: string, building: string, minutes: number, at: number): Help => ({ name, building, ms: minutes * MIN, at: T0 + at });
const line = async (locale: string, ...helps: Help[]) => { await i18n.changeLanguage(locale); return helpLine(i18n.t, locale, helps); };

describe('the line', () => {
  it('sums the minutes and names the mates in the order they helped, each once', async () => {
    expect(await line('tr', help('Selin', 'a', 5, 1), help('Mira', 'b', 4, 2), help('Selin', 'b', 3, 3))).toBe('Selin ve Mira yükseltmelerini 12 dk kısalttı');
    expect(await line('tr', help('Mira', 'a', 5, 1))).toBe('Mira yükseltmeni 5 dk kısalttı');
    expect(await line('en', help('Selin', 'a', 50, 1), help('Mira', 'b', 40, 2))).toBe('Selin and Mira shortened your upgrades by 1h 30m');
  });
  it('names two and counts the rest', async () => {
    const [a, b, c, d] = [help('Selin', 'a', 1, 1), help('Mira', 'b', 1, 2), help('Kerem', 'b', 1, 3), help('Deniz', 'b', 1, 4)] as const;
    expect(await line('tr', a, b, c)).toBe('Selin, Mira ve 1 kişi daha yükseltmelerini 3 dk kısalttı');
    expect(await line('de', a, b, c)).toBe('Selin, Mira und 1 weitere Person haben deine Ausbauten um 3m verkürzt');
    expect(await line('de', a, b, c, d)).toBe('Selin, Mira und 2 weitere Personen haben deine Ausbauten um 4m verkürzt');
    expect(await line('de', a)).toBe('Selin hat deinen Ausbau um 1m verkürzt');
    expect(await line('fr', a, b, c)).toBe('Selin, Mira et 1 autre ont raccourci tes améliorations de 3m');
    expect(await line('es', a, b, c, d)).toBe('Selin, Mira y 2 más han acortado tus mejoras 4m');
    expect(await line('ja', a, b, c)).toBe('Selin、Mira、他1人がアップグレードを3分短縮しました');
  });
  it('counts only what came after the mark', () => {
    const helps = [help('Selin', 'a', 1, 1), help('Mira', 'a', 1, 2)];
    expect(unseenHelps(helps, T0 + 1).map((h) => h.name)).toEqual(['Mira']);
    expect(unseenHelps(helps, T0 + 2)).toEqual([]);
  });
});

describe('the news', () => {
  const onBuilding = vi.fn();
  let client: QueryClient;
  const tell = (helpNews: Help[] | undefined, at = 0) => { client.setQueryData(keys.v2Base, { serverNow: T0 + at, version: 1, planetId: 'p', helpNews }); };
  const ui = (ready: boolean, covered = false, extra = false) => (
    <QueryClientProvider client={client}><ToastProvider><HelpNews ready={ready} covered={covered} onBuilding={onBuilding} />{extra && <div role="dialog">other</div>}</ToastProvider></QueryClientProvider>
  );
  /** A little over: the query tells its readers a moment after it changes. */
  const pass = (ms: number) => { act(() => { vi.advanceTimersByTime(ms + 5); }); };
  const arrive = (helps: Help[], at: number) => { tell(helps, at); pass(0); };
  const said = () => screen.queryByRole('status')?.textContent ?? null;
  beforeEach(async () => {
    vi.useFakeTimers({ now: T0 });
    localStorage.clear();
    localStorage.setItem(SEEN, String(T0));
    client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    await i18n.changeLanguage('en');
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

  it('tells on entering all that came since, once: not again after a reload', () => {
    tell([help('Selin', 'a', 8, 1), help('Mira', 'b', 4, 2)], 5);
    const view = render(ui(true));
    pass(GATHER_MS);
    expect(said()).toContain('Selin and Mira shortened your upgrades by 12m');
    pass(ERROR_DWELL_MS);
    expect(said()).toBeNull();
    view.unmount();
    render(ui(true));
    pass(GATHER_MS * 3);
    expect(said()).toBeNull();
  });
  it('makes one line of helps that come within a few seconds, and counts no help twice', () => {
    tell([]);
    render(ui(true));
    const first = help('Selin', 'a', 5, 1_000), second = help('Mira', 'a', 5, 2_000), third = help('Kerem', 'a', 5, 60_000);
    arrive([first], 1_000);
    pass(GATHER_MS - 500);
    arrive([first, second], 2_000);
    pass(GATHER_MS - 500);
    expect(said()).toBeNull();
    pass(500);
    expect(said()).toContain('Selin and Mira shortened your upgrade by 10m');
    pass(ERROR_DWELL_MS);
    arrive([first, second, third], 60_000);
    pass(GATHER_MS);
    expect(said()).toContain('Kerem shortened your upgrade by 5m');
  });
  it('waits while something else has the screen, a dialog included, and goes when a battle takes it', () => {
    tell([help('Selin', 'a', 8, 1)], 5);
    const view = render(ui(false));
    pass(GATHER_MS * 4);
    expect(said()).toBeNull();
    view.rerender(ui(true, false, true));
    pass(GATHER_MS * 4);
    expect(said()).toBeNull();
    view.rerender(ui(true));
    pass(GATHER_MS);
    expect(said()).toContain('Selin');
    view.rerender(ui(false, true));
    expect(said()).toBeNull();
  });
  it('leads to the building when it is one, and nowhere when they are several', () => {
    tell([help('Selin', 'a', 8, 1), help('Mira', 'a', 4, 2)], 5);
    render(ui(true));
    pass(GATHER_MS);
    fireEvent.click(screen.getByRole('button', { name: /Selin and Mira/ }));
    expect(onBuilding.mock.calls).toEqual([['a']]);
    expect(said()).toBeNull();
    arrive([help('Selin', 'a', 8, 10), help('Mira', 'b', 4, 11)], 20);
    pass(GATHER_MS);
    expect(said()).toContain('Selin and Mira');
    expect(screen.queryByRole('button', { name: /Selin/ })).toBeNull();
  });
  it('on a phone with no mark begins from now: what it cannot know is not told', () => {
    localStorage.removeItem(SEEN);
    tell([help('Selin', 'a', 8, 1)], 5);
    render(ui(true));
    pass(GATHER_MS * 2);
    expect(said()).toBeNull();
    arrive([help('Selin', 'a', 8, 1), help('Mira', 'a', 4, 10)], 20);
    pass(GATHER_MS);
    expect(said()).toContain('Mira shortened your upgrade by 4m');
  });
  it('is silent before a server that sends none', () => {
    tell(undefined);
    render(ui(true));
    pass(GATHER_MS * 2);
    expect(said()).toBeNull();
  });
});
