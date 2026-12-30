import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LESSON_IDS, challengeFleet, challengeOf, formationPlaces, stepBattle, type ChallengePick } from '@astera/rules/siege2d';
import { ApiError } from '../src/api/client.js';
import type { ChallengeView, RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { ToastProvider } from '../src/ui/Toast.js';
import { BaseGameContext, type BaseGame, type MockFight } from '../src/v2base/baseGame.js';
import { bestStars } from '../src/v2base/lessonModel.js';
import { chooseSide, chooseType, placeAt, type LiveRaid } from '../src/v2base/liveRaid.js';

/**
 * A BATTLE WITH NOTHING AT STAKE ON THE RAID'S OWN SCREEN (C3 item 2). The scene is not drawn here: the session it is
 * handed is played by hand, and the screen's own keys and words are what is looked at.
 */
const api = vi.hoisted(() => ({
  clanBadge: vi.fn(() => Promise.resolve({ membership: null })), skins: vi.fn((): Promise<{ clanFlagId: string | null }> => Promise.resolve({ clanFlagId: null })), v2Base: vi.fn(() => Promise.reject(new Error('no base'))),
  v2ScoutRaid: vi.fn(), v2ResumeRaid: vi.fn(), v2CommitRaid: vi.fn(), v2FinishRaid: vi.fn(), v2RaidLog: vi.fn(), v2AbortRaid: vi.fn(() => Promise.resolve({})), v2Challenge: vi.fn(), v2StartChallenge: vi.fn(), v2OpenFriendly: vi.fn(), v2FinishMock: vi.fn(), v2PassLesson: vi.fn(), v2Lessons: vi.fn(),
}));
const scene = vi.hoisted((): { live: unknown; flag?: string | null; onFrame: null | ((moments: readonly never[]) => void) } => ({ live: null, onFrame: null }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: ({ children }: { children?: ReactNode }) => <>{children}</> }));
vi.mock('../src/v2base/SiegeLayer.js', () => ({ SiegeLayer: (p: { live: LiveRaid; clanFlag?: string | null; onFrame: (moments: readonly never[]) => void }) => { scene.live = p.live; scene.flag = p.clanFlag; scene.onFrame = p.onFrame; return null; } }));
vi.mock('../src/v2base/PracticeBattleCoach.js', () => ({ BattleTargetProjector: () => null, PracticeBattleCoach: ({ phase }: { phase: string | null }) => <p>{`coach ${String(phase)}`}</p> }));
vi.mock('../src/v2base/formationDrag.js', async (original) => ({ ...(await original<object>()), BattleDropProjector: () => null, FormationDragGhost: () => null }));
vi.mock('../src/lib/battleMusic.js', async (original) => ({ ...(await original<object>()), useBattleMusic: () => undefined }));
vi.mock('../src/v2base/sceneReady.js', () => ({ ScenePending: () => null, ArrivalCurtain: () => null }));
vi.mock('../src/v2base/useLiftoffHold.js', async (original) => ({ ...(await original<object>()), useLiftoffHold: (over: boolean) => over }));
const { MockBattle } = await import('../src/v2base/MockBattle.js');
const { LiveRaidScreen } = await import('../src/v2base/LiveRaidScreen.js');

const setup = challengeOf(1);
const pick: ChallengePick = { [setup.ships[0]!.ship]: 2 };
const made = challengeFleet(setup, pick);
const fleet = made.ok ? made.fleet : [];
const view: ChallengeView = { week: 1, startsAt: '2026-12-21T06:00:00.000Z', endsAt: new Date(Date.now() + 86_400_000).toISOString(), setup, attacks: { used: 0, max: 3 }, open: null, mine: null, top: [], champions: [], rewards: [] };
const nothing = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
const battle = {
  id: 'm1', kind: 'CHALLENGE', status: 'ACTIVE', week: 1, result: null, fleet, skins: { ATTACK: {}, DEFENSE: {} }, seed: setup.seed,
  base: { layout: setup.layout, garrisons: setup.held, formation: setup.formation, loot: { perBuilding: {}, total: nothing, cap: nothing }, silenced: false },
};
const idle: BaseGame = { raids: [], attack: vi.fn(), abort: vi.fn(), aborting: null, watch: vi.fn(), openBase: vi.fn(), toGalaxy: vi.fn(), onBase: false, openStore: vi.fn(), openShop: vi.fn(), handsOn: false, ordersFor: null, openOrders: vi.fn(), closeOrders: vi.fn() };
const t = i18n.getFixedT('en');
const live = (): LiveRaid => scene.live as LiveRaid;
const onDone = vi.fn(), onHome = vi.fn(), onRefused = vi.fn();
const mount = (node: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{node}</QueryClientProvider>);
const fight = (what: MockFight) => mount(<MockBattle fight={what} onRefused={onRefused} onDone={onDone} />);
/** The screen draws again on its own clock, twice a second. */
const soon = { timeout: 2500 };

