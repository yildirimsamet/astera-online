import type { FieldShip, FieldState } from '../field.js';
import type { ShipType } from '../../base2d/ships.js';
import { FIELD_ROLE, KITE_WALL, MEYDAN, mendFatigue } from '../roles.js';
import type { SiegeTeam } from '../types.js';
import { assign, type Fit, type Given, type Job } from './assign.js';
import { DIVER_REACH, EPS_TIE, STRIKE_SLACK, TRAVEL_SECONDS, dpsOn, gapOf, hasFront, isBack, marching, nearestTo, note, screensFrom, sense, span, type Sensed } from './board.js';

/**
 * THE COMMANDER (docs/savas-zekasi-plani-2026-12-16.md §5.2, F2): twice a second (`field.ts`), before its ships
 * decide, a side hands out the jobs that need the whole side's view — who mends whom, whom each Guardian covers, who
 * turns on a ship diving the back line. Every job weighs what is at stake by one yardstick: the share of a ship the
 * fire on it takes within `HORIZON_SECONDS` (`FieldShip.threat`, `board.ts`). One allocator hands them all out
 * (`assign.ts`).
 */
export function command(state: FieldState, team: SiegeTeam, tickRate: number): void {
  const sensed = sense(state, team, tickRate);
  const side = state.ships.filter((u) => u.alive && u.team === team);
  mend(state, side, tickRate);
  guard(state, side);
  for (const kind of ['MIRROR', 'SHIELD'] as const) screen(state, side, sensed, tickRate, kind);
  peel(state, team, side, tickRate);
}

/** A side's commander thinks twice a second (plan §5.2; a squad's mind is slower than a pilot's, as Endless Sky
 *  retargets at about 2 Hz), both sides on the same tick so neither sees the other's thought first. */
export const COMMAND_TICKS = 15;

/** How far ahead the commander looks: what the fire on a ship takes in this long is what is at stake. */
export const HORIZON_SECONDS = 3;
/** How much covering a ship is worth: the back line most, a tank (it draws fire itself) least (owner 2026-12-17: the Guardian sits by the most valuable group). */
const COVER_VALUE = { back: 2, line: 1, tank: 0.3 } as const;
export const coverValue = (o: { readonly ship: ShipType }): number => {
  const role = FIELD_ROLE[o.ship];
  return role.taunts ? COVER_VALUE.tank : role.move === 'KITE' || role.move === 'SUPPORT' ? COVER_VALUE.back : COVER_VALUE.line;
};
/** Share of a ship's hull a fire of `threat` a second takes by the horizon (1: it would be gone). */
const atStake = (o: FieldShip, threat: number): number => Math.min(1, (threat * HORIZON_SECONDS) / Math.max(EPS_TIE, o.hp));

// ── Menders ────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A job for every ship (menders aside) that is hurt or under fire: the hull it will be missing by the horizon — what
 * it lacks now and what the fire takes — so a mender is by a ship under fire before it needs mending. The work is what
 * a mender puts back in that time. A mender with no job stands by its side's most armoured ship, where the fighting
 * will be.
 */
function mend(state: FieldState, side: readonly FieldShip[], tickRate: number): void {
  const menders = side.filter((u) => u.heal > 0);
  if (menders.length === 0) return;
  const jobs: Job<FieldShip>[] = [];
  for (const o of side) {
    if (o.heal > 0) continue;
    const need = Math.min(o.maxHp, o.maxHp - o.hp + o.threat * HORIZON_SECONDS);
    if (need > EPS_TIE) jobs.push({ at: o, worth: need / o.maxHp, need, cap: Infinity });
  }
  const pace = mendFatigue(state.tick / tickRate);
  const fit: Fit<FieldShip, FieldShip> = {
    eta: (m, j) => Math.max(0, gapOf(m, j.at) - m.range) / m.speed,
    work: (m) => ((m.heal * pace * tickRate) / m.attackTicks) * HORIZON_SECONDS,
    has: (m) => (m.target >= 0 ? state.ships[m.target] : undefined),
    keep: MEND_KEEP,
    spread: (j) => j.worth >= SPREAD_SHARE,
  };
  const given = assign(menders, jobs, fit);
  for (const m of menders) {
    const g = given.get(m);
    const to = g?.job.at ?? standBy(m, side);
    note(state, m, 'MEND', m.target, to?.idx ?? -1, g ? MEND_WHY[g.why] : 'none to mend: stands by the most armoured');
    m.target = to?.idx ?? -1;
  }
}

/** A ship missing this share of its hull by the horizon is hurt: menders spread over the hurt, one on each, before two
 *  mend one (owner 2026-12-17: not the school of fish, all on one, then all on the next). A scratch draws nobody off. */
