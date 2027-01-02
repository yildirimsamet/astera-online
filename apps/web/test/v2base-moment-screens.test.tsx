import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BATTLE_ENGINE, sampleKm5Base } from '@astera/rules/siege2d';
import type { RaidLogEntry, ReplayView } from '../src/api/v2Schemas.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';
import type { LiveRaid } from '../src/v2base/liveRaid.js';
import type { Moment } from '../src/v2base/replayMoment.js';

/**
 * THE KEY TO THE BREAKING MOMENT (v2 growth phase 5): it lies in the result's own line and opens the battle four seconds before.
 * The replay tells it slowly, marked, in one line of facts, and lets it be seen again.
 */
interface Drawn { live: LiveRaid; speed: number; wound?: boolean; moment?: Moment | null; clanFlag?: string | null; onFrame: (m: []) => void }
const scene = vi.hoisted(() => ({ drawn: null as Drawn | null, warm: true, awake: true }));
vi.mock('../src/v2base/BaseScene.js', async () => {
  const { useEffect } = await import('react');
  return { BaseScene: ({ children, onWarm, awake = true }: { children: ReactNode; onWarm?: () => void; awake?: boolean }) => { scene.awake = awake; useEffect(() => { if (scene.warm) onWarm?.(); }, [onWarm]); return children; } };
});
vi.mock('../src/v2base/SiegeLayer.js', () => ({ SiegeLayer: (p: Drawn) => { scene.drawn = p; return null; } }));
const mockApi = vi.hoisted(() => ({ v2Base: vi.fn(), v2Replay: vi.fn(), v2MockReplay: vi.fn(), skins: vi.fn() }));
vi.mock('../src/api/context.js', () => ({ useApi: () => mockApi }));
const { RaidEnd } = await import('../src/v2base/RaidEnd.js');
const { AutoRaidEnd } = await import('../src/v2base/AutoRaidEnd.js');
const { ReplayScreen } = await import('../src/v2base/ReplayScreen.js');
const { advanceLive } = await import('../src/v2base/liveRaid.js');

const t = i18n.getFixedT('en');
const story = (over: object = {}) => ({ top: null, blocked: 0, deflected: 0, shrapnel: 0, moment: { tick: 1080, team: 'ATTACK' as const, ship: null, lost: 6, overload: false, by: 'MORTAR' as const, ...over } });
const end = (stars: number, lost: number, node: Partial<Parameters<typeof RaidEnd>[0]> = {}) => render(
  <RaidEnd outcome={{ win: stars > 0, stars, percent: 40, commandCenterDestroyed: stars > 0, ccDamagePct: stars > 0 ? 100 : 0, loot: [], trophies: 0, quit: false, fieldOnly: false }} fleet={[{ ship: 'SNIPER', used: 10, lost }]} story={story()} onWatchMoment={onWatch} onDone={vi.fn()} {...node} />);
const onWatch = vi.fn();
const line = () => screen.getByRole('button', { name: /^Watch: 0:36/ });

const replay = (over: Partial<ReplayView> = {}): ReplayView => ({
  formation: 'STANDARD', engineVersion: BATTLE_ENGINE, replayable: true, status: 'RESOLVED', targetName: 'Vega', silenced: false, result: { stars: 0, percent: 20, ticks: 5400 },
  seed: 7, layout: sampleKm5Base(), garrisons: [], fleet: Array.from({ length: 12 }, () => ({ ship: 'SNIPER' as const, level: 1, hpLost: 0 })),
  commands: [{ tick: 0, side: 'S', places: Array.from({ length: 12 }, (_, i) => ({ x: 4 + i * 2, y: 30 })) }], ...over,
});
const show = (node: ReactNode, view: ReplayView = replay(), client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })) => {
  mockApi.v2Replay.mockResolvedValue(view);
  mockApi.v2MockReplay.mockResolvedValue(view);
  mockApi.v2Base.mockRejectedValue(new Error('none'));
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
};
const again = () => screen.findByRole('button', { name: t('base2.log.moment.key') }, { timeout: 5000 });
const play = (ticks: number) => { act(() => { for (let i = 0; i < ticks; i++) { advanceLive(scene.drawn!.live, 1000 / 30 + 1e-6); scene.drawn!.onFrame([]); } }); };
const tick = () => scene.drawn!.live.battle!.tick;

beforeEach(() => { vi.clearAllMocks(); mockApi.skins.mockResolvedValue({ clanFlagId: 'flag-tiger' }); scene.drawn = null; scene.warm = true; });
afterEach(cleanup);

