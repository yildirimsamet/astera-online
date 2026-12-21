import { useEffect, useRef, useSyncExternalStore } from 'react';
import { isAppActive, watchAppActivity } from '../platform/activity.js';
import { musicEnabled, musicVolume, subscribeMusic, suppressMusic, useMusicVolume } from './music.js';

/**
 * THE BATTLE'S OWN SCORE (owner 2026-12-21). `PREPARE` while the commander picks a side and lines the fleet up,
 * `WAR` once the fight starts, one fading into the other; both loop. The ambient playlist is silent for the whole battle (`suppressMusic`) and
 * comes back when the battle screen closes. The player's music switch and volume rule this too, and it stops while
 * the app is in the background. Files under `public/`, loudness-matched to the playlist (−18 LUFS).
 */
export const BATTLE_MUSIC = {
  PREPARE: '/assets/musics/battle/prepare.mp3',
  WAR: '/assets/musics/battle/war.mp3',
} as const;
export type BattleTrack = keyof typeof BATTLE_MUSIC;

/** A live raid's phase (`LiveRaidScreen`): until the fight starts it is the line-up. */
export const raidMusic = (phase: string): BattleTrack =>
  phase === 'LIVE' || phase === 'SETTLING' || phase === 'RESULT' ? 'WAR' : 'PREPARE';

/** How long the line-up's track takes to give way to the fight's (AU-07: a change of music is a passage, not a cut). */
export const BATTLE_FADE_MS = 1000;
const FADE_STEP_MS = 50;

/** One track on the air: `gain` runs to 1 as it comes in and to 0 as it `leaves`; then it is let go. */
interface Voice { el: HTMLAudioElement; gain: number; leaves: boolean }

/** Equal power: two tracks crossing never dip in the middle. */
const setLevel = ({ el, gain }: Voice, level: number): void => { el.volume = level * Math.sin((gain * Math.PI) / 2); };

function letGo({ el }: Voice): void {
  el.pause();
  el.removeAttribute('src');
  el.load();
}

export function useBattleMusic(track: BattleTrack): void {
  const on = useSyncExternalStore(subscribeMusic, musicEnabled, () => true);
  const level = useMusicVolume();
  const voices = useRef<Voice[]>([]);

  useEffect(() => {
    const release = suppressMusic();
    const stopActivity = watchAppActivity(() => {
      for (const { el } of voices.current) {
        if (isAppActive()) play(el);
        else el.pause();
      }
    });
    return () => {
      stopActivity();
      voices.current.forEach(letGo);
      voices.current = [];
      release();
    };
  }, []);

  useEffect(() => {
    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    const first = voices.current.length === 0;
    for (const voice of voices.current) voice.leaves = true;
    const voice: Voice = { el, gain: first ? 1 : 0, leaves: false };
    voices.current.push(voice);
    setLevel(voice, musicVolume());
    el.src = BATTLE_MUSIC[track];
    play(el);
    if (first) return;
    let last = Date.now();
    const timer = window.setInterval(() => {
      // By the clock, not by the tick: a phone busy opening the battle lets few ticks through.
      const now = Date.now();
      const step = Math.max(0, now - last) / BATTLE_FADE_MS;
      last = now;
      for (const v of voices.current) {
        v.gain = Math.min(1, Math.max(0, v.gain + (v.leaves ? -step : step)));
        setLevel(v, musicVolume());
      }
      if (voice.gain < 1) return;
      window.clearInterval(timer);
      voices.current.filter((v) => v !== voice).forEach(letGo);
      voices.current = [voice];
    }, FADE_STEP_MS);
    return () => { window.clearInterval(timer); };
  }, [track]);

  useEffect(() => {
    for (const { el } of voices.current) {
      if (on) play(el);
      else el.pause();
    }
  }, [on]);

  useEffect(() => {
    for (const voice of voices.current) setLevel(voice, level);
  }, [level]);
}

/** A refused or interrupted start is not a fault: the battle was entered by a tap, and a pause rejects a pending play. */
function play(el: HTMLAudioElement): void {
  if (!musicEnabled() || !isAppActive() || !el.getAttribute('src')) return;
  const started: unknown = el.play();
  if (started instanceof Promise) started.catch(() => undefined);
}
