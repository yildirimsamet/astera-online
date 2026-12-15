import { CAPSULES, type CapsuleCounts, type CapsuleType } from '../base2d/capsules.js';
import { SHIP_SIZE, shipLevelStats, type ShipType } from '../base2d/ships.js';
import { raisedBy, raisedHp, type SiegeBoosts } from '../base2d/tech.js';
import type { FleetShip } from './drops.js';
import type { SiegeShipOutcome } from './result.js';
import type { SiegeTeam } from './types.js';
import { bodiesOf } from './units.js';
import { DEATH_BLAST, deathBlastOf, moduleEffects, withPart } from './modifiers.js';
import { chance } from './ways.js';
import { detAtan2, detCos, detSin } from '../combat2d/detMath.js';

/** A distance with plain arithmetic: `Math.hypot` is not the same to the last bit in every JS engine (R2 D1). */
const span = (dx: number, dy: number): number => Math.sqrt(dx * dx + dy * dy);

/**
 * THE FIELD (meydan v4.0; docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md).
 *
 * Zero hidden class multipliers (`FIELD_VS` and invisible `GUARDIAN_AURA` removed). Every counter is physical
 * and observable on screen: flat armor (with 20% floor), true nose-facing (`u.face`) directional barrier,
 * Swarm tank lock overflow (`SWARM_LOCK_CAP`), close-range cleave, overkill tracking (`incomingDmg`),
 * healing fatigue after `chargeSeconds` (`SB-03`), and exact mirror symmetry via internal centered `sy ∈ [-32, +32]`
 * while external coordinates stay `y ∈ [0, 64]`.
 */
export const MEYDAN = { width: 48, depth: 64, deploy: 27, neutral: 10, setback: 6, maxSeconds: 180, chargeSeconds: 40, tickRate: 30 } as const;
const MID_Y = MEYDAN.depth / 2;
/** The scout before a battle, in seconds: to choose the field, then to line the fleet up by hand (owner 2026-12-09: 1:30). */
export const SCOUT_STEP_S = { SIDE: 60, FORM: 90 } as const;
/** The server's scout window: both steps and 15 s grace. Past it the fleet turns home unspent. */
export const SCOUT_WINDOW_S = SCOUT_STEP_S.SIDE + SCOUT_STEP_S.FORM + 15;
const DT = 1 / MEYDAN.tickRate;
export const FORMATIONS = ['STANDARD', 'PINCER', 'HOOK', 'FORTRESS'] as const;
export type Formation = (typeof FORMATIONS)[number];

/** Minimum share of raw damage that always penetrates flat armor (observable deflect floor). */
export const ARMOR_FLOOR = 0.20;
/** Maximum Swarm drones that lock onto a single front taunting tank; excess drones overflow around the flanks. */
export const SWARM_LOCK_CAP = 5;
/** Healing fatigue window (`SB-03`): after `chargeSeconds`, healing tapers from 100% down to 35% by 100s to prevent stalemates. */
const HEAL_FATIGUE_END_S = 100;
const HEAL_FATIGUE_FLOOR = 0.35;

type Move = 'CHARGE' | 'KITE' | 'FLANK' | 'SUPPORT' | 'ESCORT';
type Pick = 'NEAREST' | 'HEAVIEST' | 'ARMORED' | 'DENSEST' | 'LIGHT' | 'BACKLINE';

export interface FieldRoleSpec {
  readonly range: number;
  readonly near: number;
  readonly speed: number;
  readonly move: Move;
  readonly pick: Pick;
  readonly hp: number;
  readonly blow: number;
  readonly every: number;
  readonly aim: number;
  readonly fly: number;
  readonly armor: number;
  readonly turnRate: number;
  readonly taunts: boolean;
  readonly barrier?: number;
  readonly cleaveTargets?: number;
  readonly cleaveRadius?: number;
  readonly shredAmount?: number;
  readonly shredSecs?: number;
}

/**
 * THE FIELD'S PHYSICAL SPECS (v4.0 + K9 3-Band Range Contract).
 * - Close (Melee / Tanks & Brawlers): 5.0–6.0 tiles
 * - Mid (Support & Control):          12.0–18.0 tiles
 * - Long (Fragile High-DPS Artillery): 24.0–28.0 tiles
 */
export const FIELD_ROLE: Readonly<Record<ShipType, FieldRoleSpec>> = {
  SWARM:    { range: 5.0,  near: 0,    speed: 4.4,  move: 'CHARGE',  pick: 'NEAREST',  hp: 62,  blow: 11,  every: 0.85, aim: 0.05, fly: 26, armor: 0, turnRate: 6.5, taunts: false },
  BULWARK:  { range: 5.5,  near: 0,    speed: 1.95, move: 'CHARGE',  pick: 'NEAREST',  hp: 475, blow: 17,  every: 1.75, aim: 0.20, fly: 22, armor: 9, turnRate: 2.5, taunts: true, cleaveTargets: 3, cleaveRadius: 3.2 },
  SHIELD:   { range: 5.5,  near: 0,    speed: 2.1,  move: 'CHARGE',  pick: 'NEAREST',  hp: 330, blow: 17,  every: 1.85, aim: 0.20, fly: 24, armor: 1, turnRate: 1.3, taunts: true, barrier: 430 },
  GUARDIAN: { range: 5.5,  near: 0,    speed: 2.5,  move: 'ESCORT',  pick: 'NEAREST',  hp: 520, blow: 18,  every: 1.75, aim: 0.20, fly: 24, armor: 7, turnRate: 2.6, taunts: true },
  HUNTER:   { range: 6.0,  near: 0,    speed: 3.8,  move: 'CHARGE',  pick: 'LIGHT',    hp: 210, blow: 22,  every: 0.90, aim: 0.10, fly: 28, armor: 1, turnRate: 5.5, taunts: false },
  ASSASSIN: { range: 5.0,  near: 0,    speed: 4.5,  move: 'FLANK',   pick: 'BACKLINE', hp: 220, blow: 42,  every: 1.48, aim: 0.18, fly: 28, armor: 0, turnRate: 5.5, taunts: false },
  REPAIR:   { range: 13.5, near: 7.0,  speed: 2.3,  move: 'SUPPORT', pick: 'NEAREST',  hp: 165, blow: -19.5, every: 0.90, aim: 0,    fly: 0,  armor: 1, turnRate: 4.0, taunts: false },
  VORTEX:   { range: 15.0, near: 8.0,  speed: 2.1,  move: 'KITE',    pick: 'DENSEST',  hp: 300, blow: 24,  every: 4.05, aim: 0.45, fly: 22, armor: 2, turnRate: 3.5, taunts: false },
  SHREDDER: { range: 16.0, near: 8.5,  speed: 2.3,  move: 'KITE',    pick: 'ARMORED',  hp: 165, blow: 13,  every: 1.55, aim: 0.22, fly: 32, armor: 1, turnRate: 4.0, taunts: false, shredAmount: 9, shredSecs: 5.5 },
  EMP:      { range: 16.5, near: 8.5,  speed: 2.1,  move: 'KITE',    pick: 'DENSEST',  hp: 290, blow: 22,  every: 3.65, aim: 0.45, fly: 26, armor: 2, turnRate: 3.5, taunts: false },
  // Mid band (owner 2026-12-15: "orta mesafeye çek"): it lobs from behind the line, not from across the field.
  BOMBER:   { range: 16.0, near: 8.5,  speed: 1.8,  move: 'KITE',    pick: 'DENSEST',  hp: 155, blow: 44,  every: 3.25, aim: 0.45, fly: 12.5, armor: 0, turnRate: 3.0, taunts: false },
  LANCER:   { range: 26.0, near: 13.0, speed: 1.85, move: 'KITE',    pick: 'ARMORED',  hp: 200, blow: 95,  every: 3.40, aim: 0.55, fly: 40, armor: 1, turnRate: 3.5, taunts: false },
  SNIPER:   { range: 27.0, near: 13.5, speed: 2.0,  move: 'KITE',    pick: 'ARMORED',  hp: 112, blow: 52,  every: 3.00, aim: 0.40, fly: 44, armor: 0, turnRate: 4.0, taunts: false },
};

