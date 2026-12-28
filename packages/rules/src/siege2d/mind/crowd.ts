import type { FieldShip, FieldState } from '../field.js';
import { MEYDAN } from '../roles.js';
import type { SiegeTeam } from '../types.js';
import { EPS_TIE, gapOf, nearestTo, span } from './board.js';

/**
 * A crowded side (docs/kalabalik-savas-plani-2026-12-25.md): the ships held up behind their own (`queued`), the ones in
 * front that move up and close the ranks for them (`pressed`), and the way in or round for the rest. The far guns, the
 * healers and the screens wait in no row: brought to a stand by their own side, each goes round it. It acts only where a
 * ship's own side stands in its way: with room, every ship flies as its role says. Both sides read the same tick, each in
 * its own frame.
 */
export const CROWD_TICKS = 6;
/** A gun stops at this share of its reach from its mark. */
export const STOP = 0.92;
/** The room a ship keeps from its own side's hulls: the two hulls touching, and this much of it. */
export const HULL_ROOM = 1.03;
/** A pressed gun moves up to this far from the nearest foe, hull to hull. */
const PRESS_GAP = 1.3;
/** For this many ticks after its own side held it up a ship looks at its mark, not along its way. */
export const CROWDED = 20;

/** A gun with one of its own waiting this near it, hull to hull, moves up too: the ranks close, and there is room behind. */
const CLOSE_UP = 2.5;
/** Waiting no farther than this from its reach a ship keeps close behind the ones in front, to come in when there is room. */
const HOLD_ON = 0.5;
/** A ship looks this far ahead for its own side in its way, in tiles. */
const LOOK = 5;
/** Slower than this share of its pace a ship stands; one already held up by it takes it for standing up to the second. */
const STANDS = 0.25, STILL_STANDS = 0.5;
/** How much of two hulls must lie across each other's way to hold a ship up; more once it is held up. */
const LANE = 0.9;

/** A gun that goes up to its mark: the front line, and a flanker once it is round the foe's line. */
const closesIn = (u: FieldShip): boolean => (u.move === 'CHARGE' || (u.move === 'FLANK' && u.leg !== 0)) && u.hitDamage > 0 && u.ward < 0;
/** This near the hull of the ship it covers a screen is at its work. */
const BESIDE = 1.5;
/** What any other ship works on and how near it must be: a Shield's ward, a healer's patient, a far gun's mark. A Guardian does not brake: none. */
interface Work { on: FieldShip; reach: number }
const workOf = (state: FieldState, u: FieldShip): Work | undefined => {
  const on = state.ships[u.ward >= 0 ? u.ward : u.target];
  return on?.alive && on !== u && u.move !== 'ESCORT' ? { on, reach: u.ward >= 0 ? BESIDE : u.range * STOP } : undefined;
};
const slow = (u: FieldShip, share: number): boolean => span(u.vx, u.vy) <= share * u.speed;
const inReach = (state: FieldState, u: FieldShip): boolean => {
  const t = markOf(state, u);
  return t !== undefined && gapOf(u, t) <= u.range;
};
const markOf = (state: FieldState, u: FieldShip): FieldShip | undefined => {
  const t = u.target >= 0 ? state.ships[u.target] : undefined;
  return t?.alive && t.team !== u.team ? t : undefined;
};