export const SPREAD_SHARE = 0.1;
/** A mender keeps its patient unless another is a quarter again as worth mending: a firmer hold (`KEEP`) leaves them all
 * on one ship while another would go down sooner (measured 2026-12-17: herd 5.3 % at a quarter, 8 % at a half). */
export const MEND_KEEP = 0.25;

const MEND_WHY: Readonly<Record<Given<FieldShip>['why'], string>> = {
  first: 'the most at stake it can reach',
  joins: 'joins: one cannot fill this wound in time',
  keeps: 'keeps its patient',
};

/** The most armoured ship of the side (menders aside), the nearest of them on a tie. */
function standBy(m: FieldShip, side: readonly FieldShip[]): FieldShip | undefined {
  let most = -Infinity;
  for (const o of side) if (o.heal === 0 && o.armor > most) most = o.armor;
  return nearestTo(side.filter((o) => o.heal === 0 && o.armor === most), m);
}

// ── Guardians ──────────────────────────────────────────────────────────────────────────────────────────────

/** A Guardian crosses over to a new post only for over half again as much under its dome (plan §5.2): a change costs it
 * the road across, the ships under it bare on the way, more than any other job's change costs. Owner 2026-12-17
 * (question 20, "ortalama bir çözüm"; one number for the field and the siege): measured over 60 sieges, 0.5 held 79 % of
 * the best post's worth with 3.6 post changes a minute, 0.55 81 % with 3.2, 0.65 77 %; on the field 0.55 holds 66 %
 * (0.5: 67 %) with 2.5 changes (2.8) — 73 % with 2.3 once the best post it is held to is one it can stand on (owner
 * 2026-12-18, question 10: `fleetMetrics.ts`). */
export const GUARD_KEEP = 0.55;
/** A Guardian's post stands this far off the hull of the ship it is set by. */
export const GUARD_GAP = 0.6;
/** The ways round a ship its post may lie (a turn in eight), given for the attacker; the defender's are their mirror. */
/** Past the triangle's sum, for rounding (`guard`'s near lists). */
export const NEAR_SLACK = 1e-6;
export const POST_WAYS: readonly (readonly [number, number])[] = [
  [0, -1], [Math.SQRT1_2, -Math.SQRT1_2], [1, 0], [Math.SQRT1_2, Math.SQRT1_2], [0, 1], [-Math.SQRT1_2, Math.SQRT1_2], [-1, 0], [-Math.SQRT1_2, -Math.SQRT1_2],
];

/**
 * A Guardian covers, on its own, the ships that need it most (owner 2026-12-16), with its dome (owner K2): it seeks out
 * the most valuable group of its side (CoC's Grand Warden "seeks out groups of friendly troops"; owner 2026-12-17: B, it
 * sits by them and does not chase the fire — the foe turns its guns off a dome, and a Guardian chasing them ran to and
 * fro) and takes its post where its dome holds the most worth — Tactical Position Selection (Crysis, Killzone): posts
 * beside each ship of its side, in eight ways, clear of every hull, scored by the worth under the dome there
 * (`coverValue`), less the road (a post `TRAVEL_SECONDS` away weighs half, as the allocator's jobs). It keeps its
 * post unless another holds half again as much (`GUARD_KEEP`). Guardians choose in turn; a ship already under one's dome
 * counts for nothing to the next. While its group marches the Guardian goes with it and takes no post; at the foe it does.
 * Its post is kept from its ward (the ship it is set by), so it moves with it.
 */