/** The least reach any ship has, hull to hull (owner 2026-12-07: "en yakın menzilde bile dip dibe girmesin"). */
export const MIN_REACH = 2;
const STANDOFF = MIN_REACH * 0.5;
const LEVEL_STEP = 0.08;
const levelMult = (level: number): number => 1 + LEVEL_STEP * (Math.max(1, level) - 1);
/** A Guardian covers the ships of its side this close to it, hull to hull. */
export const COVER_GAP = 2.6;
/** A taunting tank draws fire aimed at an ally within this radius (centre to centre). */
export const TAUNT_RADIUS = 4.4;
export const SHELL_RADIUS = 1.8;
/** A Vortex well and an EMP pulse. */
export const WELL = { radius: 3, ticks: 75, slow: 0.45, pull: 1.1 } as const;
export const PULSE = { radius: 2.8, ticks: 90, damage: 0.6 } as const;
/** An Assassin stays unseen until it aims or this long; its first blow lands 1.75 times. */
const STEALTH_TICKS = 10 * 30;
const FIRST_STRIKE = 1.75;
/** A Repair ship's mend reaches allies within this radius of its ward. */
const MEND_SPLASH = 1.8;
/** How far a ship reaches round, in tiles: its hull's half width. */
export const bodyRadius = (ship: ShipType): number => 0.5 * SHIP_SIZE[ship];

export interface FieldPlace { x: number; y: number }
export interface FieldShip {
  idx: number;
  /** Team-local sequential index (0..N-1) so symmetric tie-breaking never favours ATTACK over DEFENSE. */
  localId: number;
  team: SiegeTeam; ship: ShipType; level: number;
  /** Its place in its side's fleet list (a Swarm's five drones share one). */
  fleetIdx: number;
  /** Public field coordinates: x ∈ [0, width], y ∈ [0, depth]. */
  x: number; y: number;
  /** Internal centered vertical coordinate (sy = y - depth/2 ∈ [-32, +32]) for bit-exact IEEE-754 symmetry. */
  sy: number;
  vx: number; vy: number;
  /** Where its nose points, radians (0 = +x): along its flight, or at its target while it holds. */
  face: number;
  hp: number; maxHp: number; alive: boolean;
  /** Flat armor & active armor shred debuff. */
  armor: number; shredded: number; shredTicks: number;
  /** Whether this ship taunts enemy fire within TAUNT_RADIUS, and its maximum turn rate (rad/s). */
  taunts: boolean; turnRate: number;
  /** Optional close-range cleave & armor shred on hit. */
  cleaveTargets: number; cleaveRadius: number;
  shredAmount: number; shredTicksApply: number;
  /** Pending projectile damage already flying toward this ship (overkill prevention). */
  incomingDmg: number;
  radius: number; range: number; near: number; speed: number; move: Move; pick: Pick;
  attackTicks: number; hitDamage: number; heal: number;
  cooldown: number; target: number;
  stealth: number; struck: boolean;
  /** Its group in `FieldState.groups` (-1: a flanker, which always goes on its own). */
  group: number;
  leg: number;
  jammed: number;
  aiming: number; aimAt: number; aimTicks: number; fly: number;
  barrier: number; barrierMax: number; down: number; calm: number;
  /** Parts (Faz 3, modifiers.ts): extra % on a broken target; the Death Shrapnel blast still to go off (0 = none or spent). */
  vsBrokenPct: number; deathBlast: number;
  /** The foe group it was told to strike (their fleet places, `focusField`); empty: its own mind picks. */
  focus: number[];
}
/**
 * A group (docs/filo-zekasi-plani-2026-12-14.md §5): the ships that started within reach of each other. Until it meets
 * the foe it flies as one at its slowest front ship's speed, straight at the foe nearest its middle; then each ship
 * fights on its own. A Pincer's wings are two groups, a Fortress one; a hand placement makes whatever groups it makes.
 */
export interface FieldGroup {
  team: SiegeTeam;
  members: readonly number[];
  engaged: boolean;
  /** Its advance this tick: speed (tiles/s, Infinity = each its own) and unit heading (x, sy). */
  speed: number; dx: number; dy: number;
}
export interface FieldShell { x: number; y: number; sy: number; fromX: number; fromY: number; land: number; damage: number; team: SiegeTeam; by: number }
export interface FieldBolt {
  by: number; to: number; land: number; blow: number; blocked: boolean;
  cleaveTargets: number; cleaveRadius: number; shred: number; shredTicks: number;
}
export interface FieldWell { x: number; y: number; sy: number; until: number; team: SiegeTeam }
export interface FieldZone { capsule: CapsuleType; x: number; y: number; radius: number; from: number; until: number; nextBolt: number; boltsLeft: number }
export type FieldEvent =
  | { kind: 'HIT'; by: number; to: number; amount: number }
  | { kind: 'DEFLECT'; by: number; to: number; absorbed: number }
  | { kind: 'SHRED'; by: number; to: number; amount: number; ticks: number }
  | { kind: 'SHRAPNEL'; by: number; x: number; y: number; radius: number }
  | { kind: 'HEAL'; by: number; to: number; amount: number }
  | { kind: 'AIM'; by: number; to: number; ticks: number }
  | { kind: 'SHOT'; by: number; to: number; flight: number }
  | { kind: 'LANCE'; by: number; to: number; x: number; y: number; flight: number; through: readonly number[] }
  | { kind: 'BLOCK'; by: number; to: number; meant: number; flight: number }
  | { kind: 'OVERLOAD'; to: number }
  | { kind: 'RAISE'; to: number }
  | { kind: 'SHELL'; by: number; x: number; y: number; flight: number }
  | { kind: 'BURST'; by: number; x: number; y: number }
  | { kind: 'WELL'; by: number; x: number; y: number }
  | { kind: 'PULSE'; by: number; x: number; y: number }
  | { kind: 'DOWN'; to: number };

export interface FieldState {
  seed: number; tick: number; ships: FieldShip[]; shells: FieldShell[]; bolts: FieldBolt[]; wells: FieldWell[];
  /** Each side's groups: ships that stood together at the start advance together until they meet the foe (§ Movement). */
  groups: FieldGroup[];
  zones: FieldZone[]; capsulesUsed: CapsuleCounts;
  events: FieldEvent[];
  finished: boolean; winner: SiegeTeam | null;
}

// ── Formations ────────────────────────────────────────────────────────────────────────────────────────────

type Rank = 0 | 1 | 2;
/** 3 tactical ranks matching the 3 range bands (K9): 0 = Close/Front, 1 = Mid/Support & Control, 2 = Long/Artillery. */
const RANK: Readonly<Record<ShipType, Rank>> = {
  SHIELD: 0, BULWARK: 0, GUARDIAN: 0, SWARM: 0, HUNTER: 0, ASSASSIN: 0,
  REPAIR: 1, SHREDDER: 1, VORTEX: 1, EMP: 1, BOMBER: 1,
  LANCER: 2, SNIPER: 2,
};
interface Segment { cx: number; width: number }
const MID = MEYDAN.width / 2;
const SHAPES: Readonly<Record<Formation, readonly (readonly Segment[])[]>> = {
  STANDARD: [[{ cx: MID, width: 28 }], [{ cx: MID, width: 24 }], [{ cx: MID, width: 20 }]],
  PINCER: [[{ cx: MID - 13, width: 12 }, { cx: MID + 13, width: 12 }], [{ cx: MID, width: 12 }], [{ cx: MID, width: 14 }]],
  HOOK: [[{ cx: MID - 7, width: 16 }, { cx: MID + 13, width: 10 }], [{ cx: MID - 7, width: 14 }], [{ cx: MID - 9, width: 14 }]],
  FORTRESS: [[{ cx: MID, width: 16 }], [{ cx: MID, width: 12 }], [{ cx: MID, width: 12 }]],
};
const GAP = 0.35;

/** Binary-exact rounding (1/1024 tile) so mirrored ATTACK/DEFENSE coordinates negate without IEEE-754 drift. */
const snapBin = (v: number): number => Math.round(v * 1024) / 1024;

export function inDeployZone(team: SiegeTeam, x: number, y: number): boolean {
  if (x < 0 || x > MEYDAN.width) return false;
  return team === 'ATTACK' ? y >= MEYDAN.depth - MEYDAN.deploy && y <= MEYDAN.depth : y >= 0 && y <= MEYDAN.deploy;
}

export const placeRoom = (ship: ShipType): number => (bodiesOf(ship) > 1 ? 1.2 + bodyRadius(ship) : bodyRadius(ship));

