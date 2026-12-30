import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DOME } from '@astera/rules/siege2d';
import i18n from '../src/i18n/index.js';
import { BANNER_MS, BattleResult, STAR_STEP_MS, starRate } from '../src/game-ui/index.js';
import { haptic } from '../src/lib/haptics.js';
import { playSound } from '../src/lib/sound.js';
import { BattleHud, type BattleHudProps } from '../src/v2base/BattleHud.js';
import { battleHaptic } from '../src/v2base/battleHaptics.js';
import { FIELD_WON_MS, StarBanner, starWon, useSiegeOpening } from '../src/v2base/battleMoments.js';
import { battleCues } from '../src/v2base/battleSound.js';
import { LAST_KILL, SlowMotion, lastKill } from '../src/v2base/battleTime.js';
import { DOME_HIT_S, domeStrike } from '../src/v2base/domeHits.js';
import { motesOf, shakeOf } from '../src/v2base/siegeFx.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * THE BIG MOMENTS (owner 2026-12-22, stage 3; GF-05, AU-04, UI-08): the last kill plays slowly, the field won is told
 * before the siege opens, a star won lands in the score, the Command Center goes down in a chain of blasts, and a
 * Guardian's dome is a thin edge until it is struck.
 */
vi.mock('../src/lib/sound.js', async (real) => ({ ...await real<object>(), playSound: vi.fn() }));
vi.mock('../src/lib/haptics.js', async (real) => ({ ...await real<object>(), haptic: vi.fn() }));
beforeEach(() => { vi.mocked(playSound).mockClear(); vi.mocked(haptic).mockClear(); });
afterEach(() => { vi.useRealTimers(); });

const moment = (over: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'BLOW', by: 'SWARM', from: 0, x0: 10, y0: 10, x1: 13, y1: 14, ...over });
const loss = moment({ kind: 'LOSS', by: 'HUNTER', foe: true });

describe('the last kill plays slowly (presentation only)', () => {
  const run = (slow: SlowMotion, seconds: number, fps = 60) => {
    let shown = 0, most = 0;
    for (let i = 0; i < Math.round(seconds * fps); i++) { shown += slow.rate(1 / fps) / fps; most = Math.max(most, slow.lag); }
    return { shown, most };
  };

  it('runs at the battle\'s own pace until it is asked for', () => {
    const slow = new SlowMotion();
    expect(slow.rate(1 / 60)).toBe(1);
    expect(slow.lag).toBe(0);
  });

  it('slows for half a second, falls at most 0.4 s behind the server, then runs it in and is on time again', () => {
    for (const fps of [20, 60, 120]) {
      const slow = new SlowMotion();
      slow.start();
      const during = run(slow, LAST_KILL.seconds, fps);
      expect(during.shown, String(fps)).toBeLessThan(LAST_KILL.seconds * 0.45);
      expect(during.most, String(fps)).toBeLessThanOrEqual(0.4);
      expect(run(slow, 2, fps).most, 'never falls further back').toBeLessThanOrEqual(0.4);
      expect(slow.lag, String(fps)).toBe(0);
      expect(slow.rate(1 / fps)).toBe(1);
    }
  });

  it('never runs the picture backwards or ahead of the clock, whatever the frame', () => {
    const slow = new SlowMotion();
    slow.start();
    for (const delta of [0.25, 0.001, 0.25, 0.25, 0.1, 0.25, 0.25, 0.25, 0.25]) {
      expect(slow.rate(delta)).toBeGreaterThan(0);
      expect(slow.lag).toBeGreaterThanOrEqual(0);
      expect(slow.lag).toBeLessThanOrEqual(0.4);
    }
  });

  it('is the kill that ends the field or the battle; not one before it, nor a battle ended by the clock or by leaving', () => {
    expect(lastKill('FIELD', { phase: 'SIEGE', finished: false }, [loss])).toBe(true);
    expect(lastKill('FIELD', { phase: 'FIELD', finished: true }, [loss])).toBe(true);
    expect(lastKill('SIEGE', { phase: 'SIEGE', finished: true }, [moment({ kind: 'FALL', by: 'VAULT' })])).toBe(true);
    expect(lastKill('FIELD', { phase: 'FIELD', finished: false }, [loss])).toBe(false);
    expect(lastKill('SIEGE', { phase: 'SIEGE', finished: false }, [loss])).toBe(false);
    expect(lastKill('SIEGE', { phase: 'SIEGE', finished: true }, [moment({})])).toBe(false);
  });
});

