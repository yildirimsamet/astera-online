import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOST_VOICES, mostOf, roomFor, type Playing } from '../src/lib/voices.js';
import { playSound, useSoundEffects, type SoundCue } from '../src/lib/sound.js';

/**
 * WHO KEEPS PLAYING WHEN THE BATTLE IS CROWDED (owner 2026-12-22, AU-05). Measured before: six voices for the whole
 * game and the oldest cut whatever it was, so 68 of 72 ship explosions were cut by the next gunshot. Now a crowd sound
 * never cuts a bigger one, the same sound overlaps only a few times, and what is cut fades instead of clicking.
 */
const playing = (...cues: SoundCue[]): Playing[] => cues.map((cue) => ({ cue }));
const many = (n: number, cue: SoundCue): Playing[] => Array.from({ length: n }, () => ({ cue }));

describe('room for one more sound', () => {
  it('plays beside the others while there is room', () => {
    expect(roomFor([], 'gunLight')).toEqual({ play: true, cut: null });
    expect(roomFor(playing('boomShip', 'gunHeavy'), 'gunLight')).toEqual({ play: true, cut: null });
  });

  it('the same sound overlaps a few times, then takes the place of its own oldest', () => {
    const guns = many(mostOf('gunLight'), 'gunLight');
    expect(roomFor([...playing('boomShip'), ...guns], 'gunLight')).toEqual({ play: true, cut: guns[0] });
  });

  it('full, a bigger sound takes the place of the oldest of the smallest', () => {
    const list = [...playing('boomBig', 'boomShip'), ...many(MOST_VOICES - 2, 'hitMetal')];
    expect(roomFor(list, 'boomShip')).toEqual({ play: true, cut: list[2] });
  });

  it('full of bigger sounds, a gunshot is not played: it never cuts an explosion', () => {
    const list = [...many(MOST_VOICES / 2, 'boomShip'), ...many(MOST_VOICES / 2, 'blast')];
    expect(roomFor(list, 'gunLight')).toEqual({ play: false });
  });

  it('a building\'s fall, a capsule and a warning are heard over a full crowd of explosions', () => {
    const list = many(MOST_VOICES, 'blast');
    for (const cue of ['boomBig', 'capRage', 'capBreaker', 'alert', 'strike'] as const) expect(roomFor(list, cue), cue).toEqual({ play: true, cut: list[0] });
  });

  it('the player\'s own touch is heard over the guns', () => {
    const list = many(MOST_VOICES, 'gunHeavy');
    for (const cue of ['tick', 'tap', 'refuse', 'launch'] as const) expect(roomFor(list, cue), cue).toEqual({ play: true, cut: list[0] });
  });
});

interface Param { value: number; setValueAtTime: ReturnType<typeof vi.fn>; linearRampToValueAtTime: ReturnType<typeof vi.fn>; cancelScheduledValues: ReturnType<typeof vi.fn> }
const param = (): Param => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
interface Voice { url: string; stop: ReturnType<typeof vi.fn>; onended: (() => void) | null; level: Param | null }
const started: Voice[] = [];

class FakeContext {
  state = 'running';
  sampleRate = 8000;
  currentTime = 0;
  destination = {};
  private node = () => ({ connect: (next: unknown) => next, disconnect: () => undefined });
  createGain() { return { ...this.node(), gain: param() }; }
  createDynamicsCompressor() { const p = { value: 0 }; return { ...this.node(), threshold: p, knee: p, ratio: p, attack: p, release: p }; }
  createStereoPanner() { return { ...this.node(), pan: { value: 0 } }; }
  createBuffer() { return { copyToChannel: () => undefined }; }
  createBufferSource() {
    const voice = {
      buffer: null as { url: string } | null, onended: null as (() => void) | null, playbackRate: param(), level: null as Param | null, url: '',
      connect(next: { gain?: Param }) { voice.level = next.gain ?? null; return next; }, disconnect: () => undefined,
      start: vi.fn(() => { voice.url = voice.buffer?.url ?? ''; started.push(voice); }), stop: vi.fn(),
    };
    return voice;
  }
  decodeAudioData(data: ArrayBuffer) { return Promise.resolve({ url: new TextDecoder().decode(data), duration: 1 }); }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

let now = 1000;
const open = async () => {
  renderHook(() => { useSoundEffects(); });
  fireEvent.pointerDown(document.body);
  await act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
};
const of = (cue: string) => started.filter((v) => v.url.includes(`/${cue}`));
/** A cue again and again, each past its own cooldown. */
const again = (cue: SoundCue, times: number) => { for (let i = 0; i < times; i++) { now += 500; playSound(cue); } };

beforeEach(() => {
  started.length = 0;
  now = 1000;
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(new Response(url))));
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  window.localStorage.clear();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the mixer in a crowded battle', () => {
  it('gunfire never cuts a ship\'s explosion', async () => {
    await open();
    playSound('boomShip');
    for (let i = 0; i < 12; i++) { again('gunLight', 1); again('gunHeavy', 1); again('hitMetal', 1); }
    expect(of('boomShip')).toHaveLength(1);
    expect(of('boomShip')[0]!.stop).not.toHaveBeenCalled();
  });

  it('a sound that gives up its place fades out first, so it does not click', async () => {
    await open();
    again('gunLight', mostOf('gunLight') + 1);
    const first = of('gunLight')[0]!;
    expect(first.level!.linearRampToValueAtTime).toHaveBeenCalledWith(0, expect.any(Number));
    const [end] = first.stop.mock.calls[0] as [number];
    expect(end).toBeGreaterThan(0);
    expect(end).toBeLessThanOrEqual(0.06);
    expect(of('gunLight')[1]!.stop).not.toHaveBeenCalled();
  });
});