export function placeFits(fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], k: number, x: number, y: number, moving: readonly number[] = [k]): boolean {
  const f = fleet[k];
  if (!f || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const r = placeRoom(f.ship);
  if (!inDeployZone('ATTACK', x - r, y - r) || !inDeployZone('ATTACK', x + r, y + r)) return false;
  return places.every((p, j) => !p || moving.includes(j) || span(p.x - x, p.y - y) >= (r + placeRoom(fleet[j]!.ship)) * 0.99);
}

export function freeSpot(fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], k: number, x: number, y: number, reach: number): FieldPlace | null {
  if (placeFits(fleet, places, k, x, y)) return { x, y };
  for (let d = 0.2; d <= reach; d += 0.2) {
    const steps = Math.max(8, Math.ceil((2 * Math.PI * d) / 0.2));
    let best: FieldPlace | null = null;
    let bestBack = Infinity;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const p = { x: Math.round((x + detCos(a) * d) * 100) / 100, y: Math.round((y + detSin(a) * d) * 100) / 100 };
      if (placeFits(fleet, places, k, p.x, p.y) && -p.y < bestBack) { best = p; bestBack = -p.y; }
    }
    if (best) return best;
  }
  return null;
}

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
  let spread = 1;
  let places = lay(fleet, formation, spread);
  while (places.deepest > MEYDAN.depth && spread < 4) { spread *= 1.1; places = lay(fleet, formation, spread); }
  const at = setBack(fleet, landPlaces(fleet, fleet.map(() => null), places.at) ?? packedPlaces(fleet));
  return team === 'ATTACK' ? at : at.map((p) => ({ x: p.x, y: MEYDAN.depth - p.y }));
}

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

const RING: readonly (readonly [number, number])[] = [[0, 0], [0.875, 0], [-0.875, 0], [0.5, 0.75], [-0.5, 0.75]];

/** K1b directional barrier parameters (Starsector-style overload & calm regeneration). */
export const BARRIER = { max: 430, downSeconds: 3.8, raised: 0.5, calmSeconds: 2.2, mendPerSecond: 38 } as const;

function lineUp(state: FieldState, team: SiegeTeam, fleet: readonly FleetShip[], places: readonly FieldPlace[], boosts: SiegeBoosts = {}): void {
  let localId = 0;
  fleet.forEach((f, fleetIdx) => {
    const p = places[fleetIdx]!;
    const role = FIELD_ROLE[f.ship];
    const mult = levelMult(f.level);
    const share = Math.min(1, Math.max(0, f.hpLost / shipLevelStats(f.ship, f.level).hp));
    const fx = moduleEffects(f.modules);
    const maxHp = raisedHp(role.hp * mult, withPart(boosts.shipHp, fx.hpPct));
    const bodies = bodiesOf(f.ship);
    const toward = team === 'ATTACK' ? -1 : 1;
    const baseBarrier = role.barrier !== undefined ? role.barrier * mult : 0;
    for (let b = 0; b < bodies; b++) {
      const [ox, oy] = bodies > 1 ? RING[b]! : [0, 0];
      const idx = state.ships.length;
      const lid = localId++;
      const attackTicks = Math.max(1, Math.round(role.every * MEYDAN.tickRate));
      const blow = raisedBy(role.blow * mult, withPart(role.blow > 0 ? boosts.shipDmg : undefined, fx.dmgPct));
      const x = snapBin(p.x + ox);
      const sy = team === 'ATTACK'
        ? snapBin((p.y - MID_Y) + oy)
        : -snapBin(((MEYDAN.depth - p.y) - MID_Y) + oy);
      state.ships.push({
        idx, localId: lid, team, ship: f.ship, level: f.level, fleetIdx,
        x, y: MID_Y + sy, sy, vx: 0, vy: 0, face: toward > 0 ? Math.PI / 2 : -Math.PI / 2,
        hp: Math.max(1, maxHp * (1 - share)), maxHp, alive: true,
        armor: role.armor, shredded: 0, shredTicks: 0,
        taunts: role.taunts, turnRate: role.turnRate,
        cleaveTargets: role.cleaveTargets ?? 1, cleaveRadius: role.cleaveRadius ?? 0,
        shredAmount: role.shredAmount ?? 0, shredTicksApply: Math.round((role.shredSecs ?? 0) * MEYDAN.tickRate),
        incomingDmg: 0, focus: [],
        radius: bodyRadius(f.ship), range: role.range, near: role.near, speed: role.speed, move: role.move, pick: role.pick,
        attackTicks, hitDamage: Math.max(0, blow), heal: Math.max(0, -blow),
        cooldown: Math.floor(chance(state.seed, lid, 7) * Math.min(attackTicks, 24)),
        target: -1, stealth: f.ship === 'ASSASSIN' ? STEALTH_TICKS : 0, struck: false, group: -1, leg: 0, jammed: 0,
        aiming: 0, aimAt: -1, aimTicks: Math.round(role.aim * MEYDAN.tickRate), fly: role.fly,
        barrier: baseBarrier, barrierMax: baseBarrier, down: 0, calm: 0,
        vsBrokenPct: fx.vsBrokenPct, deathBlast: deathBlastOf(maxHp, fx.deathBlastPct, bodies),
      });
    }
  });
}

export function createField(input: {
  seed: number;
  attack: { fleet: readonly FleetShip[]; places: readonly FieldPlace[] };
  defence: { fleet: readonly FleetShip[]; formation: Formation };
  boosts?: SiegeBoosts;
}): FieldState {
  const state: FieldState = {
    seed: input.seed, tick: 0, ships: [], shells: [], bolts: [], wells: [], zones: [], capsulesUsed: {}, events: [], finished: false, winner: null,
    groups: [],
  };
  lineUp(state, 'ATTACK', input.attack.fleet, input.attack.places, input.boosts);
  lineUp(state, 'DEFENSE', input.defence.fleet, formationPlaces(input.defence.fleet, input.defence.formation, 'DEFENSE'));
  settle(state);
  syncPublicY(state);
  formGroups(state, 'ATTACK');
  formGroups(state, 'DEFENSE');
  return state;
}

// ── Coordinate Sync & Per-Tick Index ──────────────────────────────────────────────────────────────────────

function syncInternalY(state: FieldState): void {
  for (const u of state.ships) {
    if (Math.abs(u.y - (MID_Y + u.sy)) > 1e-12) u.sy = u.y - MID_Y;
  }
}

function syncPublicY(state: FieldState): void {
  for (const u of state.ships) u.y = MID_Y + u.sy;
  for (const s of state.shells) s.y = MID_Y + s.sy;
  for (const w of state.wells) w.y = MID_Y + w.sy;
}

const gapOf = (a: FieldShip, b: FieldShip): number => span(a.x - b.x, a.sy - b.sy) - a.radius - b.radius;
const centreGap = (a: { x: number; sy: number }, b: { x: number; sy: number }): number => span(a.x - b.x, a.sy - b.sy);
const seen = (u: FieldShip): boolean => u.alive && u.stealth === 0;
const fights = (u: FieldShip): boolean => u.alive && u.hitDamage > 0;
const isBack = (u: FieldShip): boolean => u.move === 'KITE' || u.move === 'SUPPORT';
const barrierUp = (w: FieldShip): boolean => w.barrier > 0 && w.down === 0 && w.jammed === 0;
const foeTeamOf = (team: SiegeTeam): SiegeTeam => (team === 'ATTACK' ? 'DEFENSE' : 'ATTACK');

interface TickIndex {
  alive: Record<SiegeTeam, FieldShip[]>;
  visible: Record<SiegeTeam, FieldShip[]>;
  barriers: Record<SiegeTeam, FieldShip[]>;
  taunters: Record<SiegeTeam, FieldShip[]>;
}

function buildTickIndex(state: FieldState): TickIndex {
  const idx: TickIndex = {
    alive: { ATTACK: [], DEFENSE: [] },
    visible: { ATTACK: [], DEFENSE: [] },
    barriers: { ATTACK: [], DEFENSE: [] },
    taunters: { ATTACK: [], DEFENSE: [] },
  };
  for (const u of state.ships) {
    if (!u.alive) continue;
    idx.alive[u.team].push(u);
    if (u.stealth === 0) idx.visible[u.team].push(u);
    if (u.barrierMax > 0 && barrierUp(u)) idx.barriers[u.team].push(u);
    if (u.taunts && u.jammed === 0) idx.taunters[u.team].push(u);
  }
  return idx;
}

// ── Targeting ─────────────────────────────────────────────────────────────────────────────────────────────

const EPS_TIE = 1e-9;

function pickBest<T>(items: readonly T[], better: (cand: T, best: T) => boolean): T | undefined {
  let best: T | undefined;
  for (const item of items) {
    if (best === undefined || better(item, best)) best = item;
  }
  return best;
}

