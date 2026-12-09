import { CAPSULES, type CapsuleCounts, type CapsuleType } from '../base2d/capsules.js';
import { SHIPS, SHIP_SIZE, shipLevelStats, type ShipArmourClass, type ShipType } from '../base2d/ships.js';
import { raisedBy, raisedHp, type SiegeBoosts } from '../base2d/tech.js';
import { GUARDIAN_AURA } from './defenses.js';
import type { FleetShip } from './drops.js';
import type { SiegeShipOutcome } from './result.js';
import type { SiegeTeam } from './types.js';
import { bodiesOf } from './units.js';
import { chance } from './ways.js';
import { detAtan2, detCos, detSin } from '../combat2d/detMath.js';

/** A distance with plain arithmetic: `Math.hypot` is not the same to the last bit in every JS engine (R2 D1). */
const span = (dx: number, dy: number): number => Math.sqrt(dx * dx + dy * dy);

/**
 * THE FIELD (meydan; owner 2026-12-06, docs/meydan-kusatma-plani-2026-12-06.md §2–3). Before the siege the attacker's
 * fleet meets the defender's home fleet in the open outside the side of the base it chose: two lines facing each
 * other, no towers. Every ship has one job the eye can follow (the combat lab's lesson): a Shield draws the fire
 * round it, a Sniper hits the heaviest from afar and backs off what charges it, an Assassin slips unseen down a wing
 * into the back line, a Bomber lobs a slow shell into the thickest knot, a Vortex opens a well that drags and slows,
 * an EMP pulse blunts what it hits, a Repair ship mends. Hulls never sink into one another.
 *
 * Coordinates are the field's own, in tiles: x across (0..width), y deep (0..depth). The defender lines up at y = 0
 * (the base is behind it), the attacker at y = depth. Pure data, the same in every engine: no `Math.random`.
 */
/** No time limit of its own but the battle's three minutes; from `chargeSeconds` on nobody keeps its distance (owner 2026-12-06). */
/**
 * `neutral`: the strip between the two sides' strips where no one lines up (owner 2026-12-09); depth = 2 × deploy + neutral.
 * `setback`: how far behind its strip's front edge a formation's front line stands (owner 2026-12-09: "savaş hattının
 * biraz ortasında olsun, uca kadar dayanmış olmasın"); a mid fleet then stands about in its strip's middle.
 */
export const MEYDAN = { width: 48, depth: 64, deploy: 27, neutral: 10, setback: 6, maxSeconds: 180, chargeSeconds: 40, tickRate: 30 } as const;
/** The scout before a battle, in seconds: to choose the field, then to line the fleet up by hand (owner 2026-12-09: 1:30). */
export const SCOUT_STEP_S = { SIDE: 60, FORM: 90 } as const;
/** The server's scout window: both steps and 15 s grace. Past it the fleet turns home unspent. */
export const SCOUT_WINDOW_S = SCOUT_STEP_S.SIDE + SCOUT_STEP_S.FORM + 15;
const DT = 1 / MEYDAN.tickRate;
export const FORMATIONS = ['STANDARD', 'PINCER', 'HOOK', 'FORTRESS'] as const;
export type Formation = (typeof FORMATIONS)[number];

type Move = 'CHARGE' | 'KITE' | 'FLANK' | 'SUPPORT' | 'ESCORT';
type Pick = 'NEAREST' | 'HEAVIEST' | 'DENSEST' | 'LIGHT' | 'BACKLINE';
/**
 * THE FIELD'S OWN NUMBERS (owner 2026-12-07, notebook §9.1 K1). The siege keeps CoC's; on the field what a ship looks
 * like is what it does: the tanks are the toughest, the long guns the frailest, three bands of reach (close ≤ 3, mid
 * 5–8, long ≥ 10.5 hull to hull). Level 1; each level adds 8 % to hull and blow. `every` (s) from one shot to the next,
 * its `aim` (s) inside it: the beat it aims before each (what the eye reads; R2-F5 kept the pace measured before, when the
 * aim was added on top). `fly` tiles a second its shot travels (0: a mend, no shot).
 * Start: agy R1 report §3.2 (astera-agy/R1-report.md), measured and tuned in siege2d-field-feel.test.ts.
 */
export const FIELD_ROLE: Readonly<Record<ShipType, {
  range: number; near: number; speed: number; move: Move; pick: Pick;
  hp: number; blow: number; every: number; aim: number; fly: number;
}>> = {
  SWARM: { range: 2, near: 0, speed: 3.4, move: 'CHARGE', pick: 'NEAREST', hp: 50, blow: 10, every: 1.08, aim: 0.08, fly: 22 },
  SHIELD: { range: 2.4, near: 0, speed: 2.1, move: 'CHARGE', pick: 'NEAREST', hp: 640, blow: 22, every: 2.05, aim: 0.25, fly: 18 },
  GUARDIAN: { range: 2.8, near: 0, speed: 2.5, move: 'ESCORT', pick: 'NEAREST', hp: 540, blow: 16, every: 1.8, aim: 0.2, fly: 20 },
  HUNTER: { range: 2.8, near: 0, speed: 3.8, move: 'CHARGE', pick: 'LIGHT', hp: 210, blow: 20, every: 1.12, aim: 0.12, fly: 24 },
  ASSASSIN: { range: 2.2, near: 0, speed: 4.5, move: 'FLANK', pick: 'BACKLINE', hp: 220, blow: 42, every: 1.48, aim: 0.18, fly: 26 },
  REPAIR: { range: 5.5, near: 3.2, speed: 2.3, move: 'SUPPORT', pick: 'NEAREST', hp: 260, blow: -28, every: 0.9, aim: 0, fly: 0 },
  VORTEX: { range: 7.2, near: 3.8, speed: 2.1, move: 'KITE', pick: 'DENSEST', hp: 300, blow: 24, every: 4.05, aim: 0.45, fly: 15 },
  EMP: { range: 7.6, near: 4, speed: 2.1, move: 'KITE', pick: 'DENSEST', hp: 290, blow: 22, every: 3.65, aim: 0.45, fly: 19 },
  BOMBER: { range: 10.5, near: 5, speed: 1.8, move: 'KITE', pick: 'DENSEST', hp: 155, blow: 44, every: 3.25, aim: 0.45, fly: 9.5 },
  LANCER: { range: 10.8, near: 5.5, speed: 1.85, move: 'KITE', pick: 'HEAVIEST', hp: 200, blow: 72, every: 3.6, aim: 0.6, fly: 28 },
  SNIPER: { range: 12.5, near: 6.2, speed: 2, move: 'KITE', pick: 'HEAVIEST', hp: 95, blow: 30, every: 2.8, aim: 0.4, fly: 32 },
};
/** Counters on the field, by the target's class: the Hunter is the drone-killer, the Lancer the tank-buster. */
const FIELD_VS: Partial<Record<ShipType, Partial<Record<ShipArmourClass, number>>>> = {
  HUNTER: { LIGHT: 2 },
  LANCER: { HEAVY: 2, LIGHT: 0.65 },
};
/** The least reach any ship has, hull to hull (owner 2026-12-07: "en yakın menzilde bile dip dibe girmesin"): even a brawler
 * fights from a little way off, so two ships never sit nose to nose. */
export const MIN_REACH = 2;
/**
 * Foes' hulls keep this much open space between them: the field never shows two ships fused (owner 2026-12-07). Every
 * overlap of it is pushed out, so it is also how hard two lines shove each other back: 1.2 tiles was a little too much
 * (owner 2026-12-09 M6, "bir tık azaltabilir miyiz"); at 1 the shoving between foes is about a fifth less.
 */
