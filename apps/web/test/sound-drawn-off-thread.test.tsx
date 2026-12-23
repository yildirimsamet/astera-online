import { act, cleanup, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playSound, setEffectsEnabled, useSoundEffects } from '../src/lib/sound.js';
import { SYNTH_CUES, synthesize, type SynthCue } from '../src/lib/synth.js';

/**
 * THE FIRST TOUCH NEVER FREEZES THE GAME (owner 2026-12-23, EN-19). Measured on the S22: the seven drawn sounds were
 * computed inside the first touch and held the screen for 0.3–0.45 s. A worker draws them, before the touch when it can.
 */
vi.mock('../src/lib/synth.js', async (original) => {
  const real = await original<object>();
  return { ...real, synthesize: vi.fn(() => new Float32Array(8)) };
});

const started: string[] = [];
class FakeContext {
  state = 'running';
  sampleRate = 48_000;
  currentTime = 0;
  destination = {};
  private node = () => ({ connect: (next: unknown) => next, disconnect: () => undefined });
  createGain() { return { ...this.node(), gain: { value: 1 } }; }
  createDynamicsCompressor() { const p = { value: 0 }; return { ...this.node(), threshold: p, knee: p, ratio: p, attack: p, release: p }; }
  createStereoPanner() { return { ...this.node(), pan: { value: 0 } }; }
  createBuffer(_channels: number, length: number) { return { length, copyToChannel: () => undefined }; }
  createBufferSource() {
    const source = { ...this.node(), buffer: null as { length: number } | null, onended: null, playbackRate: { value: 1 },
      start: () => { started.push(`${String(source.buffer?.length)} samples`); }, stop: () => undefined };
    return source;
  }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

const workers: FakeWorker[] = [];
class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() { workers.push(this); }
  /** The worker hands over one drawn cue; its length says which sound played. */
  draws(cue: SynthCue, length: number) { act(() => { this.onmessage?.({ data: { cue, samples: new Float32Array(length) } }); }); }
}

let now = 1_000;
const open = () => renderHook(() => { useSoundEffects(); });
const idle = () => { act(() => { vi.advanceTimersByTime(5_000); }); };
const touch = () => { fireEvent.pointerDown(document.body); };

beforeEach(() => {
  started.length = 0;
  workers.length = 0;
  now = 1_000;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestIdleCallback', 'cancelIdleCallback'] });
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(null, { status: 404 }))));
  vi.mocked(synthesize).mockClear();
  setEffectsEnabled(true);
});
afterEach(() => { cleanup(); setEffectsEnabled(true); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the drawn sounds', () => {
  it('are asked of a worker once the page is idle, before any touch', () => {
    open();
    expect(workers).toHaveLength(0);
    idle();
    expect(workers).toHaveLength(1);
    expect(workers[0]!.postMessage).toHaveBeenCalledOnce();
    touch();
    expect(workers, 'the touch does not ask again').toHaveLength(1);
  });

  it('are never computed in the first touch, even one that comes before the page is idle', () => {
    open();
    touch();
    expect(workers).toHaveLength(1);
    expect(synthesize).not.toHaveBeenCalled();
    idle();
    expect(workers, 'nor asked for twice').toHaveLength(1);
  });

  it('sound on the very touch that opens the audio, when already drawn', () => {
    open();
    idle();
    workers[0]!.draws('switch', 11);
    touch();
    playSound('switch');
    expect(started).toEqual(['11 samples']);
    expect(synthesize).not.toHaveBeenCalled();
  });

  it('sound as soon as they are drawn, when asked for a moment too early', () => {
    open();
    touch();
    playSound('crate');
    expect(started).toEqual([]);
    now += 300;
    workers[0]!.draws('switch', 11);
    expect(started, 'another cue does not take its place').toEqual([]);
    workers[0]!.draws('crate', 22);
    expect(started).toEqual(['22 samples']);
  });

  it('stay silent when drawn too late to belong to their moment', () => {
    open();
    touch();
    playSound('crate');
    now += 3_000;
    workers[0]!.draws('crate', 22);
    expect(started).toEqual([]);
  });

  it('let the worker go when all are drawn', () => {
    open();
    idle();
    SYNTH_CUES.slice(0, -1).forEach((cue) => { workers[0]!.draws(cue, 5); });
    expect(workers[0]!.terminate).not.toHaveBeenCalled();
    workers[0]!.draws(SYNTH_CUES.at(-1)!, 5);
    expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  });

  it('let the worker go when the game closes', () => {
    const view = open();
    idle();
    view.unmount();
    expect(workers[0]!.terminate).toHaveBeenCalledOnce();
  });

  it('are not drawn while the player keeps sound off, and are once it is on', () => {
    setEffectsEnabled(false);
    open();
    idle();
    expect(workers).toHaveLength(0);
    act(() => { setEffectsEnabled(true); });
    expect(workers).toHaveLength(1);
  });
});

describe('a phone whose worker does not run', () => {
  it('still hears the cue it was waiting for, and draws only that one', () => {
    open();
    touch();
    playSound('crate');
    act(() => { workers[0]!.onerror?.(); });
    expect(started).toEqual(['8 samples']);
    expect(vi.mocked(synthesize).mock.calls.map(([cue]) => cue)).toEqual(['crate']);
  });

  it('still hears a cue when there are no workers at all', () => {
    vi.stubGlobal('Worker', undefined);
    open();
    touch();
    expect(synthesize).not.toHaveBeenCalled();
    playSound('crate');
    playSound('claim');
    expect(started).toHaveLength(2);
  });
});
