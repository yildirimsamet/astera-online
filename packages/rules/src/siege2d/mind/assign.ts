import { EPS_TIE, KEEP, TRAVEL_SECONDS } from './board.js';

/**
 * THE ALLOCATOR (docs/savas-zekasi-plani-2026-12-16.md §5.2): hands a side's ships their jobs by greedy capacity
 * assignment (Halo 3's objectives, Isla GDC 2008). Over and over it takes the free ship and open job with the best
 * score, until no free ship fits an open job. The score is
 * - what the job is worth for the share of it still undone once the ships already on it are counted (WoW's HealComm:
 *   two menders do not both fill one wound while another bleeds),
 * - less the road there (a job `TRAVEL_SECONDS` away weighs half),
 * - more for the job a ship already has (`KEEP`, utility inertia: it changes its mind only for something clearly better;
 *   a kind of job whose change costs more may ask for a firmer hold, `Fit.keep`).
 * Jobs a kind of work spreads over (`Fit.spread`) are handed out one ship each first, while a free ship can reach one
 * nobody has; only then do ships join others (a raid's healers split over the wounded before two heal one).
 * Ties go to the lowest `localId`, ship first, then job, so both sides choose alike whatever order their lists are in.
 */

/** A job: the ship it is about, how much it matters, how much work it takes, and how many ships it takes at most. */
export interface Job<T> { readonly at: T; readonly worth: number; readonly need: number; readonly cap: number }
/**
 * How a ship fits a job: seconds to get to it (Infinity: beyond its reach), the work it does there, the job it has now,
 * and how much more it values that job than another (`KEEP` unless said).
 */
export interface Fit<W, T> {
  eta(w: W, job: Job<T>): number;
  work(w: W, job: Job<T>): number;
  has(w: W): T | undefined;
  readonly keep?: number;
  spread?(job: Job<T>): boolean;
}
/** A job handed out, and why: the first ship on it, one joining others on it, or one keeping its own. */
export interface Given<T> { readonly job: Job<T>; readonly why: 'first' | 'joins' | 'keeps' }

interface Ranked { readonly localId: number }

export function assign<W extends Ranked, T extends Ranked>(workers: readonly W[], jobs: readonly Job<T>[], fit: Fit<W, T>): Map<W, Given<T>> {
  const out = new Map<W, Given<T>>();
  const left = jobs.map((j) => j.need);
  const taken = jobs.map(() => 0);
  const free = new Set(workers);
  const keep = 1 + (fit.keep ?? KEEP);
  const pick = (open: boolean): { best: W | undefined; bestJob: number } => {
    let best: W | undefined, bestJob = -1, bestScore = 0;
    for (const w of free) {
      const has = fit.has(w);
      for (let k = 0; k < jobs.length; k++) {
        const j = jobs[k]!, undone = left[k]!;
        if (undone <= 0 || taken[k]! >= j.cap) continue;
        if (open && (taken[k]! > 0 || !fit.spread!(j))) continue;
        const eta = fit.eta(w, j);
        if (!Number.isFinite(eta)) continue;
        const score = ((j.worth * undone) / j.need / (1 + eta / TRAVEL_SECONDS)) * (has === j.at ? keep : 1);
        if (score <= 0) continue;
        const d = score - bestScore;
        const wins = best === undefined || d > EPS_TIE
          || (Math.abs(d) <= EPS_TIE && (w.localId < best.localId || (w === best && j.at.localId < jobs[bestJob]!.at.localId)));
        if (wins) { best = w; bestJob = k; bestScore = score; }
      }
    }
    return { best, bestJob };
  };
  for (;;) {
    const first = fit.spread ? pick(true) : { best: undefined, bestJob: -1 };
    const { best, bestJob } = first.best !== undefined ? first : pick(false);
    if (best === undefined) return out;
    const j = jobs[bestJob]!;
    out.set(best, { job: j, why: fit.has(best) === j.at ? 'keeps' : taken[bestJob]! > 0 ? 'joins' : 'first' });
    left[bestJob] = left[bestJob]! - fit.work(best, j);
    taken[bestJob] = taken[bestJob]! + 1;
    free.delete(best);
  }
}