const STANDOFF = MIN_REACH * 0.5;
const LEVEL_STEP = 0.08;
const levelMult = (level: number): number => 1 + LEVEL_STEP * (Math.max(1, level) - 1);
/** A Guardian covers the ships of its side this close to it, hull to hull. */
export const COVER_GAP = 2.6;
/** A Shield takes the fire aimed at a ship of its side this close to it (centre to centre); the Bomber's shell bursts this wide. */
export const TAUNT_RADIUS = 4.4;
export const SHELL_RADIUS = 1.8;
/** A Vortex well: radius, life, slow, pull in tiles a second. An EMP pulse: radius, life, the damage left to what it hit. */
export const WELL = { radius: 3, ticks: 75, slow: 0.45, pull: 1.1 } as const;
export const PULSE = { radius: 2.8, ticks: 90, damage: 0.6 } as const;
/** An Assassin stays unseen until it aims or this long; its first blow lands 1.75 times. */
const STEALTH_TICKS = 10 * 30;
const FIRST_STRIKE = 1.75;
/** A Repair ship's mend reaches the ships this close to the one it mends. */
const MEND_SPLASH = 1.5;
/** How far a ship reaches round, in tiles: its hull's half width. */
export const bodyRadius = (ship: ShipType): number => 0.5 * SHIP_SIZE[ship];

export interface FieldPlace { x: number; y: number }
export interface FieldShip {
  idx: number; team: SiegeTeam; ship: ShipType; level: number;
  /** Its place in its side's fleet list (a Swarm's five drones share one). */
  fleetIdx: number;
  x: number; y: number; vx: number; vy: number;
  /** Where its nose points, radians (0 = +x): along its flight, or at its target while it holds. */
  face: number;
  hp: number; maxHp: number; alive: boolean;
  radius: number; range: number; near: number; speed: number; move: Move; pick: Pick;
  attackTicks: number; hitDamage: number; heal: number;
  cooldown: number; target: number;
  stealth: number; struck: boolean;
  /** An Assassin goes down its wing before it dives (0), then at its mark (1). */
  leg: number;
  jammed: number;
  /** Ticks of its aim still to go (0: not aiming), and at whom; and its aim and its shot's speed by kind. */
  aiming: number; aimAt: number; aimTicks: number; fly: number;
  /** A Shield's front barrier (K1b): what it holds, its most, ticks it stays broken, ticks since it was last struck. */
  barrier: number; barrierMax: number; down: number; calm: number;
}
export interface FieldShell { x: number; y: number; fromX: number; fromY: number; land: number; damage: number; team: SiegeTeam; by: number }
/** A shot on its way: it follows its mark and lands at `land` (nothing if the mark is gone by then). */
/** A shot in flight; `blocked`: it was seen stopped by a barrier as it left, so it lands on the barrier (R2-F8). */
export interface FieldBolt { by: number; to: number; land: number; blow: number; blocked: boolean }
export interface FieldWell { x: number; y: number; until: number; team: SiegeTeam }
/** A battle capsule the attacker threw on the field (owner 2026-12-06: capsules work in both phases). */
export interface FieldZone { capsule: CapsuleType; x: number; y: number; radius: number; from: number; until: number; nextBolt: number; boltsLeft: number }
export type FieldEvent =
  | { kind: 'HIT'; by: number; to: number; amount: number }
  | { kind: 'HEAL'; by: number; to: number; amount: number }
  | { kind: 'AIM'; by: number; to: number; ticks: number }
  | { kind: 'SHOT'; by: number; to: number; flight: number }
  /** A Lancer's lance (K2): it flies to (x, y) in `flight` ticks through `through`, nearest first, its mark among them. */
  | { kind: 'LANCE'; by: number; to: number; x: number; y: number; flight: number; through: readonly number[] }
  /** A Shield took on its front a shot meant for a ship behind it (`by` shot, `to` the Shield, `meant` its mark). */
  | { kind: 'BLOCK'; by: number; to: number; meant: number; flight: number }
  /** A Shield's barrier was worn through and is down (`OVERLOAD`), or is woven again (`RAISE`). */
  | { kind: 'OVERLOAD'; to: number }
  | { kind: 'RAISE'; to: number }
  | { kind: 'SHELL'; by: number; x: number; y: number; flight: number }
  | { kind: 'BURST'; by: number; x: number; y: number }
  | { kind: 'WELL'; by: number; x: number; y: number }
  | { kind: 'PULSE'; by: number; x: number; y: number }
  | { kind: 'DOWN'; to: number };
export interface FieldState {
  seed: number; tick: number; ships: FieldShip[]; shells: FieldShell[]; bolts: FieldBolt[]; wells: FieldWell[];
  /** Each side's line marches in step until it meets the foe (owner 2026-12-07: the lines meet, as the lab's). */
  marching: { ATTACK: boolean; DEFENSE: boolean };
  /** A marching line's pace (its slowest ship up front) and how far it turns across the field toward the foe this tick. */
  pace: { ATTACK: { speed: number; dx: number }; DEFENSE: { speed: number; dx: number } };
  zones: FieldZone[]; capsulesUsed: CapsuleCounts;
  /** What happened this tick (numbers, shots, bursts): the picture's to draw, never read by the battle. */
  events: FieldEvent[];
  finished: boolean; winner: SiegeTeam | null;
}

// ── Formations ────────────────────────────────────────────────────────────────────────────────────────────

type Rank = 0 | 1 | 2;
/** Front: those that close in; middle: the area weapons; back: the long reach and the menders. */
const RANK: Readonly<Record<ShipType, Rank>> = {
  SHIELD: 0, GUARDIAN: 0, SWARM: 0, HUNTER: 0, ASSASSIN: 0, BOMBER: 1, VORTEX: 1, EMP: 1, SNIPER: 2, LANCER: 2, REPAIR: 2,
};
/** Where each rank stands: segments of a line (centre across, width), deeper ranks further back. */
interface Segment { cx: number; width: number }
/** Segment centres from the middle of the field (R2-F7: they were laid for a 40-wide field and stood off to one side). */
const MID = MEYDAN.width / 2;
const SHAPES: Readonly<Record<Formation, readonly (readonly Segment[])[]>> = {
  STANDARD: [[{ cx: MID, width: 28 }], [{ cx: MID, width: 24 }], [{ cx: MID, width: 20 }]],
  PINCER: [[{ cx: MID - 13, width: 12 }, { cx: MID + 13, width: 12 }], [{ cx: MID, width: 12 }], [{ cx: MID, width: 14 }]],
  HOOK: [[{ cx: MID - 7, width: 16 }, { cx: MID + 13, width: 10 }], [{ cx: MID - 7, width: 14 }], [{ cx: MID - 9, width: 14 }]],
  FORTRESS: [[{ cx: MID, width: 16 }], [{ cx: MID, width: 12 }], [{ cx: MID, width: 12 }]],
};
const GAP = 0.35;

/** Is (x, y) inside that side's own strip of the field, where its ships line up? */
export function inDeployZone(team: SiegeTeam, x: number, y: number): boolean {
  if (x < 0 || x > MEYDAN.width) return false;
  return team === 'ATTACK' ? y >= MEYDAN.depth - MEYDAN.deploy && y <= MEYDAN.depth : y >= 0 && y <= MEYDAN.deploy;
}

/**
 * Where a fleet lines up in a formation, one place per fleet ship (a Swarm's place is the middle of its drones).
 * Each rank fills its segments line by line from the middle out, its first line at the front of the strip; a rank
 * starts behind the one before it. A wing's segments take turns. The defender's is the attacker's mirrored in y.
 */
/** How much room a fleet ship takes on the field: a Swarm's five drones stand round its place. */
export const placeRoom = (ship: ShipType): number => (bodiesOf(ship) > 1 ? 1.2 + bodyRadius(ship) : bodyRadius(ship));

