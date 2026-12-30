import { commanderEdge } from '../../base2d/commander.js';
import type { FieldGroup, FieldNote, FieldShip, FieldState } from '../field.js';
import { BARRIER_REACH, CABLE, CLOSE_BAND, HISAR_AEGIS_COS, LANCE, PULSE, SWEEP, armourDealt, domeEntry, facesFrom, frontOf, returnable } from '../roles.js';
import type { SiegeTeam } from '../types.js';
import { detAtan2 } from '../../combat2d/detMath.js';

/**
 * THE FLEET'S BOARD (docs/savas-zekasi-plani-2026-12-16.md §5.1): what every mind on the field reads alike — distances,
 * who stands in the back line, who is striking whom and what that fire takes — and the AI lab's trace of choices.
 */
export const span = (dx: number, dy: number): number => Math.sqrt(dx * dx + dy * dy);
/** Hull to hull. */
export const gapOf = (a: FieldShip, b: FieldShip): number => span(a.x - b.x, a.sy - b.sy) - a.radius - b.radius;
/** The back line: guns that keep their distance and the menders. */
export const isBack = (u: FieldShip): boolean => u.move === 'KITE' || u.move === 'SUPPORT';
export const EPS_TIE = 1e-9;
/**
 * Commitment (the inertia of Utility AI): what a ship already does counts this much more than what it might do next —
 * its target (`field.ts`) and its job (`assign.ts`) — so it changes its mind only for something clearly better. Measured
 * 2026-12-17 (100 battles, 0 to 1): the nose shake stops falling at one half, while the menders' herd and the shots
 * wasted on the dying keep rising past it. Menders hold more lightly (`commander.ts` `MEND_KEEP`).
 */
export const KEEP = 0.5;
/** A gun counts as striking its target out to its reach plus this (it closes the last of the gap as it fires). */
export const STRIKE_SLACK = 2;
/** An angle brought into (−π, π]. */
export const wrapAngle = (a: number): number => {
  let t = a;
  while (t > Math.PI) t -= 2 * Math.PI;
  while (t < -Math.PI) t += 2 * Math.PI;
  return t;
};

// ── Barriers, lines, divers: what a shot meets ───────────────────────────────────────────────────────────────

/** A barrier stands: charged, not broken, not jammed. */
export const barrierUp = (w: FieldShip): boolean => w.barrier > 0 && w.down === 0 && w.jammed === 0;

/** `w`'s barrier, round its true nose (`face`, which turns at `turnRate`), faces `from`. */
export const facesByNose = (w: FieldShip, from: { x: number; sy: number }): boolean =>
  facesFrom(w.face, from.x - w.x, from.sy - w.sy, w.commander === 'HISAR' ? HISAR_AEGIS_COS : frontOf(w.ship));

/** A Shield's front: a barrier round the nose (a dome is a barrier too, all round its ship; `FieldShip.dome`). */
export const hasFront = (u: FieldShip): boolean => u.barrierMax > 0 && u.dome === 0;

/** Where a shot is stopped: the ship whose barrier takes it, and the point it stops at (for a dome, on its edge). */
export interface Wall { readonly by: FieldShip; readonly x: number; readonly sy: number }

/** The nearest standing front of `barriers` (not `mark`'s own) facing `u` across its line of fire at `mark`, and how far along the line. */
function frontInWay(u: { x: number; sy: number }, mark: FieldShip, barriers: readonly FieldShip[]): { w: FieldShip; t: number } | undefined {
  const lx = mark.x - u.x, ly = mark.sy - u.sy, len2 = lx * lx + ly * ly;
  if (len2 < 1e-9) return undefined;
  let best: FieldShip | undefined, bestT = 1;
  for (const w of barriers) {
    if (w === mark || w.dome > 0) continue;
    const t = ((w.x - u.x) * lx + (w.sy - u.sy) * ly) / len2;
    if (t <= 0 || t >= bestT) continue;
    const px = u.x + lx * t - w.x, py = u.sy + ly * t - w.sy, reach = w.radius + BARRIER_REACH;
    if (px * px + py * py > reach * reach) continue;
    if (!facesByNose(w, u)) continue;
    best = w; bestT = t;
  }
  return best ? { w: best, t: bestT } : undefined;
}