describe('the field won, then the siege', () => {
  const field = { ships: [{ team: 'ATTACK' as const }, { team: 'DEFENSE' as const }] };
  const opening = () => {
    const shoot = vi.fn();
    const view = renderHook(() => useSiegeOpening(shoot));
    return { shoot, view };
  };

  /** Owner 2026-12-31: the wait on the empty field hid the cargo rocket's landing. */
  it('the camera leaves for the base at once, once, while the win is told; then the siege is named', () => {
    vi.useFakeTimers();
    const { shoot, view } = opening();
    act(() => { view.result.current.observe({ phase: 'FIELD', tick: 900, siegeAt: -1, field }); });
    expect(view.result.current.word).toBeNull();
    act(() => { view.result.current.observe({ phase: 'SIEGE', tick: 1000, siegeAt: 1000, field }); });
    expect(view.result.current.word?.key).toBe('fieldWon');
    expect(playSound).toHaveBeenCalledWith('fieldWon', expect.anything());
    expect(haptic).toHaveBeenCalledWith('commit');
    expect(shoot.mock.calls).toEqual([['SIEGE']]);
    act(() => { vi.advanceTimersByTime(FIELD_WON_MS + 1); });
    expect(view.result.current.word?.key).toBe('siege');
    act(() => { view.result.current.observe({ phase: 'SIEGE', tick: 1100, siegeAt: 1000, field }); vi.advanceTimersByTime(5000); });
    expect(shoot).toHaveBeenCalledTimes(1);
  });

  it('come back to a siege under way, the camera goes there at once and nothing is celebrated again', () => {
    vi.useFakeTimers();
    const { shoot, view } = opening();
    act(() => { view.result.current.observe({ phase: 'SIEGE', tick: 1400, siegeAt: 1000, field }); });
    expect(shoot.mock.calls).toEqual([['SIEGE']]);
    expect(view.result.current.word?.key).toBe('siege');
    expect(playSound).not.toHaveBeenCalled();
  });

  /** Owner 2026-12-31: with nobody to meet it the camera went to the siege, back to the field and to the siege again. */
  it('nobody stood on the field: the siege is named at once and no win is told', () => {
    vi.useFakeTimers();
    const { shoot, view } = opening();
    act(() => { view.result.current.observe({ phase: 'SIEGE', tick: 1, siegeAt: 1, field: { ships: [{ team: 'ATTACK' }] } }); });
    expect(shoot.mock.calls).toEqual([['SIEGE']]);
    expect(view.result.current.word?.key).toBe('siege');
    expect(playSound).not.toHaveBeenCalled();
  });
});

describe('a star won', () => {
  it('says what won it: half the base, its Command Center, all of it', () => {
    expect(starWon({ percent: 48, stars: 0 }, { percent: 51, stars: 1 })).toBe('starHalf');
    expect(starWon({ percent: 30, stars: 0 }, { percent: 34, stars: 1 })).toBe('starCore');
    expect(starWon({ percent: 60, stars: 1 }, { percent: 64, stars: 2 })).toBe('starCore');
    expect(starWon({ percent: 48, stars: 0 }, { percent: 52, stars: 2 })).toBe('starCore');
    expect(starWon({ percent: 97, stars: 2 }, { percent: 100, stars: 3 })).toBe('starAll');
    expect(starWon({ percent: 51, stars: 1 }, { percent: 55, stars: 1 })).toBeNull();
  });

  it('rings higher with each star (AU-04)', () => {
    expect(starRate(1)).toBe(1);
    expect(starRate(2)).toBeGreaterThan(1.05);
    expect(starRate(3)).toBeGreaterThan(starRate(2));
    expect(starRate(3)).toBeLessThan(1.4);
  });

  const hud = (score: { percent: number; stars: number }): BattleHudProps => ({
    clock: null, score, haul: null, tray: [], selected: null, onSelect: () => undefined, word: null, hint: null, out: null,
  });
  /** The battle's screen as every screen shows it: its HUD, and the star's banner over it. */
  const Battle = (p: BattleHudProps) => <><BattleHud {...p} /><StarBanner score={p.score} /></>;
  const lit = () => document.querySelectorAll('.gk-score [data-earned="true"]').length;

  it('stands large over the battle with its reason, then the score takes it', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Battle {...hud({ percent: 40, stars: 0 })} />);
    expect(document.querySelector('.gk-warbanner')).toBeNull();
    rerender(<Battle {...hud({ percent: 52, stars: 1 })} />);
    expect(screen.getByText(i18n.t('base2.battle.starHalf'))).toBeInTheDocument();
    expect(document.querySelector('.gk-warbanner__star')).not.toBeNull();
    expect(lit(), 'the score waits for the star to land').toBe(0);
    // What is read aloud never waits.
    expect(screen.getByRole('img', { name: /1/ })).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(BANNER_MS + 50); });
    expect(lit()).toBe(1);
    expect(document.querySelector('.gk-warbanner')).toBeNull();
  });

  it('a battle come back to with its stars shows them in the score at once', () => {
    render(<Battle {...hud({ percent: 70, stars: 2 })} />);
    expect(document.querySelector('.gk-warbanner')).toBeNull();
    expect(lit()).toBe(2);
  });

  it('two stars close together: the second takes the first one\'s place and none is lost', () => {
    vi.useFakeTimers();
    const { rerender } = render(<Battle {...hud({ percent: 40, stars: 0 })} />);
    rerender(<Battle {...hud({ percent: 52, stars: 1 })} />);
    act(() => { vi.advanceTimersByTime(300); });
    rerender(<Battle {...hud({ percent: 55, stars: 2 })} />);
    expect(screen.getByText(i18n.t('base2.battle.starCore'))).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(BANNER_MS + 50); });
    expect(lit()).toBe(2);
  });

  it('at the end the stars are stamped in one by one, each higher', () => {
    vi.useFakeTimers();
    render(<BattleResult tone="win" title="t" stars={3} starsLabel="3" rows={[]} action={{ label: 'ok', onPress: () => undefined }} />);
    act(() => { vi.advanceTimersByTime(250 + 3 * STAR_STEP_MS); });
    const rates = vi.mocked(playSound).mock.calls.filter(([cue]) => cue === 'starWon').map(([, o]) => o?.rate ?? 1);
    expect(rates).toEqual([1, 2, 3].map(starRate));
  });

  it('every word of the moments is there in every language', async () => {
    for (const lng of ['en', 'tr', 'de', 'es', 'fr', 'ja']) {
      const { base2 } = await import(`../src/i18n/locales/${lng}/base2.ts`) as { base2: { battle: Record<string, string> } };
      for (const key of ['fieldWon', 'starHalf', 'starCore', 'starAll']) expect(base2.battle[key], `${lng} ${key}`).toBeTruthy();
    }
  });
});

