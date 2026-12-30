import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LESSON, LESSON_IDS, challengeOf, lessonSetup, type LessonId } from '@astera/rules/siege2d';
import { ApiError } from '../src/api/client.js';
import { keys } from '../src/api/keys.js';
import type { ChallengeView, LessonsView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import type { ChallengePage } from '../src/v2base/baseGame.js';
import { keepWon } from '../src/v2base/lessonModel.js';

/** The teaching battles on the challenge's screen (v2 growth phase 11): what is shut, open and won, what is lent, and one reward each. */
const say = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ v2Lessons: vi.fn(), v2ClaimLesson: vi.fn(), v2PassLesson: vi.fn(), v2Challenge: vi.fn(), v2Base: vi.fn(() => Promise.reject(new Error('not asked'))) }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => say, describe: () => 'refused' }));
vi.mock('../src/game-ui/GemDelivery.js', () => ({ GemDelivery: ({ gems, title }: { gems: number; title: string }) => <p>{`${String(gems)} gems fly: ${title}`}</p> }));
const { ChallengeSheet } = await import('../src/v2base/ChallengeSheet.js');

type State = LessonsView['lessons'][number]['state'];
const list = (...states: State[]): LessonsView => ({ lessons: LESSON_IDS.map((id, k) => ({ id, state: states[k] ?? 'locked', reward: { alloy: 150 + k, crystal: 90 + k, gems: LESSON.gems[id] } })) });
const week: ChallengeView = { week: 1, startsAt: '2026-12-21T06:00:00.000Z', endsAt: '2026-12-28T06:00:00.000Z', setup: challengeOf(1), attacks: { used: 0, max: 3 }, open: null, mine: null, top: [], champions: [], rewards: [] };
const t = i18n.getFixedT('en');
const name = (k: number) => t(`base2.lessons.items.${LESSON_IDS[k]!}.name`);
const row = (k: number) => screen.getByText(name(k)).closest('li')!;
const onFight = vi.fn();

function Paged({ lesson }: { lesson?: LessonId | undefined }) {
  const [page, setPage] = useState<ChallengePage>('LESSONS');
  return <ChallengeSheet now={Date.parse('2026-12-24T06:00:00.000Z')} page={page} lesson={lesson} onPage={setPage} onFight={onFight} onWatch={vi.fn()} onClose={() => undefined} />;
}
const open = (view: LessonsView | null, cached = view, lesson?: LessonId) => {
  if (view) api.v2Lessons.mockResolvedValue(view);
  api.v2Challenge.mockResolvedValue(week);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.v2Challenge, week);
  client.setQueryData(keys.v2Base, { planetId: 'p1' });
  if (cached) client.setQueryData(keys.v2Lessons, cached);
  render(<QueryClientProvider client={client}><Paged lesson={lesson} /></QueryClientProvider>);
  return client;
};
const fightKey = () => screen.getByRole('button', { name: new RegExp(`^${t('base2.live.attack')}`) });

/** jsdom lays nothing out and has no scrollIntoView: it is lent for these tests. */
const seen = vi.fn<(this: Element, how?: ScrollIntoViewOptions) => void>();
Element.prototype.scrollIntoView = seen;
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(cleanup);

