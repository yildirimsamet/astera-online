import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { useContext, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { challengeOf, type LessonId } from '@astera/rules/siege2d';
import type { ChallengeView, ReplayView } from '../src/api/v2Schemas.js';
import { galaxyCover } from '../src/lib/galaxyCover.js';
import { BaseScreenContext, useBaseGame, type ChallengeAsk, type MockFight } from '../src/v2base/baseGame.js';
import type { Refusal } from '../src/v2base/useBaseCommand.js';

/** The base game's host holds the battles with nothing at stake as it holds a raid's (C3): over everything, and back where they were chosen. */
const api = vi.hoisted(() => ({ v2Raids: vi.fn(() => Promise.resolve([])), v2Replay: vi.fn(), v2MockReplay: vi.fn() }));
const say = vi.hoisted(() => vi.fn());
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/ui/Toast.js', () => ({ useToast: () => say }));
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: () => null }));
vi.mock('../src/v2base/GemPurchases.js', () => ({ GemPurchases: () => null }));
vi.mock('../src/v2base/V2Shell.js', () => ({ V2Shell: ({ challengeAsk }: { challengeAsk?: ChallengeAsk | null }) => <p>{`base, challenge ${typeof challengeAsk === 'object' && challengeAsk ? `take ${challengeAsk.take}` : challengeAsk ?? 'shut'}`}</p> }));
vi.mock('../src/v2base/MockBattle.js', () => ({ MockBattle: ({ fight, onRefused, onDone }: { fight: MockFight; onRefused: (r: Refusal) => void; onDone: (take?: LessonId) => void }) => <>
  <button type="button" onClick={() => { onDone(); }}>{`mock ${fight.kind}`}</button>
  <button type="button" onClick={() => { onDone('HAIL'); }}>take</button>
  <button type="button" onClick={() => { onRefused({ code: 'FRIENDLY_LIMIT', params: { until: '2026-12-24T18:30:00.000Z' } }); }}>refuse</button></> }));
const { BaseGameHost } = await import('../src/v2base/BaseGame.js');

const view: ChallengeView = { week: 1, startsAt: '', endsAt: '', setup: challengeOf(1), attacks: { used: 0, max: 3 }, open: null, mine: null, top: [], champions: [], rewards: [] };
const FIGHTS: readonly MockFight[] = [{ kind: 'CHALLENGE', view, pick: {} }, { kind: 'PRACTICE', view, pick: {} }, { kind: 'RESUME', id: 'm1' }, { kind: 'FRIENDLY', playerId: 'p', name: 'Mira', capsules: {} }, { kind: 'LESSON', id: 'HAIL' }];
function Galaxy() {
  const game = useBaseGame();
  return <div>
    <p>{`covered ${String(game?.covered)}`}</p>
    {useContext(BaseScreenContext)}
    {FIGHTS.map((f) => <button key={f.kind} type="button" onClick={() => { game?.fight?.(f); }}>{`open ${f.kind}`}</button>)}
    <button type="button" onClick={() => { game?.watchMock?.('m7', 'LAST'); }}>watch mock</button>
    <button type="button" onClick={() => { game?.watch('m7'); }}>watch raid</button>
  </div>;
}
const mount = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
const host = () => mount(<BaseGameHost commander="Vega" open onOpen={() => undefined} onClose={() => undefined}><Galaxy /></BaseGameHost>);
const press = (name: string) => { act(() => { screen.getByText(name).click(); }); };

beforeEach(() => { vi.clearAllMocks(); });
afterEach(cleanup);

describe('a battle with nothing at stake over the base', () => {
  it.each(['CHALLENGE', 'PRACTICE', 'RESUME'])('%s covers everything and ends on the challenge screen', async (kind) => {
    host();
    await screen.findByText('base, challenge shut');
    press(`open ${kind}`);
    const battle = await screen.findByText(`mock ${kind}`);
    expect(galaxyCover()).toBe('whole');
    expect(screen.getByText('covered true')).toBeInTheDocument();
    act(() => { battle.click(); });
    expect(await screen.findByText('covered false')).toBeInTheDocument();
    expect(await screen.findByText('base, challenge ATTACK')).toBeInTheDocument();
    expect(screen.queryByText(`mock ${kind}`)).toBeNull();
  });
  it('a teaching battle ends on the lessons', async () => {
    host();
    await screen.findByText('base, challenge shut');
    press('open LESSON');
    press('mock LESSON');
    expect(await screen.findByText('base, challenge LESSONS')).toBeInTheDocument();
  });
  it('a teaching battle just won leads to its reward', async () => {
    host();
    await screen.findByText('base, challenge shut');
    press('open LESSON');
    press('take');
    expect(await screen.findByText('base, challenge take HAIL')).toBeInTheDocument();
  });
  it('a friendly battle ends where the commander stood', async () => {
    host();
    await screen.findByText('base, challenge shut');
    press('open FRIENDLY');
    press('mock FRIENDLY');
    expect(await screen.findByText('base, challenge shut')).toBeInTheDocument();
  });
  it('a refusal that ends at a time is said with it', () => {
    host();
    press('open FRIENDLY');
    press('refuse');
    const at = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'medium' }).format(Date.parse('2026-12-24T18:30:00.000Z'));
    expect(say).toHaveBeenCalledWith(expect.stringContaining(at), 'warn');
  });
  it('is watched again by its own route, on the raid\'s own replay screen, and leads back to the list it was chosen in', async () => {
    const replay: ReplayView = { formation: 'STANDARD', engineVersion: 'v1', replayable: false, status: 'DONE', silenced: false, result: { stars: 2, percent: 64 } };
    api.v2MockReplay.mockResolvedValue(replay);
    host();
    press('watch mock');
    const card = await screen.findByRole('dialog');
    expect(card.textContent).toContain('64%');
    expect(api.v2MockReplay).toHaveBeenCalledWith('m7');
    expect(api.v2Replay).not.toHaveBeenCalled();
    act(() => { card.querySelector('button')!.click(); });
    await waitFor(() => { expect(screen.getByText('base, challenge LAST')).toBeInTheDocument(); });
  });
  it('a raid is still watched by the raid\'s route', async () => {
    api.v2Replay.mockResolvedValue({ formation: 'STANDARD', engineVersion: 'v1', replayable: false, status: 'RESOLVED', silenced: false, result: { stars: 1, percent: 52 } } satisfies ReplayView);
    host();
    press('watch raid');
    await screen.findByRole('dialog');
    expect(api.v2Replay).toHaveBeenCalledWith('m7');
    expect(api.v2MockReplay).not.toHaveBeenCalled();
  });
});
