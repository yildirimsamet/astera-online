import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HELP } from '@astera/rules/base2d';
import { keys } from '../src/api/keys.js';
import { clanBadgeSchema, type ClanBadge } from '../src/api/schemas.js';
import type { ClanHelpView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { chipTime, countdown } from '../src/lib/time.js';
import { readsForPrivateEvent } from '../src/session/shardEvents.js';

/** The clan's running upgrades and the one key that helps them all (v2 growth phase 12). */
const say = vi.hoisted(() => vi.fn());
const cue = vi.hoisted(() => ({ playSound: vi.fn(), haptic: vi.fn() }));
const api = vi.hoisted(() => ({ v2ClanHelp: vi.fn(), v2HelpClan: vi.fn(), clanBadge: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => say }));
vi.mock('../src/lib/sound.js', async (real) => ({ ...await real<object>(), playSound: cue.playSound }));
vi.mock('../src/lib/haptics.js', async (real) => ({ ...await real<object>(), haptic: cue.haptic }));
const { ClanHelp, HELP_ROLL_MS } = await import('../src/screens/ClanHelp.js');

const NOW = Date.UTC(2026, 11, 29, 10), HOUR = 3_600_000;
const t = i18n.getFixedT('en');
const MINUTE = 60_000;
const row = (name: string, building: string, level: number, hours: number, cutMs = 2 * MINUTE) => ({ name, building, level, endsAt: NOW + hours * HOUR, cutMs });
const ROWS = [row('Kerem', 'ALLOY_REFINERY', 12, 1), row('Selin', 'BASTION', 8, 2), row('Kerem', 'SHIPYARD', 6, 5)];
const view = (over: Partial<ClanHelpView> = {}): ClanHelpView => ({ left: 10, max: 10, resetsAt: NOW + 14 * HOUR, opensAt: null, rows: ROWS, ...over });
const badge = (help: number): ClanBadge => clanBadgeSchema.parse({ available: true, membership: null, attention: false, attentionCount: 0, clanChatUnread: 0, help });

const open = async (first: ClanHelpView, matesReadyAt: number | null = null) => {
  api.v2ClanHelp.mockResolvedValue(first);
  api.clanBadge.mockResolvedValue(badge(0));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.clanBadge, badge(3));
  render(<QueryClientProvider client={client}><ClanHelp matesReadyAt={matesReadyAt} /></QueryClientProvider>);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  return client;
};
/** In short steps: `act` holds React's renders until it ends. */
const pass = async (ms: number) => { for (let left = ms; left >= 0; left -= 50) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(left, 50)); }); };
const items = () => screen.queryAllByRole('listitem');
const key = (count: number) => screen.getByRole('button', { name: t('clan.help.all', { count }) });

// A row's time runs on animation frames.
beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] }); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