export function crowd(state: FieldState, team: SiegeTeam): void {
  const side = state.ships.filter((u) => u.alive && u.team === team);
  const held = new Set(side.filter((u) => u.queued));
  const firing = new Set(side.filter((u) => inReach(state, u)));
  const inWay = (u: FieldShip, mark: FieldShip | undefined, stop: number, lane: number): FieldShip | undefined => {
    if (!mark) return undefined;
    const still = held.has(u) ? STILL_STANDS : STANDS;
    return nearestInWay(u, mark, stop, lane, side, (o) => firing.has(o) || slow(o, still));
  };

  const pressed = new Set<FieldShip>(), works = new Map<FieldShip, Work>();
  for (const u of side) {
    if (closesIn(u)) {
      const by = inWay(u, markOf(state, u), u.range * STOP, held.has(u) ? 1 : LANE);
      u.queued = by !== undefined;
      if (by) pressed.add(by);
      continue;
    }
    // the rest work from afar or beside their own: one is held up only once its own side has brought it to a stand
    const work = held.has(u) || ((u.onWay || u.ward >= 0) && slow(u, STANDS)) ? workOf(state, u) : undefined;
    u.queued = inWay(u, work?.on, work?.reach ?? 0, 1) !== undefined;
    if (work && u.queued) works.set(u, work);
  }
  for (const u of side) if (u.queued && closesIn(u)) for (const o of firing) if (closesIn(o) && gapOf(u, o) < CLOSE_UP) pressed.add(o);
  // the press goes on to whoever stands before the pressed one (the set grows as it is read): the rows move up as one
  for (const u of pressed) {
    const by = closesIn(u) ? inWay(u, markOf(state, u), PRESS_GAP, LANE) : undefined;
    if (by) pressed.add(by);
  }

  // the way in for a gun close to its reach, the way round for the rest: one map for guns after the same foes (a focus
  // order names its own)
  const foes = state.ships.filter((f) => f.alive && f.team !== team && f.stealth === 0);
  const maps = new Map<string, Float64Array>();
  const own = team === 'ATTACK' ? 1 : -1;
  for (const u of side) {
    u.pressed = pressed.has(u) && closesIn(u) && !foes.some((f) => gapOf(u, f) <= PRESS_GAP);
    const was = { x: u.wayX, sy: own * u.waySy };
    u.wayX = u.waySy = 0;
    if (!u.queued) continue;
    u.crowded = CROWDED;
    const work = works.get(u);
    if (work) {
      // a road of its own to where it can do its work, past every gap its hull does not fit through; one map for all of
      // them had each ship's own hull in its way, and shut some of them in again
      const { on, reach } = work;
      const others = side.filter((o) => o !== u), aim = { x: on.x, sy: on.sy, far: 0.9 * reach + u.radius + on.radius };
      const { next } = roadMap(foes, team, others, firing, [aim], u.radius, SHUT);
      const to = next[rowOf(own * u.sy) * COLS + colOf(u.x)]!;
      if (to < 0) { u.queued = false; continue; }
      const dx = ((to % COLS) + 0.5) * CELL - u.x, dy = (Math.floor(to / COLS) + 0.5) * CELL - HALF - own * u.sy, d = span(dx, dy);
      u.wayX = dx / d; u.waySy = (own * dy) / d;
      continue;
    }
    const wanted = u.focus.length === 0 ? foes : foes.filter((f) => u.focus.includes(f.fleetIdx));
    const foe = nearestTo(wanted, u);
    if (foe && gapOf(u, foe) <= u.range + HOLD_ON) {
      const d = span(foe.x - u.x, foe.sy - u.sy);
      u.wayX = (foe.x - u.x) / d; u.waySy = (foe.sy - u.sy) / d;
      continue;
    }
    const key = u.focus.join();
    const map = maps.get(key) ?? roadMap(foes, team, side, firing, wanted.map((f) => ({ x: f.x, sy: f.sy, far: FIRE_FROM + f.radius }))).road;
    maps.set(key, map);
    const way = downhill(map, u.x, own * u.sy, was);
    if (way) { u.wayX = way.x; u.waySy = own * way.sy; }
  }
}

/** The nearest ship standing in `u`'s straight way to `stop` tiles off its mark, `LOOK` tiles ahead at most. */
function nearestInWay(u: FieldShip, mark: FieldShip, stop: number, lane: number, side: readonly FieldShip[], stands: (o: FieldShip) => boolean): FieldShip | undefined {
  const dx = mark.x - u.x, dy = mark.sy - u.sy, d = span(dx, dy);
  const road = Math.min(LOOK, d - stop - u.radius - mark.radius);
  if (road <= 0) return undefined;
  let best: FieldShip | undefined, near = Infinity;
  for (const o of side) {
    const ox = o.x - u.x, oy = o.sy - u.sy, along = (ox * dx + oy * dy) / d;
    // its own screen keeps station on it and moves on as it does
    if (o === u || o.ward === u.idx || along <= 0) continue;
    const off = Math.abs(ox * dy - oy * dx) / d, touch = (u.radius + o.radius) * lane;
    if (off >= touch || along - Math.sqrt(touch * touch - off * off) >= road || !stands(o)) continue;
    if (along < near - EPS_TIE || (Math.abs(along - near) <= EPS_TIE && o.localId < best!.localId)) { best = o; near = along; }
  }
  return best;
}