async function toLineUp() {
  await waitFor(() => { expect(scene.live).not.toBeNull(); });
  chooseSide(live(), 'S');
  fireEvent.click(await screen.findByRole('button', { name: t('base2.battle.fromSide') }, soon));
}
const placeOne = () => { const at = formationPlaces(fleet, 'STANDARD', 'ATTACK')[0]!; expect(placeAt(live(), at.x, at.y)).not.toBeNull(); };
async function lineUp() {
  await toLineUp();
  placeOne();
  await waitFor(() => { expect(screen.getByRole('button', { name: t('base2.live.attack') })).toBeEnabled(); }, soon);
}

beforeEach(() => { vi.clearAllMocks(); scene.live = null; api.v2Challenge.mockResolvedValue(view); });
afterEach(cleanup);

/** Owner 2026-12-27: beside the rocket flies the standard the clan flies in the galaxy, its default one too; no clan, no flag. */
describe('the clan flag of a battle', () => {
  it('is the clan\'s own standard, fought or practised, and none without a clan', async () => {
    for (const kind of ['CHALLENGE', 'PRACTICE'] as const) {
      api.skins.mockResolvedValueOnce({ clanFlagId: 'flag-tiger' });
      fight({ kind, view, pick });
      await waitFor(() => { expect(scene.flag, kind).toBe('flag-tiger'); }, soon);
      cleanup();
      fight({ kind, view, pick });
      await waitFor(() => { expect(scene.flag, kind).toBeNull(); }, soon);
      cleanup();
    }
  });
});

describe('an attack on the week\'s base', () => {
  it('opens at the side with no request and no clock, says which attack the press spends, and keeps the line-up when refused', async () => {
    fight({ kind: 'CHALLENGE', view, pick });
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    expect(live().layout).toEqual(setup.layout);
    expect(document.querySelector('.v2-battle__clock')).toBeNull();
    await lineUp();
    expect(document.querySelector('.v2-battle__clock')).toBeNull();
    expect(document.querySelector('[data-spends]')?.textContent).toBe(t('base2.mock.spends', { nth: 1, max: 3 }));
    expect(document.querySelector('[data-own-shield]')).toBeNull();
    expect(api.v2StartChallenge).not.toHaveBeenCalled();
    api.v2StartChallenge.mockRejectedValue(new ApiError('NO_ATTACKS', '', 409));
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.attack') }));
    expect(await screen.findByText(t('base2.refuse.NO_ATTACKS'))).toBeInTheDocument();
    expect(live().step).toBe('FORM');
    expect(live().places.some((p) => p !== null)).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
    expect(api.v2StartChallenge).toHaveBeenCalledOnce();
  });

  it('asks before the battle is ended, then shows the result with the place and the attacks left, and no spoils', async () => {
    api.v2StartChallenge.mockResolvedValue(battle);
    fight({ kind: 'CHALLENGE', view, pick });
    await lineUp();
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.attack') }));
    fireEvent.click(await screen.findByRole('button', { name: t('base2.live.end') }, soon));
    const ask = screen.getByRole('dialog');
    expect(within(ask).getByText(t('base2.mock.endNote'))).toBeInTheDocument();
    api.v2FinishMock.mockResolvedValue({ ...battle, status: 'DONE', result: { survivors: [], commandCenterDestroyed: false, stars: 1, percent: 55, ticks: 900 } });
    api.v2Challenge.mockResolvedValue({ ...view, attacks: { used: 1, max: 3 }, mine: { stars: 1, percent: 55, ticks: 900, rank: 4 } });
    fireEvent.click(within(ask).getByRole('button', { name: t('base2.live.end') }));
    const card = await screen.findByRole('dialog', { name: t('base2.live.victory') });
    expect(within(card).getByText(t('base2.live.destroyed', { percent: 55 }))).toBeInTheDocument();
    await waitFor(() => { expect(card.textContent).toContain(t('base2.challenge.place', { rank: 4 })); });
    expect(card.textContent).toContain(t('base2.challenge.attacks', { left: 2, max: 3 }));
    expect(card.querySelector('.gk-result__rows')).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: t('base2.mock.back') }));
    expect(onDone).toHaveBeenCalledOnce();
  });
});

