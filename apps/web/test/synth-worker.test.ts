import { afterEach, expect, it, vi } from 'vitest';
import { SYNTH_CUES, synthesize } from '../src/lib/synth.js';
import type { DrawnCue } from '../src/lib/synth.worker.js';

afterEach(() => { vi.restoreAllMocks(); self.onmessage = null; });

/** The worker hands each sound over the moment it is drawn, so the first one asked for does not wait for the longest. */
it('draws every sound, one message each, and gives its memory away instead of copying it', async () => {
  const posted = vi.spyOn(self, 'postMessage').mockImplementation(() => undefined);
  await import('../src/lib/synth.worker.js');
  self.onmessage?.(new MessageEvent('message', { data: 8_000 }));
  const sent = posted.mock.calls.map(([message]) => message as DrawnCue);
  expect(sent.map((one) => one.cue)).toEqual([...SYNTH_CUES]);
  for (const one of sent) expect(one.samples).toEqual(synthesize(one.cue, 8_000));
  posted.mock.calls.forEach(([message, options]) => { expect(options).toEqual({ transfer: [(message as DrawnCue).samples.buffer] }); });
});