// ── The way round: a map of the field in cells, each the cost of the road from it to a place to fire from ────

const CELL = 1.6;
const COLS = Math.ceil(MEYDAN.width / CELL), ROWS = Math.ceil(MEYDAN.depth / CELL), CELLS = COLS * ROWS;
const HALF = MEYDAN.depth / 2;
/** What a cell costs over open space: full of standing ships, and per hull-full of ships on their way. */
const FULL = 7, BUSY = 2.5;
/** What it costs a ship on a road of its own where its hull does not fit between those that stand. */
const SHUT = 30;
/** A cell this full of standing hulls begins to cost, and costs in full `FULL_OVER` later. */
const FULL_FROM = 0.6, FULL_OVER = 0.3;
/** A cell this near a standing hull costs in full however loose the crowd: no other hull fits there. */
const CORE = 0.3;
/** How much of a square a hull with its room fills, in a tight pack (hexagonal). */
const HEX = 0.866;
/** A place to fire from: this near a foe's hull, and no nearer than `FOE_ROOM`. */
const FIRE_FROM = 5.45, FOE_ROOM = 2;
const DIAG = Math.SQRT1_2;
/** The eight cells beside a cell: columns and rows to it, and how far it lies (flat lists: a pass reads them thousands of times). */
const BESIDE_C = [1, 1, 0, -1, -1, -1, 0, 1], BESIDE_R = [0, 1, 1, 1, 0, -1, -1, -1];
const BESIDE_FAR = [1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2, 1, Math.SQRT2];
const WAYS = [[1, 0], [DIAG, DIAG], [0, 1], [-DIAG, DIAG], [-1, 0], [-DIAG, -DIAG], [0, -1], [DIAG, -DIAG]] as const;

const colOf = (x: number): number => Math.min(COLS - 1, Math.max(0, Math.floor(x / CELL)));
const rowOf = (sy: number): number => Math.min(ROWS - 1, Math.max(0, Math.floor((sy + HALF) / CELL)));
/** The four cells round a point and how much of it each holds. */
function cornersOf(x: number, sy: number): { c: number; r: number; part: number }[] {
  const fx = x / CELL - 0.5, fy = (sy + HALF) / CELL - 0.5;
  const c = Math.floor(fx), r = Math.floor(fy), ax = fx - c, ay = fy - r;
  return [
    { c, r, part: (1 - ax) * (1 - ay) }, { c: c + 1, r, part: ax * (1 - ay) },
    { c, r: r + 1, part: (1 - ax) * ay }, { c: c + 1, r: r + 1, part: ax * ay },
  ];
}