/**
 * THE LINE-UP RULE (R2 S3: the screen's, now the server's too). Fleet ship `k` may stand at (x, y) on the attacker's
 * strip: its room inside the strip, clear of every placed ship but those in `moving`.
 */
export function placeFits(fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], k: number, x: number, y: number, moving: readonly number[] = [k]): boolean {
  const f = fleet[k];
  if (!f || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const r = placeRoom(f.ship);
  if (!inDeployZone('ATTACK', x - r, y - r) || !inDeployZone('ATTACK', x + r, y + r)) return false;
  return places.every((p, j) => !p || moving.includes(j) || span(p.x - x, p.y - y) >= (r + placeRoom(fleet[j]!.ship)) * 0.99);
}

/** The free spot for ship `k` nearest (x, y), no further than `reach`: rings out, a fifth of a tile apart. */
export function freeSpot(fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], k: number, x: number, y: number, reach: number): FieldPlace | null {
  if (placeFits(fleet, places, k, x, y)) return { x, y };
  for (let d = 0.2; d <= reach; d += 0.2) {
    const steps = Math.max(8, Math.ceil((2 * Math.PI * d) / 0.2));
    let best: FieldPlace | null = null;
    let bestBack = Infinity;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const p = { x: Math.round((x + detCos(a) * d) * 100) / 100, y: Math.round((y + detSin(a) * d) * 100) / 100 };
      // Of the spots this far out, the one furthest back keeps the front line where it was put.
      if (placeFits(fleet, places, k, p.x, p.y) && -p.y < bestBack) { best = p; bestBack = -p.y; }
    }
    if (best) return best;
  }
  return null;
}

/**
 * The whole fleet in rows from the front, the roomiest first, each row centred: the line-up that always fits the strip
 * (a full fleet of 48 Swarms, the roomiest per berth, fills four rows of twelve).
 */
export function packedPlaces(fleet: readonly FleetShip[]): FieldPlace[] {
  const order = fleet.map((_, k) => k).sort((a, b) => placeRoom(fleet[b]!.ship) - placeRoom(fleet[a]!.ship) || a - b);
  const out: FieldPlace[] = new Array<FieldPlace>(fleet.length);
  let top = MEYDAN.depth - MEYDAN.deploy, height = 0, row: { k: number; x: number }[] = [], x = 0;
  const close = (): void => {
    const shift = (MEYDAN.width - x) / 2;
    for (const m of row) { const r = placeRoom(fleet[m.k]!.ship); out[m.k] = { x: m.x + shift, y: top + r }; }
    top += height; height = 0; row = []; x = 0;
  };
  for (const k of order) {
    const d = 2 * placeRoom(fleet[k]!.ship);
    if (x + d > MEYDAN.width) close();
    if (row.length === 0) height = d;
    row.push({ k, x: x + d / 2 });
    x += d;
  }
  if (row.length > 0) close();
  return out;
}

/** Ship `k` put at `p` or the nearest free spot to it, for every ship of `places` still null; null if one has no room. */
export function landPlaces(fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], wanted: readonly FieldPlace[]): FieldPlace[] | null {
  const held = [...places];
  for (let k = 0; k < fleet.length; k++) {
    if (held[k]) continue;
    const spot = freeSpot(fleet, held, k, wanted[k]!.x, wanted[k]!.y, MEYDAN.width);
    if (!spot) return null;
    held[k] = spot;
  }
  return held.map((p) => p!);
}

export function formationPlaces(fleet: readonly FleetShip[], formation: Formation, team: SiegeTeam): FieldPlace[] {
  // A fleet too deep for its strip in this shape spreads wider until it fits (up to the whole width).
  let spread = 1;
  let places = lay(fleet, formation, spread);
  while (places.deepest > MEYDAN.depth && spread < 4) { spread *= 1.1; places = lay(fleet, formation, spread); }
  // Whatever the shape could not hold moves to the nearest free spot; a fleet too big for the shape is packed (R2 S3).
  const at = setBack(fleet, landPlaces(fleet, fleet.map(() => null), places.at) ?? packedPlaces(fleet));
  return team === 'ATTACK' ? at : at.map((p) => ({ x: p.x, y: MEYDAN.depth - p.y }));
}

/**
 * A formation moved `MEYDAN.setback` behind its strip's front edge: the same for every fleet, so two fronts stay as far
 * from the middle of the field whatever their depth; a fleet too deep for it goes back only as far as the strip lets it.
 */
function setBack(fleet: readonly FleetShip[], at: FieldPlace[]): FieldPlace[] {
  if (at.length === 0) return at;
  const near = Math.min(...at.map((p, i) => p.y - placeRoom(fleet[i]!.ship)));
  const far = Math.max(...at.map((p, i) => p.y + placeRoom(fleet[i]!.ship)));
  const shift = Math.max(0, Math.min(MEYDAN.depth - far, MEYDAN.depth - MEYDAN.deploy + MEYDAN.setback - near));
  return at.map((p) => ({ x: p.x, y: p.y + shift }));
}

function lay(fleet: readonly FleetShip[], formation: Formation, spread: number): { at: FieldPlace[]; deepest: number } {
  const room = placeRoom;
  const places: FieldPlace[] = new Array<FieldPlace>(fleet.length);
  const front = MEYDAN.depth - MEYDAN.deploy;
  let lineY = front;
  for (const rank of [0, 1, 2] as const) {
    const members = fleet.map((f, i) => ({ f, i })).filter(({ f }) => RANK[f.ship] === rank)
      .sort((a, b) => room(b.f.ship) - room(a.f.ship) || a.f.ship.localeCompare(b.f.ship) || a.i - b.i);
    if (members.length === 0) continue;
    const segments = SHAPES[formation][rank]!.map((g) => {
      const width = Math.min(MEYDAN.width / SHAPES[formation][rank]!.length, g.width * spread);
      return { cx: Math.min(MEYDAN.width - width / 2, Math.max(width / 2, g.cx)), width };
    });
    const lines = segments.map(() => [] as typeof members[]);
    // Deal the rank round its segments, then cut each segment's share into lines that fit its width.
    const shares = segments.map(() => [] as typeof members);
    members.forEach((m, k) => { shares[k % segments.length]!.push(m); });
    shares.forEach((share, s) => {
      let line: typeof members = [];
      let used = 0;
      for (const m of share) {
        const w = 2 * room(m.f.ship) + GAP;
        if (line.length > 0 && used + w > segments[s]!.width) { lines[s]!.push(line); line = []; used = 0; }
        line.push(m);
        used += w;
      }
      if (line.length > 0) lines[s]!.push(line);
    });
    let deepest = lineY;
    segments.forEach((seg, s) => {
      let y = lineY;
      for (const line of lines[s]!) {
        const depth = Math.max(...line.map((m) => room(m.f.ship)));
        y += depth;
        // From the middle out: the widest first, then one to each side in turn; each takes its own width (R2 P14: a wide
        // ship in a narrow ship's slot stood on its neighbour).
        const seated: typeof line = [];
        line.forEach((m, n) => { if (n % 2 === 0) seated.push(m); else seated.unshift(m); });
        let left = seg.cx - seated.reduce((a, m) => a + 2 * room(m.f.ship) + GAP, 0) / 2;
        for (const m of seated) {
          const w = 2 * room(m.f.ship) + GAP;
          places[m.i] = { x: Math.min(MEYDAN.width - room(m.f.ship), Math.max(room(m.f.ship), left + w / 2)), y };
          left += w;
        }
        y += depth + GAP;
        deepest = Math.max(deepest, y);
      }
    });
    lineY = deepest;
  }
  return { at: places, deepest: lineY - GAP };
}

// ── Setup ─────────────────────────────────────────────────────────────────────────────────────────────────