describe('the list', () => {
  it('stands on the next lesson with its situation, the ships and capsules lent and what a first win pays', () => {
    open(list('claimed', 'claimed', 'claimed', 'claimed', 'open'));
    const sheet = screen.getByRole('dialog', { name: t('base2.lessons.title') });
    for (let k = 0; k < 6; k++) expect(sheet).toHaveTextContent(name(k));
    const at = within(row(4));
    expect(at.getByText(t('base2.lessons.items.CAULDRON.line'))).toBeInTheDocument();
    const lent = lessonSetup('CAULDRON').fleet;
    expect(at.getByRole('listitem', { name: `${t('base2.ships.BULWARK')} ×${String(lent.length)}` })).toBeInTheDocument();
    expect(at.getByText(t('base2.ships.BULWARK'))).toBeInTheDocument();
    expect(row(4)).toHaveTextContent(t('base2.capsules.items.MEND.name'));
    for (const n of ['154', '94', '5']) expect(row(4)).toHaveTextContent(n);
    expect(screen.queryByText(t('base2.lessons.items.HAIL.line'))).toBeNull();
    fireEvent.click(fightKey());
    expect(onFight).toHaveBeenCalledWith({ kind: 'LESSON', id: 'CAULDRON' });
  });
  it('a shut one says which to win first, and cannot be fought', () => {
    open(list('open'));
    fireEvent.click(within(row(2)).getByRole('button'));
    expect(row(2)).toHaveTextContent(t('base2.lessons.first', { name: name(1) }));
    expect(fightKey()).toBeDisabled();
    fireEvent.click(within(row(0)).getByRole('button'));
    expect(fightKey()).toBeEnabled();
  });
  it('a won one is played again as often as one likes and shows no reward any more', () => {
    open(list('claimed', 'open'));
    fireEvent.click(within(row(0)).getByRole('button'));
    expect(row(0)).not.toHaveTextContent('150');
    fireEvent.click(screen.getByRole('button', { name: t('base2.mock.again') }));
    expect(onFight).toHaveBeenCalledWith({ kind: 'LESSON', id: 'TWO_BATTERIES' });
  });
  it('leads to the week\'s challenge and back', () => {
    open(list('open'));
    fireEvent.click(screen.getByRole('radio', { name: t('base2.lessons.weekly') }));
    expect(screen.getByRole('dialog', { name: t('base2.challenge.title') })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: t('base2.lessons.title') }));
    expect(screen.getByRole('dialog', { name: t('base2.lessons.title') })).toBeInTheDocument();
  });
  it('says so when it cannot be read, and asks again', async () => {
    api.v2Lessons.mockRejectedValueOnce(new ApiError('UNREACHABLE', '', 0)).mockResolvedValue(list('open'));
    open(null);
    fireEvent.click(await screen.findByRole('button', { name: t('base2.retry') }));
    expect(await screen.findByText(name(0))).toBeInTheDocument();
  });
});

/** Review 2026-12-28: at 350 px the last chapter's capsules stood under the footer. */
describe('the opened chapter', () => {
  it('comes whole into sight, by no more than it takes', () => {
    open(list('claimed', 'claimed', 'claimed', 'claimed', 'claimed', 'open'));
    expect(seen.mock.contexts).toEqual([row(5)]);
    fireEvent.click(within(row(0)).getByRole('button'));
    expect(seen.mock.contexts).toEqual([row(5), row(0)]);
    for (const [how] of seen.mock.calls) expect(how).toMatchObject({ block: 'nearest' });
  });
  it('is not pulled from under a finger that scrolls: a list that changes by itself waits for the next press', async () => {
    api.v2ClaimLesson.mockReturnValue(new Promise(() => undefined));
    const client = open(list('claimed', 'open'));
    seen.mockReset();
    fireEvent.touchMove(row(3));
    act(() => { client.setQueryData(keys.v2Lessons, list('claimed', 'passed', 'open')); });
    act(() => { client.setQueryData(keys.v2Lessons, list('claimed', 'claimed', 'open')); });
    await waitFor(() => { expect(row(2)).toHaveAttribute('data-on'); });
    expect(seen).not.toHaveBeenCalled();
    const head = within(row(4)).getByRole('button');
    fireEvent.pointerDown(head);
    fireEvent.click(head);
    expect(seen.mock.contexts).toEqual([row(4)]);
  });
  it('is the one the base\'s card asked for', () => {
    open(list('claimed', 'open'), undefined, 'STRONGHOLD');
    expect(row(5)).toHaveAttribute('data-on');
  });
});

/** At 350 px what stands under the ships is below the fold on the last card. */
it('tells what a first win pays right under the situation, above the ships', () => {
  open(list('open'));
  const line = within(row(0)).getByText(t('base2.lessons.items.TWO_BATTERIES.line'));
  expect(line.nextElementSibling).toHaveTextContent(t('base2.lessons.pays'));
});