/** The first standing dome of `barriers` a shot from `u` to `at` comes into from outside, and where along the line (`domeEntry`). */
export function domeInWay(u: { x: number; sy: number }, at: { x: number; sy: number }, barriers: readonly FieldShip[]): { w: FieldShip; t: number } | undefined {
  let best: FieldShip | undefined, bestT = Infinity;
  for (const w of barriers) {
    if (w.dome <= 0) continue;
    const t = domeEntry(u.x, u.sy, at.x, at.sy, w.x, w.sy, w.dome);
    if (t === undefined || t >= bestT) continue;
    best = w; bestT = t;
  }
  return best ? { w: best, t: bestT } : undefined;
}

/**
 * Where `u`'s shot at `mark` is stopped: by the first barrier on its way — a front facing it across the line, or a dome it
 * comes into — else by `mark`'s own front facing `u`; none, the shot goes home.
 */
export function wallFor(u: { x: number; sy: number }, mark: FieldShip, barriers: readonly FieldShip[]): Wall | undefined {
  const front = frontInWay(u, mark, barriers), dome = domeInWay(u, mark, barriers);
  if (dome && (!front || dome.t < front.t)) return { by: dome.w, x: u.x + (mark.x - u.x) * dome.t, sy: u.sy + (mark.sy - u.sy) * dome.t };
  if (front) return { by: front.w, x: front.w.x, sy: front.w.sy };
  return hasFront(mark) && barrierUp(mark) && facesByNose(mark, u) ? { by: mark, x: mark.x, sy: mark.sy } : undefined;
}

/**
 * What stops a lance from `u` on `v`, a ship on its line (the lance passes barriers, but not the blow on a ship behind
 * one): `v`'s own front facing `u`, else a standing dome over `v` that `u` fires into from outside.
 */
export function lanceStop(u: FieldShip, v: FieldShip, barriers: readonly FieldShip[]): FieldShip | undefined {
  if (hasFront(v) && barrierUp(v) && facesByNose(v, u)) return v;
  for (const w of barriers) {
    if (w.dome > 0 && span(v.x - w.x, v.sy - w.sy) <= w.dome && span(u.x - w.x, u.sy - w.sy) > w.dome) return w;
  }
  return undefined;
}

/** A Mirror whose raised front faces `u`: a lance or a beam that comes on it goes no further. */
const mirrors = (w: FieldShip, u: FieldShip): boolean => w.ship === 'MIRROR' && barrierUp(w) && facesByNose(w, u);

/** The ships of `foes` a Colossus's beam from `u` strikes, swept `SWEEP.arc` round `heading`: all but those behind a Mirror facing it. */
export function sweptBy(u: FieldShip, heading: number, foes: readonly FieldShip[]): { v: FieldShip; off: number }[] {
  const reach = u.range + u.radius + SWEEP.past;
  const faces = foes.filter((w) => mirrors(w, u));
  return foes.flatMap((v) => {
    const dx = v.x - u.x, dy = v.sy - u.sy, d = span(dx, dy);
    if (d > reach + v.radius) return [];
    const off = d < 1e-6 ? 0 : wrapAngle(detAtan2(dy, dx) - heading);
    return Math.abs(off) > SWEEP.arc / 2 || (faces.length > 0 && frontInWay(u, v, faces)) ? [] : [{ v, off }];
  });
}

