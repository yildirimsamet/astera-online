import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLAN_WEEK, clanHelpTaps } from '@astera/rules/base2d';
import { challengeWeek, challengeWindow } from '@astera/rules/siege2d';
import { ApiError } from '../src/api/client.js';
import { keys } from '../src/api/keys.js';
import { clanBadgeSchema } from '../src/api/schemas.js';
import type { ClanWeekHere, ClanWeekView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { clan as de } from '../src/i18n/locales/de/clan.js';
import { clan as en } from '../src/i18n/locales/en/clan.js';
import { clan as es } from '../src/i18n/locales/es/clan.js';
import { clan as fr } from '../src/i18n/locales/fr/clan.js';
import { clan as ja } from '../src/i18n/locales/ja/clan.js';
import { clan as tr } from '../src/i18n/locales/tr/clan.js';
import { chipTime } from '../src/lib/time.js';
import { readsForPrivateEvent } from '../src/session/shardEvents.js';

/** The clan's week (v2 growth phase 13): the bar, its four rewards, who did what, and the level a full week gives. */
const say = vi.hoisted(() => vi.fn());
const cue = vi.hoisted(() => ({ playSound: vi.fn(), haptic: vi.fn() }));
const api = vi.hoisted(() => ({ v2ClanWeek: vi.fn(), v2TakeClanStep: vi.fn(), clanBadge: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => say }));
vi.mock('../src/lib/sound.js', async (real) => ({ ...await real<object>(), playSound: cue.playSound }));
vi.mock('../src/lib/haptics.js', async (real) => ({ ...await real<object>(), haptic: cue.haptic }));
vi.mock('../src/v2base/RewardGems.js', () => ({ RewardGems: ({ gems, cargo }: { gems: number; cargo?: { alloy: number; crystal: number } }) => <p data-testid="gift">{`${String(gems)} gems, ${String(cargo?.alloy)} alloy, ${String(cargo?.crystal)} crystal`}</p> }));
const { ClanWeek, ClanWeekLeft } = await import('../src/screens/ClanWeek.js');

const WEEK = challengeWeek(Date.UTC(2026, 11, 29, 10)), { startsAt, endsAt } = challengeWindow(WEEK);
const NOW = startsAt + 28 * 3_600_000;
const t = i18n.getFixedT('en');
const PAY = { alloy: 900, crystal: 900 };
const states = (...of: ClanWeekHere['steps'][number]['state'][]): ClanWeekHere['steps'] => of.map((state, k) => ({ need: 12 * (k + 1), state, ...PAY, gems: k === 3 ? 5 : 0 }));
const here = (over: Partial<ClanWeekHere> = {}): ClanWeekHere => ({
  week: WEEK, startsAt, endsAt, target: 48, points: 28, steps: states('READY', 'READY', 'OPEN', 'OPEN'), today: 4, level: 1, raisedAt: null,
  crew: [{ name: 'Kerem', points: 21, me: false, left: false }, { name: 'Ada', points: 7, me: true, left: false }], ...over,
});
const clientOf = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const show = async (view: ClanWeekView, what = <ClanWeek clanId="c1" tag="MAT" />) => {
  api.v2ClanWeek.mockResolvedValue(view);
  const client = clientOf();
  const page = render(<QueryClientProvider client={client}>{what}</QueryClientProvider>);
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  return { client, ...page };
};
/** In short steps: `act` holds React's renders until it ends, and the bar's run is many of them. */
const pass = async (ms: number) => {
  for (let left = ms; left >= 0; left -= 50) await act(async () => { await vi.advanceTimersByTimeAsync(Math.min(left, 50)); });
};
const step = (n: number) => screen.getByRole('button', { name: new RegExp(`^${t('clan.week.step', { n })},`) });
const take = () => screen.getByRole('button', { name: t('rewards.claim') });

beforeEach(() => {
  // The bar runs on animation frames.
  vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  localStorage.clear();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

describe('the bar', () => {
  it('runs up from nothing, strikes each quarter it fills, higher every time, and rests where the clan stands', async () => {
    const { container } = await show({ here: here(), owed: [] });
    expect(container.querySelectorAll('li[data-full]')).toHaveLength(0);
    expect(screen.getByText(t('clan.week.left', { time: chipTime(endsAt - NOW) }))).toBeTruthy();
    await pass(2_000);
    const full = container.querySelectorAll('.gk-week__steps li[data-full][data-fresh]');
    expect(full).toHaveLength(2);
    expect([...container.querySelectorAll<HTMLElement>('.gk-week__steps li')].map((li) => Number(li.style.getPropertyValue('--fill')).toFixed(2))).toEqual(['1.00', '1.00', '0.33', '0.00']);
    const rates = cue.playSound.mock.calls.filter(([name]) => name === 'landLight').map(([, how]) => (how as { rate: number }).rate);
    expect(rates.length).toBeGreaterThan(0);
    expect([...rates].sort((a, b) => a - b)).toEqual(rates);
    expect(screen.getByRole('img', { name: t('clan.week.points', { points: 28, target: 48 }) })).toBeTruthy();
  });
  it('runs on from what this phone last showed: nothing is struck twice', async () => {
    await show({ here: here({ points: 14, steps: states('READY', 'OPEN', 'OPEN', 'OPEN') }), owed: [] });
    await pass(2_000);
    cleanup();
    cue.playSound.mockClear();
    const { container } = await show({ here: here(), owed: [] });
    expect(container.querySelectorAll('li[data-full]')).toHaveLength(1);
    expect(container.querySelectorAll('li[data-full][data-fresh]')).toHaveLength(0);
    await pass(2_000);
    expect(container.querySelectorAll('li[data-full][data-fresh]')).toHaveLength(1);
    expect(cue.playSound.mock.calls.filter(([name]) => name === 'landLight')).toHaveLength(1);
  });
  it('begins at nothing again in a new week', async () => {
    await show({ here: here(), owed: [] });
    await pass(2_000);
    cleanup();
    const { container } = await show({ here: here({ week: WEEK + 1, points: 3, steps: states('OPEN', 'OPEN', 'OPEN', 'OPEN') }), owed: [] });
    expect(container.querySelector('.gk-week__sum b')?.textContent).toBe('0');
    await pass(2_000);
    expect(container.querySelector('.gk-week__sum b')?.textContent).toBe('3');
  });
  it('keeps a step full when the points went below it', async () => {
    const { container } = await show({ here: here({ points: 1, steps: states('READY', 'OPEN', 'OPEN', 'OPEN') }), owed: [] });
    await pass(2_000);
    expect(container.querySelectorAll('li[data-full]')).toHaveLength(1);
  });
});

describe('a reward', () => {
  it('shows the first one to take; any other is a press away and says when it opens', async () => {
    await show({ here: here(), owed: [] });
    await pass(2_000);
    expect(step(1).getAttribute('aria-pressed')).toBe('true');
    expect(take()).toBeTruthy();
    fireEvent.click(step(4));
    expect(screen.queryByRole('button', { name: t('rewards.claim') })).toBeNull();
    expect(screen.getByText(t('clan.week.opens', { need: 48 }))).toBeTruthy();
    expect(step(4).getAttribute('aria-label')).toContain(t('clan.week.states.OPEN'));
  });
  it('is asked for once however often the key is pressed, and the page moves on to the next', async () => {
    await show({ here: here(), owed: [] });
    await pass(2_000);
    const after = { here: here({ steps: states('TAKEN', 'READY', 'OPEN', 'OPEN') }), owed: [] };
    let answer = (_: unknown): void => undefined;
    api.v2TakeClanStep.mockReturnValue(new Promise((done) => { answer = done; }));
    fireEvent.click(take()); fireEvent.click(take());
    await pass(0);
    expect(api.v2TakeClanStep.mock.calls.map(([body]) => body as unknown)).toEqual([{ week: WEEK, step: 0 }]);
    api.v2ClanWeek.mockResolvedValue(after);
    await act(async () => { answer({ granted: { ...PAY, gems: 0 }, week: after }); await vi.advanceTimersByTimeAsync(0); });
    // B4 (design audit 2026-12-30): without gems it is opened like any reward, not told in a passing line.
    expect(screen.getByTestId('gift')).toHaveTextContent('0 gems, 900 alloy, 900 crystal');
    expect(say).not.toHaveBeenCalled();
    expect(step(2).getAttribute('aria-pressed')).toBe('true');
    expect(step(1).getAttribute('aria-label')).toContain(t('clan.week.states.TAKEN'));
  });
  it('with gems pours them', async () => {
    await show({ here: here({ points: 48, steps: states('TAKEN', 'TAKEN', 'TAKEN', 'READY') }), owed: [] });
    await pass(2_000);
    api.v2TakeClanStep.mockResolvedValue({ granted: { ...PAY, gems: 5 }, week: { here: here({ points: 48, steps: states('TAKEN', 'TAKEN', 'TAKEN', 'TAKEN') }), owed: [] } });
    fireEvent.click(take());
    await pass(0);
    expect(screen.getByTestId('gift')).toHaveTextContent('5 gems, 900 alloy, 900 crystal');
    expect(say).not.toHaveBeenCalled();
  });
  it('taken on another phone is no error; any other refusal is told', async () => {
    await show({ here: here(), owed: [] });
    await pass(2_000);
    api.v2TakeClanStep.mockRejectedValueOnce(new ApiError('CLAN_STEP_TAKEN', 'taken', 409));
    fireEvent.click(take());
    await pass(0);
    expect(say).not.toHaveBeenCalled();
    api.v2TakeClanStep.mockRejectedValueOnce(new ApiError('UNDER_ATTACK', 'attacked', 409));
    fireEvent.click(take());
    await pass(0);
    expect(say).toHaveBeenCalledWith(expect.any(String), 'error');
  });
  it('waits for the first point of one who has none, and says so without a reproach', async () => {
    await show({ here: here({ steps: states('IDLE', 'IDLE', 'OPEN', 'OPEN') }), owed: [] });
    await pass(2_000);
    expect(screen.queryByRole('button', { name: t('rewards.claim') })).toBeNull();
    expect(screen.getByText(t('clan.week.idle'))).toBeTruthy();
  });
  it('of last week or of a former clan stands above, also for a commander without a clan', async () => {
    const owed = [{ week: WEEK - 1, step: 1, clan: 'MAT', ...PAY, gems: 0 }, { week: WEEK, step: 0, clan: 'OTH', ...PAY, gems: 0 }];
    await show({ here: null, owed }, <ClanWeekLeft />);
    expect(screen.getByText(t('clan.week.lastWeek', { clan: 'MAT', n: 2 }))).toBeTruthy();
    expect(screen.getByText(t('clan.week.oldClan', { clan: 'OTH', n: 1 }))).toBeTruthy();
    api.v2TakeClanStep.mockResolvedValue({ granted: { ...PAY, gems: 0 }, week: { here: null, owed: [owed[1]!] } });
    fireEvent.click(screen.getAllByRole('button', { name: t('rewards.claim') })[0]!);
    await pass(0);
    expect(api.v2TakeClanStep.mock.calls[0]![0]).toEqual({ week: WEEK - 1, step: 1 });
  });
  it('nothing stands there for a commander without a clan who is owed nothing', async () => {
    const { container } = await show({ here: null, owed: [] }, <ClanWeekLeft />);
    expect(container.textContent).toBe('');
  });
});

describe('the crew', () => {
  it('each with a name and points; one who left is said to have left', async () => {
    await show({ here: here({ crew: [...here().crew, { name: 'Selin', points: 3, me: false, left: true }] }), owed: [] });
    const rows = within(screen.getByRole('list', { name: t('clan.week.crew') })).getAllByRole('listitem');
    expect(rows.map((row) => row.querySelector('strong')?.textContent)).toEqual(['Kerem', 'Ada', 'Selin']);
    expect(rows[1]!.textContent).toContain(t('clan.you'));
    expect(rows[2]!.textContent).toContain(t('clan.week.gone'));
    expect(screen.getByText(t('clan.week.today', { points: 4, max: CLAN_WEEK.perDay }))).toBeTruthy();
    expect(screen.getByText(t('clan.week.deeds.PVP_WIN'))).toBeTruthy();
    expect(screen.getByText(`+${String(CLAN_WEEK.points.PVP_WIN)}`)).toBeTruthy();
  });
});

describe('the level', () => {
  const risen = (level: number) => here({ points: 48, steps: states('READY', 'READY', 'READY', 'READY'), level, raisedAt: NOW - 1_000 });
  it('says what the next one that gives something gives', async () => {
    await show({ here: here({ level: 4 }), owed: [] });
    expect(screen.getByText(new RegExp(t('clan.week.helps', { count: clanHelpTaps(6) })))).toBeTruthy();
    cleanup();
    await show({ here: here({ level: 10 }), owed: [] });
    expect(screen.getByText(t('clan.week.top'))).toBeTruthy();
  });
  it('plays its scene once, after the bar has filled', async () => {
    await show({ here: risen(2), owed: [] });
    expect(screen.queryByRole('dialog')).toBeNull();
    await pass(2_000);
    const scene = screen.getByRole('dialog');
    expect(scene.textContent).toContain(`${String(clanHelpTaps(1))} › ${String(clanHelpTaps(2))}`);
    await pass(1_000);
    expect(cue.playSound).toHaveBeenCalledWith('landHeavy');
    fireEvent.click(within(scene).getByRole('button', { name: t('clan.week.up.done') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    cleanup();
    await show({ here: risen(2), owed: [] });
    await pass(3_000);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('one that only brings the tag’s metal says that', async () => {
    await show({ here: risen(3), owed: [] });
    await pass(2_000);
    expect(screen.getByRole('dialog').textContent).toContain(t('clan.week.tier.BRONZE'));
  });
});

it('the badge knows how many rewards wait, none from an older server, and a deed’s word reads the page again', () => {
  const old = { available: true, membership: null, attention: false, attentionCount: 0, clanChatUnread: 0 };
  expect(clanBadgeSchema.parse(old).week).toBe(0);
  expect(clanBadgeSchema.parse({ ...old, week: 3 }).week).toBe(3);
  expect(readsForPrivateEvent('private:clan-help')).toContain(keys.v2ClanWeek);
  expect(readsForPrivateEvent('private:clan-membership')).toContain(keys.v2ClanWeek);
});

it('the words never blame, and Turkish says baskın', () => {
  for (const [code, words] of Object.entries({ de, en, es, fr, ja, tr })) {
    expect(JSON.stringify(words.week), code).not.toMatch(/akın|\bmap\b|harita|\bbot\b|lazy|tembel|only \{\{|yalnızca \{\{/i);
  }
  expect(tr.week.deeds.RAID).toBe('Baskın');
});