const RING: readonly (readonly [number, number])[] = [[0, 0], [0.9, 0], [-0.9, 0], [0.45, 0.8], [-0.45, 0.8]];

function lineUp(state: FieldState, team: SiegeTeam, fleet: readonly FleetShip[], places: readonly FieldPlace[], boosts: SiegeBoosts = {}): void {
  // Each side counts its own ships from 0 for the moment of the first shot, so a mirror starts as a mirror (R2-F9).
  const first = state.ships.length;
  fleet.forEach((f, fleetIdx) => {
    const p = places[fleetIdx]!;
    const role = FIELD_ROLE[f.ship];
    const mult = levelMult(f.level);
    // Wounds cross the phases as a share of the hull (notebook §9.1 K1): the fleet's `hpLost` is in the siege's numbers.
    const share = Math.min(1, Math.max(0, f.hpLost / shipLevelStats(f.ship, f.level).hp));
    const maxHp = raisedHp(role.hp * mult, boosts.shipHp);
    const bodies = bodiesOf(f.ship);
    const toward = team === 'ATTACK' ? -1 : 1;
    for (let b = 0; b < bodies; b++) {
      const [ox, oy] = bodies > 1 ? RING[b]! : [0, 0];
      const idx = state.ships.length;
      const attackTicks = Math.max(1, Math.round(role.every * MEYDAN.tickRate));
      const blow = raisedBy(role.blow * mult, role.blow > 0 ? boosts.shipDmg : undefined);
      state.ships.push({
        idx, team, ship: f.ship, level: f.level, fleetIdx,
        x: p.x + ox, y: p.y - toward * oy, vx: 0, vy: 0, face: toward > 0 ? Math.PI / 2 : -Math.PI / 2,
        hp: Math.max(1, maxHp * (1 - share)), maxHp, alive: true,
        radius: bodyRadius(f.ship), range: role.range, near: role.near, speed: role.speed, move: role.move, pick: role.pick,
        attackTicks, hitDamage: Math.max(0, blow), heal: Math.max(0, -blow),
        // Not all at once: each takes its own moment to the first shot (CoC's 0–0.8 s aim).
        cooldown: Math.floor(chance(state.seed, idx - first, 7) * Math.min(attackTicks, 24)),
        target: -1, stealth: f.ship === 'ASSASSIN' ? STEALTH_TICKS : 0, struck: false, leg: 0, jammed: 0,
        aiming: 0, aimAt: -1, aimTicks: Math.round(role.aim * MEYDAN.tickRate), fly: role.fly,
        barrier: f.ship === 'SHIELD' ? BARRIER.max * mult : 0, barrierMax: f.ship === 'SHIELD' ? BARRIER.max * mult : 0, down: 0, calm: 0,
      });
    }
  });
}

export function createField(input: {
  seed: number;
  attack: { fleet: readonly FleetShip[]; places: readonly FieldPlace[] };
  defence: { fleet: readonly FleetShip[]; formation: Formation };
  /** The raiding fleet's tree boosts (ship damage and hull). */
  boosts?: SiegeBoosts;
}): FieldState {
  const state: FieldState = {
    seed: input.seed, tick: 0, ships: [], shells: [], bolts: [], wells: [], zones: [], capsulesUsed: {}, events: [], finished: false, winner: null,
    marching: { ATTACK: true, DEFENSE: true }, pace: { ATTACK: { speed: Infinity, dx: 0 }, DEFENSE: { speed: Infinity, dx: 0 } },
  };
  lineUp(state, 'ATTACK', input.attack.fleet, input.attack.places, input.boosts);
  lineUp(state, 'DEFENSE', input.defence.fleet, formationPlaces(input.defence.fleet, input.defence.formation, 'DEFENSE'));
  settle(state);
  return state;
}

// ── One tick ──────────────────────────────────────────────────────────────────────────────────────────────

const gapOf = (a: FieldShip, b: FieldShip): number => span(a.x - b.x, a.y - b.y) - a.radius - b.radius;
const seen = (u: FieldShip): boolean => u.alive && u.stealth === 0;
const fights = (u: FieldShip): boolean => u.alive && u.hitDamage > 0;
const isBack = (u: FieldShip): boolean => u.move === 'KITE' || u.move === 'SUPPORT';

function crowdAround(state: FieldState, at: FieldShip, r: number): number {
  let n = 0;
  for (const o of state.ships) if (o.alive && o.team === at.team && span(o.x - at.x, o.y - at.y) <= r) n++;
  return n;
}

/** Whom it shoots: its kind's choice among the foes it can see, then a Shield standing by that one takes it. */
function choose(state: FieldState, u: FieldShip): number {
  const near = (a: FieldShip, b: FieldShip): number => gapOf(u, a) - gapOf(u, b) || a.idx - b.idx;
  // A gun at the back that a foe has reached turns on it (and backs off, `goalOf`): it does not die looking away, even
  // locked on a mark further off (R2-F6).
  if (u.move === 'KITE') {
    const threat = state.ships.filter((o) => o.team !== u.team && seen(o) && gapOf(u, o) < u.near * 0.5).sort(near)[0];
    if (threat) return threat.idx;
  }
  const kept = u.target >= 0 ? state.ships[u.target] : undefined;
  if (kept && seen(kept) && kept.team !== u.team && gapOf(u, kept) <= u.range + 2.5) return kept.idx;
  const foes = state.ships.filter((o) => o.team !== u.team && seen(o));
  if (foes.length === 0) return -1;
  const reach = u.range + 4;
  const inReach = foes.filter((o) => gapOf(u, o) <= reach);
  let best: FieldShip;
  switch (u.pick) {
    case 'HEAVIEST': best = (inReach.length > 0 ? inReach : foes).sort((a, b) => b.maxHp - a.maxHp || near(a, b))[0]!; break;
    case 'DENSEST': {
      const pool = inReach.length > 0 ? inReach : foes;
      const crowd = new Map(pool.map((o) => [o.idx, crowdAround(state, o, 2.2)]));
      best = pool.sort((a, b) => crowd.get(b.idx)! - crowd.get(a.idx)! || near(a, b))[0]!;
      break;
    }
    case 'LIGHT': {
      const light = foes.filter((o) => SHIPS[o.ship].armourClass === 'LIGHT' && gapOf(u, o) <= 8);
      best = (light.length > 0 ? light : foes).sort(near)[0]!;
      break;
    }
    case 'BACKLINE': {
      const back = foes.filter(isBack);
      best = (back.length > 0 ? back : foes).sort(near)[0]!;
      break;
    }
    default: best = foes.sort(near)[0]!;
  }
  if (best.ship !== 'SHIELD' && u.pick !== 'BACKLINE') {
    const shield = foes.filter((o) => o.ship === 'SHIELD' && o.jammed === 0 && span(o.x - best.x, o.y - best.y) <= TAUNT_RADIUS)
      .sort(near)[0];
    if (shield && gapOf(u, shield) <= u.range + 3) return shield.idx;
  }
  return best.idx;
}

/** How much more of its hull another ally must have lost before a Repair ship leaves the one it tends. */
const WARD_SWITCH = 0.25;
/**
 * The ally a Repair ship tends (owner 2026-12-09: it flitted between two, each mend making the other the most hurt). It
 * keeps its ward until the ward is whole, lost or out of its reach and a bit, or another ally there has lost a quarter
 * more of its hull; then the most hurt there. With no one hurt it keeps by the ally it is with, else the nearest one.
 */
