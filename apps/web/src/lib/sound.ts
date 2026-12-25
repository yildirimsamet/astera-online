import { useEffect, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { isAppActive, watchAppActivity } from '../platform/activity.js';
import { whenIdle } from './idle.js';
import { SYNTH_CUES, synthesize, type SynthCue } from './synth.js';
import type { DrawnCue } from './synth.worker.js';
import { roomFor, takeFor, type Playing } from './voices.js';

/** The game kit's own moments (owner's picks 2026-11-12, Kenney CC0, levelled to the cues above). */
type KitCue = 'rattle' | 'unseal' | 'rankup' | 'tick' | 'charge' | 'refuse' | 'lever' | 'tab';
/** The base's work (owner 2026-12-07, Kenney CC0 from the asset library): a building set down, work begun, a repair. */
type WorkCue = 'place' | 'build' | 'repair';
/** The raid's own reports (owner 2026-12-05, Space Combat Kit audio; `tools/v2-battle-audio.mjs`), in their own folder. */
export type BattleCue = 'gunLight' | 'gunHeavy' | 'beam' | 'zap' | 'hitMetal' | 'crunch' | 'blast' | 'boomShip' | 'boomBig' | 'rocketBurn' | 'loot' | 'mend'
  | 'block' | 'ping' | 'strike' | 'capRage' | 'capMend' | 'capPlasma' | 'capBlight' | 'capBreaker' | 'capSmoke'
  | 'hitHeavy' | 'boomLight' | 'boomHeavy' | 'landLight' | 'landHeavy' | 'starWon' | 'fieldWon';
export const BATTLE_CUES: readonly BattleCue[] = ['gunLight', 'gunHeavy', 'beam', 'zap', 'hitMetal', 'crunch', 'blast', 'boomShip', 'boomBig', 'rocketBurn', 'loot', 'mend',
  'block', 'ping', 'strike', 'capRage', 'capMend', 'capPlasma', 'capBlight', 'capBreaker', 'capSmoke',
  'hitHeavy', 'boomLight', 'boomHeavy', 'landLight', 'landHeavy', 'starWon', 'fieldWon'];
/** How many takes a cue heard often has (owner 2026-12-22, AU-02): `<cue>.mp3`, then `<cue>-2.mp3` and on. One, when not named. */
const TAKES: Partial<Record<BattleCue, number>> = { gunLight: 4, gunHeavy: 4, beam: 3, hitMetal: 4, hitHeavy: 4, blast: 3, boomLight: 4, boomShip: 4, boomHeavy: 3, boomBig: 3, landLight: 3, landHeavy: 3 };
// `call`: the fleet over its target (owner 2026-12-18, "dıt dıt"), two short beeps — scifi-sfx-50 `beep-01` twice.
export type FileCue = 'tap' | 'confirm' | 'alert' | 'call' | 'launch' | 'cargo' | 'weapon' | 'shield' | 'impact' | 'strategic' | 'mining' | KitCue | WorkCue | BattleCue;
export type SoundCue = FileCue | SynthCue;
const CUES: readonly FileCue[] = ['tap', 'confirm', 'alert', 'call', 'launch', 'cargo', 'weapon', 'shield', 'impact', 'strategic', 'mining',
  'rattle', 'unseal', 'rankup', 'tick', 'charge', 'refuse', 'lever', 'tab', 'place', 'build', 'repair', ...BATTLE_CUES];
/** The least time between two of a kind (ms). */
export const COOLDOWN: Record<SoundCue, number> = { tap: 55, confirm: 450, alert: 1400, call: 1400, launch: 900, cargo: 650, weapon: 240, shield: 500, impact: 500, strategic: 3000, mining: 1100,
  rattle: 300, unseal: 1200, rankup: 2000, tick: 30, charge: 400, refuse: 350, lever: 250, tab: 80, place: 120, build: 250, repair: 300,
  switch: 400, ignite: 1500, weld: 300, warp: 1500, claim: 1200, crate: 600, arc: 300, chime: 45, honk: 350,
  gunLight: 70, gunHeavy: 140, beam: 120, zap: 300, hitMetal: 90, crunch: 250, blast: 160, boomShip: 120, boomBig: 260, rocketBurn: 1500, loot: 90, mend: 900, block: 150, ping: 120, strike: 200,
  capRage: 200, capMend: 200, capPlasma: 150, capBlight: 200, capBreaker: 200, capSmoke: 200,
  hitHeavy: 140, boomLight: 70, boomHeavy: 160, landLight: 90, landHeavy: 140, starWon: 200, fieldWon: 2000 };
export const MIX: Record<SoundCue, number> = { tap: 0.55, confirm: 0.7, alert: 0.7, call: 0.75, launch: 0.8, cargo: 0.75, weapon: 0.42, shield: 0.65, impact: 0.75, strategic: 0.9, mining: 0.55,
  rattle: 0.7, unseal: 0.8, rankup: 0.85, tick: 0.5, charge: 0.6, refuse: 0.65, lever: 0.8, tab: 0.55, place: 0.7, build: 0.6, repair: 0.7,
  switch: 0.85, ignite: 0.8, weld: 0.5, warp: 0.85, claim: 0.75, crate: 0.8, arc: 0.5, chime: 0.4, honk: 0.3,
  // Shots are many: they stay under the explosions.
  gunLight: 0.32, gunHeavy: 0.45, beam: 0.38, zap: 0.5, hitMetal: 0.22, crunch: 0.5, blast: 0.55, boomShip: 0.6, boomBig: 0.85, rocketBurn: 0.7, loot: 0.3, mend: 0.4,
  // What became of a round (savaş okunabilirliği R1): a barrier's hum over the guns, a glancing round's ping under them.
  block: 0.45, ping: 0.28,
  // An Assassin's first strike (R8): rare, and it cuts over the guns.
  strike: 0.6,
  // A capsule is the player's own act: it stands over the guns, under a building's fall.
  capRage: 0.7, capMend: 0.6, capPlasma: 0.7, capBlight: 0.65, capBreaker: 0.8, capSmoke: 0.6,
  // Weight (owner 2026-12-22): a heavy round's plate over the guns; ships die by size, under a building's fall.
  hitHeavy: 0.42, boomLight: 0.5, boomHeavy: 0.72, landLight: 0.4, landHeavy: 0.55, starWon: 0.85, fieldWon: 0.85 };
const DEFAULT_VOLUME = 0.5;
const KEY = 'astera.effects.v1';
interface Preference { enabled: boolean; volume: number }
const preferenceSchema = z.object({ enabled: z.boolean(), volume: z.number().finite().min(0).max(1) });
function initial(): Preference {
  try {
    const parsed = preferenceSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    if (parsed.success) return parsed.data;
  } catch { /* Private/read-only storage keeps the control usable for this session. */ }
  return { enabled: true, volume: DEFAULT_VOLUME };
}
let preference = initial();
const subscribers = new Set<() => void>();
const subscribe = (notify: () => void) => { subscribers.add(notify); return () => { subscribers.delete(notify); }; };
let mixer: SoundMixer | null = null;
export const useEffectsEnabled = () => useSyncExternalStore(subscribe, () => preference.enabled, () => true);
export const useEffectsVolume = () => useSyncExternalStore(subscribe, () => preference.volume, () => DEFAULT_VOLUME);
function save(next: Preference): void {
  preference = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Session still works. */ }
  mixer?.setPreference(next);
  subscribers.forEach((notify) => { notify(); });
}
export function setEffectsEnabled(enabled: boolean): void { save({ ...preference, enabled }); }
export function setEffectsVolume(volume: number): void {
  if (Number.isFinite(volume)) save({ ...preference, volume: Math.min(1, Math.max(0, volume)) });
}
export interface SoundOptions {
  gain?: number; pan?: number; key?: string;
  /** Playback speed (pitch with it), held between 0.5 and 2; 1 is as recorded. */
  rate?: number;
  /** Cut the cue to this length, with a short fade so it does not click. */
  seconds?: number;
  /** Start it this many seconds from now (a round's flight), so the sound meets what it is the sound of. */
  delay?: number;
}

