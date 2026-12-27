import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { challengeFleet, challengeOf, formationPlaces, type ChallengePick } from '@astera/rules/siege2d';
import { ApiError } from '../src/api/client.js';
import type { ChallengeView, RaidView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import type { MockFight } from '../src/v2base/baseGame.js';
import { chooseSide, placeAt, type LiveRaid } from '../src/v2base/liveRaid.js';

/**
 * A BATTLE WITH NOTHING AT STAKE ON THE RAID'S OWN SCREEN (C3 item 2). The scene is not drawn here: the session it is
 * handed is played by hand, and the screen's own keys and words are what is looked at.
 */
const api = vi.hoisted(() => ({
  clanBadge: vi.fn(() => Promise.resolve({ membership: null })), skins: vi.fn((): Promise<{ clanFlagId: string | null }> => Promise.resolve({ clanFlagId: null })), v2Base: vi.fn(() => Promise.reject(new Error('no base'))),
  v2ScoutRaid: vi.fn(), v2AbortRaid: vi.fn(() => Promise.resolve({})), v2Challenge: vi.fn(), v2StartChallenge: vi.fn(), v2OpenFriendly: vi.fn(), v2FinishMock: vi.fn(),
}));
const scene = vi.hoisted((): { live: unknown; flag?: string | null; onFrame: null | ((moments: readonly never[]) => void) } => ({ live: null, onFrame: null }));
vi.mock('../src/api/context.js', () => ({ useApi: () => api }));
vi.mock('../src/v2base/BaseScene.js', () => ({ BaseScene: ({ children }: { children?: ReactNode }) => <>{children}</> }));
vi.mock('../src/v2base/SiegeLayer.js', () => ({ SiegeLayer: (p: { live: LiveRaid; clanFlag?: string | null; onFrame: (moments: readonly never[]) => void }) => { scene.live = p.live; scene.flag = p.clanFlag; scene.onFrame = p.onFrame; return null; } }));
vi.mock('../src/v2base/PracticeBattleCoach.js', () => ({ BattleTargetProjector: () => null, PracticeBattleCoach: ({ phase }: { phase: string | null }) => <p>{`coach ${String(phase)}`}</p> }));
vi.mock('../src/v2base/formationDrag.js', async (original) => ({ ...(await original<object>()), BattleDropProjector: () => null, FormationDragGhost: () => null }));
vi.mock('../src/lib/battleMusic.js', async (original) => ({ ...(await original<object>()), useBattleMusic: () => undefined }));
vi.mock('../src/v2base/sceneReady.js', () => ({ ScenePending: () => null, ArrivalCurtain: () => null }));
vi.mock('../src/v2base/useLiftoffHold.js', () => ({ useLiftoffHold: (over: boolean) => over }));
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
const t = i18n.getFixedT('en');
const live = (): LiveRaid => scene.live as LiveRaid;
const onDone = vi.fn(), onRefused = vi.fn();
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
    expect(within(card).queryByRole('button', { name: t('base2.live.refit') })).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: t('base2.mock.back') }));
    expect(onDone).toHaveBeenCalledOnce();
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
    fireEvent.click(await screen.findByRole('button', { name: t('base2.mock.again') }));
    await waitFor(() => { expect(live().phase).toBe('SCOUT'); });
    expect(live()).toMatchObject({ step: 'FORM', side, fleet: flown, places });
    expect(screen.getByRole('button', { name: t('base2.live.attack') })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: t('base2.mock.back') }));
    expect(onDone).toHaveBeenCalledOnce();
    for (const [name, call] of Object.entries(api)) if (name !== 'clanBadge' && name !== 'skins') expect(call, name).not.toHaveBeenCalled();
  });
});

describe('the raid on the same screen', () => {
  const raid: RaidView = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'ORBIT_READY', planetId: 'p1', opponent: 'Vega', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null, result: null, fleet: fleet.map(({ ship, level, hpLost }) => ({ ship, level, hpLost })) };
  it('still scouts by its own route, on its clock, with what is up for grabs, and turns home when left', async () => {
    api.v2ScoutRaid.mockResolvedValue({ ...raid, status: 'SCOUTING', base: { layout: setup.layout, loot: { ALLOY: 900, CRYSTAL: 0, DEUTERIUM: 0 }, silenced: false } });
    mount(<LiveRaidScreen raid={raid} onRefused={onRefused} onDone={onDone} />);
    await waitFor(() => { expect(scene.live).not.toBeNull(); });
    expect(api.v2ScoutRaid).toHaveBeenCalledOnce();
    expect(document.querySelector('.v2-battle__clock')).not.toBeNull();
    expect(screen.getByText(t('base2.live.offer'))).toBeInTheDocument();
    await lineUp();
    expect(document.querySelector('[data-spends]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.retreat') }));
    await waitFor(() => { expect(onDone).toHaveBeenCalledOnce(); });
    expect(api.v2AbortRaid).toHaveBeenCalledWith('r1');
  });
});
