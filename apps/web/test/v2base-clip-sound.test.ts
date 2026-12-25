import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { COOLDOWN, cueUrl, takesOf } from '../src/lib/sound.js';
import { ClipSounds } from '../src/v2base/clipSound.js';

/** THE CLIP'S SOUND (owner 2026-12-25; AU-01): the battle's own cues, kept with the picture's time and mixed after it. */
describe('the sounds a filmed battle makes', () => {
  it('stand at the time of the frame they were made in, a round\'s flight later', () => {
    const s = new ClipSounds();
    s.now = 2;
    s.sound('gunHeavy', { gain: 0.5, pan: -0.3, rate: 1.1 });
    s.sound('block', { delay: 0.4 });
    expect(s.cues).toEqual([
      expect.objectContaining({ cue: 'gunHeavy', at: 2, gain: 0.5, pan: -0.3, rate: 1.1 }),
      expect.objectContaining({ cue: 'block', at: 2.4 }),
    ]);
  });

  it('keep the game\'s own rest between two of a kind, in the clip\'s time and not the phone\'s', () => {
    const s = new ClipSounds();
    const rest = COOLDOWN.gunLight / 1000;
    s.sound('gunLight', {});
    s.now = rest * 0.5;
    s.sound('gunLight', {});
    s.now = rest * 1.1;
    s.sound('gunLight', {});
    expect(s.cues.map((c) => c.at)).toEqual([0, rest * 1.1]);
  });

  it('never play the same take twice running, and every take is a file', () => {
    const s = new ClipSounds();
    for (let i = 0; i < 9; i++) { s.now = i; s.sound('boomShip', {}); }
    const takes = s.cues.map((c) => c.take);
    takes.slice(1).forEach((t, i) => { expect(t).not.toBe(takes[i]); });
    expect(Math.max(...takes)).toBeLessThanOrEqual(takesOf('boomShip'));
    for (const c of s.cues) expect(existsSync(`public${cueUrl(c.cue, c.take)}`)).toBe(true);
  });

  it('leave out what happens before the first frame kept, but carry the bed in', () => {
    const s = new ClipSounds();
    s.now = -0.2;
    s.sound('gunHeavy', {});
    s.bed(0.3);
    expect(s.cues).toEqual([]);
    expect(s.beds).toEqual([{ at: 0, level: 0.3 }]);
  });

  it('write the bed down only where it changes enough to hear', () => {
    const s = new ClipSounds();
    s.bed(0.2);
    s.now = 0.1; s.bed(0.205);
    s.now = 0.2; s.bed(0.5);
    expect(s.beds).toEqual([{ at: 0, level: 0.2 }, { at: 0.2, level: 0.5 }]);
  });
});