/** How long a cue waits for the audio to open: long enough for a finger to lift, not long enough to sound late. */
const WAITS_MS = 1_200;
const FADE_SECONDS = 0.06;
/** A sound that gives up its place fades this long, so it does not click. */
const YIELD_SECONDS = 0.04;

/** A sound now playing (or waiting out its delay). */
interface Voice extends Playing { source: AudioBufferSourceNode; level: GainNode }

/** A cue may fail silently, never delay or reject the action it accompanies. */
/**
 * Marks a control, or the group it sits in, that plays its own sound (the game kit: a tab clicks, a
 * lever throws, a locked press says no). The mixer's own click is for every other button.
 */
export const OWN_SOUND = { 'data-own-sound': '' } as const;

/** Whether the mixer's click sounds for a click on `target`: a live control without a sound of its own. */
export function tapsFor(target: Element): boolean {
  const control = target.closest('button, [role="button"], [role="tab"], summary');
  if (!control || control.hasAttribute('disabled') || control.getAttribute('aria-disabled') === 'true') return false;
  return control.closest('[data-own-sound]') === null;
}

/**
 * The battle's bed (owner 2026-12-22, AU-05): one low loop under the shots (`BattleBed` says how loud). It repeats every
 * `seconds`; the file runs past both ends, so the loop's join never falls on an encoder's silence.
 */
