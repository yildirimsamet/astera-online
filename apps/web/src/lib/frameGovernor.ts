/**
 * DOES THIS PHONE KEEP UP, AND WHICH RESOLUTION DOES IT GET (owner 2026-12-26, v2 growth phase 3). It is told each drawn
 * frame's time and the rate its scene asked for, and answers with a step of `AUTO_PRESETS` (`quality.ts`). It knows no
 * scene and keeps numbers only: nothing is allocated for a frame.
 *
 * Pace is the drawn rate against the ASKED rate, never against 60: the galaxy draws 24 to 30 on purpose, 15 behind a sheet.
 */
export const LOWEST_STEP = 3;
/** A scene that has just come up, or come back to the front, is still building itself. */
export const WARM_MS = 3_000;
export const WINDOW_MS = 2_000;
/** One frame longer than this is a hitch, not the phone's pace; two in a row are (a phone drawing three a second). */
export const STALL_MS = 250;
/** A tab in the background is woken once a second. */
const ASLEEP_MS = 900;
/** Two windows in a row under this share of the asked rate are slow. */
const SLOW = 0.75;
/** A step that did not speed the scene up by this was not about pixels: a battery saver's cap, a busy processor. */
const GAIN = 1.1;
/** The new picture's buffers are made in the first frames after a step. */
const SETTLE_MS = 500;

export class FrameGovernor {
  /** The last step known to help; `step` is ahead of it while a new one is on trial. */
  proven: number;
  private last = -1;
  private lastWanted = 0;
  private from = 0;
  private drawn = 0;
  private asked = 0;
  /** The pace of the window before this one; below 0 when there is none. */
  private before = -1;
  /** The pace a step on trial has to beat; 0 when none is on trial. */
  private beat = 0;
  private quiet = false;
  private stalled = false;

  constructor(public step: number) { this.proven = step; }

  /** The scene is another one, was away, or is loading: warm up again. A step still on trial is taken back. */
  restart(): void {
    this.last = -1;
    this.step = this.proven;
    this.beat = 0;
    this.clear();
  }

  /** A frame drawn `at` this instant by a scene asking for `wantedFps`. True when `step` or `proven` has changed. */
  frame(at: number, wantedFps: number): boolean {
    if (this.quiet || (this.step >= LOWEST_STEP && this.beat === 0)) return false;
    const { last } = this;
    // The frame was asked for at the rate of its beginning or of its end: the slower one is fair.
    const wanted = this.lastWanted === 0 ? wantedFps : Math.min(wantedFps, this.lastWanted);
    this.last = at;
    this.lastWanted = wantedFps;
    if (last < 0) { this.from = at + WARM_MS; return false; }
    const took = at - last;
    const lone = took > STALL_MS && !this.stalled;
    this.stalled = took > STALL_MS;
    if (last < this.from || took <= 0 || lone || took > ASLEEP_MS) return false;
    this.drawn += took;
    this.asked += 1000 / wanted;
    if (this.drawn < WINDOW_MS) return false;
    const pace = this.asked / this.drawn;
    this.drawn = 0;
    this.asked = 0;
    const { before } = this;
    this.before = pace;
    return before >= 0 && this.judge(before, pace, at);
  }

  private judge(before: number, pace: number, at: number): boolean {
    const both = (before + pace) / 2;
    const tried = this.beat > 0;
    if (tried) {
      if (both < this.beat * GAIN) {
        this.step = this.proven;
        this.quiet = true;
        return true;
      }
      this.proven = this.step;
      this.beat = 0;
    }
    if (before >= SLOW || pace >= SLOW || this.step >= LOWEST_STEP) return tried;
    this.step += 1;
    this.beat = both;
    this.from = at + SETTLE_MS;
    this.clear();
    return true;
  }

  private clear(): void {
    this.drawn = 0;
    this.asked = 0;
    this.before = -1;
  }
}
