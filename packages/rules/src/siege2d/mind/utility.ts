import { detAtan2 } from '../../combat2d/detMath.js';
import { SHIPS, SHIP_SIZE } from '../../base2d/ships.js';
import type { FieldShip } from '../field.js';
import { CABLE, LANCE, PULSE, SHELL_MIN_FLIGHT, SHELL_RADIUS, SHRED_RADIUS, TAUNT_RADIUS, WELL, armourDealt, returnable } from '../roles.js';
import {
  EPS_TIE, KEEP, TRAVEL_SECONDS, blowOn, cableTakes, domeInWay, finished, gapOf, isBack, isDiver, lanceStop, lanceThrough, rawBlow, rendezvous, span, sweptBy, wallFor, wrapAngle,
} from './board.js';

// THE SHIP'S MIND (docs/savas-zekasi-plani-2026-12-16.md §5.3–5.4): which foe a gun turns on. Dual Utility (Dill's
// IAUS): a foe is worth to a gun what its own weapon does there for its job (`worthOf`), times how soon it can fire
// there (`soon`); the foe it holds to counts `KEEP` more (commitment). A worth reads the field's own rules — armour,
// barriers, the lance's line, the shell's burst, the pulse, the well, the shred — so what a gun expects is what its shot
// does, and combos come by themselves: a Shield an EMP has jammed covers nobody, armour stripped is open to all.

/**
 * How soon a ship can fire on a foe: the longer of closing to reach and turning its nose on it. "Nearest" means this
 * (Endless Sky ranges foes by where they will be met, not where they are): of two foes in reach the one before its nose
 * comes first, so a ship whose target falls does not swing its nose round for one a little nearer beside it.
 */
export const timeToFire = (u: FieldShip, o: FieldShip, gap: number): number => {
  const closing = Math.max(0, gap - u.range) / u.speed;
  // a half turn at most: a foe that far off is met by flying, the turn made on the way (spares the arctangent)
  if (closing >= Math.PI / u.turnRate) return closing;
  return Math.max(closing, Math.abs(wrapAngle(detAtan2(o.sy - u.sy, o.x - u.x) - u.face)) / u.turnRate);
};

/** A shot this many seconds off weighs this much: half at `TRAVEL_SECONDS`, as a job's road (`assign.ts`). */
export const soon = (t: number): number => 1 / (1 + t / TRAVEL_SECONDS);

/** The ship `u` means to strike: its target, or the ship a taunt drew it off (`taunted`, field.ts). */
export const meantBy = (u: FieldShip): number => (u.drawnOff >= 0 ? u.drawnOff : u.target);

/**
 * A ship sticks with its pick (the inertia of Utility AI; docs/savas-zekasi-plani-2026-12-16.md F1): the foe it holds
 * to counts `KEEP` sooner (at least the time it takes to fly `KEEP_TILES`, so it holds at close quarters too) and `KEEP`
 * weightier than it is, so a foe only a little sooner or worthier never pulls it away.
 */
const KEEP_TILES = 1;

export interface Choosing {
  /** What a foe is worth to the gun, `t` the seconds before it can fire there. */
  readonly weigh?: (o: FieldShip, t: number) => number;
  /** Which foes it may pick. */
  readonly admit?: (o: FieldShip) => boolean;
  /** The foe it holds to: the one it means to strike, unless named. */
  readonly mine?: number;
}

/**
 * Ship `u`'s pick of the foes `admit` lets through: the worthiest by `weigh` (the one it holds to `KEEP` worthier), then
 * the soonest to fire on (the one it holds to `KEEP` sooner), then the nearest, then by `localId`. Each foe's measures
 * are worked out once.
 */
export function bestFor(u: FieldShip, foes: readonly FieldShip[], how: Choosing = {}): FieldShip | undefined {
  const mine = how.mine ?? meantBy(u);
  let best: FieldShip | undefined;
  let bw = 0, bt = 0, bg = 0;
  for (const o of foes) {
    if (how.admit && !how.admit(o)) continue;
    const g = gapOf(u, o);
    const t = timeToFire(u, o, g);
    const held = o.idx === mine;
    const kept = held ? t - Math.max(KEEP * t, KEEP_TILES / u.speed) : t;
    const w = how.weigh ? how.weigh(o, t) * (held ? 1 + KEEP : 1) : 0;
    if (best) {
      const better = Math.abs(w - bw) > EPS_TIE ? w > bw
        : Math.abs(kept - bt) > EPS_TIE ? kept < bt
          : Math.abs(g - bg) > EPS_TIE ? g < bg
            : o.localId < best.localId;
      if (!better) continue;
    }
    best = o; bw = w; bt = kept; bg = g;
  }
  return best;
}