describe('the result', () => {
  it('a lost raid: the moment is a key inside its own line, standing out, with what felled the most', () => {
    end(0, 10);
    expect(line()).toHaveTextContent(`0:36 · You lost 6 ships in 3 seconds · ${t('base2.log.moment.most', { name: 'Plasma Mortar' })}`);
    expect(line()).toHaveAttribute('data-strong');
    expect(within(screen.getByRole('list', { name: t('base2.live.storyTitle') })).getAllByRole('button')).toEqual([line()]);
    fireEvent.click(line());
    expect(onWatch).toHaveBeenCalledOnce();
  });
  it('is the one line told until the heading is pressed, and the first of them then', () => {
    end(0, 10, { story: { ...story(), top: { ship: 'SNIPER', amount: 900 }, blocked: 4 } });
    const told = () => within(screen.getByRole('list', { name: t('base2.live.storyTitle') })).getAllByRole('listitem');
    expect(told()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: t('base2.live.storyTitle') }));
    expect(told()).toHaveLength(3);
    expect(told()[0]).toContainElement(line());
  });
  it('a won raid that cost half the fleet stands out too; one that cost less is plain and still opens', () => {
    end(2, 5);
    expect(line()).toHaveAttribute('data-strong');
    cleanup();
    end(2, 4);
    expect(line()).not.toHaveAttribute('data-strong');
    fireEvent.click(line());
    expect(onWatch).toHaveBeenCalledOnce();
  });
  it('no moment, or one that cannot be watched: no key', () => {
    end(0, 1, { story: { ...story(), moment: null } });
    expect(screen.queryByRole('button', { name: /^Watch/ })).toBeNull();
    cleanup();
    end(0, 10, { onWatchMoment: undefined });
    expect(screen.queryByRole('button', { name: /^Watch/ })).toBeNull();
    expect(screen.getByText(/^0:36 · You lost 6 ships/)).toBeInTheDocument();
  });
});

const entry: RaidLogEntry = { id: 'r1', missionId: 'm1', role: 'ATTACKER', status: 'RESOLVED', planetId: 'p1', opponent: 'Vega', arrivesAt: '', orbitExpiresAt: '', busy: false, aborted: null,
  auto: true, resolvedAt: new Date().toISOString(), lost: { SNIPER: 12 }, result: { stars: 0, percent: 20, trophies: -5, ticks: 5400, survivors: [] } };
describe('the result of an attack the fleet made on its own', () => {
  const card = (view?: ReplayView) => show(<AutoRaidEnd entry={entry} onWatch={onWatch} onWatchMoment={onWatch} onDone={vi.fn()} />, view);
  it('finds the moment behind the card and gives the same key', async () => {
    card();
    fireEvent.click(await screen.findByRole('button', { name: /^Watch: \d:\d\d · You lost/ }, { timeout: 5000 }));
    expect(onWatch).toHaveBeenCalledOnce();
  });
  it('an older engine’s battle has none', async () => {
    card(replay({ replayable: false }));
    await waitFor(() => { expect(mockApi.v2Replay).toHaveBeenCalled(); });
    await act(() => new Promise((done) => { setTimeout(done, 50); }));
    expect(screen.queryByRole('button', { name: /^Watch: / })).toBeNull();
  });
});