function ward(state: FieldState, u: FieldShip): FieldShip | undefined {
  const reach = u.range + 6;
  const ally = (o: FieldShip | undefined): o is FieldShip => o !== undefined && o.alive && o.team === u.team && o !== u && o.heal === 0;
  const part = (o: FieldShip): number => o.hp / o.maxHp;
  let worst: FieldShip | undefined;
  for (const o of state.ships) {
    if (!ally(o) || o.hp >= o.maxHp || gapOf(u, o) > reach) continue;
    if (!worst || part(o) < part(worst) - 1e-9) worst = o;
  }
  const now = u.target >= 0 ? state.ships[u.target] : undefined;
  if (ally(now) && gapOf(u, now) <= reach) {
    if (now.hp < now.maxHp && !(worst && part(worst) < part(now) - WARD_SWITCH)) return now;
    if (!worst) return now;
  }
  if (worst) return worst;
  return state.ships.filter(ally).sort((a, b) => gapOf(u, a) - gapOf(u, b) || a.idx - b.idx)[0];
}

/** What a blow takes off: the counters, a jammed shooter's weakness, a Guardian's cover (on hull and barrier alike). */
function blowOn(state: FieldState, by: FieldShip, to: FieldShip, blow: number): number {
  let amount = blow * (FIELD_VS[by.ship]?.[SHIPS[to.ship].armourClass] ?? 1);
  if (by.jammed > 0) amount *= PULSE.damage;
  if (to.ship !== 'GUARDIAN' && state.ships.some((g) => g.alive && g.team === to.team && g.ship === 'GUARDIAN' && gapOf(g, to) <= COVER_GAP)) {
    amount *= 1 - GUARDIAN_AURA.damageReduction;
  }
  return amount;
}

function hurt(state: FieldState, by: FieldShip, to: FieldShip, blow: number): void {
  if (!to.alive) return;
  const amount = blowOn(state, by, to, blow);
  to.hp -= amount;
  state.events.push({ kind: 'HIT', by: by.idx, to: to.idx, amount });
  if (to.hp <= 0) { to.hp = 0; to.alive = false; state.events.push({ kind: 'DOWN', to: to.idx }); }
}

const centreGap = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
const flightOf = (u: FieldShip, at: { x: number; y: number }): number => Math.max(1, Math.round((centreGap(u, at) / u.fly) * MEYDAN.tickRate));

/**
 * It takes aim (the beat the eye reads before a shot, owner 2026-12-07); an Assassin shows itself as it does. Its beat starts
 * here, so the aim is part of it (R2-F5): a ship fires every `every` seconds, not `every` plus its aim.
 */
function aim(state: FieldState, u: FieldShip, mark: FieldShip): void {
  if (u.ship === 'ASSASSIN') u.stealth = 0;
  u.cooldown = u.team === 'DEFENSE' && inZone(state, 'BLIGHT', u) ? Math.round(u.attackTicks * BLIGHT_FIRE) : u.attackTicks;
  if (u.aimTicks === 0) { release(state, u, mark); return; }
  u.aiming = u.aimTicks;
  u.aimAt = mark.idx;
  state.events.push({ kind: 'AIM', by: u.idx, to: mark.idx, ticks: u.aimTicks });
}

/** A Shield's front: shots from this wide a cone round where it faces (cos of 100°, so 200° in all) meet its barrier. */
const FRONT_COS = -0.1736;
/** How far off the line of a shot a Shield's barrier still reaches past its hull. */
const BARRIER_REACH = 0.5;
/**
 * K1b (notebook §11.5, after Starsector's overload): the barrier holds `max` (level 1); worn through it breaks and is down
 * `downSeconds`, then comes back at `raised` of its most; unstruck for `calmSeconds` it mends `mendPerSecond`.
 */
export const BARRIER = { max: 260, downSeconds: 3.5, raised: 0.5, calmSeconds: 2, mendPerSecond: 40 } as const;
const barrierUp = (w: FieldShip): boolean => w.barrier > 0 && w.down === 0 && w.jammed === 0;

/** Whether a shot from `from` meets this Shield's front: it faces its own mark, or the foe's side. */
function faces(state: FieldState, w: FieldShip, from: { x: number; y: number }): boolean {
  const faced = w.target >= 0 ? state.ships[w.target] : undefined;
  const fx = faced?.alive ? faced.x - w.x : 0, fy = faced?.alive ? faced.y - w.y : w.team === 'ATTACK' ? -1 : 1;
  const sx = from.x - w.x, sy = from.y - w.y;
  return fx * sx + fy * sy >= FRONT_COS * Math.sqrt((fx * fx + fy * fy) * (sx * sx + sy * sy));
}

/**
 * K1 (notebook §11; owner 2026-12-07 "önde tanklıyor"): a shot that crosses a Shield's front on its way is stopped by it.
 * The Shield faces its own mark (or the foe's side); a shot from behind it goes past. The lobbed shell flies over.
 */
function shieldInWay(state: FieldState, u: FieldShip, mark: FieldShip): FieldShip | undefined {
  const lx = mark.x - u.x, ly = mark.y - u.y, len2 = lx * lx + ly * ly;
  if (len2 < 1e-9) return undefined;
  let best: FieldShip | undefined, bestT = 1;
  for (const w of state.ships) {
    if (!w.alive || w.ship !== 'SHIELD' || w.team !== mark.team || w === mark || !barrierUp(w)) continue;
    const t = ((w.x - u.x) * lx + (w.y - u.y) * ly) / len2;
    if (t <= 0 || t >= bestT) continue;
    const px = u.x + lx * t - w.x, py = u.y + ly * t - w.y, reach = w.radius + BARRIER_REACH;
    if (px * px + py * py > reach * reach) continue;
    if (!faces(state, w, u)) continue;
    best = w; bestT = t;
  }
  return best;
}

/** The shot leaves: a bolt that follows its mark, or the Bomber's shell at where its mark is now. */
function release(state: FieldState, u: FieldShip, mark: FieldShip): void {
  let blow = u.hitDamage;
  if (u.team === 'ATTACK' && inZone(state, 'RAGE', u)) blow *= RAGE_DAMAGE;
  if (u.ship === 'ASSASSIN' && !u.struck) blow *= FIRST_STRIKE;
  u.stealth = 0;
  u.struck = true;
  const flight = flightOf(u, mark);
  if (u.ship === 'BOMBER') {
    state.shells.push({ x: mark.x, y: mark.y, fromX: u.x, fromY: u.y, land: state.tick + flight, damage: blow, team: u.team, by: u.idx });
    state.events.push({ kind: 'SHELL', by: u.idx, x: mark.x, y: mark.y, flight });
    return;
  }
  // The lance goes through a barrier (notebook §11.3 "kalkanı geçer", R2-F1): it wears it on the way, it is not stopped.
  if (u.ship === 'LANCER') { lance(state, u, mark, blow); return; }
  const wall = shieldInWay(state, u, mark) ?? (mark.ship === 'SHIELD' && barrierUp(mark) && faces(state, mark, u) ? mark : undefined);
  if (wall) {
    const stop = flightOf(u, wall);
    state.bolts.push({ by: u.idx, to: wall.idx, land: state.tick + stop, blow, blocked: true });
    state.events.push({ kind: 'SHOT', by: u.idx, to: wall.idx, flight: stop });
    state.events.push({ kind: 'BLOCK', by: u.idx, to: wall.idx, meant: mark.idx, flight: stop });
    return;
  }
  state.bolts.push({ by: u.idx, to: mark.idx, land: state.tick + flight, blow, blocked: false });
  state.events.push({ kind: 'SHOT', by: u.idx, to: mark.idx, flight });
}

/** A lance runs this far past the Lancer's reach, hull to hull, and is this wide either side of its line. */
const LANCE = { past: 1.5, wide: 0.35, share: 0.7 } as const;