export const BED = { url: '/assets/audio/battle/warBed.mp3', from: 0.2, seconds: 8, gain: 0.34 } as const;
/** How gently the bed follows its level, and leaves (s). */
export const BED_GLIDE_S = 0.25;
/** The smallest change of its level worth making. */
export const BED_STEP = 0.02;

/** Sets the battle's bed, 0–1; 0 ends it. Asked every frame of a battle: whatever stopped it, it is back with the next. */
export function battleBed(level: number): void {
  try { mixer?.bed(level); } catch { /* Browser audio failure cannot reject a game action. */ }
}

const isBattle = (cue: FileCue): cue is BattleCue => BATTLE_CUES.some((c) => c === cue);
export const takesOf = (cue: FileCue): number => (isBattle(cue) ? TAKES[cue] ?? 1 : 1);
/** The file a cue's take (from 1) is in. */
export const cueUrl = (cue: FileCue, take: number): string =>
  isBattle(cue) ? `/assets/audio/battle/${cue}${take === 1 ? '' : `-${String(take)}`}.mp3` : `/assets/audio/premium/${cue}-v1.mp3`;

/** What every sound goes through: the volume, then a limiter that keeps a crowded moment from clipping. */
export function masterOf(context: BaseAudioContext, volume: number): GainNode {
  const master = context.createGain();
  master.gain.value = volume;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.knee.value = 18;
  limiter.ratio.value = 6;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.18;
  master.connect(limiter).connect(context.destination);
  return master;
}
const isDrawn = (cue: SoundCue): cue is SynthCue => SYNTH_CUES.some((c) => c === cue);
/** The drawn sounds are made before the audio opens, so before the device's own rate is known; it resamples if it differs. */
const DRAWN_RATE = 48_000;

/** Every cue but the raid's own, for the lab's sound room. */
export const INTERFACE_CUES: readonly SoundCue[] = [...CUES.filter((c) => !isBattle(c)), ...SYNTH_CUES];

export function playSound(cue: SoundCue, options: SoundOptions = {}): void {
  try { mixer?.play(cue, options); } catch { /* Browser audio failure cannot reject a game action. */ }
}

