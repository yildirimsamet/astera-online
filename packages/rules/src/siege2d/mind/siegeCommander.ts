import { fireOn } from '../defenses.js';
import { closedTiles } from '../flow.js';
import { mendFatigue } from '../roles.js';
import { SIEGE } from '../setup.js';
import type { SiegeState, SiegeUnit } from '../types.js';
import { edgeDistSq, ringLength, ringPoint, roomOf } from '../ways.js';
import { assign, type Fit, type Job } from './assign.js';
import { EPS_TIE, TRAVEL_SECONDS } from './board.js';
import { COMMAND_TICKS, GUARD_GAP, GUARD_KEEP, HORIZON_SECONDS, MEND_KEEP, NEAR_SLACK, POST_WAYS, SPREAD_SHARE, coverValue } from './commander.js';

/**
 * THE SIEGE'S COMMANDER (docs/savas-zekasi-plani-2026-12-16.md §6, F6): the field's board and commitment layer
 * (`commander.ts`) at a base. Every `COMMAND_TICKS` (`siegeCommands`), before its ships act, a side hands out who mends whom and where
 * each Guardian takes its post, with the field's allocator (`assign.ts`) and its numbers. What is at stake on a ship is
 * the guns' fire on it (`fireOn`): a base holds no ship of its own (owner 2026-12-13).
 */
export function commandSiege(state: SiegeState): void {
  const side = state.units.filter((u) => u.alive && u.team === 'ATTACK');
  if (side.length === 0) return;
  mend(state, side, fireOn(state));
  guard(state, side);
}

/** How far a Guardian may drift from its post before it flies back (tiles, `actGuardian`). */
export const GUARD_SLACK = 0.6;
/** How far inside its reach of a building a Guardian's post by it lies, past its slack: at the edge of it, it still strikes. */
const STRIKE_EASE = 0.1;

/** Whether the siege's commander thinks this tick: as often as the field's. */
export const siegeCommands = (state: SiegeState): boolean => state.tick % COMMAND_TICKS === 0;

/** The allocator ranks by `localId`; at a base a ship's index is its rank. */
interface Ranked { readonly localId: number; readonly u: SiegeUnit }

// sqrt, not Math.hypot: hypot is each engine's own (combat2d-determinism.test.ts)
const gapOf = (a: SiegeUnit, x: number, y: number): number => {
  const dx = a.x - x, dy = a.y - y;
  return Math.sqrt(dx * dx + dy * dy);
};

/**
 * A job for every hurt ship (menders aside): the hull it will be missing by the horizon, what it lacks now and what the
 * guns' fire on it takes, so a mender goes first where the guns fire. The work is what a mender puts back in that time.
 * Menders spread over the hurt before two mend one and keep their patient unless another is clearly worth more, as on
 * the field (owner 2026-12-17: not the school of fish). A mender with no job keeps its own way (`actHealer`): the
 * nearest hurt ship, else the nearest one.
 */
function mend(state: SiegeState, side: readonly SiegeUnit[], fire: Float64Array): void {
  const menders = side.filter((u) => u.healer);
  if (menders.length === 0) return;
  const ranked = new Map(side.map((u) => [u, { localId: u.idx, u }] as const));
  const jobs: Job<Ranked>[] = [];
  for (const o of side) {
    if (o.healer || o.hp >= o.maxHp) continue;
    const need = Math.min(o.maxHp, o.maxHp - o.hp + fire[o.idx]! * HORIZON_SECONDS);
    jobs.push({ at: ranked.get(o)!, worth: need / o.maxHp, need, cap: Infinity });
  }
  const pace = mendFatigue((state.tick - (state.firstDropTick ?? state.tick)) / SIEGE.tickRate);
  const fit: Fit<Ranked, Ranked> = {
    eta: (m, j) => Math.max(0, gapOf(m.u, j.at.u.x, j.at.u.y) - m.u.range) / m.u.speed,
    work: (m) => ((-m.u.hitDamage * pace * SIEGE.tickRate) / m.u.attackTicks) * HORIZON_SECONDS,
    has: (m) => (m.u.target?.kind === 'UNIT' ? ranked.get(state.units[m.u.target.idx]!) : undefined),
    keep: MEND_KEEP,
    spread: (j) => j.worth >= SPREAD_SHARE,
  };
  const given = assign(menders.map((m) => ranked.get(m)!), jobs, fit);
  for (const [m, g] of given) m.u.target = { kind: 'UNIT', idx: g.job.at.u.idx };
}