/** Owner 2026-12-31: with no home fleet the battle opens at the siege, its ships where they were lined up. */
describe('the first word of a battle', () => {
  const start = async (garrisons: typeof setup.held) => {
    api.v2StartChallenge.mockResolvedValue({ ...battle, base: { ...battle.base, garrisons } });
    fight({ kind: 'CHALLENGE', view, pick });
    await lineUp();
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.attack') }));
    await screen.findByRole('button', { name: t('base2.live.end') }, soon);
    act(() => { scene.onFrame?.([]); });
    return document.querySelector('.v2-battle__word')?.textContent;
  };
  it('is the field when a fleet waits there, the siege when none does', async () => {
    expect(await start([{ buildingId: setup.layout.find((i) => i.kind === 'BUILDING')!.id, ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }] }])).toContain(t('base2.battle.field'));
    cleanup();
    scene.live = null;
    expect(await start([])).toBe(t('base2.battle.siege'));
    expect(live().battle!.siegeAt).toBeGreaterThanOrEqual(0);
  });
});

describe('a friendly battle', () => {
  it('scouts on the clock and leaves without a word to the server', async () => {
    api.v2OpenFriendly.mockResolvedValue({ ...battle, kind: 'FRIENDLY', status: 'SCOUTING', opponent: 'Mira', base: { layout: setup.layout, loot: nothing, silenced: false } });
    fight({ kind: 'FRIENDLY', playerId: 'p9', name: 'Mira', capsules: {} });
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    expect(document.querySelector('.v2-battle__clock')).not.toBeNull();
    expect(document.querySelector('.gk-haul')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('base2.mock.back') }));
    await waitFor(() => { expect(onDone).toHaveBeenCalledOnce(); });
    expect(api.v2AbortRaid).not.toHaveBeenCalled();
  });
  it('refused, it says so with what the server sent and closes', async () => {
    api.v2OpenFriendly.mockRejectedValue(new ApiError('FRIENDLY_LIMIT', '', 409, { until: '2026-12-24T18:30:00.000Z' }));
    fight({ kind: 'FRIENDLY', playerId: 'p9', name: 'Mira', capsules: {} });
    await waitFor(() => { expect(onDone).toHaveBeenCalledOnce(); });
    expect(onRefused).toHaveBeenCalledWith({ code: 'FRIENDLY_LIMIT', params: { until: '2026-12-24T18:30:00.000Z' } });
  });
});

describe('practice over the week\'s base', () => {
  it('needs no server and no lesson, and tries again with the same fleet and line-up in one press', async () => {
    fight({ kind: 'PRACTICE', view, pick });
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    chooseSide(live(), 'E');
    act(() => { scene.onFrame?.([]); });
    fireEvent.click(await screen.findByRole('button', { name: t('base2.battle.fromSide') }, soon));
    placeOne();
    expect(screen.queryByText(/coach [A-Z]/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: new RegExp(t(`base2.ships.${setup.ships[0]!.ship}`)) }));
    fireEvent.click(await screen.findByRole('button', { name: t('base2.live.attack') }, soon));
    expect(live().phase).toBe('LIVE');
    const { side, fleet: flown } = live(), places = live().places.map((p) => ({ ...p }));
    fireEvent.click(await screen.findByRole('button', { name: t('base2.live.end') }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('base2.live.end') }));
    expect(await screen.findByRole('button', { name: t('base2.mock.again') })).toHaveClass('gk-btn--action');
    fireEvent.click(screen.getByRole('button', { name: t('base2.mock.again') }));
    await waitFor(() => { expect(live().phase).toBe('SCOUT'); });
    expect(live()).toMatchObject({ step: 'FORM', side, fleet: flown, places });
    expect(screen.getByRole('button', { name: t('base2.live.attack') })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: t('base2.mock.back') }));
    expect(onDone).toHaveBeenCalledOnce();
    for (const [name, call] of Object.entries(api)) if (name !== 'clanBadge' && name !== 'skins') expect(call, name).not.toHaveBeenCalled();
  });
});

