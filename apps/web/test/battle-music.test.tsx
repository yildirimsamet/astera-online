import { act, cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BATTLE_FADE_MS, BATTLE_MUSIC, raidMusic, useBattleMusic, type BattleTrack } from '../src/lib/battleMusic.js';
import { DEFAULT_MUSIC_VOLUME, selectTrack, setMusicEnabled, setMusicVolume, useAmbientMusic } from '../src/lib/music.js';

/**
 * THE BATTLE HAS ITS OWN SCORE (owner 2026-12-21): `war-prepare` while the commander picks a side and lines the fleet
 * up, `in-war` once the fight starts. The ambient playlist is silent for the whole battle and comes back after it;
 * the player's music switch and volume still rule.
 *
 * jsdom has no media stack, so the element is stubbed at the prototype (as in `music.test.tsx`), and each call is
 * recorded with the file the element held, which is how ambient and battle are told apart.
 */
let hidden = false;
const played: string[] = [];
const paused: string[] = [];
const file = (el: HTMLMediaElement): string => el.getAttribute('src') ?? '';
const battleEls: HTMLMediaElement[] = [];
const lastBattle = (): HTMLMediaElement | undefined => battleEls.at(-1);

beforeEach(() => {
  setMusicEnabled(true);
  setMusicVolume(DEFAULT_MUSIC_VOLUME);
  selectTrack(0);
  hidden = false;
  played.length = 0;
  paused.length = 0;
  battleEls.length = 0;
  vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    played.push(file(this));
    if (file(this).includes('/battle/')) battleEls.push(this);
    return Promise.resolve();
  });
  vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) { paused.push(file(this)); });
  vi.spyOn(window.HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const Ambient = () => { useAmbientMusic(); return null; };
const Battle = ({ track }: { track: BattleTrack }) => { useBattleMusic(track); return null; };
const flush = () => act(async () => { await Promise.resolve(); });

describe('the battle score', () => {
  it('plays the prepare track over the line-up and the war track once the fight starts, looping', async () => {
    const view = render(<Battle track="PREPARE" />);
    await flush();
    expect(played.at(-1)).toBe(BATTLE_MUSIC.PREPARE);
    expect(lastBattle()?.loop).toBe(true);
    view.rerender(<Battle track="WAR" />);
    await flush();
    expect(played.at(-1)).toBe(BATTLE_MUSIC.WAR);
    expect(lastBattle()?.loop).toBe(true);
  });

  it('fades from the line-up into the fight: both play for a second, then only the war track (owner 2026-12-21)', async () => {
    vi.useFakeTimers();
    try {
      setMusicVolume(0.6);
      const view = render(<Battle track="PREPARE" />);
      const prepare = lastBattle();
      expect(prepare?.volume).toBeCloseTo(0.6);
      view.rerender(<Battle track="WAR" />);
      const war = lastBattle();
      expect(war).not.toBe(prepare);
      expect(war?.volume).toBe(0);
      expect(paused).not.toContain(BATTLE_MUSIC.PREPARE);
      await act(() => vi.advanceTimersByTimeAsync(BATTLE_FADE_MS / 2));
      expect(war!.volume).toBeGreaterThan(0.2);
      expect(war!.volume).toBeLessThan(0.6);
      expect(prepare!.volume).toBeGreaterThan(0.2);
      expect(prepare!.volume).toBeLessThan(0.6);
      await act(() => vi.advanceTimersByTimeAsync(BATTLE_FADE_MS));
      expect(war!.volume).toBeCloseTo(0.6);
      expect(paused).toContain(BATTLE_MUSIC.PREPARE);
      expect(prepare!.getAttribute('src')).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it('takes its second by the clock, however few ticks a busy phone lets through', async () => {
    vi.useFakeTimers();
    try {
      setMusicVolume(0.6);
      const view = render(<Battle track="PREPARE" />);
      view.rerender(<Battle track="WAR" />);
      const war = lastBattle();
      // The opening of a battle blocks the page: two seconds go by, and one tick.
      vi.setSystemTime(Date.now() + 2 * BATTLE_FADE_MS);
      await act(() => vi.advanceTimersByTimeAsync(50));
      expect(war!.volume).toBeCloseTo(0.6);
      expect(paused).toContain(BATTLE_MUSIC.PREPARE);
    } finally { vi.useRealTimers(); }
  });

  it('stops both tracks when the battle closes in the middle of the fade', async () => {
    const view = render(<Battle track="PREPARE" />);
    await flush();
    view.rerender(<Battle track="WAR" />);
    await flush();
    view.unmount();
    expect(paused).toEqual(expect.arrayContaining([BATTLE_MUSIC.PREPARE, BATTLE_MUSIC.WAR]));
    expect(battleEls.every((el) => el.getAttribute('src') === null)).toBe(true);
  });

  it('silences the ambient playlist for the battle and hands the speakers back after it', async () => {
    render(<Ambient />);
    await flush();
    expect(played.filter((f) => f.includes('background-musics'))).toHaveLength(1);
    const battle = render(<Battle track="PREPARE" />);
    await flush();
    expect(paused.some((f) => f.includes('background-musics'))).toBe(true);
    battle.unmount();
    await flush();
    expect(played.filter((f) => f.includes('background-musics'))).toHaveLength(2);
  });

  it('obeys the music switch and volume, and stops while the app is in the background', async () => {
    setMusicVolume(0.2);
    render(<Battle track="WAR" />);
    await flush();
    expect(lastBattle()?.volume).toBeCloseTo(0.2);
    act(() => { setMusicVolume(0.5); });
    expect(lastBattle()?.volume).toBeCloseTo(0.5);
    act(() => { setMusicEnabled(false); });
    expect(paused.at(-1)).toBe(BATTLE_MUSIC.WAR);
    const before = played.length;
    act(() => { hidden = true; document.dispatchEvent(new Event('visibilitychange')); });
    act(() => { hidden = false; document.dispatchEvent(new Event('visibilitychange')); });
    await flush();
    expect(played.length).toBe(before);
    act(() => { setMusicEnabled(true); });
    await flush();
    expect(played.at(-1)).toBe(BATTLE_MUSIC.WAR);
  });

  it('never plays when the music is off from the start', async () => {
    setMusicEnabled(false);
    render(<Battle track="PREPARE" />);
    await flush();
    expect(played).toEqual([]);
  });

  it('maps a live raid’s phases: the line-up is PREPARE, the fight and its end are WAR', () => {
    expect(['LOADING', 'SCOUT', 'COMMITTING'].map((p) => raidMusic(p))).toEqual(['PREPARE', 'PREPARE', 'PREPARE']);
    expect(['LIVE', 'SETTLING', 'RESULT'].map((p) => raidMusic(p))).toEqual(['WAR', 'WAR', 'WAR']);
  });
});

describe('the battle screens play it', () => {
  const source = (path: string): string => readFileSync(resolve(__dirname, '../src', path), 'utf8');
  it('the live raid and the practice battle follow their own phases', () => {
    expect(source('v2base/LiveRaidScreen.tsx')).toContain('useBattleMusic(raidMusic(phase));');
    expect(source('v2base/PracticeRaidScreen.tsx')).toContain("useBattleMusic(scouting ? 'PREPARE' : 'WAR');");
  });
});