function guard(state: FieldState, side: readonly FieldShip[]): void {
  const guardians = side.filter((u) => u.move === 'ESCORT');
  if (guardians.length === 0) return;
  // with no ship left that fights there is nothing to guard: it fights on itself, else it and its menders wait on each
  // other until the time runs out (owner 2026-12-22)
  const covered = side.some((o) => o.move !== 'ESCORT' && o.heal === 0) ? side.filter((o) => o.move !== 'ESCORT') : [];
  const worth = new Map(covered.map((o) => [o, coverValue(o)]));
  const taken = new Set<FieldShip>();
  // CPU (EN-19): a ship under a dome by `o`, or a hull in the way of a post by it, is near `o`; the rest are passed over
  // unasked. Worked out once a command, for the widest dome and hull among the Guardians; the lists keep their order, so
  // a post weighs to the bit what it weighed against all.
  const domeMost = Math.max(...guardians.map((g) => g.dome)), hullMost = Math.max(...guardians.map((g) => g.radius));
  const nearOf = new Map<FieldShip, { domed: FieldShip[]; hulls: FieldShip[] }>();
  const near = (o: FieldShip): { domed: FieldShip[]; hulls: FieldShip[] } => {
    let n = nearOf.get(o);
    if (!n) {
      const reach = o.radius + hullMost + GUARD_GAP;
      n = {
        domed: covered.filter((v) => span(v.x - o.x, v.sy - o.sy) <= reach + domeMost + NEAR_SLACK),
        hulls: side.filter((v) => span(v.x - o.x, v.sy - o.sy) < reach + v.radius + hullMost + NEAR_SLACK),
      };
      nearOf.set(o, n);
    }
    return n;
  };
  for (const g of guardians) {
    // a Guardian under the player's focus order goes where it was sent (the player's word comes first)
    const free = !marching(state, g) && g.focus.length === 0;
    const under = (x: number, sy: number, from: readonly FieldShip[] = covered): FieldShip[] =>
      from.filter((o) => !taken.has(o) && span(o.x - x, o.sy - sy) <= g.dome);
    const score = (x: number, sy: number, from?: readonly FieldShip[]): number => {
      const road = span(x - g.x, sy - g.sy);
      const eta = road <= EPS_TIE ? 0 : road / g.speed;
      return under(x, sy, from).reduce((sum, o) => sum + worth.get(o)!, 0) / (1 + eta / TRAVEL_SECONDS);
    };
    // inside the field and off its far ends (as a gun keeps `KITE_WALL` off them); a new post also clear of every hull
    // of its side (a kept one is not dropped for a ship passing through it: the steering parts them)
    const inField = (x: number, sy: number): boolean =>
      x >= g.radius && x <= MEYDAN.width - g.radius && Math.abs(sy) <= MEYDAN.depth / 2 - g.radius - KITE_WALL;
    const clear = (x: number, sy: number, hulls: readonly FieldShip[] = side): boolean =>
      inField(x, sy) && hulls.every((v) => v === g || span(v.x - x, v.sy - sy) >= v.radius + g.radius);
    const had = g.ward >= 0 ? state.ships[g.ward] : undefined;
    let best: { by: FieldShip; dx: number; dsy: number } | undefined, bestScore = 0;
    // a post is kept only while it is in the field: its ship may back it into a far end
    if (free && had?.alive && covered.includes(had) && inField(had.x + g.postX, had.sy + g.postSy)) {
      best = { by: had, dx: g.postX, dsy: g.postSy };
      bestScore = score(had.x + g.postX, had.sy + g.postSy) * (1 + GUARD_KEEP);
    }
    if (free) {
      const fwd = g.team === 'ATTACK' ? 1 : -1;
      for (const o of covered) {
        const reach = o.radius + g.radius + GUARD_GAP;
        const { domed, hulls } = near(o);
        for (const [wx, wy] of POST_WAYS) {
          const dx = wx * reach, dsy = wy * fwd * reach;
          if (!clear(o.x + dx, o.sy + dsy, hulls)) continue;
          const sc = score(o.x + dx, o.sy + dsy, domed);
          if (sc > bestScore + EPS_TIE) { best = { by: o, dx, dsy }; bestScore = sc; }
        }
      }
    }
    const w = bestScore > 0 ? best : undefined;
    const why = marching(state, g) ? 'marches with its group' : g.focus.length > 0 ? 'sent by the player: no ward' : !w ? 'no ship left to cover'
      : w.by === had ? 'keeps its post' : 'its dome takes the most at stake there';
    note(state, g, 'GUARD', g.ward, w?.by.idx ?? -1, why);
    g.ward = w?.by.idx ?? -1;
    if (w) {
      g.postX = w.dx; g.postSy = w.dsy;
      for (const o of under(w.by.x + w.dx, w.by.sy + w.dsy)) taken.add(o);
    }
  }
}

