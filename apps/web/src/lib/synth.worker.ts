import { SYNTH_CUES, synthesize, type SynthCue } from './synth.js';

export interface DrawnCue { cue: SynthCue; samples: Float32Array<ArrayBuffer> }

/** Asked once, with the sample rate: every drawn sound, handed over one by one as it is ready. */
self.onmessage = (event: MessageEvent<number>): void => {
  for (const cue of SYNTH_CUES) {
    const samples = synthesize(cue, event.data);
    self.postMessage({ cue, samples } satisfies DrawnCue, { transfer: [samples.buffer] });
  }
};