function isNearer(u: FieldShip, a: FieldShip, b: FieldShip): boolean {
  const ga = gapOf(u, a), gb = gapOf(u, b);
  return Math.abs(ga - gb) > EPS_TIE ? ga < gb : a.localId < b.localId;
}

function crowdAround(allies: readonly FieldShip[], at: FieldShip, r: number): number {
  const r2 = r * r;
  let n = 0;
  for (const o of allies) {
    const dx = o.x - at.x, dy = o.sy - at.sy;
    if (dx * dx + dy * dy <= r2) n++;
  }
  return n;
}

function choose(state: FieldState, u: FieldShip, index: TickIndex, swarmLoad: Map<number, number>): number {
  const foeTeam = foeTeamOf(u.team);
  const foes = index.visible[foeTeam];
  // A focus order (owner 2026-12-15): the nearest seen ship of the group named. The group gone, its own mind again; the
  // group alive but unseen (cloaked), its own mind for now, the order kept.
  if (u.focus.length > 0) {
    if (!state.ships.some((o) => o.alive && o.team === foeTeam && u.focus.includes(o.fleetIdx))) u.focus = [];
    else {
      let pick: FieldShip | undefined;
      for (const o of foes) if (u.focus.includes(o.fleetIdx) && (!pick || isNearer(u, o, pick))) pick = o;
      if (pick) return pick.idx;
    }
  }
  if (foes.length === 0) return -1;

  // A kiting backliner pressed at close quarters turns on its immediate threat.
  if (u.move === 'KITE') {
    const limit = u.near * 0.55;
    let threat: FieldShip | undefined;
    for (const o of foes) {
      if (gapOf(u, o) < limit && (!threat || isNearer(u, o, threat))) threat = o;
    }
    if (threat) return threat.idx;
  }

  // Swarm tank lock overflow (`SWARM_LOCK_CAP`): at most 5 drones lock onto one front taunting tank;
  // excess drones ignore capped tanks and spill around the flanks into the backline.
  if (bodiesOf(u.ship) > 1) {
    let pick: FieldShip | undefined;
    for (const o of foes) {
      if (o.taunts && o.jammed === 0 && (swarmLoad.get(o.idx) ?? 0) >= SWARM_LOCK_CAP) continue;
      if (!pick || isNearer(u, o, pick)) pick = o;
    }
    pick ??= pickBest(foes, (a, b) => isNearer(u, a, b))!;
    if (pick.taunts && pick.jammed === 0) swarmLoad.set(pick.idx, (swarmLoad.get(pick.idx) ?? 0) + 1);
    return pick.idx;
  }

  // Keep current target if still visible, in reach, and not already doomed by incoming bolts.
  const kept = u.target >= 0 ? state.ships[u.target] : undefined;
  const keptEffectiveHp = kept ? kept.hp + (kept.down === 0 ? kept.barrier : 0) : 0;
  if (kept && seen(kept) && kept.team !== u.team && gapOf(u, kept) <= u.range + 2.5 && keptEffectiveHp > kept.incomingDmg * 0.95) {
    return kept.idx;
  }

  const reach = u.range + 4;
  const inReach: FieldShip[] = [];
  const notDoomed: FieldShip[] = [];
  for (const o of foes) {
    if (gapOf(u, o) <= reach) {
      inReach.push(o);
      if (o.hp + (o.down === 0 ? o.barrier : 0) > o.incomingDmg * 0.95) notDoomed.push(o);
    }
  }
  const pool = notDoomed.length > 0 ? notDoomed : (inReach.length > 0 ? inReach : foes);

  let best: FieldShip;
  switch (u.pick) {
    case 'ARMORED': {
      const score = (o: FieldShip): number => Math.max(0, o.armor - o.shredded) * 55 + o.maxHp * 0.6;
      best = pickBest(pool, (a, b) => {
        const d = score(a) - score(b);
        return Math.abs(d) > EPS_TIE ? d > 0 : isNearer(u, a, b);
      })!;
      break;
    }
    case 'HEAVIEST':
      best = pickBest(pool, (a, b) => {
        const d = a.maxHp - b.maxHp;
        return Math.abs(d) > EPS_TIE ? d > 0 : isNearer(u, a, b);
      })!;
      break;
    case 'DENSEST': {
      best = pickBest(pool, (a, b) => {
        const d = crowdAround(foes, a, 2.2) - crowdAround(foes, b, 2.2);
        return d !== 0 ? d > 0 : isNearer(u, a, b);
      })!;
      break;
    }
    case 'LIGHT': {
      const light = pool.filter((o) => o.armor <= 1 && !o.taunts && gapOf(u, o) <= 8);
      best = pickBest(light.length > 0 ? light : pool, (a, b) => isNearer(u, a, b))!;
      break;
    }
    case 'BACKLINE': {
      const back = foes.filter(isBack);
      best = pickBest(back.length > 0 ? back : foes, (a, b) => isNearer(u, a, b))!;
      break;
    }
    default:
      best = pickBest(pool, (a, b) => isNearer(u, a, b))!;
  }

  // Taunt interception: any alive, unjammed taunter within TAUNT_RADIUS of the target draws the fire.
  if (!best.taunts && u.pick !== 'BACKLINE') {
    let tank: FieldShip | undefined;
    for (const o of index.taunters[foeTeam]) {
      if (span(o.x - best.x, o.sy - best.sy) <= TAUNT_RADIUS && gapOf(u, o) <= u.range + 3) {
        if (!tank || isNearer(u, o, tank)) tank = o;
      }
    }
    if (tank) return tank.idx;
  }
  return best.idx;
}

const WARD_SWITCH = 0.25;
function ward(state: FieldState, u: FieldShip, allies: readonly FieldShip[]): FieldShip | undefined {
  const reach = u.range + 6;
  const part = (o: FieldShip): number => o.hp / o.maxHp;
  let worst: FieldShip | undefined;
  for (const o of allies) {
    if (o === u || o.heal > 0 || o.hp >= o.maxHp || gapOf(u, o) > reach) continue;
    if (!worst) { worst = o; continue; }
    const dp = part(o) - part(worst);
    if (dp < -EPS_TIE || (Math.abs(dp) <= EPS_TIE && (o.armor > worst.armor || (o.armor === worst.armor && o.localId < worst.localId)))) {
      worst = o;
    }
  }
  const now = u.target >= 0 ? state.ships[u.target] : undefined;
  if (now && now.alive && now.team === u.team && now !== u && now.heal === 0 && gapOf(u, now) <= reach) {
    if (now.hp < now.maxHp && !(worst && part(worst) < part(now) - WARD_SWITCH)) return now;
    if (!worst) return now;
  }
  if (worst) return worst;
  return pickBest(
    allies.filter((o) => o !== u && o.heal === 0),
    (a, b) => {
      const da = a.armor - b.armor;
      if (da !== 0) return da > 0;
      return isNearer(u, a, b);
    },
  );
}

// ── Damage, Armor, True Nose-Facing Barrier ───────────────────────────────────────────────────────────────

/** Physical damage after jammed debuff (zero hidden class multipliers or invisible auras). */
function rawBlow(by: FieldShip, blow: number): number {
  return by.jammed > 0 ? blow * PULSE.damage : blow;
}

/** Flat armor mitigation with `ARMOR_FLOOR` (20%) penetration floor. */
function applyFlatArmor(raw: number, target: FieldShip): { dealt: number; absorbed: number } {
  const effArmor = Math.max(0, target.armor - target.shredded);
  if (effArmor <= 0) return { dealt: raw, absorbed: 0 };
  const dealt = Math.max(raw * ARMOR_FLOOR, raw - effArmor);
  return { dealt, absorbed: Math.max(0, raw - dealt) };
}

const flightOf = (u: FieldShip, at: { x: number; sy: number }): number =>
  Math.max(1, Math.round((centreGap(u, at) / u.fly) * MEYDAN.tickRate));

function aim(state: FieldState, u: FieldShip, mark: FieldShip, index: TickIndex, pendingBolts: FieldBolt[]): void {
  if (u.ship === 'ASSASSIN') u.stealth = 0;
  u.cooldown = u.team === 'DEFENSE' && inZone(state, 'BLIGHT', u) ? Math.round(u.attackTicks * BLIGHT_FIRE) : u.attackTicks;
  if (u.aimTicks === 0) { release(state, u, mark, index, pendingBolts); return; }
  u.aiming = u.aimTicks;
  u.aimAt = mark.idx;
  state.events.push({ kind: 'AIM', by: u.idx, to: mark.idx, ticks: u.aimTicks });
}