/** The hull a Hook's cable from `u` at `mark` takes: the first foe on its way, else `mark` itself. */
export function cableTakes(u: FieldShip, mark: FieldShip, foes: readonly FieldShip[]): FieldShip {
  const lx = mark.x - u.x, ly = mark.sy - u.sy, len2 = lx * lx + ly * ly;
  let best = mark, bestT = 1;
  if (len2 < 1e-9) return mark;
  for (const w of foes) {
    if (w === mark) continue;
    const t = ((w.x - u.x) * lx + (w.sy - u.sy) * ly) / len2;
    if (t <= 0 || t > bestT + EPS_TIE || (Math.abs(t - bestT) <= EPS_TIE && best.localId < w.localId)) continue;
    const px = u.x + lx * t - w.x, py = u.sy + ly * t - w.sy, reach = w.radius * CABLE.wide;
    if (px * px + py * py <= reach * reach) { best = w; bestT = t; }
  }
  return best;
}

/** The ships of `foes` a lance from `u` at `mark` runs through, nearest first (it passes barriers but a Mirror's; `LANCE`). */
export function lanceThrough(u: FieldShip, mark: FieldShip, foes: readonly FieldShip[]): FieldShip[] {
  const len = span(mark.x - u.x, mark.sy - u.sy) || 1;
  const dx = (mark.x - u.x) / len, dy = (mark.sy - u.sy) / len;
  const reach = u.range + u.radius + LANCE.past;
  const line = foes
    .map((v) => ({ v, t: (v.x - u.x) * dx + (v.sy - u.sy) * dy }))
    .filter(({ v, t }) => {
      if (t <= 0 || t > reach + v.radius) return false;
      const px = v.x - u.x - dx * t, py = v.sy - u.sy - dy * t, wide = v.radius + LANCE.wide;
      return px * px + py * py <= wide * wide;
    })
    .sort((a, b) => (Math.abs(a.t - b.t) > EPS_TIE ? a.t - b.t : a.v.localId - b.v.localId))
    .map(({ v }) => v);
  const end = line.findIndex((v) => mirrors(v, u));
  return end < 0 ? line : line.slice(0, end + 1);
}

/** A diver: a seen foe with a short gun (this reach at most)… */
export const DIVER_REACH = CLOSE_BAND;
/** A far gun whose shot a barrier stops (`field.ts` `release`): not a Bomber's shell (it falls from above), not a lance or
 *  a Colossus's beam (they run through), not a Hook's cable; a gun beyond `DIVER_REACH`. What a Shield screens its side from. */
export const farStoppable = (f: FieldShip): boolean =>
  f.range > DIVER_REACH && f.ship !== 'BOMBER' && f.ship !== 'LANCER' && f.ship !== 'COLOSSUS' && f.ship !== 'HOOK';
/** What `w` screens its side from: a Shield from the far guns a barrier stops, a Mirror from those it sends back. */
export const screensFrom = (w: FieldShip): ((f: FieldShip) => boolean) => (w.ship === 'MIRROR' ? (f) => returnable(f.ship) : farStoppable);
/** …within reach of a ship of the back line `back`. */
export const isDiver = (d: FieldShip, back: readonly FieldShip[]): boolean =>
  d.alive && d.stealth === 0 && d.hitDamage > 0 && d.range <= DIVER_REACH && back.some((b) => gapOf(d, b) <= d.range + STRIKE_SLACK);

/**
 * How long a shot at `speed` takes to meet a ship at `p` from the shooter, flying on at `v` (Endless Sky's
 * `RendezvousTime`: the least t ≥ 0 with |p + v·t| = speed·t). A ship it cannot meet is shot where it is (0).
 */
export function rendezvous(p: { x: number; sy: number }, v: { x: number; sy: number }, speed: number): number {
  const a = v.x * v.x + v.sy * v.sy - speed * speed;
  const b = 2 * (p.x * v.x + p.sy * v.sy);
  const c = p.x * p.x + p.sy * p.sy;
  if (Math.abs(a) < 1e-12) return b < 0 ? -c / b : 0;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return 0;
  const root = Math.sqrt(disc);
  const t1 = (-b - root) / (2 * a), t2 = (-b + root) / (2 * a);
  const t = Math.min(t1 >= 0 ? t1 : Infinity, t2 >= 0 ? t2 : Infinity);
  return Number.isFinite(t) ? t : 0;
}