/**
 * The taunter of `taunters` that draws `u`'s fire meant for `mark` (a taunt, a rule of the field on every decision;
 * field.ts `taunted`): one within `TAUNT_RADIUS` of `mark` — `KEEP` past it for the tank that already holds the gun — and
 * within `u`'s reach + 3, that `admit` lets through. A tank is not drawn off itself, nor a gun that strikes the back line.
 */
export function drawnTo(u: FieldShip, mark: FieldShip, taunters: readonly FieldShip[], admit?: (t: FieldShip) => boolean): FieldShip | undefined {
  if (mark.taunts || u.pick === 'BACKLINE') return undefined;
  return bestFor(u, taunters, {
    mine: u.target,
    admit: (t) => {
      const reach = t.idx === u.target && u.drawnOff === mark.idx ? TAUNT_RADIUS * (1 + KEEP) : TAUNT_RADIUS;
      return span(t.x - mark.x, t.sy - mark.sy) <= reach && gapOf(u, t) <= u.range + 3 && (admit?.(t) ?? true);
    },
  });
}

// ── Worth: what a gun's shot does there, for its job ──────────────────────────────────────────────────────────

/** What a side sees of the field as its guns choose this tick. */
export interface Sight {
  /** The foes' standing barriers. */
  readonly barriers: readonly FieldShip[];
  /** Who of the side strikes each foe (board.ts `strikersOf`, read before anyone decides). */
  readonly strikers: ReadonlyMap<number, readonly FieldShip[]>;
  /** The side's own back line. */
  readonly back: readonly FieldShip[];
  /** The foes on a cable (field.ts `FieldState.cables`). */
  readonly cabled: ReadonlySet<number>;
}

/** The guns whose job weighs their foes; the front and the drones keep to the foe at hand, the flankers to the back line. */
export const weighs = (u: FieldShip): boolean => u.ship === 'HOOK' || u.pick === 'LIGHT' || u.pick === 'ARMORED' || u.pick === 'DENSEST' || u.pick === 'HEAVIEST';

/** A light ship: armour 1 at most, and no taunt (the Hunter's prey, with divers). */
export const isLight = (o: FieldShip): boolean => o.armor <= 1 && !o.taunts;

/** What a Hunter makes of a foe it was not made for (neither light nor diving at its back line). */
const OFF_PREY = 1 / 3;
/** A ship a pulse or a well does more to: a tank whose taunt or barrier a pulse silences; a diver a well holds back. */
const MATTERS = 2;
/**
 * Armour no gun of its side strikes yet counts this much of a gun on it: a Shredder strips the armour its side is
 * striking (its job), and armour nobody strikes only sets up a blow to come.
 */
const SHRED_SETUP = 1 / 2;

/** A far shot on a Mirror's front comes back at the gun: worth this much of one that does not. */
const COMES_BACK = 0.5;
/**
 * The share of `u`'s blow that `o` takes: its barrier takes it whole (`blocked`; a barrier has no armour, and the blows
 * it takes break it, `BARRIER`), its hull what its armour lets by.
 */
function shareOn(u: FieldShip, o: FieldShip, blocked: boolean): number {
  const blow = blowOn(u, o, rawBlow(u, u.hitDamage));
  const back = blocked && o.ship === 'MIRROR' && returnable(u.ship) ? COMES_BACK : 1;
  return ((blocked ? blow : armourDealt(blow, o.armor - o.shredded)) * back) / u.hitDamage;
}

/** A front ship on the cable is worth this much of a back-line one: the Hook's job is the back line. */
const OFF_CATCH = 0.15;

/**
 * The sum of `f` over the foes within `r` (centre to centre) of `at` (a ship, or a dome's edge) when a bolt lands there, `t` seconds on —
 * every ship read where it will be, flying on as it flies now — and still standing for the ledger.
 */
function around(at: { x: number; sy: number; vx: number; vy: number }, foes: readonly FieldShip[], r: number, t: number, f: (w: FieldShip) => number): number {
  const cx = at.x + at.vx * t, cy = at.sy + at.vy * t;
  let n = 0;
  for (const w of foes) if (span(w.x + w.vx * t - cx, w.sy + w.vy * t - cy) <= r && !finished(w)) n += f(w);
  return n;
}