/**
 * A Guardian takes its post where its dome holds the most worth (`coverValue`: the back line most, a tank least; owner
 * 2026-12-17: B, by the most valuable group, not after the fire), as on the field: posts beside each ship of its side in
 * eight ways, clear of every hull and on open ground, less the road (a post `TRAVEL_SECONDS` away weighs half). It keeps
 * its post unless another holds half again as much (`GUARD_KEEP`). Guardians choose in turn; a ship under one's dome
 * counts for nothing to the next. One the player sent at a building goes there and takes no post. While the ship it is
 * set by strikes a building, its post moves to where it strikes it too, if its dome holds no less there (owner
 * 2026-12-22). With no ship left that fights, there is nothing to guard: it goes for the base itself, else it and its
 * menders wait on each other until the time runs out.
 */
function guard(state: SiegeState, side: readonly SiegeUnit[]): void {
  const guardians = side.filter((u) => u.escort);
  if (guardians.length === 0) return;
  const covered = side.some((o) => !o.escort && !o.healer) ? side.filter((o) => !o.escort) : [];
  const closed = closedTiles(state, -1);
  const taken = new Set<SiegeUnit>();
  // CPU (EN-19), as on the field (`commander.ts` `guard`): a ship under a dome by `o`, or a hull in the way of a post by
  // it, is near `o`; worked out once, for the widest dome and hull among the Guardians, the order kept.
  const domeMost = Math.max(...guardians.map((g) => g.dome)), hullMost = Math.max(...guardians.map((g) => roomOf(g.ship)));
  const nearOf = new Map<SiegeUnit, { domed: SiegeUnit[]; hulls: SiegeUnit[] }>();
  const near = (o: SiegeUnit): { domed: SiegeUnit[]; hulls: SiegeUnit[] } => {
    let n = nearOf.get(o);
    if (!n) {
      const reach = roomOf(o.ship) + hullMost + GUARD_GAP;
      n = {
        domed: covered.filter((v) => gapOf(v, o.x, o.y) <= reach + domeMost - GUARD_SLACK + NEAR_SLACK),
        hulls: side.filter((v) => gapOf(v, o.x, o.y) < reach + roomOf(v.ship) + hullMost + NEAR_SLACK),
      };
      nearOf.set(o, n);
    }
    return n;
  };
  for (const g of guardians) {
    const open = (x: number, y: number): boolean => {
      if (x < 0 || y < 0 || x >= SIEGE.size || y >= SIEGE.size) return true;
      const tile = Math.floor(y) * SIEGE.size + Math.floor(x);
      return closed[tile] === 0 && (g.jumper || state.walls[tile] === 0);
    };
    // it stands up to `GUARD_SLACK` off its post (units.ts): a ship counts as under its dome only that much inside it
    const under = (x: number, y: number, from: readonly SiegeUnit[] = covered): SiegeUnit[] =>
      from.filter((o) => !taken.has(o) && gapOf(o, x, y) <= g.dome - GUARD_SLACK);
    const held = (x: number, y: number, from: readonly SiegeUnit[] = covered): number => {
      let sum = 0;
      for (const o of from) if (!taken.has(o) && gapOf(o, x, y) <= g.dome - GUARD_SLACK) sum += coverValue(o);
      return sum;
    };
    const score = (x: number, y: number, from?: readonly SiegeUnit[]): number => held(x, y, from) / (1 + gapOf(g, x, y) / g.speed / TRAVEL_SECONDS);
    const room = roomOf(g.ship);
    const clear = (x: number, y: number, hulls: readonly SiegeUnit[] = side): boolean => {
      if (!open(x, y)) return false;
      for (const v of hulls) if (v !== g && gapOf(v, x, y) < roomOf(v.ship) + room) return false;
      return true;
    };
    const free = g.order < 0;
    const had = g.ward >= 0 ? state.units[g.ward] : undefined;
    let best: { by: SiegeUnit; dx: number; dy: number } | undefined, bestScore = 0;
    const weigh = (o: SiegeUnit, dx: number, dy: number, keep: number, from?: readonly SiegeUnit[]): void => {
      const sc = score(o.x + dx, o.y + dy, from) * keep;
      if (sc > bestScore + EPS_TIE) { best = { by: o, dx, dy }; bestScore = sc; }
    };
    const posts = (o: SiegeUnit, hulls?: readonly SiegeUnit[]): (readonly [number, number])[] => {
      const reach = roomOf(o.ship) + roomOf(g.ship) + GUARD_GAP;
      const out: (readonly [number, number])[] = [];
      for (const [wx, wy] of POST_WAYS) if (clear(o.x + wx * reach, o.y + wy * reach, hulls)) out.push([wx * reach, wy * reach]);
      return out;
    };
    // It keeps the ship it is set by: its post while that is open ground; once its ship has walked it into a building
    // or a wall, another post by the same ship, held as firmly (at a base the ships walk along the buildings). While its
    // ship strikes, its post may be the far one it strikes from too (`strikePost`), and loses the ships there sooner: the
    // posts right by its ship hold it as firmly then, or it let its ship go more often than before (3.9 a minute, 3.5
    // before, now 3.1; measured 2026-12-23).
    if (free && had?.alive && covered.includes(had)) {
      const stands = open(had.x + g.postX, had.y + g.postY);
      if (stands) weigh(had, g.postX, g.postY, 1 + GUARD_KEEP);
      if (!stands || had.target?.kind === 'BUILDING') for (const [dx, dy] of posts(had)) weigh(had, dx, dy, 1 + GUARD_KEEP);
    }
    if (free) for (const o of covered) {
      const { domed, hulls } = near(o);
      for (const [dx, dy] of posts(o, hulls)) weigh(o, dx, dy, 1, domed);
    }
    const w = bestScore > 0 ? best : undefined;
    g.ward = w?.by.idx ?? -1;
    if (!w) continue;
    const post = strikePost(state, g, w.by, { x: w.by.x + w.dx, y: w.by.y + w.dy }, clear, held);
    g.postX = post.x - w.by.x; g.postY = post.y - w.by.y;
    for (const o of under(post.x, post.y)) taken.add(o);
  }
}