describe('a teaching battle', () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const open = (state = 'open') => {
    localStorage.clear();
    client.setQueryData(['v2', 'base'], { planetId: 'p1' });
    client.setQueryData(['v2', 'lessons'], { lessons: LESSON_IDS.map((id, k) => ({ id, state: k === 0 ? state : 'locked', reward: { alloy: 61_000, crystal: 62_000, gems: 2 } })) });
    render(<QueryClientProvider client={client}><ToastProvider><MockBattle fight={{ kind: 'LESSON', id: 'TWO_BATTERIES' }} onRefused={onRefused} onDone={onDone} /></ToastProvider></QueryClientProvider>);
  };
  /** Lined up on that side as the standard line-up stands, and fought to its end. */
  const foughtFrom = async (side: 'S' | 'E') => {
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    chooseSide(live(), side);
    act(() => { scene.onFrame?.([]); });
    fireEvent.click(await screen.findByRole('button', { name: t('base2.battle.fromSide') }, soon));
    const places = formationPlaces(live().fleet, 'STANDARD', 'ATTACK');
    live().fleet.forEach((f, k) => { chooseType(live(), f.ship); placeAt(live(), places[k]!.x, places[k]!.y); });
    act(() => { scene.onFrame?.([]); });
    await waitFor(() => { expect(screen.getByRole('button', { name: t('base2.live.attack') })).toBeEnabled(); }, soon);
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.attack') }));
    const { battle: b } = live();
    while (b && !b.finished) stepBattle(b);
    act(() => { scene.onFrame?.([]); });
  };
  /** The keys under the result, from the top, with their colour: the orange one is what the player most likely wants next. */
  const tones = () => [...document.querySelectorAll('.gk-result__foot button')].map((b) => [/gk-btn--(action|self|hostile|premium)/.exec(b.className)?.[1] ?? 'steel', b.textContent]);
  it('lost, it goes to nobody and can be tried again', async () => {
    open();
    await foughtFrom('S');
    expect(await screen.findByRole('dialog', { name: t('base2.live.defeat') })).toBeInTheDocument();
    expect(tones()).toEqual([['steel', t('base2.mock.back')], ['action', t('base2.mock.again')]]);
    expect(api.v2PassLesson).not.toHaveBeenCalled();
    expect(localStorage.getItem('astera.v2.lessonsWon')).toBeNull();
  });
  /** What beat them may be the side they came from: a second try asks for it anew, over the whole base, and keeps the line-up. */
  it('tried again, it asks for the side anew and keeps the line-up', async () => {
    open();
    await foughtFrom('S');
    const { places } = live();
    fireEvent.click(await screen.findByRole('button', { name: t('base2.mock.again') }));
    await waitFor(() => { expect(live().phase).toBe('SCOUT'); });
    expect(live()).toMatchObject({ step: 'SIDE', places });
    chooseSide(live(), 'E');
    act(() => { scene.onFrame?.([]); });
    fireEvent.click(await screen.findByRole('button', { name: t('base2.battle.fromSide') }, soon));
    expect(live()).toMatchObject({ step: 'FORM', side: 'E', places });
    expect(screen.getByRole('button', { name: t('base2.live.attack') })).toBeEnabled();
  });
  it('won, the server hears the line-up and the orders, nothing of the score', async () => {
    api.v2PassLesson.mockResolvedValue({});
    api.v2Lessons.mockResolvedValue({ lessons: [] });
    open();
    await foughtFrom('E');
    expect(await screen.findByRole('dialog', { name: t('base2.live.victory') })).toBeInTheDocument();
    expect(tones()).toEqual([['steel', t('base2.mock.again')], ['action', t('base2.lessons.take')]]);
    await waitFor(() => { expect(api.v2PassLesson).toHaveBeenCalledOnce(); });
    expect(api.v2PassLesson.mock.calls[0]?.slice(0, 2)).toEqual(['TWO_BATTERIES', { plan: { tick: 0, side: 'E', places: live().places }, commands: [] }]);
    await waitFor(() => { expect(localStorage.getItem('astera.v2.lessonsWon')).toBe('[]'); });
  });
  /** Design audit 2026-12-30 (B2): the end of a chapter names what it paid and what it opened, and the key takes it. */
  it('won first, the result names the reward and the chapter it opened, and leads to them', async () => {
    api.v2PassLesson.mockResolvedValue({});
    api.v2Lessons.mockResolvedValue({ lessons: [] });
    open();
    await foughtFrom('E');
    const result = await screen.findByRole('dialog', { name: t('base2.live.victory') });
    for (const n of ['61,000', '62,000', t('base2.lessons.pays'), t('base2.lessons.opened', { nth: 2, name: t('base2.lessons.items.HAIL.name') })]) expect(result).toHaveTextContent(n);
    fireEvent.click(screen.getByRole('button', { name: t('base2.lessons.take') }));
    expect(onDone).toHaveBeenCalledWith('TWO_BATTERIES');
    expect(bestStars('p1').TWO_BATTERIES).toBeGreaterThan(0);
  });
  it('its reward taken before, a win pays nothing and says nothing of one', async () => {
    open('claimed');
    await foughtFrom('E');
    expect(await screen.findByRole('dialog', { name: t('base2.live.victory') })).not.toHaveTextContent(t('base2.lessons.pays'));
    expect(tones()).toEqual([['steel', t('base2.mock.again')], ['action', t('base2.mock.back')]]);
  });
  /** B3: which chapter this is and what one meets there, while the side is chosen; the line-up needs the field to itself. */
  it('says its name and its situation while the side is chosen', async () => {
    open();
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    const said = t('base2.lessons.items.TWO_BATTERIES.line');
    expect(screen.getByText(said)).toBeInTheDocument();
    expect(screen.getByText(t('base2.lessons.nth', { nth: 1 }))).toBeInTheDocument();
    chooseSide(live(), 'E');
    act(() => { scene.onFrame?.([]); });
    fireEvent.click(await screen.findByRole('button', { name: t('base2.battle.fromSide') }, soon));
    expect(screen.queryByText(said)).toBeNull();
  });
  it('won with the line down, it says the win is kept and keeps it', async () => {
    api.v2PassLesson.mockRejectedValue(new ApiError('UNREACHABLE', '', 0));
    open();
    await foughtFrom('E');
    expect(await screen.findByRole('dialog', { name: t('base2.live.victory') })).toBeInTheDocument();
    expect(await screen.findByText(t('base2.lessons.later'))).toBeInTheDocument();
    expect(localStorage.getItem('astera.v2.lessonsWon')).toContain('TWO_BATTERIES');
  });
  it('won while the server has trouble with the win alone, it says so too', async () => {
    api.v2PassLesson.mockRejectedValue(new ApiError('INTERNAL', '', 500));
    api.v2Lessons.mockResolvedValue({ lessons: [] });
    open();
    await foughtFrom('E');
    expect(await screen.findByText(t('base2.lessons.later'))).toBeInTheDocument();
  });
  it('won and refused, it says so', async () => {
    api.v2PassLesson.mockRejectedValue(new ApiError('LESSON_LOST', '', 409));
    api.v2Lessons.mockResolvedValue({ lessons: [] });
    open();
    await foughtFrom('E');
    expect(await screen.findByText(t('base2.lessons.refused'))).toBeInTheDocument();
    expect(screen.queryByText(t('base2.lessons.later'))).toBeNull();
  });
  it('won again, it stays on the phone', async () => {
    for (const state of ['passed', 'claimed']) {
      open(state);
      await foughtFrom('E');
      expect(await screen.findByRole('dialog', { name: t('base2.live.victory') })).toBeInTheDocument();
      expect(localStorage.getItem('astera.v2.lessonsWon')).toBeNull();
      expect(api.v2PassLesson).not.toHaveBeenCalled();
      cleanup();
      scene.live = null;
    }
  });
});