describe('the replay', () => {
  it('opens on the moment behind the loading screen, tells it at half speed with its marks and its line, then goes on', async () => {
    show(<ReplayScreen raidId="r1" from="MOMENT" viewer="ATTACK" onClose={vi.fn()} />);
    expect(document.querySelector('[data-loading-screen]')).not.toBeNull();
    await again();
    const { moment } = scene.drawn!.moment!;
    expect(scene.drawn!.wound).toBe(true);
    expect(tick()).toBe(moment.tick - 120);
    await waitFor(() => { expect(scene.drawn!.speed).toBe(1); });
    expect(screen.queryByText(/You lost \d+ .* in 3 seconds/)).toBeNull();
    play(120);
    expect(scene.drawn!.speed).toBe(0.5);
    expect(screen.getByText(new RegExp(`^You lost ${String(moment.lost)} .* in 3 seconds · `))).toBeInTheDocument();
    play(90);
    expect(scene.drawn!.speed).toBe(1);
    expect(screen.queryByText(/in 3 seconds/)).toBeNull();
  });

  it('from the log it opens at the start, with the way to the moment and back in its own keys', async () => {
    show(<ReplayScreen raidId="r1" viewer="ATTACK" onClose={vi.fn()} />);
    const key = await again();
    expect(tick()).toBe(0);
    expect(scene.drawn!.moment).toBeNull();
    fireEvent.click(key);
    await waitFor(() => { expect(tick()).toBeGreaterThan(0); });
    const opened = tick();
    play(30);
    fireEvent.click(await again());
    await waitFor(() => { expect(tick()).toBe(opened); });
    fireEvent.click(screen.getByRole('button', { name: t('base2.log.moment.start') }));
    await waitFor(() => { expect(tick()).toBe(0); });
    expect(scene.drawn!.moment).toBeNull();
  });

  it('the picture behind the loading screen is not drawn while the phone winds to the moment', async () => {
    show(<ReplayScreen raidId="r1" viewer="ATTACK" onClose={vi.fn()} />);
    const key = await again();
    expect(scene.awake).toBe(true);
    fireEvent.click(key);
    expect(scene.awake).toBe(false);
    await waitFor(() => { expect(tick()).toBeGreaterThan(0); });
    expect(scene.awake).toBe(true);
  });

  it('nothing moves until the scene is there', async () => {
    scene.warm = false;
    show(<ReplayScreen raidId="r1" from="MOMENT" viewer="ATTACK" onClose={vi.fn()} />);
    await waitFor(() => { expect(scene.drawn).not.toBeNull(); }, { timeout: 5000 });
    expect(scene.drawn!.speed).toBe(0);
    expect(document.querySelector('[data-loading-screen]')).not.toBeNull();
  });

  it('says whose ships they were to the one attacked, and to one who only looks on', async () => {
    show(<ReplayScreen raidId="r1" from="MOMENT" viewer="DEFENSE" onClose={vi.fn()} />);
    await again();
    play(120);
    expect(screen.getByText(/^The enemy lost \d+ .* in 3 seconds/)).toBeInTheDocument();
    cleanup();
    show(<ReplayScreen raidId="r1" mock from="MOMENT" onClose={vi.fn()} />);
    await again();
    play(120);
    expect(screen.getByText(/^The attacker lost \d+ .* in 3 seconds/)).toBeInTheDocument();
  });

  it('the raider sees their clan flag beside the rocket, as in the battle; nobody else is shown one of their own', async () => {
    show(<ReplayScreen raidId="r1" from="MOMENT" viewer="ATTACK" onClose={vi.fn()} />);
    await again();
    await waitFor(() => { expect(scene.drawn!.clanFlag).toBe('flag-tiger'); });
    for (const viewer of ['DEFENSE', null] as const) {
      cleanup();
      show(<ReplayScreen raidId="r1" from="MOMENT" viewer={viewer} onClose={vi.fn()} />);
      await again();
      await waitFor(() => { expect(mockApi.skins).toHaveBeenCalled(); });
      expect(scene.drawn!.clanFlag, String(viewer)).toBeNull();
    }
  });

  it('a battle given up ends where it was given up', async () => {
    show(<ReplayScreen raidId="r1" viewer="ATTACK" onClose={vi.fn()} />, replay({ result: { stars: 0, percent: 0, ticks: 100 } }));
    await waitFor(() => { expect(scene.drawn).not.toBeNull(); }, { timeout: 5000 });
    expect(screen.queryByRole('button', { name: t('base2.log.moment.key') })).toBeNull();
    play(101);
    expect(scene.drawn!.live.battle!.finished).toBe(true);
    expect(tick()).toBe(100);
  });

  it('an older engine’s battle keeps its note and has no key', async () => {
    show(<ReplayScreen raidId="r1" from="MOMENT" onClose={vi.fn()} />, replay({ replayable: false }));
    expect(await screen.findByText(t('base2.log.oldEngine'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('base2.log.moment.key') })).toBeNull();
  });
});

describe('the words', () => {
  it.each(LANGUAGES)('are there in %s, and none of them judges or advises', async (lng) => {
    await i18n.loadLanguages(lng); // All but English and Turkish load on demand; unloaded, the fallback would answer.
    const say = i18n.getFixedT(lng), en = i18n.getFixedT('en');
    for (const k of ['key', 'start', 'back', 'lost', 'killed', 'raiderLost', 'baseLost', 'most'] as const) {
      const words = say(`base2.log.moment.${k}`, { count: 6, ship: 'X', name: 'Y' });
      expect(words).not.toContain('base2.');
      if (lng !== 'en') expect(words).not.toBe(en(`base2.log.moment.${k}`, { count: 6, ship: 'X', name: 'Y' }));
    }
  });
});