// ── The ledger (Zero-K's overkill prevention): what the blows on their way to a ship will take off it ────────────

/** A blow as `by` looses it: weaker while it is jammed. */
export function rawBlow(by: FieldShip, blow: number): number {
  return by.jammed > 0 ? blow * PULSE.damage : blow;
}

/**
 * A blow `by` loosed (`loosed`: as it left, `rawBlow`) as it comes on `to`, before armour: stronger on a broken ship
 * (`vsBrokenPct`). What `by` was when it loosed the blow goes with it; a jam that comes after does not reach a shot on its
 * way (one tick's pulses would weaken another's shots by the order they were resolved in, R2-F9).
 */
export function blowOn(by: FieldShip, to: FieldShip, loosed: number): number {
  const blow = by.commander && to.commander ? loosed * commanderEdge(by.commander, to.commander) : loosed;
  return by.vsBrokenPct > 0 && (to.shredded > 0 || to.down > 0) ? blow * (1 + by.vsBrokenPct / 100) : blow;
}

/** What a loosed blow takes off `to` as things stand: all of it off a barrier that stops it, else what its armour lets by. */
export function tollOf(by: FieldShip, to: FieldShip, blow: number, blocked: boolean): number {
  const raw = blowOn(by, to, blow);
  return blocked ? raw : armourDealt(raw, to.armor - to.shredded);
}

/** The ledger finishes `o`: the blows on their way to it — in flight, and aimed unless `inFlightOnly` — take all it has (5 % to spare). */
export function finished(o: FieldShip, inFlightOnly = false): boolean {
  // Plates swallow blows whole, however heavy: what is on its way may take nothing off it.
  if (o.plates > 0) return false;
  return (o.incomingDmg + (inFlightOnly ? 0 : o.aimedDmg)) * 0.95 >= o.hp + (o.down === 0 ? o.barrier : 0);
}


/** Record a changed choice in the AI lab's trace (a no-op in real battles). */
export function note(state: FieldState, u: FieldShip, kind: FieldNote['kind'], was: number, now: number, why: string): void {
  if (state.trace && was !== now) state.trace.push({ tick: state.tick, ship: u.idx, kind, to: now, why });
}

/** The nearest of `ships` to `to` (ties: lowest `localId`); undefined when there are none. */
export function nearestTo(ships: readonly FieldShip[], to: FieldShip): FieldShip | undefined {
  let best: FieldShip | undefined, bestGap = Infinity;
  for (const s of ships) {
    const g = gapOf(s, to);
    if (g < bestGap - EPS_TIE || (Math.abs(g - bestGap) <= EPS_TIE && best && s.localId < best.localId)) { best = s; bestGap = g; }
  }
  return best;
}

/**
 * Who is striking each ship of `team` (foes with a gun on it, within their reach + `STRIKE_SLACK`), read before anyone
 * decides this tick, so both sides see the same picture (mirror symmetry).
 */
export function strikersOf(state: FieldState, team: SiegeTeam): Map<number, FieldShip[]> {
  const out = new Map<number, FieldShip[]>();
  for (const f of state.ships) {
    if (!f.alive || f.team === team || f.hitDamage <= 0 || f.target < 0) continue;
    const t = state.ships[f.target]!;
    if (!t.alive || t.team !== team || gapOf(f, t) > f.range + STRIKE_SLACK) continue;
    const list = out.get(t.idx);
    if (list) list.push(f); else out.set(t.idx, [f]);
  }
  return out;
}

/** What `by`'s gun takes off `to` a second: its blow (weaker while jammed) after `to`'s armour, the floor always through. */
export function dpsOn(by: FieldShip, to: FieldShip, tickRate: number): number {
  return (armourDealt(rawBlow(by, by.hitDamage), to.armor - to.shredded) * tickRate) / by.attackTicks;
}