/**
 * K2 (notebook §11.3): the Lancer's lance runs its full reach and strikes every foe on its line as it gets to them, its
 * mark in full and the rest at `share`. A Shield's barrier facing it does not stop it (R2-F1, "kalkanı geçer"): the barrier
 * is worn, twice as hard (FIELD_VS), and the lance runs on. What a player sees: lining up behind one another, even behind
 * a Shield, is how a fleet dies to Lancers.
 */
function lance(state: FieldState, u: FieldShip, mark: FieldShip, blow: number): void {
  const len = centreGap(u, mark) || 1;
  const dx = (mark.x - u.x) / len, dy = (mark.y - u.y) / len;
  const reach = u.range + u.radius + LANCE.past;
  const through = state.ships
    .filter((v) => v.alive && v.team !== u.team && seen(v))
    .map((v) => ({ v, t: (v.x - u.x) * dx + (v.y - u.y) * dy }))
    .filter(({ v, t }) => {
      if (t <= 0 || t > reach + v.radius) return false;
      const px = v.x - u.x - dx * t, py = v.y - u.y - dy * t, wide = v.radius + LANCE.wide;
      return px * px + py * py <= wide * wide;
    })
    .sort((a, b) => a.t - b.t || a.v.idx - b.v.idx)
    .map(({ v }) => v);
  for (const v of through) {
    // A facing barrier on its line takes the lance (worn, not the hull), decided as it leaves (R2-F8).
    const blocked = v.ship === 'SHIELD' && barrierUp(v) && faces(state, v, u);
    state.bolts.push({ by: u.idx, to: v.idx, land: state.tick + flightOf(u, v), blow: v === mark ? blow : blow * LANCE.share, blocked });
  }
  const end = { x: u.x + dx * reach, y: u.y + dy * reach };
  state.events.push({ kind: 'LANCE', by: u.idx, to: mark.idx, x: end.x, y: end.y, flight: flightOf(u, end), through: through.map((v) => v.idx) });
}

/** A shot on a Shield's front wears its barrier, not its hull; worn through, the barrier breaks (`OVERLOAD`). */
function wear(state: FieldState, by: FieldShip, w: FieldShip, blow: number): void {
  w.barrier -= blowOn(state, by, w, blow);
  w.calm = 0;
  if (w.barrier > 0) return;
  w.barrier = 0;
  w.down = Math.round(BARRIER.downSeconds * MEYDAN.tickRate);
  state.events.push({ kind: 'OVERLOAD', to: w.idx });
}

/** A broken barrier comes back after its time; an unstruck one mends. */
function mendBarrier(state: FieldState, w: FieldShip): void {
  if (w.down > 0) {
    if (--w.down === 0) { w.barrier = w.barrierMax * BARRIER.raised; w.calm = 0; state.events.push({ kind: 'RAISE', to: w.idx }); }
    return;
  }
  if (++w.calm >= BARRIER.calmSeconds * MEYDAN.tickRate) w.barrier = Math.min(w.barrierMax, w.barrier + BARRIER.mendPerSecond * DT);
}

/** Bolts due now land on their marks; a Vortex's opens a well there, an EMP's jams what stands round it. */
function landBolts(state: FieldState): void {
  if (state.bolts.length === 0) return;
  const due = state.bolts.filter((b) => b.land <= state.tick);
  state.bolts = state.bolts.filter((b) => b.land > state.tick);
  for (const b of due) {
    const by = state.ships[b.by]!, to = state.ships[b.to]!;
    if (!to.alive) continue;
    // Stopped or not is decided as it leaves (what the eye saw); a barrier already broken by then takes it spent.
    if (b.blocked) { if (to.down === 0) wear(state, by, to, b.blow); }
    else hurt(state, by, to, b.blow);
    if (by.ship === 'VORTEX') {
      state.wells.push({ x: to.x, y: to.y, until: state.tick + WELL.ticks, team: by.team });
      state.events.push({ kind: 'WELL', by: by.idx, x: to.x, y: to.y });
    } else if (by.ship === 'EMP') {
      for (const o of state.ships) if (o.alive && o.team !== by.team && centreGap(o, to) <= PULSE.radius) o.jammed = PULSE.ticks;
      state.events.push({ kind: 'PULSE', by: by.idx, x: to.x, y: to.y });
    }
  }
}

function mend(state: FieldState, u: FieldShip, w: FieldShip): void {
  u.cooldown = u.attackTicks;
  for (const o of state.ships) {
    if (!o.alive || o.team !== u.team || o.heal > 0 || o.hp >= o.maxHp) continue;
    if (o !== w && span(o.x - w.x, o.y - w.y) > MEND_SPLASH) continue;
    const amount = Math.min(o.maxHp - o.hp, u.heal);
    o.hp += amount;
    state.events.push({ kind: 'HEAL', by: u.idx, to: o.idx, amount });
  }
}

/** How close two lines' hulls come before they stop marching and break into the fight. */
const CONTACT = 4.5;
/** The most a marching line turns across the field in a step's goal (tiles), and how far off the foe's line must stand
 * before it turns at all: lines that face each other march straight, as they did (the formations' counters hold). */
const MARCH_TURN = 4;
const MARCH_OFF = 6;

/**
 * The lines march in (owner 2026-12-07: "the lines meet", as the lab's): until any two ships of the two sides come within
 * `CONTACT`, the front and its guns go straight ahead together at the pace of the slowest ship up front; drones and
 * hunters do not run ahead of their Shields. Flankers and menders go their own way. Once the lines meet, all is free.
 * A line turns across the field toward the foe's line as it comes (R2-F7: it marched straight past a fleet down one wing
 * into the far wall); with no line to meet (all flankers), there is no march: each ship fights from where it stands.
 */
function march(state: FieldState): void {
  if (!state.marching.ATTACK && !state.marching.DEFENSE) return;
  const a = state.ships.filter((u) => u.alive && u.team === 'ATTACK' && u.move !== 'FLANK');
  const d = state.ships.filter((u) => u.alive && u.team === 'DEFENSE' && u.move !== 'FLANK');
  const met = a.length === 0 || d.length === 0 || a.some((u) => d.some((o) => gapOf(u, o) <= CONTACT))
    || state.tick >= MEYDAN.chargeSeconds * MEYDAN.tickRate;
  if (met) { state.marching.ATTACK = state.marching.DEFENSE = false; return; }
  const midX = (ships: readonly FieldShip[]): number => ships.reduce((n, u) => n + u.x, 0) / ships.length;
  for (const [team, ships, foes] of [['ATTACK', a, d], ['DEFENSE', d, a]] as const) {
    const front = ships.filter((u) => u.move === 'CHARGE' || u.move === 'ESCORT');
    const seenFoes = foes.filter(seen);
    const off = seenFoes.length > 0 ? midX(seenFoes) - midX(ships) : 0;
    const dx = Math.abs(off) > MARCH_OFF ? Math.max(-MARCH_TURN, Math.min(MARCH_TURN, off)) : 0;
    state.pace[team] = { speed: front.length > 0 ? Math.min(...front.map((u) => u.speed)) : Infinity, dx };
  }
}

