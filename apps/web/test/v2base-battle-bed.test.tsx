import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BED, battleBed, playSound, setEffectsVolume, useSoundEffects } from '../src/lib/sound.js';
import { BED_DUCK_S, BattleBed } from '../src/v2base/battleBed.js';
import type { SiegeMoment } from '../src/v2base/siegeView.js';

/**
 * THE BATTLE'S BED (owner 2026-12-22, stage 4; AU-01, AU-05): a far, low roar of the fight under its own shots, louder as
 * the fight thickens, out of the way of the big moments, silent the moment there is no battle.
 */
const moment = (over: Partial<SiegeMoment>): SiegeMoment => ({ kind: 'BLOW', by: 'SWARM', from: 0, x0: 10, y0: 10, x1: 13, y1: 14, ...over });
const run = (bed: BattleBed, seconds: number, perSecond: number) => {
  let level = 0;
  const step = 1 / 30;
  for (let t = 0, due = 0; t < seconds; t += step) {
    due += perSecond * step;
    const n = Math.floor(due);
    due -= n;
    level = bed.level(Array.from({ length: n }, () => moment({})), step);
  }
  return level;
};

describe('how loud the bed is', () => {
  it('is low while the fleets close, higher in a skirmish, full in a thick fight', () => {
    const quiet = run(new BattleBed(), 6, 0), skirmish = run(new BattleBed(), 6, 6), thick = run(new BattleBed(), 6, 60);
    expect(quiet).toBeGreaterThan(0);
    expect(quiet).toBeLessThan(0.35);
    expect(skirmish).toBeGreaterThan(quiet + 0.1);
    expect(thick).toBeGreaterThan(skirmish + 0.1);
    expect(thick).toBeLessThanOrEqual(1);
  });

  it('follows the fight in a couple of seconds and never jumps', () => {
    const bed = new BattleBed();
    const loud = run(bed, 6, 60);
    let was = loud;
    for (let i = 0; i < 90; i++) {
      const now = bed.level([], 1 / 30);
      expect(Math.abs(now - was)).toBeLessThan(0.08);
      was = now;
    }
    expect(was).toBeLessThan(loud * 0.6);
  });

  it('steps back for the Command Center\'s fall, then comes back', () => {
    const bed = new BattleBed();
    const loud = run(bed, 6, 60);
    expect(bed.level([moment({ kind: 'FALL', by: 'COMMAND_CENTER' })], 1 / 30)).toBeLessThan(loud * 0.5);
    expect(run(bed, BED_DUCK_S + 3, 60)).toBeCloseTo(loud, 1);
  });
});

interface Param { value: number; setValueAtTime: ReturnType<typeof vi.fn>; linearRampToValueAtTime: ReturnType<typeof vi.fn>; cancelScheduledValues: ReturnType<typeof vi.fn>; setTargetAtTime: ReturnType<typeof vi.fn> }
const param = (): Param => ({ value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() });
interface Source { url: string; loop: boolean; loopStart: number; loopEnd: number; stop: ReturnType<typeof vi.fn>; level: Param | null }
const started: Source[] = [];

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
    const source = {
      buffer: null as { url: string } | null, onended: null, playbackRate: param(), url: '', loop: false, loopStart: 0, loopEnd: 0, level: null as Param | null,
      connect(next: { gain?: Param }) { source.level = next.gain ?? null; return next; }, disconnect: () => undefined,
      start: vi.fn(() => { source.url = source.buffer?.url ?? ''; started.push(source); }), stop: vi.fn(),
    };
    return source;
  }
  decodeAudioData(data: ArrayBuffer) { return Promise.resolve({ url: new TextDecoder().decode(data), duration: 9 }); }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}
const open = async () => {
  const view = renderHook(() => { useSoundEffects(); });
  fireEvent.pointerDown(document.body);
  await act(async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); });
  return view;
};
const beds = () => started.filter((s) => s.url.includes('warBed'));

describe('the bed in the mixer', () => {
  beforeEach(() => {
    started.length = 0;
    vi.stubGlobal('AudioContext', FakeContext);
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(new Response(url))));
    window.localStorage.clear();
    setEffectsVolume(0.5);
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); setEffectsVolume(0.5); });

  it('is one loop however often it is asked for, inside its file so the join is not heard', async () => {
    await open();
    for (const level of [0.2, 0.5, 1]) battleBed(level);
    expect(beds()).toHaveLength(1);
    expect(beds()[0]).toMatchObject({ loop: true, loopStart: BED.from, loopEnd: BED.from + BED.seconds });
    expect(beds()[0]!.level!.setTargetAtTime).toHaveBeenLastCalledWith(BED.gain, expect.any(Number), expect.any(Number));
  });

  it('asked every frame, it moves its level only when that can be heard', async () => {
    await open();
    for (let i = 0; i < 600; i++) battleBed(0.5 + 0.004 * Math.sin(i));
    expect(beds()[0]!.level!.setTargetAtTime).toHaveBeenCalledTimes(1);
    battleBed(0.6);
    expect(beds()[0]!.level!.setTargetAtTime).toHaveBeenCalledTimes(2);
  });

  it('ends with the battle and starts again with the next', async () => {
    await open();
    battleBed(0.5);
    battleBed(0);
    expect(beds()[0]!.stop).toHaveBeenCalledTimes(1);
    battleBed(0);
    expect(beds()).toHaveLength(1);
    battleBed(0.5);
    expect(beds()).toHaveLength(2);
  });

  it('obeys the effects\' volume: off it stops, and nothing starts it', async () => {
    await open();
    battleBed(0.5);
    act(() => { setEffectsVolume(0); });
    expect(beds()[0]!.stop).toHaveBeenCalled();
    battleBed(0.5);
    expect(beds()).toHaveLength(1);
  });

  it('takes no voice from the shots', async () => {
    await open();
    battleBed(1);
    playSound('boomShip');
    expect(started.filter((s) => s.url.includes('boomShip'))).toHaveLength(1);
    expect(beds()[0]!.stop).not.toHaveBeenCalled();
  });

  it('is there to be loaded', () => { expect(existsSync('public/assets/audio/battle/warBed.mp3')).toBe(true); });
});