/** A barrier's front cone: cos(95°) ≈ -0.0872 → 190° arc centred on the ship's true nose (`u.face`). */
const FRONT_COS = -0.0872;
const BARRIER_REACH = 0.65;

/** True nose-facing check (`u.face`): barrier rotates smoothly at `turnRate` and NEVER teleports to `u.target`. */
function facesByNose(w: FieldShip, from: { x: number; sy: number }): boolean {
  const fx = detCos(w.face), fy = detSin(w.face);
  const sx = from.x - w.x, sy = from.sy - w.sy;
  const sl = span(sx, sy);
  return sl < 1e-6 || (fx * sx + fy * sy) / sl >= FRONT_COS;
}

function shieldInWay(u: FieldShip, mark: FieldShip, barriers: readonly FieldShip[]): FieldShip | undefined {
  const lx = mark.x - u.x, ly = mark.sy - u.sy, len2 = lx * lx + ly * ly;
  if (len2 < 1e-9) return undefined;
  let best: FieldShip | undefined, bestT = 1;
  for (const w of barriers) {
    if (w === mark) continue;
    const t = ((w.x - u.x) * lx + (w.sy - u.sy) * ly) / len2;
    if (t <= 0 || t >= bestT) continue;
    const px = u.x + lx * t - w.x, py = u.sy + ly * t - w.sy, reach = w.radius + BARRIER_REACH;
    if (px * px + py * py > reach * reach) continue;
    if (!facesByNose(w, u)) continue;
    best = w; bestT = t;
  }
  return best;
}

function release(state: FieldState, u: FieldShip, mark: FieldShip, index: TickIndex, pendingBolts: FieldBolt[]): void {
  let blow = u.hitDamage;
  if (u.team === 'ATTACK' && inZone(state, 'RAGE', u)) blow *= RAGE_DAMAGE;
  if (u.ship === 'ASSASSIN' && !u.struck) blow *= FIRST_STRIKE;
  u.stealth = 0;
  u.struck = true;
  const flight = flightOf(u, mark);
  if (u.ship === 'BOMBER') {
    state.shells.push({ x: mark.x, y: MID_Y + mark.sy, sy: mark.sy, fromX: u.x, fromY: MID_Y + u.sy, land: state.tick + flight, damage: blow, team: u.team, by: u.idx });
    state.events.push({ kind: 'SHELL', by: u.idx, x: mark.x, y: MID_Y + mark.sy, flight });
    return;
  }
  if (u.ship === 'LANCER') { lance(state, u, mark, blow, index, pendingBolts); return; }
  const wall = shieldInWay(u, mark, index.barriers[mark.team])
    ?? (mark.barrierMax > 0 && barrierUp(mark) && facesByNose(mark, u) ? mark : undefined);
  if (wall) {
    const stop = flightOf(u, wall);
    pendingBolts.push({
      by: u.idx, to: wall.idx, land: state.tick + stop, blow, blocked: true,
      cleaveTargets: u.cleaveTargets, cleaveRadius: u.cleaveRadius, shred: u.shredAmount, shredTicks: u.shredTicksApply,
    });
    state.events.push({ kind: 'SHOT', by: u.idx, to: wall.idx, flight: stop });
    state.events.push({ kind: 'BLOCK', by: u.idx, to: wall.idx, meant: mark.idx, flight: stop });
    return;
  }
  pendingBolts.push({
    by: u.idx, to: mark.idx, land: state.tick + flight, blow, blocked: false,
    cleaveTargets: u.cleaveTargets, cleaveRadius: u.cleaveRadius, shred: u.shredAmount, shredTicks: u.shredTicksApply,
  });
  state.events.push({ kind: 'SHOT', by: u.idx, to: mark.idx, flight });
}

const LANCE = { past: 1.5, wide: 0.35, share: 0.7 } as const;

function lance(state: FieldState, u: FieldShip, mark: FieldShip, blow: number, index: TickIndex, pendingBolts: FieldBolt[]): void {
  const len = centreGap(u, mark) || 1;
  const dx = (mark.x - u.x) / len, dy = (mark.sy - u.sy) / len;
  const reach = u.range + u.radius + LANCE.past;
  const through = index.visible[foeTeamOf(u.team)]
    .map((v) => ({ v, t: (v.x - u.x) * dx + (v.sy - u.sy) * dy }))
    .filter(({ v, t }) => {
      if (t <= 0 || t > reach + v.radius) return false;
      const px = v.x - u.x - dx * t, py = v.sy - u.sy - dy * t, wide = v.radius + LANCE.wide;
      return px * px + py * py <= wide * wide;
    })
    .sort((a, b) => (Math.abs(a.t - b.t) > EPS_TIE ? a.t - b.t : a.v.localId - b.v.localId))
    .map(({ v }) => v);
  for (const v of through) {
    const blocked = v.barrierMax > 0 && barrierUp(v) && facesByNose(v, u);
    pendingBolts.push({
      by: u.idx, to: v.idx, land: state.tick + flightOf(u, v), blow: v === mark ? blow : blow * LANCE.share, blocked,
      cleaveTargets: 1, cleaveRadius: 0, shred: 0, shredTicks: 0,
    });
  }
  const endX = u.x + dx * reach, endSy = u.sy + dy * reach;
  state.events.push({ kind: 'LANCE', by: u.idx, to: mark.idx, x: endX, y: MID_Y + endSy, flight: flightOf(u, { x: endX, sy: endSy }), through: through.map((v) => v.idx) });
}

function mendBarrier(state: FieldState, w: FieldShip): void {
  if (w.down > 0) {
    if (--w.down === 0) { w.barrier = w.barrierMax * BARRIER.raised; w.calm = 0; state.events.push({ kind: 'RAISE', to: w.idx }); }
    return;
  }
  if (++w.calm >= BARRIER.calmSeconds * MEYDAN.tickRate) w.barrier = Math.min(w.barrierMax, w.barrier + BARRIER.mendPerSecond * DT);
}