/** What is this many seconds away weighs half: a job's road (`assign.ts`), a foe's way to reach a ship (`threatSide`). */
export const TRAVEL_SECONDS = 3;

/** A felt threat fades this much at each of its side's thoughts (twice a second) once the fire stops: by half in about
 *  1.5 s (a literal, so every engine agrees). */
export const THREAT_FADE = 0.797;

/** What a side reads of the foe's fire this tick (`sense`). */
export interface Sensed {
  /** Who strikes each ship. */
  readonly strikers: ReadonlyMap<number, FieldShip[]>;
  /** Whose fire is meant for each ship: those who strike it, and those a taunt drew off it onto a tank beside it. */
  readonly aimed: ReadonlyMap<number, FieldShip[]>;
}

/**
 * What the foe's fire does to each ship of `team`: who strikes it, the fire it takes (`FieldShip.threat`, per second
 * after armour — felt at once, fading slowly once the fire stops: an envelope, Starsector's timed ship flags made
 * smooth, so the side's jobs do not blink as foes swing their guns), and whose fire is meant for it.
 */
export function sense(state: FieldState, team: SiegeTeam, tickRate: number): Sensed {
  const strikers = strikersOf(state, team);
  const aimed = new Map<number, FieldShip[]>();
  for (const [at, list] of strikers) {
    for (const f of list) {
      const drawnOff = f.drawnOff >= 0 ? state.ships[f.drawnOff]! : undefined;
      const meant = drawnOff?.alive && drawnOff.team === team ? drawnOff.idx : at;
      const on = aimed.get(meant);
      if (on) on.push(f); else aimed.set(meant, [f]);
    }
  }
  for (const u of state.ships) {
    if (!u.alive || u.team !== team) continue;
    let now = 0, far = 0;
    for (const f of strikers.get(u.idx) ?? []) {
      const dps = dpsOn(f, u, tickRate);
      now += dps;
      if (farStoppable(f)) far += dps;
    }
    u.threat = Math.max(now, u.threat * THREAT_FADE);
    u.farThreat = Math.max(far, u.farThreat * THREAT_FADE);
  }
  return { strikers, aimed };
}

/**
 * Where the danger to a ship comes from (a threat influence field): the sum of the directions to the seen foes (those
 * `from` admits), each weighed by the blows it would land on the ship and by how soon it could (a foe `TRAVEL_SECONDS`
 * from reach weighs half — the allocator's yardstick). Unlike "the nearest foe" it turns smoothly as foes move, and
 * leans to the heavy gun rather than the near light one. A unit vector, or nothing with no foe in sight.
 */
export function threatSide(state: FieldState, u: FieldShip, tickRate: number, from: (f: FieldShip) => boolean = () => true): { x: number; sy: number } | undefined {
  let x = 0, sy = 0;
  for (const f of state.ships) {
    if (!f.alive || f.team === u.team || f.stealth > 0 || f.hitDamage <= 0 || !from(f)) continue;
    const d = span(f.x - u.x, f.sy - u.sy);
    if (d < EPS_TIE) continue;
    const out = gapOf(f, u) - f.range;
    const soon = out > 0 ? out / f.speed : 0; // in reach it fires now; a foe that cannot move never comes (Infinity)
    const weight = dpsOn(f, u, tickRate) / (1 + soon / TRAVEL_SECONDS);
    x += ((f.x - u.x) / d) * weight;
    sy += ((f.sy - u.sy) / d) * weight;
  }
  const len = span(x, sy);
  return len > EPS_TIE ? { x: x / len, sy: sy / len } : undefined;
}

/**
 * The group a ship marches with, while that group has not yet met the foe — and the ship has not left it: a Shield sent
 * to screen a ship (`commander.ts` `screen`) goes to it, for the far fire has reached its side.
 */
export function marching(state: FieldState, u: FieldShip): FieldGroup | undefined {
  const g = u.group >= 0 ? state.groups[u.group] : undefined;
  return g && !g.engaged && !(hasFront(u) && u.ward >= 0) ? g : undefined;
}