describe('the reward', () => {
  it('is asked for once however often it is pressed, and its gems arrive', async () => {
    let answer: (v: unknown) => void = () => undefined;
    api.v2ClaimLesson.mockReturnValue(new Promise((done) => { answer = done; }));
    open(list('passed', 'open'));
    const take = within(row(0)).getByRole('button', { name: t('rewards.claim') });
    fireEvent.click(take);
    fireEvent.click(take);
    await waitFor(() => { expect(api.v2ClaimLesson).toHaveBeenCalled(); });
    expect(api.v2ClaimLesson.mock.calls).toEqual([['TWO_BATTERIES']]);
    api.v2Lessons.mockResolvedValue(list('claimed', 'open'));
    answer({ granted: { alloy: 150, crystal: 90, gems: 2 }, lessons: list('claimed', 'open') });
    expect(await screen.findByText(new RegExp(`^2 gems fly: .*${name(0)}`))).toBeInTheDocument();
    await waitFor(() => { expect(screen.queryByRole('button', { name: t('rewards.claim') })).toBeNull(); });
  });
  it('taken on another phone it is only gone; any other refusal is said', async () => {
    open(list('passed', 'open'));
    api.v2ClaimLesson.mockRejectedValueOnce(new ApiError('UNDER_ATTACK', '', 409));
    fireEvent.click(screen.getByRole('button', { name: t('rewards.claim') }));
    await waitFor(() => { expect(say).toHaveBeenCalledWith('refused', 'error'); });
    say.mockClear();
    api.v2ClaimLesson.mockRejectedValueOnce(new ApiError('LESSON_TAKEN', '', 409));
    api.v2Lessons.mockResolvedValue(list('claimed', 'open'));
    fireEvent.click(await screen.findByRole('button', { name: t('rewards.claim') }));
    await waitFor(() => { expect(screen.queryByRole('button', { name: t('rewards.claim') })).toBeNull(); });
    expect(say).not.toHaveBeenCalled();
  });
});

describe('a win the server has not heard of', () => {
  const fight = { plan: { tick: 0 as const, side: 'E' as const, places: [{ x: 3, y: 50 }] }, commands: [{ tick: 40, ships: [0], building: 'cc' }], endTick: 900 };
  it('is told of before the list is read, and waits in sight while the line is down', async () => {
    keepWon('p1', 'TWO_BATTERIES', fight);
    api.v2PassLesson.mockRejectedValueOnce(new ApiError('UNREACHABLE', '', 0));
    api.v2Lessons.mockResolvedValue(list('open'));
    open(list('open'));
    await waitFor(() => { expect(api.v2PassLesson).toHaveBeenCalledWith('TWO_BATTERIES', fight, expect.any(String)); });
    expect(row(0)).toHaveTextContent(t('base2.lessons.later'));
  });
  it('never hides the list, however long its server has trouble with it, and is offered again', async () => {
    for (const status of [500, 429]) {
      keepWon('p1', 'TWO_BATTERIES', fight);
      api.v2PassLesson.mockRejectedValue(new ApiError('INTERNAL', '', status));
      open(list('open'), null);
      expect(await screen.findByText(name(0))).toBeInTheDocument();
      expect(row(0)).toHaveTextContent(t('base2.lessons.later'));
      expect(say).not.toHaveBeenCalled();
      cleanup();
    }
    api.v2PassLesson.mockResolvedValue({});
    api.v2Lessons.mockResolvedValue(list('passed', 'open'));
    open(null);
    expect(await screen.findByRole('button', { name: t('rewards.claim') })).toBeInTheDocument();
    expect(screen.queryByText(t('base2.lessons.later'))).toBeNull();
  });
  it('is said once to be worth nothing when the server fought it and lost', async () => {
    keepWon('p1', 'TWO_BATTERIES', fight);
    api.v2PassLesson.mockRejectedValue(new ApiError('LESSON_LOST', '', 409));
    open(list('open'), null);
    expect(await screen.findByText(name(0))).toBeInTheDocument();
    expect(say.mock.calls).toEqual([[t('base2.lessons.refused'), 'error']]);
    expect(row(0)).not.toHaveTextContent(t('base2.lessons.later'));
  });
});