describe('the raid on the same screen', () => {
  const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Vega', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null, result: null, fleet: fleet.map(({ ship, level, hpLost }) => ({ ship, level, hpLost })) };
  it('still scouts by its own route, on its clock, with what is up for grabs, and turns home when left', async () => {
    api.v2ScoutRaid.mockResolvedValue({ ...raid, status: 'SCOUTING', base: { layout: setup.layout, loot: { ALLOY: 900, CRYSTAL: 0, DEUTERIUM: 0 }, silenced: false } });
    mount(<LiveRaidScreen raid={raid} onRefused={onRefused} onDone={onDone} onHome={onHome} />);
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    expect(api.v2ScoutRaid).toHaveBeenCalledOnce();
    expect(document.querySelector('.v2-battle__clock')).not.toBeNull();
    expect(screen.getByText(t('base2.live.offer'))).toBeInTheDocument();
    await lineUp();
    expect(document.querySelector('[data-spends]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.retreat') }));
    await waitFor(() => { expect(onDone).toHaveBeenCalledOnce(); });
    expect(api.v2AbortRaid).toHaveBeenCalledWith('r1');
    expect(onHome, 'nothing was fought: back where the player stood').not.toHaveBeenCalled();
  });
  it('fought to its end, its result leads to the own base', async () => {
    const base = { layout: setup.layout, loot: { ALLOY: 900, CRYSTAL: 0, DEUTERIUM: 0 }, silenced: false };
    api.v2ScoutRaid.mockResolvedValue({ ...raid, status: 'SCOUTING', base });
    api.v2CommitRaid.mockResolvedValue({ seed: 3, base: battle.base });
    api.v2FinishRaid.mockResolvedValue({ ...raid, status: 'RESOLVED', result: { survivors: [], stars: 0, percent: 5 } });
    mount(<LiveRaidScreen raid={raid} onRefused={onRefused} onDone={onDone} onHome={onHome} />);
    await lineUp();
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.attack') }));
    fireEvent.click(await screen.findByRole('button', { name: t('base2.live.end') }, soon));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: t('base2.live.end') }));
    const card = await screen.findByRole('dialog', { name: t('base2.live.defeat') });
    fireEvent.click(within(card).getByRole('button', { name: t('base2.live.home') }));
    expect(onHome).toHaveBeenCalledOnce();
    expect(onDone).not.toHaveBeenCalled();
  });
});