/**
 * A Guardian's post while the ship it is set by (`by`) strikes a building: the nearest clear spot to it on the line round
 * that building it strikes from, where its dome holds no less than at `post`; `post` itself when there is none, or when
 * it strikes from there already.
 */
function strikePost(state: SiegeState, g: SiegeUnit, by: SiegeUnit, post: { x: number; y: number },
  clear: (x: number, y: number) => boolean, held: (x: number, y: number) => number): { x: number; y: number } {
  const b = by.target?.kind === 'BUILDING' ? state.buildings[by.target.idx] : undefined;
  if (!b?.alive || edgeDistSq(by.x, by.y, b.x, b.y, b.w, b.h) > by.range * by.range) return post;
  const off = g.range - GUARD_SLACK - STRIKE_EASE;
  if (edgeDistSq(post.x, post.y, b.x, b.y, b.w, b.h) <= off * off) return post;
  const least = held(post.x, post.y), length = ringLength(b, off), spots = Math.ceil(length);
  let best = post, road = Infinity;
  for (let k = 0; k < spots; k++) {
    const p = ringPoint(b, off, (k * length) / spots), d = gapOf(g, p.x, p.y);
    if (d < road - EPS_TIE && clear(p.x, p.y) && held(p.x, p.y) >= least - EPS_TIE) { best = p; road = d; }
  }
  return best;
}