class SoundMixer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Every take of a cue that has loaded, in the order they came. */
  private buffers = new Map<SoundCue, AudioBuffer[]>();
  private lastTake = new Map<SoundCue, number>();
  private bedBuffer: AudioBuffer | null = null;
  private bedVoice: { source: AudioBufferSourceNode; level: GainNode; at: number } | null = null;
  /** Oldest first. */
  private voices = new Set<Voice>();
  private last = new Map<SoundCue, number>();
  private seen = new Map<string, number>();
  private abort = new AbortController();
  private disposed = false;
  /** The latest cue asked for before the audio opened (a phone opens it only when the finger lifts). */
  private waiting: { cue: SoundCue; options: SoundOptions; at: number } | null = null;
  /** The worker that draws the synth cues, what it has handed over, and whether it was asked or could not run. */
  private artist: Worker | null = null;
  private drawn = new Map<SynthCue, Float32Array<ArrayBuffer>>();
  private drawing: 'unasked' | 'asked' | 'failed' = 'unasked';

  /** Draws the synth cues off the main thread: on the S22 they held the first touch for 0.3–0.45 s (2026-12-23). */
  draw = (): void => {
    if (this.disposed || this.drawing !== 'unasked' || !preference.enabled || preference.volume === 0) return;
    this.drawing = 'asked';
    try {
      this.artist = new Worker(new URL('./synth.worker.ts', import.meta.url), { type: 'module' });
      this.artist.onmessage = ({ data }: MessageEvent<DrawnCue>) => {
        this.drawn.set(data.cue, data.samples);
        if (this.drawn.size === SYNTH_CUES.length) this.dismissArtist();
        this.playWaiting();
      };
      this.artist.onerror = () => { this.dismissArtist(); this.drawing = 'failed'; this.playWaiting(); };
      this.artist.postMessage(DRAWN_RATE);
    } catch { this.drawing = 'failed'; /* No workers here: a cue is drawn when it is first played. */ }
  };

  private dismissArtist(): void { this.artist?.terminate(); this.artist = null; }

  private ready(cue: SoundCue): boolean { return !isDrawn(cue) || this.drawn.has(cue) || this.drawing === 'failed'; }

  /** A drawn cue's one take, put into a buffer the first time it plays. */
  private drawnTake(cue: SynthCue, context: AudioContext): AudioBuffer[] {
    const samples = this.drawn.get(cue) ?? synthesize(cue, DRAWN_RATE);
    const buffer = context.createBuffer(1, samples.length, DRAWN_RATE);
    buffer.copyToChannel(samples, 0);
    this.buffers.set(cue, [buffer]);
    return [buffer];
  }

  /** Called synchronously from a real gesture, including the first tap. */
  unlock = (): void => {
    if (this.disposed || !preference.enabled || preference.volume === 0 || !isAppActive() || typeof AudioContext === 'undefined') return;
    this.draw();
    if (!this.context) {
      let context: AudioContext | null = null;
      try {
        context = new AudioContext({ latencyHint: 'interactive' });
        this.master = masterOf(context, preference.volume);
        this.context = context;
        for (const cue of CUES) for (let take = 1; take <= takesOf(cue); take++) void this.load(cue, take, context);
        void this.fetched(BED.url, context).then((buffer) => { if (buffer && !this.disposed) this.bedBuffer = buffer; });
      } catch {
        if (context) void context.close().catch(() => { /* Partially constructed audio graph. */ });
        return;
      }
    }
    if (this.context.state === 'suspended') void this.context.resume().then(this.playWaiting).catch(() => { /* Autoplay/OS policy. */ });
    else this.playWaiting();
  };

  private playWaiting = (): void => {
    const waiting = this.waiting;
    if (!waiting || this.context?.state !== 'running' || !this.ready(waiting.cue)) return;
    this.waiting = null;
    if (performance.now() - waiting.at <= WAITS_MS) this.play(waiting.cue, waiting.options);
  };

  private async load(cue: FileCue, take: number, context: AudioContext): Promise<void> {
    const buffer = await this.fetched(cueUrl(cue, take), context);
    if (buffer && !this.disposed) this.buffers.set(cue, [...(this.buffers.get(cue) ?? []), buffer]);
  }

  private async fetched(url: string, context: AudioContext): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(url, { signal: this.abort.signal });
      return response.ok ? await context.decodeAudioData(await response.arrayBuffer()) : null;
    } catch { return null; /* Missing codec, interrupted fetch or teardown is silent and never retried in a loop. */ }
  }

  bed(level: number): void {
    const context = this.context, master = this.master;
    if (level <= 0) { this.endBed(); return; }
    if (this.disposed || !preference.enabled || preference.volume === 0 || !isAppActive() || context?.state !== 'running' || !master || !this.bedBuffer) return;
    if (!this.bedVoice) {
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = this.bedBuffer;
      source.loop = true;
      source.loopStart = BED.from;
      source.loopEnd = BED.from + BED.seconds;
      gain.gain.value = 0;
      source.connect(gain).connect(master);
      source.start(0, BED.from);
      this.bedVoice = { source, level: gain, at: 0 };
    }
    // Asked every frame: a change too small to hear books nothing on the audio thread.
    if (Math.abs(level - this.bedVoice.at) < BED_STEP) return;
    this.bedVoice.at = level;
    this.bedVoice.level.gain.setTargetAtTime(Math.min(1, level) * BED.gain, context.currentTime, BED_GLIDE_S);
  }

  private endBed(): void {
    const voice = this.bedVoice, now = this.context?.currentTime ?? 0;
    if (!voice) return;
    this.bedVoice = null;
    voice.source.onended = () => { voice.source.disconnect(); voice.level.disconnect(); };
    voice.level.gain.setTargetAtTime(0, now, BED_GLIDE_S);
    voice.source.stop(now + BED_GLIDE_S * 5);
  }

  setPreference(next: Preference): void {
    if (this.master && this.context) this.master.gain.setTargetAtTime(next.volume, this.context.currentTime, 0.025);
    if (!next.enabled || next.volume === 0) this.stop();
    else this.unlock();
  }

  play(cue: SoundCue, options: SoundOptions): void {
    const { gain = 1, pan = 0, key, seconds, rate = 1, delay = 0 } = options;
    const context = this.context, master = this.master;
    if ((!this.ready(cue) || (context?.state !== 'running' && cue !== 'tap')) && !this.disposed && preference.enabled && preference.volume > 0) {
      this.waiting = { cue, options, at: performance.now() };
      return;
    }
    if (this.disposed || !preference.enabled || preference.volume === 0 || !isAppActive()
      || context?.state !== 'running' || !master || !Number.isFinite(gain) || gain <= 0 || !Number.isFinite(pan)) return;
    const takes = this.buffers.get(cue) ?? (isDrawn(cue) ? this.drawnTake(cue, context) : null);
    if (!takes) return;
    const now = performance.now();
    if (key && (this.seen.get(key) ?? -Infinity) > now - 60_000) return;
    if (now - (this.last.get(cue) ?? -Infinity) < COOLDOWN[cue]) return;
    const room = roomFor([...this.voices], cue);
    if (!room.play) return;
    if (room.cut) this.yield(room.cut, context.currentTime);
    this.last.set(cue, now);
    if (key) {
      this.seen.set(key, now);
      if (this.seen.size > 128) {
        const oldest = this.seen.keys().next().value;
        if (oldest !== undefined) this.seen.delete(oldest);
      }
    }
    const take = takeFor(takes.length, this.lastTake.get(cue), Math.random());
    this.lastTake.set(cue, take);
    const source = context.createBufferSource();
    const level = context.createGain();
    const panner = context.createStereoPanner();
    const voice: Voice = { cue, source, level };
    source.buffer = takes[take] ?? null;
    source.playbackRate.value = Number.isFinite(rate) ? Math.min(2, Math.max(0.5, rate)) : 1;
    level.gain.value = Math.min(1, gain) * MIX[cue];
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    source.connect(level).connect(panner).connect(master);
    this.voices.add(voice);
    const release = () => { this.voices.delete(voice); source.disconnect(); level.disconnect(); panner.disconnect(); };
    source.onended = release;
    try {
      const at = context.currentTime + (Number.isFinite(delay) ? Math.max(0, delay) : 0);
      source.start(at);
      if (seconds !== undefined) {
        const end = at + seconds;
        level.gain.setValueAtTime(level.gain.value, end - FADE_SECONDS);
        level.gain.linearRampToValueAtTime(0, end);
        source.stop(end);
      }
    } catch { release(); }
  }

  /** A voice gives its place to another: out of the count now, faded out of the ear a moment later. */
  private yield(voice: Voice, at: number): void {
    this.voices.delete(voice);
    const { gain } = voice.level;
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(gain.value, at);
    gain.linearRampToValueAtTime(0, at + YIELD_SECONDS);
    voice.source.stop(at + YIELD_SECONDS);
  }

  private stop(): void {
    for (const voice of this.voices) voice.source.stop();
    this.voices.clear();
    this.endBed();
  }
  visibility = (): void => {
    if (!isAppActive()) {
      this.stop();
      if (this.context?.state === 'running') void this.context.suspend().catch(() => { /* OS already suspended. */ });
    } else if (this.context) this.unlock();
  };
  click = (event: MouseEvent): void => {
    if (event.defaultPrevented || !event.isTrusted || !(event.target instanceof Element)) return;
    if (!tapsFor(event.target)) return;
    this.unlock();
    this.play('tap', {});
  };
  keyboard = (event: KeyboardEvent): void => { if (event.isTrusted && (event.key === 'Enter' || event.key === ' ')) this.unlock(); };
  destroy(): void {
    this.disposed = true;
    this.abort.abort();
    this.stop();
    this.buffers.clear();
    this.dismissArtist();
    this.drawn.clear();
    this.master?.disconnect();
    this.master = null;
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => { /* Already closed by the OS. */ });
    this.context = null;
  }
}

/** One mixer for the App lifetime. StrictMode teardown closes all decoders and voices. */
export function useSoundEffects(): void {
  useEffect(() => {
    const controller = new SoundMixer();
    mixer = controller;
    document.addEventListener('pointerdown', controller.unlock, { passive: true });
    document.addEventListener('pointerup', controller.unlock, { passive: true });
    document.addEventListener('keydown', controller.keyboard);
    document.addEventListener('click', controller.click);
    const stopActivity = watchAppActivity(controller.visibility);
    const callOffDrawing = whenIdle(controller.draw);
    return () => {
      callOffDrawing();
      document.removeEventListener('pointerdown', controller.unlock);
      document.removeEventListener('pointerup', controller.unlock);
      document.removeEventListener('keydown', controller.keyboard);
      document.removeEventListener('click', controller.click);
      stopActivity();
      if (mixer === controller) mixer = null;
      controller.destroy();
    };
  }, []);
}