/** The look ran out while its screen was open (coordinator 2026-12-26): the fleet attacked on its own and the player stays. */
describe('a raid whose look ran out', () => {
  const raid: RaidView = { id: 'r1', missionId: 'x', role: 'ATTACKER', status: 'SCOUTING', planetId: 'p', opponent: 'Vega', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null, result: null, fleet: [...fleet].map(({ modules: _m, ...s }) => s) };
  const looked = { ...raid, scoutMs: 0, base: { layout: setup.layout, loot: nothing, silenced: false } };
  const fought = { ...raid, status: 'ACTIVE', auto: true, seed: 3, battleMs: 200, commands: [{ tick: 0, side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }], base: battle.base };
  const open = () => mount(<LiveRaidScreen raid={raid} onRefused={onRefused} onDone={onDone} onHome={onHome} />);
  beforeEach(() => { localStorage.clear(); });

  it('goes on in the battle the fleet began and says so, with no error and no way back to the base', async () => {
    api.v2ResumeRaid.mockResolvedValueOnce({ ...looked, scoutMs: 165_000 }).mockResolvedValue(fought);
    open();
    await waitFor(() => { expect(live().phase).toBe('LIVE'); }, soon);
    expect(await screen.findByText(t('base2.auto.began'))).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    expect(onRefused).not.toHaveBeenCalled();
    expect(screen.queryByText(t('base2.live.expired'))).toBeNull();
  });
  it('an "Attack" that came too late joins that battle too', async () => {
    api.v2ResumeRaid.mockResolvedValueOnce(looked).mockResolvedValue(fought);
    api.v2CommitRaid.mockRejectedValue(new ApiError('NOT_SCOUTING', '', 409));
    open();
    await lineUp();
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.attack') }));
    expect(await screen.findByText(t('base2.auto.began'))).toBeInTheDocument();
    expect(live().phase).toBe('LIVE');
  });
  it.each([['its look', 'SCOUTING'], ['its battle, joined a moment too late', 'ACTIVE']] as const)('fought to the end while the phone was away (%s), it opens that raid\'s result, not an error', async (_, status) => {
    api.v2ResumeRaid.mockRejectedValue(new ApiError('NOT_ACTIVE', '', 409));
    const seeResult = vi.fn(() => Promise.resolve(true));
    mount(<BaseGameContext.Provider value={{ ...idle, seeResult }}><LiveRaidScreen raid={{ ...raid, status }} onRefused={onRefused} onDone={onDone} onHome={onHome} /></BaseGameContext.Provider>);
    await waitFor(() => { expect(seeResult).toHaveBeenCalledWith('r1'); });
    await waitFor(() => { expect(onDone).toHaveBeenCalledOnce(); });
    expect(onRefused).not.toHaveBeenCalled();
  });
  it('with the switch off the fleet has gone home: the screen says that, as before', async () => {
    api.v2ResumeRaid.mockResolvedValueOnce({ ...looked, scoutMs: 165_000 }).mockRejectedValue(new ApiError('NOT_ACTIVE', '', 409));
    api.v2RaidLog.mockResolvedValue([{ ...raid, status: 'TURNED', aborted: 'EXPIRED', result: { aborted: 'EXPIRED' }, resolvedAt: '2026-12-26T12:00:00.000Z' }]);
    open();
    expect(await screen.findByText(t('base2.live.expired'), {}, soon)).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: t('base2.live.home') })[0]!);
    expect(onHome).toHaveBeenCalledOnce();
  });
});
