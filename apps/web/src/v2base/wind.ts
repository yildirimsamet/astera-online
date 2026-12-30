import { MEYDAN } from '@astera/rules/siege2d';
import { advanceLive, takeFieldEvents, type LiveRaid } from './liveRaid.js';

/**
 * A BATTLE WOUND ON UNSEEN: the same steps it is played by, with nothing drawn, sounded or felt. The share film winds to
 * its opening (`clip.ts`), a replay to its breaking moment (`replayMoment.ts`).
 */
const STEP_MS = 1000 / MEYDAN.tickRate;
/** How long the page is kept from its own work at a time (ms): under a frame, so a slow phone never freezes. */
const SLICE_MS = 8;

export function windStep(live: LiveRaid): void {
  live.carry = 0;
  // A hair over a step, so rounding never leaves one out.
  advanceLive(live, STEP_MS + 1e-6);
}

const short = (live: LiveRaid, tick: number): boolean => live.battle !== null && !live.battle.finished && live.battle.tick < tick;

/** What the steps told the picture is thrown away: none of it plays when the drawing starts. */
function forget(live: LiveRaid): void {
  takeFieldEvents(live);
  live.carry = 0;
}

/** Winds `live` to `tick`, or to its end, at one go. */
export function windTo(live: LiveRaid, tick: number): void {
  while (short(live, tick)) windStep(live);
  forget(live);
}

/** The same in slices, the page getting its turn between two; false when `stop` ended it first. */
export async function windInSlices(live: LiveRaid, tick: number, stop: AbortSignal): Promise<boolean> {
  while (!stop.aborted) {
    const until = performance.now() + SLICE_MS;
    while (short(live, tick) && performance.now() < until) windStep(live);
    forget(live);
    if (!short(live, tick)) return true;
    await new Promise((next) => { setTimeout(next, 0); });
  }
  return false;
}
