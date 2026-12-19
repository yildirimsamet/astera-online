import { describe, expect, it } from 'vitest';
import { assign, type Fit, type Job } from '../src/siege2d/mind/assign.js';
import { KEEP, TRAVEL_SECONDS } from '../src/siege2d/mind/board.js';

/**
 * THE ALLOCATOR (docs/savas-zekasi-plani-2026-12-16.md §5.2): greedy capacity assignment (Halo 3's objectives, Isla
 * GDC 2008) scored by what is still at stake after the help already on its way (WoW's HealComm), less the time to get
 * there, plus a bonus for the job a ship already has (utility inertia).
 */
interface Ship { localId: number; eta: Record<number, number>; work: number; on?: Target }
interface Target { localId: number }

const ship = (localId: number, eta: Record<number, number>, work = 1, on?: Target): Ship => ({ localId, eta, work, on });
const fit: Fit<Ship, Target> = { eta: (w, j) => w.eta[j.at.localId] ?? Infinity, work: (w) => w.work, has: (w) => w.on };
const job = (at: Target, worth: number, need = 1, cap = 9): Job<Target> => ({ at, worth, need, cap });
const on = (out: ReturnType<typeof assign<Ship, Target>>, w: Ship): number | undefined => out.get(w)?.job.at.localId;

describe('assign: who takes which job', () => {
  it('the job most at stake goes first, to the worker nearest it', () => {
    const a = { localId: 0 }, b = { localId: 1 };
    const near = ship(0, { 0: 0, 1: 0 }), far = ship(1, { 0: 3, 1: 3 });
    const out = assign([far, near], [job(b, 0.5), job(a, 1)], fit);
    expect(on(out, near)).toBe(0);
    expect(on(out, far)).toBe(1);
  });

  it('a job takes no more workers than its need: a worker whose job is full stays free', () => {
    const a = { localId: 0 };
    const w0 = ship(0, { 0: 0 }), w1 = ship(1, { 0: 0 });
    const out = assign([w0, w1], [job(a, 1, 1)], fit);
    expect(on(out, w0)).toBe(0);
    expect(out.has(w1)).toBe(false);
  });

  it('a job takes no more workers than its cap, whatever its need', () => {
    const a = { localId: 0 };
    const ws = [0, 1, 2, 3].map((i) => ship(i, { 0: 0 }));
    const out = assign(ws, [job(a, 1, 10, 3)], fit);
    expect(out.size).toBe(3);
  });

  it('what is left at stake counts: a deep wound takes a second worker before a light one gets its first, then the light one', () => {
    const deep = { localId: 0 }, light = { localId: 1 };
    const ws = [0, 1, 2].map((i) => ship(i, { 0: 0, 1: 0 }));
    // deep: 1.0 at stake over 3 units of work; light: 0.6 over 1 — after one worker the deep one still has 0.67 at stake
    const out = assign(ws, [job(deep, 1, 3), job(light, 0.6, 1)], fit);
    expect([...out.values()].filter((g) => g.job.at === deep)).toHaveLength(2);
    expect([...out.values()].filter((g) => g.job.at === light)).toHaveLength(1);
    expect(out.get(ws[2]!)!.job.at).toBe(light);
  });

  it(`the road counts: a job worth ${String(1)} at ${String(TRAVEL_SECONDS)} s away weighs half, so a nearer one worth more than half wins`, () => {
    const far = { localId: 0 }, near = { localId: 1 };
    const w = ship(0, { 0: TRAVEL_SECONDS, 1: 0 });
    expect(on(assign([w], [job(far, 1), job(near, 0.55)], fit), w)).toBe(1);
    expect(on(assign([w], [job(far, 1), job(near, 0.45)], fit), w)).toBe(0);
  });

  it('a job out of reach (no road) is never taken', () => {
    const a = { localId: 0 };
    const w = ship(0, {});
    expect(assign([w], [job(a, 1)], fit).size).toBe(0);
  });

  it('a kind of job may ask for a firmer hold than `KEEP` (`Fit.keep`): a worker keeps it unless another is worth more than that much more', () => {
    const mine = { localId: 0 }, other = { localId: 1 };
    const firm: Fit<Ship, Target> = { ...fit, keep: 0.5 };
    const stays = ship(0, { 0: 0, 1: 0 }, 1, mine);
    expect(on(assign([stays], [job(mine, 0.5), job(other, 0.5 * 1.5 - 0.01)], firm), stays)).toBe(0);
    expect(on(assign([stays], [job(mine, 0.5), job(other, 0.5 * 1.5 + 0.01)], firm), stays)).toBe(1);
  });

  it(`a worker keeps its job unless another is worth more than ${String(1 + KEEP)} times as much`, () => {
    const mine = { localId: 0 }, other = { localId: 1 };
    const stays = ship(0, { 0: 0, 1: 0 }, 1, mine);
    expect(on(assign([stays], [job(mine, 0.5), job(other, 0.5 * (1 + KEEP) - 0.01)], fit), stays)).toBe(0);
    expect(assign([stays], [job(mine, 0.5), job(other, 0.5)], fit).get(stays)!.why).toBe('keeps');
    const goes = ship(0, { 0: 0, 1: 0 }, 1, mine);
    expect(on(assign([goes], [job(mine, 0.5), job(other, 0.5 * (1 + KEEP) + 0.01)], fit), goes)).toBe(1);
  });

  it('says why: first on a job, joining one already taken, or keeping its own', () => {
    const a = { localId: 0 };
    const w0 = ship(0, { 0: 0 }, 1, a), w1 = ship(1, { 0: 1 });
    const out = assign([w0, w1], [job(a, 1, 2)], fit);
    expect(out.get(w0)!.why).toBe('keeps');
    expect(out.get(w1)!.why).toBe('joins');
    const fresh = ship(2, { 0: 0 });
    expect(assign([fresh], [job(a, 1)], fit).get(fresh)!.why).toBe('first');
  });

  it('ties go to the lowest localId, whatever order the lists come in (mirror symmetry)', () => {
    const a = { localId: 0 }, b = { localId: 1 };
    const w0 = ship(0, { 0: 0, 1: 0 }), w1 = ship(1, { 0: 0, 1: 0 });
    for (const [workers, jobs] of [
      [[w0, w1], [job(a, 1, 1), job(b, 1, 1)]],
      [[w1, w0], [job(b, 1, 1), job(a, 1, 1)]],
    ] as const) {
      const out = assign(workers, jobs, fit);
      expect(on(out, w0)).toBe(0);
      expect(on(out, w1)).toBe(1);
    }
  });
});