/** What the road from each cell costs, and the cell it goes on through (-1: it ends there, or there is none). */
interface RoadMap { road: Float64Array; next: Int32Array }
/** The roads to within `far` of the `aims`, clear by `body` of the hulls that stand: a cell nearer costs `dear`. */
function roadMap(
  foes: readonly FieldShip[], team: SiegeTeam, side: readonly FieldShip[], firing: ReadonlySet<FieldShip>,
  aims: readonly { x: number; sy: number; far: number }[], body = CORE, dear = FULL,
): RoadMap {
  const own = team === 'ATTACK' ? 1 : -1;
  const road = new Float64Array(CELLS).fill(Infinity), cost = new Float64Array(CELLS), aim = new Uint8Array(CELLS), next = new Int32Array(CELLS).fill(-1);
  const stand = new Float64Array(CELLS), go = new Float64Array(CELLS);
  /** Every cell whose middle lies nearer than `far` to a point. */
  const round = (x: number, sy: number, far: number, each: (i: number) => void): void => {
    for (let r = rowOf(sy - far); r <= rowOf(sy + far); r++) for (let c = colOf(x - far); c <= colOf(x + far); c++) {
      if (span((c + 0.5) * CELL - x, (r + 0.5) * CELL - HALF - sy) < far) each(r * COLS + c);
    }
  };
  for (const o of side) {
    const stands = firing.has(o) || !closesIn(o) || slow(o, STANDS), into = stands ? stand : go;
    const room = (2 * o.radius * HULL_ROOM) / CELL;
    for (const { c, r, part } of cornersOf(o.x, own * o.sy)) if (c >= 0 && r >= 0 && c < COLS && r < ROWS) into[r * COLS + c]! += part * HEX * room * room;
    if (stands) round(o.x, own * o.sy, o.radius + body, (i) => { stand[i]! += FULL_FROM + FULL_OVER; });
  }
  const full = (i: number): number => dear * Math.min(1, Math.max(0, (stand[i]! - FULL_FROM) / FULL_OVER));
  for (let i = 0; i < CELLS; i++) cost[i] = 1 + full(i) + BUSY * Math.min(1.5, go[i]!);
  for (const f of foes) round(f.x, own * f.sy, FOE_ROOM + f.radius, (i) => { cost[i] = Infinity; });
  for (const a of aims) round(a.x, own * a.sy, a.far, (i) => { aim[i] = 1; });
  const open: number[] = [];
  for (let i = 0; i < CELLS; i++) if (aim[i] && cost[i]! < Infinity) { road[i] = full(i); open.push(i); }
  // each cell takes the cheapest way through a neighbour, and passes a cheaper one on, until none changes (the list grows as it is read)
  const waits = new Uint8Array(CELLS);
  for (const i of open) waits[i] = 1;
  for (const i of open) {
    const c = i % COLS, r = (i - c) / COLS;
    waits[i] = 0;
    for (let k = 0; k < 8; k++) {
      const nc = c + BESIDE_C[k]!, nr = r + BESIDE_R[k]!, j = nr * COLS + nc;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS || cost[j] === Infinity) continue;
      const by = road[i]! + (BESIDE_FAR[k]! * (cost[i]! + cost[j]!)) / 2;
      if (by >= road[j]! - EPS_TIE) continue;
      road[j] = by; next[j] = i;
      if (!waits[j]) { waits[j] = 1; open.push(j); }
    }
  }
  return { road, next };
}
/** From inside a cell no road leaves (up against a foe), any open cell beside it is this much better. */
const LOST = 40;
/** This near the end of the road a ship is where it can fire from. */
const THERE = 0.25;

/**
 * The way downhill on a road map: over the eight ways round, a cell out, the steeper the more; the way it was going (`was`)
 * weighs more, so a ship half way round a crowd does not turn back. Null: nowhere is better, it waits its turn.
 */
function downhill(road: Float64Array, x: number, sy: number, was: { x: number; sy: number }): { x: number; sy: number } | null {
  const at = (px: number, py: number): number => {
    if (px < 0 || px > MEYDAN.width || py < -HALF || py > HALF) return Infinity;
    let sum = 0, known = 0;
    for (const { c, r, part } of cornersOf(px, py)) {
      const v = road[Math.min(ROWS - 1, Math.max(0, r)) * COLS + Math.min(COLS - 1, Math.max(0, c))]!;
      if (v < Infinity) { sum += v * part; known += part; } else if (part > 0.5) return Infinity;
    }
    return known > 0 ? sum / known : Infinity;
  };
  const here = at(x, sy);
  if (here < THERE) return null;
  let gx = 0, gy = 0;
  for (const [wx, wy] of WAYS) {
    const drop = (here === Infinity ? LOST : here) - at(x + wx * CELL, sy + wy * CELL);
    if (drop <= 0) continue;
    const w = drop * drop * (1 + Math.max(0, wx * was.x + wy * was.sy));
    gx += wx * w; gy += wy * w;
  }
  const d = span(gx, gy);
  return d < 1e-6 ? null : { x: gx / d, sy: gy / d };
}