/**
 * The fire on `land` (board.ts `sense`, per second after armour) brings it down before `t` seconds are out, the ledger's
 * blows on their way counted: a bolt landing on it is lost with it, and a shell's burst finds it gone.
 */
const fallsWithin = (land: FieldShip, t: number): boolean =>
  land.hp + (land.down === 0 ? land.barrier : 0) - land.incomingDmg - land.aimedDmg <= land.threat * t;

/** The armour a Shredder's round takes off `w` for its whole spell (what is already off counts for what is left of its spell). */
function shredGain(u: FieldShip, w: FieldShip): number {
  const left = w.shredTicks / Math.max(1, u.shredTicksApply);
  return Math.max(0, Math.min(w.armor, u.shredAmount) - Math.min(w.armor, w.shredded) * left);
}

/** The taste of the guns that pick armour (Sniper, Lancer): armour standing, then bulk (field.ts's ARMORED pick, unchanged). */
const armourWeight = (o: FieldShip): number => Math.max(0, o.armor - o.shredded) * 55 + o.maxHp * 0.6;

/**
 * What `u`'s next shot at `o` is worth to its job — by its weapon, as the field resolves it (a taunt is a rule of the
 * field after the choice, plan §5.3, so a gun weighs the ship it means, not the tank that may draw it):
 * - a lance: what it takes off every ship on its line (each hull it runs through leaves it `LANCE.share`), each by the Lancer's
 *   taste for armour (its pick, as the Sniper's; plan §5.4);
 * - a shell: the hull it takes off every foe in its burst, thrown where they will be (`burstAt`); a dome on its way
 *   takes it whole, once, and nothing under it is struck (field.ts `release`);
 * - a beam: what it takes off every ship in its arc; a cable: the ship it takes (`cableTakes`), one not yet on a cable;
 * - a bolt lands on the barrier in its way, if any — the ship it lands on is the one it weighs — as the ships round it
 *   will stand by then (aim and flight):
 *   - a pulse: the foes it jams afresh, tanks whose taunt or barrier it silences `MATTERS` more;
 *   - a well: the foes it holds, divers at the back line `MATTERS` more;
 *   - a shred: the armour it strips, counted once for each gun of its side on that ship (`SHRED_SETUP` with none);
 *   - else the share of its blow that ship takes (`shareOn`): the Hunter's prey whole, the rest `OFF_PREY`; the Sniper's
 *     by its taste for armour.
 * A ship the ledger already finishes is worth nothing.
 */
export function worthOf(u: FieldShip, o: FieldShip, foes: readonly FieldShip[], sight: Sight, tickRate: number): number {
  if (u.ship === 'LANCER') {
    let n = 0, left = 1;
    for (const v of lanceThrough(u, o, foes)) {
      if (!finished(v)) n += left * armourWeight(v) * shareOn(u, v, lanceStop(u, v, sight.barriers) !== undefined);
      left *= LANCE.share;
    }
    return n;
  }
  if (u.ship === 'COLOSSUS') {
    let n = 0;
    for (const { v } of sweptBy(u, detAtan2(o.sy - u.sy, o.x - u.x), foes)) if (!finished(v)) n += shareOn(u, v, lanceStop(u, v, sight.barriers) !== undefined);
    return n;
  }
  if (u.ship === 'HOOK') {
    // what the cable takes, not what it is thrown at: the harder that ship hits (or mends) and the lighter it is, the better
    const caught = cableTakes(u, o, foes);
    if (sight.cabled.has(caught.idx) || finished(caught)) return 0;
    const strength = (caught.hitDamage + caught.heal) / caught.attackTicks;
    return (isBack(caught) ? 1 : OFF_CATCH) * strength * CABLE.pull[SHIPS[caught.ship].armourClass];
  }
  if (u.ship === 'BOMBER') {
    const burst = burstAt(u, o, foes, u.aimTicks / tickRate);
    const dome = domeInWay(u, burst, sight.barriers);
    return dome ? shareOn(u, dome.w, true) : burst.worth;
  }
  const wall = wallFor(u, o, sight.barriers);
  const land = wall?.by ?? o;
  // where it lands: on its mark, on a front, or on a dome's edge (which moves with the dome's ship)
  const at = { x: wall?.x ?? land.x, sy: wall?.sy ?? land.sy, vx: land.vx, vy: land.vy };
  const t = u.aimTicks / tickRate + span(at.x - u.x, at.sy - u.sy) / u.fly;
  if (finished(land) || fallsWithin(land, t)) return 0;
  if (u.ship === 'EMP') {
    return around(at, foes, PULSE.radius, t, (w) =>
      (1 - w.jammed / PULSE.ticks) * (w.taunts || (w.barrierMax > 0 && w.barrier > 0 && w.down === 0) ? MATTERS : 1));
  }
  if (u.ship === 'VORTEX') return around(at, foes, WELL.radius, t, (w) => (isDiver(w, sight.back) ? MATTERS : 1));
  // a shred stopped by a dome strips nothing: the blow ends on the dome (field.ts `release`)
  if (u.shredAmount > 0) return (wall?.by.dome ?? 0) > 0 ? 0 : around(land, foes, SHRED_RADIUS, t, (w) => shredGain(u, w) * (SHRED_SETUP + (sight.strikers.get(w.idx)?.length ?? 0)));
  const share = shareOn(u, land, wall !== undefined);
  switch (u.pick) {
    case 'LIGHT': return (isLight(land) || isDiver(land, sight.back) ? 1 : OFF_PREY) * share;
    case 'ARMORED': return armourWeight(land) * share;
    case 'HEAVIEST': return land.maxHp * share;
    default: return share;
  }
}