/** Simultaneous damage resolution for all due shells & bolts this tick (zero order-dependent mirror bias). */
function resolveIncomingDamage(state: FieldState, index: TickIndex, blasts: readonly FieldShip[]): void {
  const n = state.ships.length;
  const hpDeltas = new Float64Array(n);
  const barDeltas = new Float64Array(n);
  const shredApply: { by: number; to: number; amt: number; ticks: number }[] = [];

  const queueHit = (by: FieldShip, target: FieldShip, blow: number, blocked: boolean): void => {
    const plain = rawBlow(by, blow);
    const raw = by.vsBrokenPct > 0 && (target.shredded > 0 || target.down > 0) ? plain * (1 + by.vsBrokenPct / 100) : plain;
    // R2-F8: a shot seen stopped as it left never leaks to the hull even if the barrier broke mid-flight.
    if (blocked) {
      if (target.down === 0) {
        barDeltas[target.idx]! += raw;
        target.calm = 0;
      }
      return;
    }
    const { dealt, absorbed } = applyFlatArmor(raw, target);
    hpDeltas[target.idx]! += dealt;
    state.events.push({ kind: 'HIT', by: by.idx, to: target.idx, amount: dealt });
    if (absorbed >= raw * 0.4 && absorbed > 0.5) {
      state.events.push({ kind: 'DEFLECT', by: by.idx, to: target.idx, absorbed });
    }
  };

  // 1. Bomber shells due this tick
  if (state.shells.length > 0) {
    const kept: FieldShell[] = [];
    for (const s of state.shells) {
      if (s.land > state.tick) { kept.push(s); continue; }
      const by = state.ships[s.by]!;
      for (const o of index.alive[foeTeamOf(s.team)]) {
        if (span(o.x - s.x, o.sy - s.sy) <= SHELL_RADIUS + o.radius * 0.5) queueHit(by, o, s.damage, false);
      }
      state.events.push({ kind: 'BURST', by: s.by, x: s.x, y: MID_Y + s.sy });
    }
    state.shells = kept;
  }

  // 2. Bolts due this tick
  if (state.bolts.length > 0) {
    const kept: FieldBolt[] = [];
    for (const b of state.bolts) {
      if (b.land > state.tick) { kept.push(b); continue; }
      const by = state.ships[b.by]!, to = state.ships[b.to]!;
      to.incomingDmg = Math.max(0, to.incomingDmg - b.blow);
      if (!to.alive) continue;
      queueHit(by, to, b.blow, b.blocked);

      if (b.cleaveTargets > 1 && b.cleaveRadius > 0) {
        const extras = index.alive[to.team]
          .filter((o) => o !== to && span(o.x - to.x, o.sy - to.sy) <= b.cleaveRadius)
          .sort((a, c) => {
            const d = span(a.x - to.x, a.sy - to.sy) - span(c.x - to.x, c.sy - to.sy);
            return Math.abs(d) > EPS_TIE ? d : a.localId - c.localId;
          })
          .slice(0, b.cleaveTargets - 1);
        for (const ex of extras) queueHit(by, ex, b.blow * 0.85, false);
      }

      if (b.shred > 0) shredApply.push({ by: by.idx, to: to.idx, amt: b.shred, ticks: b.shredTicks });

      if (by.ship === 'VORTEX') {
        state.wells.push({ x: to.x, y: MID_Y + to.sy, sy: to.sy, until: state.tick + WELL.ticks, team: by.team });
        state.events.push({ kind: 'WELL', by: by.idx, x: to.x, y: MID_Y + to.sy });
      } else if (by.ship === 'EMP') {
        for (const o of index.alive[foeTeamOf(by.team)]) if (centreGap(o, to) <= PULSE.radius) o.jammed = PULSE.ticks;
        state.events.push({ kind: 'PULSE', by: by.idx, x: to.x, y: MID_Y + to.sy });
      }
    }
    state.bolts = kept;
  }

  // 3. Apply armor shred AoE (3.4-tile radius so Shredder cracks clustered armored front lines cleanly)
  for (const sh of shredApply) {
    const center = state.ships[sh.to]!;
    for (const o of index.alive[center.team]) {
      if (span(o.x - center.x, o.sy - center.sy) <= 3.4) {
        o.shredded = Math.max(o.shredded, sh.amt);
        o.shredTicks = Math.max(o.shredTicks, sh.ticks);
        state.events.push({ kind: 'SHRED', by: sh.by, to: o.idx, amount: sh.amt, ticks: sh.ticks });
      }
    }
  }

  // Death Shrapnel: a ship that died last tick bursts once; half the armor holds and no barrier is in the way.
  for (const d of blasts) {
    for (const o of index.alive[foeTeamOf(d.team)]) {
      if (centreGap(o, d) > DEATH_BLAST.radius) continue;
      const dealt = Math.max(d.deathBlast * ARMOR_FLOOR, d.deathBlast - Math.max(0, o.armor - o.shredded) * DEATH_BLAST.armorIgnore);
      hpDeltas[o.idx]! += dealt;
      state.events.push({ kind: 'HIT', by: d.idx, to: o.idx, amount: dealt });
    }
    state.events.push({ kind: 'SHRAPNEL', by: d.idx, x: d.x, y: MID_Y + d.sy, radius: DEATH_BLAST.radius });
    d.deathBlast = 0;
  }

  // 4. Commit all barrier & hull deltas simultaneously
  for (const u of state.ships) {
    if (!u.alive) continue;
    const bd = barDeltas[u.idx]!;
    if (bd > 0) {
      u.barrier -= bd;
      if (u.barrier <= 0) {
        u.barrier = 0;
        u.down = Math.round(BARRIER.downSeconds * MEYDAN.tickRate);
        state.events.push({ kind: 'OVERLOAD', to: u.idx });
      }
    }
    const hd = hpDeltas[u.idx]!;
    if (hd > 0) {
      u.hp -= hd;
      if (u.hp <= 0) {
        u.hp = 0;
        u.alive = false;
        state.events.push({ kind: 'DOWN', to: u.idx });
      }
    }
  }
}

/** Healing effectiveness multiplier with fatigue after `MEYDAN.chargeSeconds` (`SB-03`). */
function healFatigue(tick: number): number {
  const secs = tick / MEYDAN.tickRate;
  if (secs <= MEYDAN.chargeSeconds) return 1;
  const t = Math.min(1, (secs - MEYDAN.chargeSeconds) / (HEAL_FATIGUE_END_S - MEYDAN.chargeSeconds));
  return 1 - t * (1 - HEAL_FATIGUE_FLOOR);
}

// ── Movement & Steering ───────────────────────────────────────────────────────────────────────────────────

const CONTACT = 6.0;
/** Ships whose centres stood this close at the start are one group (chains: a line is one group however long). */
const GROUP_LINK = 7;
/** How far ahead an advancing ship aims along its group's heading. */
const STRIDE = 4;

/** Group a side by where its ships stand at the start: single linkage, deterministic by `localId`. */
function formGroups(state: FieldState, team: SiegeTeam): void {
  const ships = state.ships.filter((u) => u.team === team && u.move !== 'FLANK').sort((a, b) => a.localId - b.localId);
  const root = ships.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)));
  for (let i = 0; i < ships.length; i++) for (let j = i + 1; j < ships.length; j++) {
    const a = ships[i]!, b = ships[j]!;
    if ((a.x - b.x) * (a.x - b.x) + (a.sy - b.sy) * (a.sy - b.sy) <= GROUP_LINK * GROUP_LINK) root[find(j)] = find(i);
  }
  const byRoot = new Map<number, number[]>();
  ships.forEach((u, i) => { const r = find(i); byRoot.set(r, [...(byRoot.get(r) ?? []), u.idx]); });
  for (const members of [...byRoot.values()].sort((a, b) => state.ships[a[0]!]!.localId - state.ships[b[0]!]!.localId)) {
    const g = state.groups.length;
    state.groups.push({ team, members, engaged: false, speed: Infinity, dx: 0, dy: 0 });
    for (const m of members) state.ships[m]!.group = g;
  }
}

/**
 * Each group not yet in the fight flies at the foe nearest its middle, at its slowest front ship's speed, keeping its
 * shape. It joins the fight (for good) when a front ship comes within `CONTACT` of a seen foe, or, a group with no front
 * ship, when a gun has a foe in reach. A group that sees no foe holds.
 */
function advance(state: FieldState, index: TickIndex): void {
  for (const g of state.groups) {
    if (g.engaged) continue;
    const ships = g.members.map((m) => state.ships[m]!).filter((u) => u.alive);
    const foes = index.visible[foeTeamOf(g.team)];
    if (ships.length === 0) { g.engaged = true; continue; }
    const front = ships.filter((u) => u.move === 'CHARGE' || u.move === 'ESCORT');
    const met = front.length > 0
      ? front.some((u) => foes.some((o) => gapOf(u, o) <= CONTACT))
      : ships.some((u) => u.hitDamage > 0 && foes.some((o) => gapOf(u, o) <= u.range));
    if (met) { g.engaged = true; continue; }
    g.speed = front.reduce((n, u) => Math.min(n, u.speed), Infinity);
    if (foes.length === 0) { g.dx = g.dy = 0; continue; }
    let cx = 0, cy = 0;
    for (const u of ships) { cx += u.x; cy += u.sy; }
    cx /= ships.length; cy /= ships.length;
    let aim = foes[0]!, best = Infinity;
    for (const o of foes) {
      const d = (o.x - cx) * (o.x - cx) + (o.sy - cy) * (o.sy - cy);
      if (d < best - EPS_TIE || (Math.abs(d - best) <= EPS_TIE && o.localId < aim.localId)) { aim = o; best = d; }
    }
    const d = span(aim.x - cx, aim.sy - cy);
    g.dx = d > 1e-6 ? (aim.x - cx) / d : 0;
    g.dy = d > 1e-6 ? (aim.sy - cy) / d : 0;
  }
}

/** The group a ship advances with, while that group has not yet met the foe. */
const advancing = (state: FieldState, u: FieldShip): FieldGroup | undefined => {
  const g = u.group >= 0 ? state.groups[u.group] : undefined;
  return g && !g.engaged ? g : undefined;
};

interface Goal { x: number; sy: number; hold: boolean }
interface GoalCtx { state: FieldState; u: FieldShip; index: TickIndex; mark: FieldShip | undefined; here: Goal }

/**
 * Where a ship wants to be this tick. Two layers: while its group advances (it has not yet met the foe) the front,
 * the escorts and the guns move with it; after that each kind of ship follows its own goal in `ROLE_GOAL`.
 */