// ── Shields ────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * A Shield screens its side from the far guns (plan §5.5; design: "Kalkan > Nişancı"): a job per ship of its side a
 * far gun strikes now with a shot a barrier stops — or means to strike while a taunt draws it onto a tank, or strikes
 * the Shield screening it: that fire is the ship's, drawn off it or stopped in its way (the job is being done, not gone;
 * the Guardian's rule, else the Shield runs off and the fire comes back). It is worth what that fire puts at stake on
 * the ship (`farThreat`, smooth across the guns' reloads, and the drawn fire as it would land); one Shield a ship, held as firmly as a Guardian's ward (a change
 * costs the road across, the ship bare on the way). It stands across that fire, its barrier to it (`field.ts`); once no
 * far gun strikes either, the job is gone and the Shield charges. The far guns open fire before the lines meet, so a
 * Shield takes its job while its group still marches, and leaves the march for it (`board.ts` `marching`).
 */
function screen(state: FieldState, side: readonly FieldShip[], { strikers, aimed }: Sensed, tickRate: number, kind: 'SHIELD' | 'MIRROR'): void {
  const shields = side.filter((s) => hasFront(s) && s.ship === kind);
  if (shields.length === 0) return;
  const farStoppable = screensFrom(shields[0]!);
  // a Mirror also feels the lances and beams a Shield cannot stop, which `farThreat` leaves out
  const felt = (o: FieldShip): number =>
    (kind === 'SHIELD' ? o.farThreat : (strikers.get(o.idx) ?? []).filter(farStoppable).reduce((sum, f) => sum + dpsOn(f, o, tickRate), 0));
  const farOn = (o: FieldShip): boolean => (strikers.get(o.idx) ?? []).some(farStoppable);
  const farDrawnOff = (o: FieldShip): FieldShip[] => (aimed.get(o.idx) ?? []).filter((f) => farStoppable(f) && f.target !== o.idx);
  const screens = (o: FieldShip): FieldShip[] => shields.filter((s) => s.ward === o.idx);
  const jobs: Job<FieldShip>[] = side
    .filter((o) => o.barrierMax === 0 && (farOn(o) || farDrawnOff(o).length > 0 || screens(o).some(farOn)))
    .map((o) => {
      const drawn = farDrawnOff(o).reduce((sum, f) => sum + dpsOn(f, o, tickRate), 0);
      return { at: o, worth: atStake(o, screens(o).reduce((sum, s) => sum + felt(s), felt(o) + drawn)), need: 1, cap: 1 };
    });
  const fit: Fit<FieldShip, FieldShip> = {
    eta: (s, j) => Math.max(0, gapOf(s, j.at)) / s.speed,
    work: () => 1,
    has: (s) => (s.ward >= 0 ? state.ships[s.ward] : undefined),
    keep: GUARD_KEEP,
  };
  // a Shield under the player's focus order goes where it was sent (the player's word comes first)
  const given = assign(shields.filter((s) => s.focus.length === 0), jobs, fit);
  for (const s of shields) {
    const w = given.get(s)?.job.at;
    note(state, s, 'GUARD', s.ward, w?.idx ?? -1, w ? 'screens the ship the far guns put most at stake' : s.focus.length > 0 ? 'sent by the player: no screen' : 'no far fire on its side: charges');
    s.ward = w?.idx ?? -1;
  }
}

// ── Peel ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Enough fighters turn on a diver to bring it down in this long, `PEEL_MAX` at most. */
const PEEL_SECONDS = 3;
const PEEL_MAX = 3;
/**
 * A fighter holds its diver twice as firmly as another (the allocator's `KEEP` is half again): with the divers' worth
 * shifting as they slide between back-line ships, the commander sent a Hunter from one diver to the next and back
 * (owner 2026-12-17, question 17: A → B → A 1.1 → 0.9 a minute; at 2 a Bulwark turned its way 22 times a minute).
 */
const PEEL_KEEP = 1;

/**
 * The front turns on divers (peel): a job per diver, worth what it puts at stake on the back-line ship it reaches;
 * the work is a fighter's blows on it, enough of them to bring it down in `PEEL_SECONDS`. Fighters are the front: the
 * ships that charge (Hunter, Swarm, Bulwark, Shield; plan §5.2) — not the flankers, whose job is the foe's back line,
 * nor the Guardians, who have their wards — and none under a focus order (the player's word comes first).
 */
function peel(state: FieldState, team: SiegeTeam, side: readonly FieldShip[], tickRate: number): void {
  const back = side.filter(isBack);
  const fighters = side.filter((u) => u.move === 'CHARGE' && u.hitDamage > 0 && u.focus.length === 0);
  const jobs: Job<FieldShip>[] = [];
  for (const d of state.ships) {
    if (!d.alive || d.team === team || d.stealth > 0 || d.hitDamage <= 0 || d.range > DIVER_REACH) continue;
    let stake = 0;
    for (const b of back) {
      if (gapOf(d, b) <= d.range + STRIKE_SLACK) stake = Math.max(stake, atStake(b, dpsOn(d, b, tickRate)));
    }
    if (stake > 0) jobs.push({ at: d, worth: COVER_VALUE.back * stake, need: d.hp + (d.down === 0 ? d.barrier : 0), cap: PEEL_MAX });
  }
  const fit: Fit<FieldShip, FieldShip> = {
    eta: (f, j) => Math.max(0, gapOf(f, j.at) - f.range) / f.speed,
    work: (f, j) => dpsOn(f, j.at, tickRate) * PEEL_SECONDS,
    has: (f) => (f.peel >= 0 ? state.ships[f.peel] : undefined),
    keep: PEEL_KEEP,
  };
  const given = assign(fighters, jobs, fit);
  for (const u of side) u.peel = given.get(u)?.job.at.idx ?? -1;
}