/**
 * No burst weighed on a mark takes a foe farther from it than this: it falls no more than two reaches off the mark, amid
 * its neighbours, and takes what is one reach off. A hundred Bombers at once held a battle up counting the whole field.
 */
const BURST_FAR = 3 * (SHELL_RADIUS + Math.max(...Object.values(SHIP_SIZE)) / 4);

/**
 * Where a Bomber's shell should fall to take the most round `mark`, and what it takes there. Every foe is read where it
 * will be when the shell lands — `aim` seconds of aiming, then the flight to meet `mark` flying on as it flies now
 * (`rendezvous`, lead targeting) — and the burst is set on `mark`, between it and a neighbour, or amid them all: a burst
 * set on one hull does not reach the next one touching it.
 */
export function burstAt(u: FieldShip, mark: FieldShip, foes: readonly FieldShip[], aim: number): { x: number; sy: number; worth: number } {
  const from = { x: mark.x + mark.vx * aim - u.x, sy: mark.sy + mark.vy * aim - u.sy };
  // a shell flies at least `SHELL_MIN_FLIGHT` (a lob): where the mark will be by then, if the shell would meet it sooner
  const t = aim + Math.max(SHELL_MIN_FLIGHT, rendezvous(from, { x: mark.vx, sy: mark.vy }, u.fly));
  const m = { x: mark.x + mark.vx * t, sy: mark.sy + mark.vy * t };
  const near: { w: FieldShip; x: number; sy: number; reach: number; share: number }[] = [];
  for (const w of foes) {
    const x = w.x + w.vx * t, sy = w.sy + w.vy * t;
    if (Math.abs(x - m.x) > BURST_FAR || Math.abs(sy - m.sy) > BURST_FAR) continue;
    // what the fire on it brings down before the shell lands is not there to be struck
    if (!finished(w) && !fallsWithin(w, t)) near.push({ w, x, sy, reach: SHELL_RADIUS + w.radius * 0.5, share: shareOn(u, w, false) });
  }
  const takes = (c: { x: number; sy: number }): number => {
    let n = 0;
    for (const o of near) if (span(o.x - c.x, o.sy - c.sy) <= o.reach) n += o.share;
    return n;
  };
  const spots = [m];
  let cx = m.x, cy = m.sy, k = 1;
  for (const o of near) {
    if (o.w === mark || span(o.x - m.x, o.sy - m.sy) > 2 * o.reach) continue;
    spots.push({ x: (m.x + o.x) / 2, sy: (m.sy + o.sy) / 2 });
    cx += o.x; cy += o.sy; k++;
  }
  if (k > 2) spots.push({ x: cx / k, sy: cy / k });
  let best = spots[0]!, worth = takes(best);
  for (let i = 1; i < spots.length; i++) {
    const n = takes(spots[i]!);
    if (n > worth + EPS_TIE) { best = spots[i]!; worth = n; }
  }
  return { ...best, worth };
}