function goalOf(state: FieldState, u: FieldShip, index: TickIndex): Goal {
  const here = { x: u.x, sy: u.sy, hold: true };
  const mark = u.target >= 0 ? state.ships[u.target] : undefined;
  const pressed = u.move === 'KITE' && mark?.alive === true && gapOf(u, mark) < u.near;
  const group = advancing(state, u);
  if (group && !pressed && (u.move === 'CHARGE' || u.move === 'ESCORT' || u.move === 'KITE')) {
    if (u.move === 'KITE' && mark?.alive && gapOf(u, mark) <= u.range * 0.92) return here;
    if (group.dx === 0 && group.dy === 0) return here;
    return { x: u.x + group.dx * STRIDE, sy: u.sy + group.dy * STRIDE, hold: false };
  }
  return ROLE_GOAL[u.move]({ state, u, index, mark, here });
}

/** Each kind of ship's own goal once it fights: a new kind of ship is one new entry here. */
const ROLE_GOAL: Readonly<Record<Move, (c: GoalCtx) => Goal>> = {
  CHARGE: (c) => approach(c),
  KITE: (c) => backOff(c) ?? approach(c),
  FLANK: (c) => swingRound(c) ?? approach(c),
  SUPPORT: ({ state, u, index, here }) => {
    const w = ward(state, u, index.alive[u.team]);
    if (!w) return here;
    u.target = w.idx;
    if (gapOf(u, w) <= u.range * 0.85) return here;
    const back = u.team === 'ATTACK' ? 1 : -1;
    return { x: w.x, sy: w.sy + back * (w.radius + u.radius + 1.2), hold: false };
  },
  ESCORT: ({ u, index, mark, here }) => {
    const w = pickBest(
      index.alive[u.team].filter((o) => o !== u && o.ship !== 'GUARDIAN' && o.heal === 0),
      (a, b) => isNearer(u, a, b),
    );
    if (!w) return mark?.alive ? { x: mark.x, sy: mark.sy, hold: gapOf(u, mark) <= u.range } : here;
    const threat = mark?.alive ? mark : w;
    const d = span(threat.x - w.x, threat.sy - w.sy);
    const lead = Math.min(1.6, d * 0.5);
    return d > 1e-6 ? { x: w.x + ((threat.x - w.x) / d) * lead, sy: w.sy + ((threat.sy - w.sy) / d) * lead, hold: false } : here;
  },
};

/** Close to firing range of the mark; a ship of many bodies comes at a heavy mark from its side. */
function approach({ u, mark, here }: GoalCtx): Goal {
  if (!mark?.alive || gapOf(u, mark) <= u.range * 0.92) return here;
  if (bodiesOf(u.ship) > 1 && RANK[mark.ship] >= 1 && Math.abs(u.sy - mark.sy) > 4) {
    const side = u.x < MID ? -1 : 1;
    return { x: Math.min(MEYDAN.width - 2, Math.max(2, mark.x + side * 4.5)), sy: mark.sy, hold: false };
  }
  return { x: mark.x, sy: mark.sy, hold: false };
}

/** How far short of a far end a gun stops backing off. */
const KITE_WALL = 3;

/** A gun pressed inside its near band backs off in the charge's first seconds (null: it does not). */
function backOff({ state, u, mark, here }: GoalCtx): Goal | null {
  if (!mark?.alive || gapOf(u, mark) >= u.near || state.tick >= MEYDAN.chargeSeconds * MEYDAN.tickRate) return null;
  const d = Math.max(1e-6, span(u.x - mark.x, u.sy - mark.sy));
  const away = { x: u.x + ((u.x - mark.x) / d) * 2.2, sy: u.sy + ((u.sy - mark.sy) / d) * 2.2, hold: false };
  // Backing off stops short of the far ends: pinned to a wall a gun has nowhere left to go; it stands and fires.
  const room = MID_Y - u.radius - KITE_WALL;
  if (Math.abs(away.sy) <= room) return away;
  return Math.abs(u.sy) < room ? { x: away.x, sy: Math.sign(away.sy) * room, hold: false } : here;
}

/** A flanker's first leg: round the open end of the foe line level with its mark (null: it goes straight in). */
function swingRound({ index, u, mark }: GoalCtx): Goal | null {
  if (!mark?.alive || u.leg !== 0) return null;
  const lane = flankLane(index.alive[foeTeamOf(u.team)], u, mark);
  if (lane === null || Math.abs(u.sy - mark.sy) < 2.5 || gapOf(u, mark) < 3) { u.leg = 1; return null; }
  return { x: lane, sy: mark.sy, hold: false };
}

const FLANK_CLEAR = 4;
/**
 * Where a flanker swings round the foe's line: past an open end of it, `FLANK_CLEAR` tiles clear of its outermost
 * ship — the end nearer its mark when both are open. A line standing against one wall is rounded on its open side; a
 * line wall to wall has no end to round (null): the flanker goes straight at its mark, through the gaps.
 */
function flankLane(foes: readonly FieldShip[], u: FieldShip, mark: FieldShip): number | null {
  const line = foes.filter((o) => o.move !== 'FLANK');
  if (line.length === 0) return null;
  let lo = Infinity, hi = -Infinity;
  for (const o of line) { lo = Math.min(lo, o.x - o.radius); hi = Math.max(hi, o.x + o.radius); }
  const fits = (room: number) => room >= u.radius * 2 + 1;
  const left = fits(lo) ? Math.max(1.5, lo - FLANK_CLEAR) : null;
  const right = fits(MEYDAN.width - hi) ? Math.min(MEYDAN.width - 1.5, hi + FLANK_CLEAR) : null;
  if (left === null || right === null) return left ?? right;
  // both ends open: round the one nearer its mark
  const dl = Math.abs(mark.x - lo), dr = Math.abs(mark.x - hi);
  return Math.abs(dl - dr) > EPS_TIE ? (dl < dr ? left : right) : (u.x < (lo + hi) / 2 ? left : right);
}

const ARRIVE = 1.2;
const GRIP = 5;

function steer(state: FieldState, u: FieldShip, goal: Goal): void {
  let speed = u.speed;
  const group = u.move === 'SUPPORT' ? undefined : advancing(state, u);
  if (group) speed = Math.min(speed, group.speed);
  if (u.team === 'ATTACK' && inZone(state, 'RAGE', u)) speed *= RAGE_SPEED;
  if (u.team === 'DEFENSE' && inZone(state, 'BLIGHT', u)) speed *= BLIGHT_SPEED;
  for (const w of state.wells) if (w.team !== u.team && span(u.x - w.x, u.sy - w.sy) <= WELL.radius) { speed *= 1 - WELL.slow; break; }
  const dx = goal.x - u.x, dy = goal.sy - u.sy;
  const d = span(dx, dy);
  const want = goal.hold || d < 1e-6 ? 0 : speed * Math.min(1, d / ARRIVE);
  const wx = d < 1e-6 ? 0 : (dx / d) * want, wy = d < 1e-6 ? 0 : (dy / d) * want;
  const k = Math.min(1, DT * GRIP);
  u.vx += (wx - u.vx) * k;
  u.vy += (wy - u.vy) * k;
  u.x += u.vx * DT;
  u.sy += u.vy * DT;
  for (const w of state.wells) {
    if (w.team === u.team) continue;
    const ex = w.x - u.x, ey = w.sy - u.sy, e = span(ex, ey);
    if (e <= WELL.radius && e > 0.2) { u.x += (ex / e) * WELL.pull * DT; u.sy += (ey / e) * WELL.pull * DT; }
  }
}

function turnNose(state: FieldState, u: FieldShip): void {
  const t = u.target >= 0 ? state.ships[u.target] : undefined;
  const moving = span(u.vx, u.vy) > 0.25 * u.speed;
  const desired = t?.alive && (!moving || gapOf(u, t) <= u.range)
    ? detAtan2(t.sy - u.sy, t.x - u.x)
    : moving ? detAtan2(u.vy, u.vx) : u.face;
  let turn = desired - u.face;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  const step = u.turnRate * DT;
  u.face += Math.max(-step, Math.min(step, turn));
}