/** Where it wants to be this tick, and whether it is holding there to fire. */
function goalOf(state: FieldState, u: FieldShip): { x: number; y: number; hold: boolean } {
  const here = { x: u.x, y: u.y, hold: true };
  const back = u.team === 'ATTACK' ? 1 : -1;
  const mark = u.target >= 0 ? state.ships[u.target] : undefined;
  const pressed = u.move === 'KITE' && mark?.alive === true && gapOf(u, mark) < u.near;
  if (state.marching[u.team] && !pressed && (u.move === 'CHARGE' || u.move === 'ESCORT' || u.move === 'KITE')) {
    if (u.move === 'KITE' && mark?.alive && gapOf(u, mark) <= u.range * 0.92) return here;
    return { x: u.x + state.pace[u.team].dx, y: u.y - back * 4, hold: false };
  }
  if (u.move === 'SUPPORT') {
    const w = ward(state, u);
    if (!w) return here;
    u.target = w.idx;
    return { x: w.x, y: w.y + back * (w.radius + u.radius + 1.2), hold: false };
  }
  if (u.move === 'ESCORT') {
    const w = state.ships.filter((o) => o.alive && o.team === u.team && o !== u && o.ship !== 'GUARDIAN' && o.heal === 0)
      .sort((a, b) => gapOf(u, a) - gapOf(u, b) || a.idx - b.idx)[0];
    const t = u.target >= 0 ? state.ships[u.target]! : undefined;
    if (!w) return t ? { x: t.x, y: t.y, hold: gapOf(u, t) <= u.range } : here;
    const threat = t ?? w;
    const d = span(threat.x - w.x, threat.y - w.y);
    const lead = Math.min(1.6, d * 0.5);
    return d > 1e-6 ? { x: w.x + ((threat.x - w.x) / d) * lead, y: w.y + ((threat.y - w.y) / d) * lead, hold: false } : here;
  }
  const t = u.target >= 0 ? state.ships[u.target]! : undefined;
  if (!t) return here;
  const gap = gapOf(u, t);
  if (u.move === 'FLANK' && u.leg === 0) {
    // Down its own wing, unseen, until it is level with its mark; then in.
    const wingX = u.x < MEYDAN.width / 2 ? 1.5 : MEYDAN.width - 1.5;
    if (Math.abs(u.y - t.y) < 2.5 || gap < 3) u.leg = 1;
    else return { x: wingX, y: t.y, hold: false };
  }
  if (u.move === 'KITE' && gap < u.near && state.tick < MEYDAN.chargeSeconds * MEYDAN.tickRate) {
    const d = Math.max(1e-6, span(u.x - t.x, u.y - t.y));
    return { x: u.x + ((u.x - t.x) / d) * 2, y: u.y + ((u.y - t.y) / d) * 2, hold: false };
  }
  if (gap <= u.range * 0.92) return here;
  return { x: t.x, y: t.y, hold: false };
}

const ARRIVE = 1.2;
const GRIP = 5;
const TURN = 5;

function steer(state: FieldState, u: FieldShip, goal: { x: number; y: number; hold: boolean }): void {
  let speed = u.speed;
  if (state.marching[u.team] && u.move !== 'FLANK' && u.move !== 'SUPPORT') speed = Math.min(speed, state.pace[u.team].speed);
  if (u.team === 'ATTACK' && inZone(state, 'RAGE', u)) speed *= RAGE_SPEED;
  if (u.team === 'DEFENSE' && inZone(state, 'BLIGHT', u)) speed *= BLIGHT_SPEED;
  for (const w of state.wells) if (w.team !== u.team && span(u.x - w.x, u.y - w.y) <= WELL.radius) { speed *= 1 - WELL.slow; break; }
  const dx = goal.x - u.x, dy = goal.y - u.y;
  const d = span(dx, dy);
  const want = goal.hold || d < 1e-6 ? 0 : speed * Math.min(1, d / ARRIVE);
  const wx = d < 1e-6 ? 0 : (dx / d) * want, wy = d < 1e-6 ? 0 : (dy / d) * want;
  const k = Math.min(1, DT * GRIP);
  u.vx += (wx - u.vx) * k;
  u.vy += (wy - u.vy) * k;
  u.x += u.vx * DT;
  u.y += u.vy * DT;
  for (const w of state.wells) {
    if (w.team === u.team) continue;
    const ex = w.x - u.x, ey = w.y - u.y, e = span(ex, ey);
    if (e <= WELL.radius && e > 0.2) { u.x += (ex / e) * WELL.pull * DT; u.y += (ey / e) * WELL.pull * DT; }
  }
}
/** Its nose, once every ship has moved (a Shield's front decides what it stops, R2-F9): at its target while it holds or fires, along its flight otherwise. */
function turnNose(state: FieldState, u: FieldShip): void {
  const t = u.target >= 0 ? state.ships[u.target] : undefined;
  const moving = span(u.vx, u.vy) > 0.25 * u.speed;
  const aim = t && t.alive && (!moving || gapOf(u, t) <= u.range) ? detAtan2(t.y - u.y, t.x - u.x) : moving ? detAtan2(u.vy, u.vx) : u.face;
  let turn = aim - u.face;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  u.face += Math.max(-TURN * DT, Math.min(TURN * DT, turn));
}

/**
 * Hulls make room: every pair that overlaps moves apart, the lighter more (mass = hull area; one holding to fire
 * weighs triple, so a firing line is not shoved off its aim), two passes, inside the field.
 */
const CELL = 4;
function settle(state: FieldState): void {
  const cols = Math.ceil(MEYDAN.width / CELL) + 1, rows = Math.ceil(MEYDAN.depth / CELL) + 1;
  for (let pass = 0; pass < 3; pass++) {
    const head = new Int32Array(cols * rows).fill(-1);
    const next = new Int32Array(state.ships.length).fill(-1);
    const cellOf = (u: FieldShip): number => Math.min(rows - 1, Math.max(0, Math.floor(u.y / CELL))) * cols + Math.min(cols - 1, Math.max(0, Math.floor(u.x / CELL)));
    for (const u of state.ships) if (u.alive) { const c = cellOf(u); next[u.idx] = head[c]!; head[c] = u.idx; }
    // Every overlap is read from the same positions and all pushes land together: no ship is pushed first (R2-F9).
    const push = new Float64Array(state.ships.length * 2);
    for (const a of state.ships) {
      if (!a.alive) continue;
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(a.x / CELL))), cy = Math.min(rows - 1, Math.max(0, Math.floor(a.y / CELL)));
      for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++) for (let x = Math.max(0, cx - 1); x <= Math.min(cols - 1, cx + 1); x++) {
        for (let j = head[y * cols + x]!; j >= 0; j = next[j]!) {
          if (j <= a.idx) continue;
          const b = state.ships[j]!;
          const room = a.radius + b.radius + (a.team === b.team ? 0 : STANDOFF);
          let dx = b.x - a.x, dy = b.y - a.y;
          let d = span(dx, dy);
          if (d >= room) continue;
          if (d < 1e-6) { dx = chance(state.seed, a.idx * 131 + j, pass) * 2 - 1; dy = 1 - Math.abs(dx); d = span(dx, dy); }
          const over = room - Math.min(d, room);
          // Between foes the one that came on gives way: a ship holding its ground is not shoved by a chaser.
          const still = (u: FieldShip): boolean => u.vx * u.vx + u.vy * u.vy < 0.04;
          const firm = a.team === b.team ? 3 : 1000;
          const ma = a.radius * a.radius * (still(a) ? firm : 1);
          const mb = b.radius * b.radius * (still(b) ? firm : 1);
          const nx = dx / d, ny = dy / d;
          push[a.idx * 2]! -= nx * over * (mb / (ma + mb)); push[a.idx * 2 + 1]! -= ny * over * (mb / (ma + mb));
          push[j * 2]! += nx * over * (ma / (ma + mb)); push[j * 2 + 1]! += ny * over * (ma / (ma + mb));
        }
      }
    }
    for (const u of state.ships) {
      if (!u.alive) continue;
      u.x += push[u.idx * 2]!; u.y += push[u.idx * 2 + 1]!;
      u.x = Math.min(MEYDAN.width - u.radius, Math.max(u.radius, u.x));
      u.y = Math.min(MEYDAN.depth - u.radius, Math.max(u.radius, u.y));
    }
  }
}

// ── Capsules on the field ─────────────────────────────────────────────────────────────────────────────────

