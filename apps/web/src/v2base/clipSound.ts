import { BED, BED_GLIDE_S, BED_STEP, COOLDOWN, MIX, battleBed, cueUrl, masterOf, playSound, takesOf, type FileCue, type SoundOptions } from '../lib/sound.js';
import { haptic, type Weight } from '../lib/haptics.js';

/** Where a battle's sounds and knocks go: the phone while it is played, the clip's own sound while it is filmed. */
export interface BattleVoice {
  sound: (cue: FileCue, options?: SoundOptions) => void;
  bed: (level: number) => void;
  feel: (weight: Weight) => void;
}
export const PHONE_VOICE: BattleVoice = { sound: playSound, bed: battleBed, feel: haptic };

export interface ClipCue { cue: FileCue; take: number; at: number; gain: number; pan: number; rate: number }

/**
 * A FILMED BATTLE'S SOUND (owner 2026-12-25; AU-01, AU-02). The scene is drawn as fast as the phone can, so nothing is
 * heard while it is filmed: every cue is written down at the time of its frame and mixed after the last one.
 */
export class ClipSounds implements BattleVoice {
  /** The time of the frame being drawn (s into the clip; below 0 while the scene settles). */
  now = 0;
  readonly cues: ClipCue[] = [];
  readonly beds: { at: number; level: number }[] = [];
  private last = new Map<FileCue, { at: number; take: number }>();

  sound = (cue: FileCue, { gain = 1, pan = 0, rate = 1, delay = 0 }: SoundOptions = {}): void => {
    if (this.now < 0) return;
    const last = this.last.get(cue);
    if (last && (this.now - last.at) * 1000 < COOLDOWN[cue]) return;
    const take = last ? (last.take % takesOf(cue)) + 1 : 1;
    this.last.set(cue, { at: this.now, take });
    this.cues.push({ cue, take, at: this.now + delay, gain, pan, rate });
  };

  bed = (level: number): void => {
    if (Math.abs(level - (this.beds.at(-1)?.level ?? 0)) >= BED_STEP) this.beds.push({ at: Math.max(0, this.now), level });
  };

  feel = (): void => undefined;
}

const RATE = 48_000;
/** How loud the clip is mixed (the game's own slider stands at 0.5). */
const LOUD = 0.9;
/** The clip's sound leaves over its last moments, so it does not stop dead. */
const LEAVE_S = 0.5;

/** The clip's sound, `seconds` long, through the game's own mix. A sound that will not load is left out. */
export async function mixClip(sounds: ClipSounds, seconds: number): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const master = masterOf(context, LOUD);
  master.gain.setValueAtTime(LOUD, Math.max(0, seconds - LEAVE_S));
  master.gain.linearRampToValueAtTime(0, seconds);
  const load = async (url: string): Promise<AudioBuffer | null> => {
    try {
      const response = await fetch(url);
      return response.ok ? await context.decodeAudioData(await response.arrayBuffer()) : null;
    } catch { return null; }
  };
  const urls = [...new Set([BED.url, ...sounds.cues.map((c) => cueUrl(c.cue, c.take))])];
  const files = new Map(await Promise.all(urls.map(async (url) => [url, await load(url)] as const)));
  for (const c of sounds.cues) {
    const buffer = files.get(cueUrl(c.cue, c.take));
    if (!buffer || c.at >= seconds) continue;
    const source = context.createBufferSource(), level = context.createGain(), panner = context.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = Math.min(2, Math.max(0.5, c.rate));
    level.gain.value = Math.min(1, c.gain) * MIX[c.cue];
    panner.pan.value = Math.max(-1, Math.min(1, c.pan));
    source.connect(level).connect(panner).connect(master);
    source.start(c.at);
  }
  const roar = files.get(BED.url);
  if (roar) {
    const source = context.createBufferSource(), level = context.createGain();
    source.buffer = roar;
    source.loop = true;
    source.loopStart = BED.from;
    source.loopEnd = BED.from + BED.seconds;
    level.gain.value = 0;
    for (const b of sounds.beds) level.gain.setTargetAtTime(Math.min(1, b.level) * BED.gain, b.at, BED_GLIDE_S);
    source.connect(level).connect(master);
    source.start(0, BED.from);
  }
  return context.startRendering();
}