const CELL = 4;
function settle(state: FieldState): void {
  const cols = Math.ceil(MEYDAN.width / CELL) + 1, rows = Math.ceil(MEYDAN.depth / CELL) + 1;
  const n = state.ships.length;
  const head = new Int32Array(cols * rows);
  const next = new Int32Array(n);
  const push = new Float64Array(n * 2);
  for (let pass = 0; pass < 3; pass++) {
    head.fill(-1);
    next.fill(-1);
    push.fill(0);
    for (const u of state.ships) {
      if (!u.alive) continue;
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(u.x / CELL)));
      const cy = Math.min(rows - 1, Math.max(0, Math.floor((u.sy + MID_Y) / CELL)));
      const c = cy * cols + cx;
      next[u.idx] = head[c]!;
      head[c] = u.idx;
    }
    for (const a of state.ships) {
      if (!a.alive) continue;
      const cx = Math.min(cols - 1, Math.max(0, Math.floor(a.x / CELL)));
      const cy = Math.min(rows - 1, Math.max(0, Math.floor((a.sy + MID_Y) / CELL)));
      for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++) {
        for (let x = Math.max(0, cx - 1); x <= Math.min(cols - 1, cx + 1); x++) {
          for (let j = head[y * cols + x]!; j >= 0; j = next[j]!) {
            if (j <= a.idx) continue;
            const b = state.ships[j]!;
            const room = a.radius + b.radius + (a.team === b.team ? 0 : STANDOFF);
            let dx = b.x - a.x, dy = b.sy - a.sy;
            let d = span(dx, dy);
            if (d >= room) continue;
            if (d < 1e-6) {
              const pairKey = Math.min(a.localId, b.localId) * 131 + Math.max(a.localId, b.localId);
              dx = chance(state.seed, pairKey, pass) * 2 - 1;
              dy = (a.team === 'ATTACK' ? -1 : 1) * (1 - Math.abs(dx));
              d = span(dx, dy) || 1;
            }
            const over = room - Math.min(d, room);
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
    }
    for (const u of state.ships) {
      if (!u.alive) continue;
      u.x = Math.min(MEYDAN.width - u.radius, Math.max(u.radius, u.x + push[u.idx * 2]!));
      u.sy = Math.min(MID_Y - u.radius, Math.max(-MID_Y + u.radius, u.sy + push[u.idx * 2 + 1]!));
    }
  }
}

// ── Capsules on the field ─────────────────────────────────────────────────────────────────────────────────

const RAGE_SPEED = 1 + (CAPSULES.RAGE.speedPct ?? 0) / 100;
const RAGE_DAMAGE = 1 + (CAPSULES.RAGE.damagePct ?? 0) / 100;
const BLIGHT_SPEED = 1 - (CAPSULES.BLIGHT.slowPct ?? 0) / 100;
const BLIGHT_FIRE = 1 + (CAPSULES.BLIGHT.fireSlowPct ?? 0) / 100;

function inZone(state: FieldState, capsule: CapsuleType, u: FieldShip): boolean {
  for (const z of state.zones) if (z.capsule === capsule && span(u.x - z.x, u.sy - (z.y - MID_Y)) <= z.radius) return true;
  return false;
}

export function throwCapsule(state: FieldState, capsule: CapsuleType, x: number, y: number): void {
  const spec = CAPSULES[capsule];
  const bolts = capsule === 'PLASMA' ? spec.bolts ?? 3 : 0;
  const step = Math.round((spec.boltIntervalSeconds ?? 0.4) * MEYDAN.tickRate);
  const until = capsule === 'PLASMA' ? state.tick + bolts * step : state.tick + Math.round(spec.durationSeconds * MEYDAN.tickRate);
  state.zones.push({ capsule, x, y, radius: spec.radius, from: state.tick, until, nextBolt: state.tick, boltsLeft: bolts });
  state.capsulesUsed[capsule] = (state.capsulesUsed[capsule] ?? 0) + 1;
}

function actZones(state: FieldState): void {
  if (state.zones.length === 0) return;
  for (const z of state.zones) {
    const zsy = z.y - MID_Y;
    const inside = (u: FieldShip): boolean => u.alive && span(u.x - z.x, u.sy - zsy) <= z.radius;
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

// ── Main Step ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Points the attacker's fleet places `ships` at the home fleet's places `foes` (owner 2026-12-15): their living fighting
 * ships (not the menders) strike that group, nearest first, until it is gone.
 */
export function focusField(state: FieldState, ships: readonly number[], foes: readonly number[]): void {
  for (const u of state.ships) if (u.alive && u.team === 'ATTACK' && u.move !== 'SUPPORT' && ships.includes(u.fleetIdx)) u.focus = [...foes];
}

export function stepField(state: FieldState): void {
  state.events = [];
  if (state.finished) return;
  syncInternalY(state);
  if (end(state)) return;

  const blasts = state.ships.filter((u) => !u.alive && u.deathBlast > 0);
  actZones(state);
  state.wells = state.wells.filter((w) => w.until > state.tick);
  const preIndex = buildTickIndex(state);
  resolveIncomingDamage(state, preIndex, blasts);

  const index = buildTickIndex(state);
  advance(state, index);

  const swarmLoad = { ATTACK: new Map<number, number>(), DEFENSE: new Map<number, number>() };
  const goals: (Goal | null)[] = state.ships.map((u) => {
    if (!u.alive) return null;
    if (u.cooldown > 0) u.cooldown--;
    if (u.jammed > 0) u.jammed--;
    if (u.stealth > 0) u.stealth--;
    if (u.shredTicks > 0 && --u.shredTicks === 0) u.shredded = 0;
    if (u.barrierMax > 0) mendBarrier(state, u);
    if (u.move !== 'SUPPORT' && u.aiming === 0) u.target = choose(state, u, index, swarmLoad[u.team]);
    return goalOf(state, u, index);
  });

  // 2-pass movement -> nose turn so both sides observe identical positions before aiming/blocking.
  for (const u of state.ships) { const goal = goals[u.idx]; if (goal) steer(state, u, goal); }
  for (const u of state.ships) if (u.alive) turnNose(state, u);

  // Actions: fire into pendingBolts buffer, mend into healDeltas buffer.
  const postIndex = buildTickIndex(state);
  const pendingBolts: FieldBolt[] = [];
  const healDeltas = new Float64Array(state.ships.length);
  const healEvents: { by: number; to: number; amount: number }[] = [];
  const fatigue = healFatigue(state.tick);

  for (const u of state.ships) {
    if (!u.alive) continue;
    if (u.aiming > 0) {
      const mark = state.ships[u.aimAt];
      if (!mark?.alive || !seen(mark) || gapOf(u, mark) > u.range + 1.5) { u.aiming = 0; u.aimAt = -1; u.cooldown = 0; continue; }
      if (--u.aiming === 0) release(state, u, mark, postIndex, pendingBolts);
      continue;
    }
    if (u.cooldown > 0) continue;
    const t = u.target >= 0 ? state.ships[u.target] : undefined;
    if (!t?.alive) continue;
    if (u.heal > 0) {
      if (u.jammed === 0 && t.team === u.team && gapOf(u, t) <= u.range) {
        const recipients = postIndex.alive[u.team].filter((o) => o.heal === 0 && o.hp < o.maxHp && (o === t || span(o.x - t.x, o.sy - t.sy) <= MEND_SPLASH));
        if (recipients.length > 0) {
          u.cooldown = u.attackTicks;
          const amount = u.heal * fatigue;
          for (const o of recipients) {
            healDeltas[o.idx]! += amount;
            healEvents.push({ by: u.idx, to: o.idx, amount });
          }
        }
      }
    } else if (t.team !== u.team && seen(t) && gapOf(u, t) <= u.range) {
      aim(state, u, t, postIndex, pendingBolts);
    }
  }

  for (const b of pendingBolts) {
    state.bolts.push(b);
    state.ships[b.to]!.incomingDmg += b.blow;
  }
  for (const u of state.ships) {
    if (!u.alive) continue;
    const h = healDeltas[u.idx]!;
    if (h > 0) u.hp = Math.min(u.maxHp, u.hp + h);
  }
  for (const he of healEvents) state.events.push({ kind: 'HEAL', by: he.by, to: he.to, amount: he.amount });

  settle(state);
  syncPublicY(state);
  state.tick++;
  end(state);
}

function end(state: FieldState): boolean {
  const a = state.ships.some((u) => u.team === 'ATTACK' && fights(u));
  const d = state.ships.some((u) => u.team === 'DEFENSE' && fights(u));
  const timeUp = state.tick >= MEYDAN.maxSeconds * MEYDAN.tickRate;
  if (a && d && !timeUp) return false;
  // The last shots land first (owner 2026-12-15: "son kurşun düşünce bitmeli"): a bolt in the air can still kill.
  if (!timeUp && (state.shells.length > 0 || state.bolts.length > 0)) return false;
  state.finished = true;
  state.winner = a && !d ? 'ATTACK' : d && !a ? 'DEFENSE' : null;
  return true;
}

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