const RAGE_SPEED = 1 + (CAPSULES.RAGE.speedPct ?? 0) / 100;
const RAGE_DAMAGE = 1 + (CAPSULES.RAGE.damagePct ?? 0) / 100;
const BLIGHT_SPEED = 1 - (CAPSULES.BLIGHT.slowPct ?? 0) / 100;
const BLIGHT_FIRE = 1 + (CAPSULES.BLIGHT.fireSlowPct ?? 0) / 100;

function inZone(state: FieldState, capsule: CapsuleType, u: FieldShip): boolean {
  for (const z of state.zones) if (z.capsule === capsule && span(u.x - z.x, u.y - z.y) <= z.radius) return true;
  return false;
}

/** The attacker throws a capsule at field point (x, y); it works from this tick (a Breaker has nothing to break here). */
export function throwCapsule(state: FieldState, capsule: CapsuleType, x: number, y: number): void {
  const spec = CAPSULES[capsule];
  const bolts = capsule === 'PLASMA' ? spec.bolts ?? 3 : 0;
  const step = Math.round((spec.boltIntervalSeconds ?? 0.4) * MEYDAN.tickRate);
  const until = capsule === 'PLASMA' ? state.tick + bolts * step : state.tick + Math.round(spec.durationSeconds * MEYDAN.tickRate);
  state.zones.push({ capsule, x, y, radius: spec.radius, from: state.tick, until, nextBolt: state.tick, boltsLeft: bolts });
  state.capsulesUsed[capsule] = (state.capsulesUsed[capsule] ?? 0) + 1;
}

/** Mend mends the attackers in it, Blight eats the defenders, Plasma's bolts strike them; spent zones go. */
function actZones(state: FieldState): void {
  if (state.zones.length === 0) return;
  for (const z of state.zones) {
    const inside = (u: FieldShip): boolean => u.alive && span(u.x - z.x, u.y - z.y) <= z.radius;
    if (z.capsule === 'MEND') {
      const rate = (CAPSULES.MEND.healPctPerSecond ?? 0) / 100 / MEYDAN.tickRate;
      for (const u of state.ships) if (u.team === 'ATTACK' && inside(u)) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * rate);
    } else if (z.capsule === 'BLIGHT') {
      const rate = (CAPSULES.BLIGHT.damagePctPerSecond ?? 0) / 100 / MEYDAN.tickRate;
      for (const u of state.ships) {
        if (u.team !== 'DEFENSE' || !inside(u)) continue;
        u.hp -= u.maxHp * rate;
        if (u.hp <= 0) { u.hp = 0; u.alive = false; state.events.push({ kind: 'DOWN', to: u.idx }); }
      }
    } else if (z.capsule === 'PLASMA' && z.boltsLeft > 0 && state.tick >= z.nextBolt) {
      const damage = CAPSULES.PLASMA.boltDamage ?? 0;
      for (const u of state.ships) {
        if (u.team !== 'DEFENSE' || !inside(u)) continue;
        u.hp -= damage;
        if (u.hp <= 0) { u.hp = 0; u.alive = false; state.events.push({ kind: 'DOWN', to: u.idx }); }
      }
      z.boltsLeft--;
      z.nextBolt = state.tick + Math.round((CAPSULES.PLASMA.boltIntervalSeconds ?? 0.4) * MEYDAN.tickRate);
    }
  }
  state.zones = state.zones.filter((z) => z.until > state.tick);
}

function land(state: FieldState): void {
  if (state.shells.length === 0) return;
  state.shells = state.shells.filter((s) => {
    if (s.land > state.tick) return true;
    const by = state.ships[s.by]!;
    for (const o of state.ships) {
      if (o.alive && o.team !== s.team && span(o.x - s.x, o.y - s.y) <= SHELL_RADIUS + o.radius * 0.5) hurt(state, by, o, s.damage);
    }
    state.events.push({ kind: 'BURST', by: s.by, x: s.x, y: s.y });
    return false;
  });
}

/**
 * One tick: shells land; every ship picks its mark, flies (smoothly, no turns on the spot), fires or mends when it
 * can; hulls make room; it ends when a side has nothing left that fights, or at the time limit (no winner).
 */
export function stepField(state: FieldState): void {
  state.events = [];
  if (state.finished) return;
  if (end(state)) return;
  land(state);
  actZones(state);
  state.wells = state.wells.filter((w) => w.until > state.tick);
  landBolts(state);
  march(state);
  // Both sides see the same moment (R2-F9): every ship decides from where all stood, then all move, then all fire. In one
  // pass the side stepped second saw the first already moved, came into reach a tick early and won every mirror.
  const goals: ({ x: number; y: number; hold: boolean } | null)[] = state.ships.map((u) => {
    if (!u.alive) return null;
    if (u.cooldown > 0) u.cooldown--;
    if (u.jammed > 0) u.jammed--;
    if (u.stealth > 0) u.stealth--;
    if (u.barrierMax > 0) mendBarrier(state, u);
    // Aiming, it keeps its mark; it lets go if the mark dies, hides or gets out of reach.
    if (u.move !== 'SUPPORT' && u.aiming === 0) u.target = choose(state, u);
    return goalOf(state, u);
  });
  for (const u of state.ships) { const goal = goals[u.idx]; if (goal) steer(state, u, goal); }
  for (const u of state.ships) if (u.alive) turnNose(state, u);
  for (const u of state.ships) {
    if (!u.alive) continue;
    if (u.aiming > 0) {
      const mark = state.ships[u.aimAt];
      // An aim let go costs no beat: the next mark is aimed at as soon as there is one.
      if (!mark?.alive || !seen(mark) || gapOf(u, mark) > u.range + 1) { u.aiming = 0; u.aimAt = -1; u.cooldown = 0; continue; }
      if (--u.aiming === 0) release(state, u, mark);
      continue;
    }
    if (u.cooldown > 0) continue;
    const t = u.target >= 0 ? state.ships[u.target]! : undefined;
    if (!t?.alive) continue;
    if (u.heal > 0) {
      if (u.jammed === 0 && t.team === u.team && gapOf(u, t) <= u.range && state.ships.some((o) => o.alive && o.team === u.team && o.heal === 0 && o.hp < o.maxHp && (o === t || span(o.x - t.x, o.y - t.y) <= MEND_SPLASH))) mend(state, u, t);
    } else if (t.team !== u.team && seen(t) && gapOf(u, t) <= u.range) aim(state, u, t);
  }
  settle(state);
  state.tick++;
  end(state);
}

function end(state: FieldState): boolean {
  const a = state.ships.some((u) => u.team === 'ATTACK' && fights(u));
  const d = state.ships.some((u) => u.team === 'DEFENSE' && fights(u));
  if (a && d && state.tick < MEYDAN.maxSeconds * MEYDAN.tickRate) return false;
  state.finished = true;
  state.winner = a && !d ? 'ATTACK' : d && !a ? 'DEFENSE' : null;
  return true;
}

/** Each fleet ship of a side, by its place in the fleet: alive while one of its bodies is, its wound shared out. */
export function fieldOutcome(state: FieldState, team: SiegeTeam): SiegeShipOutcome[] {
  const out: SiegeShipOutcome[] = [];
  for (const u of state.ships) {
    if (u.team !== team) continue;
    const bodies = state.ships.filter((x) => x.team === team && x.fleetIdx === u.fleetIdx);
    if (bodies[0] !== u) continue;
    const left = bodies.reduce((n, x) => n + (x.alive ? x.hp : 0), 0);
    const lostShare = 1 - left / (bodies.length * u.maxHp);
    out.push({ drop: u.fleetIdx, ship: u.ship, level: u.level, alive: bodies.some((x) => x.alive), hpLost: lostShare * shipLevelStats(u.ship, u.level).hp });
  }
  return out;
}