describe('the clan’s upgrades', () => {
  it('stand each with a mate, a building, its level and the time left, the one that ends first in front', async () => {
    await open(view());
    expect(items()).toHaveLength(3);
    const first = within(items()[0]!);
    expect(first.getByText('Kerem')).toBeTruthy();
    expect(items()[0]!.textContent).toContain(t('base2.items.ALLOY_REFINERY'));
    expect(items()[0]!.textContent).toContain(t('base2.builder.to', { from: 11, to: 12 }));
    expect(first.getByText(countdown(HOUR))).toBeTruthy();
    await pass(1_000);
    expect(first.getByText(countdown(HOUR - 1_000))).toBeTruthy();
    expect(items()[1]!.textContent).toContain('Selin');
    expect(screen.getByText(t('clan.help.left', { left: 10, max: 10 }))).toBeTruthy();
  });
  it('leave by themselves when their time is up', async () => {
    await open(view({ rows: [row('Kerem', 'BASTION', 8, 0.001), ROWS[1]!] }));
    await pass(5_000);
    expect(items()).toHaveLength(1);
    expect(key(1)).toBeTruthy();
  });
  it('say what would stand here when there are none, and offer no key', async () => {
    await open(view({ rows: [] }));
    expect(screen.getByText(t('clan.help.empty'))).toBeTruthy();
    expect(screen.getByText(t('clan.help.emptyBody', { minutes: HELP.longerThanMs / 60_000 }))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('wait for a new member’s settling in, and say how long', async () => {
    await open(view({ rows: [], opensAt: NOW + 5 * HOUR }));
    expect(screen.getByText(t('clan.help.opens', { time: chipTime(5 * HOUR) }))).toBeTruthy();
    expect(screen.queryByText(t('clan.help.empty'))).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

/** Design audit 2026-12-30 (B6): an empty card while the mates settle in said nothing was waiting, and not why. */
it('with every mate still settling in, the empty card says when their upgrades come', async () => {
  await open(view({ rows: [] }), NOW + 11 * HOUR);
  expect(screen.getByText(t('clan.help.matesSettle', { time: chipTime(11 * HOUR) }))).toBeTruthy();
  expect(screen.queryByText(t('clan.help.empty'))).toBeNull();
});

/** Design audit 2026-12-30 (B5): the rows were gone before one saw what the press had done for them. */
describe('what a press does is seen', () => {
  const stamps = () => items().map((li) => li.querySelector('.gk-help__cut')?.textContent ?? null);
  const time = (k: number) => items()[k]!.querySelector('.gk-help__time')!.textContent;
  it('each row’s time runs down by what was taken off it, then the cut is stamped on it, and only then it goes', async () => {
    await open(view({ rows: [row('Kerem', 'ALLOY_REFINERY', 12, 5, 7.65 * MINUTE), row('Selin', 'BASTION', 8, 20, 36 * MINUTE)] }));
    const cut = 7.65 * MINUTE;
    api.v2HelpClan.mockReturnValue(new Promise(() => undefined));
    fireEvent.click(key(2));
    expect(stamps()).toEqual([null, null]);
    expect(screen.getByRole('button', { name: t('clan.help.going', { done: 0, count: 2 }) })).toBeTruthy();
    await pass(HELP_ROLL_MS / 2);
    const between = time(0);
    expect([countdown(5 * HOUR), countdown(5 * HOUR - cut)]).not.toContain(between);
    await pass(HELP_ROLL_MS / 2);
    expect(stamps()[0]).toBe(`−${countdown(cut)}`);
    expect(stamps()[1]).toBeNull();
    expect(time(0)).toBe(countdown(5 * HOUR - cut - HELP_ROLL_MS));
    expect(cue.playSound).toHaveBeenCalledWith('landLight', expect.anything());
    expect(screen.getByRole('button', { name: t('clan.help.going', { done: 1, count: 2 }) })).toBeTruthy();
    expect(screen.getByText(t('clan.help.left', { left: 9, max: 10 }))).toBeTruthy();
    await pass(400);
    expect(stamps()).toEqual([`−${countdown(cut)}`, `−${countdown(36 * MINUTE)}`]);
  });
  it('the seal says what the press did take off, not what the list expected; a row it did not reach wears none', async () => {
    const [first, second] = [row('Kerem', 'ALLOY_REFINERY', 12, 0.02, 50_000), row('Selin', 'BASTION', 8, 20, 36 * MINUTE)] as const;
    await open(view({ rows: [first, second] }));
    api.v2HelpClan.mockResolvedValue({ ...view({ rows: [] }), helped: 1, touched: [{ ...first, cutMs: 35_000 }] });
    api.v2ClanHelp.mockResolvedValue(view({ rows: [] }));
    fireEvent.click(key(2));
    await pass(HELP_ROLL_MS + 250);
    expect(stamps()).toEqual([`−${countdown(35_000)}`, null]);
  });
  it('an older server that does not tell the cut: the row goes, and nothing is claimed', async () => {
    await open(view({ rows: [{ name: 'Kerem', building: 'BASTION', level: 3, endsAt: NOW + HOUR }] }));
    api.v2HelpClan.mockReturnValue(new Promise(() => undefined));
    fireEvent.click(key(1));
    await pass(HELP_ROLL_MS + 50);
    expect(stamps()).toEqual([null]);
    expect(items()[0]!.hasAttribute('data-going')).toBe(true);
  });
  it('however many rows, the whole show stays short', async () => {
    await open(view({ rows: Array.from({ length: 10 }, (_, k) => row(`M${String(k)}`, 'BASTION', k + 2, k + 1)) }));
    api.v2HelpClan.mockResolvedValue({ ...view({ rows: [] }), helped: 10 });
    api.v2ClanHelp.mockResolvedValue(view({ rows: [] }));
    fireEvent.click(key(10));
    await pass(2_300);
    expect(items()).toHaveLength(0);
  });
});

describe('the one key', () => {
  it('answers at once, the rows leave one after another, and the clan key’s count goes with them', async () => {
    let answer = (_: ClanHelpView & { helped: number }): void => undefined;
    const client = await open(view());
    api.v2HelpClan.mockReturnValue(new Promise((done) => { answer = done; }));
    fireEvent.click(key(3));
    await pass(0);
    expect(cue.haptic).toHaveBeenCalledWith('commit');
    expect(cue.playSound).toHaveBeenCalledWith('confirm');
    // Before any answer of the server: each on its way, later than the one before it.
    const delays = items().map((li) => [li.hasAttribute('data-going'), li.style.getPropertyValue('--turn')]);
    expect(delays).toEqual([[true, '0'], [true, '1'], [true, '2']]);
    expect(client.getQueryData<ClanBadge>(keys.clanBadge)?.help).toBe(0);
    await pass(2_000);
    expect(items(), 'gone, and no second press while the server is asked').toHaveLength(3);
    expect(api.v2HelpClan).toHaveBeenCalledTimes(1);
    api.v2ClanHelp.mockResolvedValue(view({ left: 7, rows: [] }));
    await act(async () => { answer({ ...view({ left: 7, rows: [] }), helped: 3 }); await vi.advanceTimersByTimeAsync(0); });
    expect(items()).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toBe(t('clan.help.done', { count: 3 }));
    expect(screen.getByText(t('clan.help.left', { left: 7, max: 10 }))).toBeTruthy();
  });
  it('reaches only as many as there are touches left; the rest stay', async () => {
    await open(view({ left: 2 }));
    api.v2HelpClan.mockReturnValue(new Promise(() => undefined));
    fireEvent.click(key(2));
    expect(items().map((li) => li.hasAttribute('data-going'))).toEqual([true, true, false]);
  });
  it('is shut with no touches left, and says when there are new ones', async () => {
    await open(view({ left: 0 }));
    expect(items()).toHaveLength(3);
    const shut = screen.getByRole<HTMLButtonElement>('button', { name: t('clan.help.spent') });
    expect(shut.disabled).toBe(true);
    expect(screen.getByText(t('clan.help.renew', { max: 10, time: chipTime(14 * HOUR) }))).toBeTruthy();
  });
  it('gives the rows back when the press does not reach the server', async () => {
    const client = await open(view());
    api.v2HelpClan.mockRejectedValue(new Error('offline'));
    api.clanBadge.mockResolvedValue(badge(3));
    fireEvent.click(key(3));
    await pass(2_000);
    expect(items().map((li) => li.hasAttribute('data-going'))).toEqual([false, false, false]);
    expect(say).toHaveBeenCalledWith(expect.any(String), 'error');
    expect(client.getQueryData<ClanBadge>(keys.clanBadge)?.help).toBe(3);
  });
  it('says it when nothing was left to help', async () => {
    await open(view());
    api.v2HelpClan.mockResolvedValue({ ...view({ rows: [] }), helped: 0 });
    fireEvent.click(key(3));
    await pass(2_000);
    expect(screen.getByRole('status').textContent).toBe(t('clan.help.none'));
  });
});

it('a clan help read again moves the list and the clan key alone', () => {
  expect(readsForPrivateEvent('private:clan-help')).toEqual([keys.clanBadge, keys.v2ClanHelp, keys.v2ClanWeek]);
});