describe('the Command Center falls', () => {
  const core = moment({ kind: 'FALL', by: 'COMMAND_CENTER', size: 4 });
  const other = moment({ kind: 'FALL', by: 'VAULT', size: 4 });

  it('goes up in a chain: blast after blast for a second, where another building goes in one', () => {
    const blasts = (m: SiegeMoment) => motesOf(m, () => undefined).filter((x) => x.art === 'BOOM').map((x) => x.delay);
    expect(blasts(core).length).toBeGreaterThan(blasts(other).length);
    expect(Math.max(...blasts(core))).toBeGreaterThan(0.6);
    expect(Math.max(...blasts(core))).toBeLessThan(1.1);
    expect(shakeOf(core)).toBeGreaterThan(shakeOf(other));
  });

  it('is heard as the chain it is: the deep blast, then two more behind it', () => {
    const cues = battleCues([core], () => 0);
    expect(cues.map((c) => c.cue)).toEqual(['boomBig', 'boomHeavy', 'boomShip']);
    expect(cues[1]!.delay).toBeGreaterThan(0.25);
    expect(cues[2]!.delay).toBeGreaterThan(cues[1]!.delay!);
    expect(battleCues([other], () => 0)).toHaveLength(1);
  });

  it('is felt as the same chain, harder than any other fall', () => {
    expect(battleHaptic([core], Infinity)).toBe('quake');
    expect(battleHaptic([other], Infinity)).toBe('tap');
  });
});

describe('a Guardian\'s dome lights where it is struck', () => {
  const dome = { x: 20, y: 20, dome: DOME.radius };

  it('is dark until a shot stops on it, then its plates there light and go out', () => {
    expect(domeStrike([], dome, 5)).toBeNull();
    const hits = [{ x: 20 + DOME.radius, y: 20, at: 5 }];
    const now = domeStrike(hits, dome, 5)!;
    expect(now.x).toBeCloseTo(1, 6);
    expect(now.z).toBeCloseTo(0, 6);
    expect(now.power).toBe(1);
    expect(domeStrike(hits, dome, 5 + DOME_HIT_S / 2)!.power).toBeLessThan(0.8);
    expect(domeStrike(hits, dome, 5 + DOME_HIT_S + 0.001)).toBeNull();
  });

  it('waits for the round to arrive, and a hit on another dome is not its own', () => {
    expect(domeStrike([{ x: 20 + DOME.radius, y: 20, at: 5.2 }], dome, 5)).toBeNull();
    expect(domeStrike([{ x: 60, y: 20, at: 5 }], dome, 5)).toBeNull();
  });
});
