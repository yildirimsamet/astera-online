import { CAPSULES, capsuleHeal, type CapsuleCounts, type CapsuleType } from '../base2d/capsules.js';
import { COMMANDER_HULL_SPECS, commanderEdge, type CommanderHull } from '../base2d/commander.js';
import { SHIPS, SHIP_SIZE, shipLevelStats, type ShipType } from '../base2d/ships.js';
import { raisedBy, raisedHp, type SiegeBoosts } from '../base2d/tech.js';
import { commanderSpot, injectFieldCommander, type BattleCommander, type FieldCommanderRuntime } from './commanderBattle.js';
import type { FleetShip } from './drops.js';
import type { SiegeShipOutcome } from './result.js';
import type { SiegeTeam } from './types.js';
import { bodiesOf } from './units.js';
import { AVENGE, DEATH_BLAST, EVADE, RICOCHET, RUN_UP, TETHER, avenges, deathBlastOf, moduleEffects, partLift, withPart } from './modifiers.js';
import { chance } from './ways.js';
import { ARMOR_FLOOR, CABLE, DOME, MIRROR, SWEEP, returnable, KITE_WALL, MEYDAN, barrierClock, FIELD_ROLE, FIRST_STRIKE, LANCE, armourAt, armourDealt, attackTicksOf, mendFatigue, MEND_SPLASH, PULSE, SHELL_MIN_FLIGHT, SHELL_RADIUS, SHRED_RADIUS, STEALTH_SECONDS, WELL, levelMult, shredAt, smokeParts, takesOrders, type Move, type Pick } from './roles.js';
import { detAtan2, detCos, detSin } from '../combat2d/detMath.js';
import {
  EPS_TIE, STRIKE_SLACK, barrierUp, blowOn, cableTakes, domeInWay, rawBlow, finished, gapOf, hasFront, isBack, lanceStop, lanceThrough, marching, note, screensFrom, span, strikersOf, sweptBy, threatSide,
  tollOf, wallFor,
  wrapAngle,
} from './mind/board.js';
import { bestFor, burstAt, drawnTo, meantBy, soon, weighs, worthOf, type Sight } from './mind/utility.js';
import { COMMAND_TICKS, command } from './mind/commander.js';
import { CROWDED, CROWD_TICKS, HULL_ROOM, STOP, crowd } from './mind/crowd.js';

/** A distance with plain arithmetic: `Math.hypot` is not the same to the last bit in every JS engine (R2 D1). */

/**
 * THE FIELD (meydan v4.0; docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md).
 *
 * Zero hidden class multipliers (`FIELD_VS` and invisible `GUARDIAN_AURA` removed). Every counter is physical
 * and observable on screen: flat armor (with 20% floor), true nose-facing (`u.face`) directional barrier,
 * Swarm tank lock overflow (`SWARM_LOCK_CAP`), close-range cleave, overkill tracking (`incomingDmg`),
 * healing fatigue after `chargeSeconds` (`SB-03`), and exact mirror symmetry via internal centered `sy ∈ [-32, +32]`
 * while external coordinates stay `y ∈ [0, 64]`.
 */
const MID_Y = MEYDAN.depth / 2;
/** The scout before a battle, in seconds: to choose the field, then to line the fleet up by hand (owner 2026-12-09: 1:30). */
export const SCOUT_STEP_S = { SIDE: 60, FORM: 90 } as const;
/** The server's scout window: both steps and 15 s grace. Past it the fleet turns home unspent. */
export const SCOUT_WINDOW_S = SCOUT_STEP_S.SIDE + SCOUT_STEP_S.FORM + 15;
const DT = 1 / MEYDAN.tickRate;
export const FORMATIONS = ['STANDARD', 'PINCER', 'HOOK', 'FORTRESS'] as const;
export type Formation = (typeof FORMATIONS)[number];

/** Maximum Swarm drones that lock onto a single front taunting tank; excess drones overflow around the flanks. */
export const SWARM_LOCK_CAP = 5;


/** The least reach any ship has, hull to hull (owner 2026-12-07: "en yakın menzilde bile dip dibe girmesin"). */
export const MIN_REACH = 2;
const STANDOFF = MIN_REACH * 0.5;
/** An Assassin stays unseen until it aims or STEALTH_SECONDS; its first blow lands 1.75 times. */
const STEALTH_TICKS = STEALTH_SECONDS * 30;
/** How far a ship reaches round, in tiles: its hull's half width. */
export const bodyRadius = (ship: ShipType): number => 0.5 * SHIP_SIZE[ship];

export interface FieldPlace { x: number; y: number }
export interface FieldShip {
  idx: number;
  /** Team-local sequential index (0..N-1) so symmetric tie-breaking never favours ATTACK over DEFENSE. */
  localId: number;
  team: SiegeTeam; ship: ShipType; level: number;
  /** Its place in its side's fleet list (a Swarm's drones share one; −1 for a Commander Ship). */
  fleetIdx: number;
  /** Present only on a Commander Ship (first-class hero combatant, excluded from regular fleet losses). */
  commander?: CommanderHull;
  /** Public field coordinates: x ∈ [0, width], y ∈ [0, depth]. */
  x: number; y: number;
  /** Internal centered vertical coordinate (sy = y - depth/2 ∈ [-32, +32]) for bit-exact IEEE-754 symmetry. */
  sy: number;
  vx: number; vy: number;
  /** Where its nose points, radians (0 = +x): along its flight, or at its target while it holds. */
  face: number;
  /** How fast the nose is turning, a share of `turnRate` (signed): the nose has weight, so it speeds up and settles. */
  spin: number;
  /**
   * On a way of its own (`steer`): not while it holds or keeps station on another ship — drift, pushes and the way of
   * what it keeps station on are not a way of its own.
   */
  onWay: boolean;
  hp: number; maxHp: number; alive: boolean;
  /** Flat armor & active armor shred debuff. */
  armor: number; shredded: number; shredTicks: number;
  /** Whether this ship taunts enemy fire within TAUNT_RADIUS, and its maximum turn rate (rad/s). */
  taunts: boolean; turnRate: number;
  /** Optional close-range cleave & armor shred on hit. */
  cleaveTargets: number; cleaveRadius: number;
  shredAmount: number; shredTicksApply: number;
  /**
   * The ledger (Zero-K's overkill prevention): what the blows on their way to this ship will take off it, after armour
   * (`tollOf`) — shots in flight (`incomingDmg`) and shots being aimed at it (`aimedDmg`).
   */
  incomingDmg: number;
  aimedDmg: number;
  radius: number; range: number; near: number; speed: number; move: Move; pick: Pick;
  attackTicks: number; hitDamage: number; heal: number;
  cooldown: number; target: number;
  stealth: number; struck: boolean;
  /** Its group in `FieldState.groups` (-1: a flanker, which always goes on its own). */
  group: number;
  leg: number;
  jammed: number;
  /** Ticks on end its way to its mark has been barred by a foe's hull (`barrer`); 0: it is getting on. */
  barred: number;
  /** The foe whose hull bars its way while `barred` (-1: none). */
  bar: number;
  aiming: number; aimAt: number; aimTicks: number; fly: number;
  /** What its aim, while it lasts, holds in its mark's ledger (`aimedDmg`). */
  aimToll: number;
  barrier: number; barrierMax: number; down: number; calm: number;
  /** A team dome's radius round it (the Guardian's, `DOME`); 0: its barrier, if any, is a Shield's front round the nose. */
  dome: number;
  /** Parts (Faz 3, modifiers.ts): extra % on a broken target; the Death Shrapnel blast still to go off (0 = none or spent). */
  vsBrokenPct: number; deathBlast: number;
  /** The foe group it was told to strike (their fleet places, `focusField`); empty: its own mind picks. */
  focus: number[];
  /** The ally it looks after (a Guardian's ward, or the ship a Shield screens, handed out by its side's commander); -1: none. */
  ward: number;
  /** A Guardian's post, from its ward (`commander.ts` `guard`): where its dome takes the most under it. */
  postX: number; postSy: number;
  /** What the fire on it takes a second, after armour; fades slowly once the fire stops (`mind/board.ts` `sense`). */
  threat: number;
  /** Of `threat`, what comes from far guns whose shots a barrier stops (what a Shield can screen); fades alike. */
  farThreat: number;
  /** The ship its fire was meant for when a taunt drew it off (-1: its fire goes where it chose). */
  drawnOff: number;
  /** The foe its side's commander sent it at (a diver on the back line, or whoever strikes its ward); -1: none. */
  peel: number;
  /** Parts (docs/orta-son-oyun-savas-plani-2026-12-24.md §5): a landed shot's hop; plates left; the run-up and the tiles in it. */
  ricochetPct: number; plates: number; runUpPct: number; run: number;
  /** What linked partners take of its hurt; the hull share it leaps back below (0 = none or spent). */
  tetherPct: number; evadeAt: number;
  /** A leap under way: ticks left and its heading. */
  dash: number; dashX: number; dashSy: number;
  /** What a loaded Avenger's blow gains, the allies fallen near it, and whether its own fall has been told to its side. */
  avengePct: number; grief: number; mourned: boolean;
  /** Held up behind its own side on its way to its work, and its way round them (0, 0: it waits); `mind/crowd.ts`. */
  queued: boolean; wayX: number; waySy: number;
  /** In reach of its mark with its own side held up behind it: it moves up as it fires. */
  pressed: boolean;
  /** Counted down from `CROWDED` since its own side last held it up, in its way or hull to hull; 0: it flies free. */
  crowded: number;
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
/** A Bomber's shell: it bursts where it falls, or on the edge of the dome it met on its way (`dome`, that dome's ship; -1 none). */
export interface FieldShell { x: number; y: number; sy: number; fromX: number; fromY: number; land: number; damage: number; team: SiegeTeam; by: number; dome: number }
export interface FieldBolt {
  by: number; to: number; land: number; blow: number; blocked: boolean;
  /** What it holds in its mark's ledger (`incomingDmg`) until it lands. */
  toll: number;
  cleaveTargets: number; cleaveRadius: number; shred: number; shredTicks: number;
  /** Stopped on a dome: where on its edge, from the dome's ship (it moves with it); a pulse or a well comes about there. */
  edge?: { dx: number; dsy: number };
  /** A Ricochet's second leg, or a shot a Mirror sent back: it hops no further. */
  hop?: true;
  /** A Hook's: the ship it lands on is on the cable. */
  cable?: true;
}
/** A ship (`to`) on the cable of a Hook (`by`), dragged to it till `until` (`CABLE`). */
export interface FieldCable { by: number; to: number; until: number }
/** A Vortex's well; as it closes it strikes every foe still in it (`WELL.crush` of its ship's blow). */
export interface FieldWell { x: number; y: number; sy: number; until: number; team: SiegeTeam; by: number; crush: number }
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
  | { kind: 'BLOCK'; by: number; to: number; meant: number; flight: number; x: number; y: number }
  | { kind: 'OVERLOAD'; to: number }
  | { kind: 'RAISE'; to: number }
  | { kind: 'SHELL'; by: number; x: number; y: number; flight: number }
  | { kind: 'BURST'; by: number; x: number; y: number }
  | { kind: 'WELL'; by: number; x: number; y: number }
  | { kind: 'CRUSH'; by: number; x: number; y: number }
  | { kind: 'PULSE'; by: number; x: number; y: number }
  | { kind: 'DOWN'; to: number }
  | { kind: 'RICOCHET'; by: number; from: number; to: number; flight: number }
  | { kind: 'PLATE'; by: number; to: number; left: number }
  | { kind: 'TETHER'; from: number; to: number; amount: number }
  | { kind: 'EVADE'; by: number }
  | { kind: 'HOOKED'; by: number; to: number; ticks: number }
  | { kind: 'REFLECT'; by: number; to: number; flight: number }
  | { kind: 'SWEEP'; by: number; face: number; reach: number; ticks: number }
  | { kind: 'AVENGE'; by: number; to: number };

/**
 * Why a ship chose what it chose (the AI lab, docs/savas-zekasi-plani-2026-12-16.md F0b). Kept only when the field
 * is made with `trace: true`, and only when a choice changes; it never feeds back into the battle.
 */
export interface FieldNote { tick: number; ship: number; kind: 'TARGET' | 'MEND' | 'GUARD'; to: number; why: string }

export interface FieldState {
  /** Choices and their reasons (AI lab only; absent in real battles). */
  trace?: FieldNote[];
  seed: number; tick: number; ships: FieldShip[]; shells: FieldShell[]; bolts: FieldBolt[]; wells: FieldWell[]; cables: FieldCable[];
  /** Each side's groups: ships that stood together at the start advance together until they meet the foe (§ Movement). */
  groups: FieldGroup[];
  zones: FieldZone[]; capsulesUsed: CapsuleCounts;
  /** What the raiders' free capsule heals a second, when their research raises it (`capsuleHeal`). */
  fieldMend?: number;
  events: FieldEvent[];
  /** Present only when at least one side fielded a Commander Ship. */
  commanderRuntime?: Partial<Record<SiegeTeam, FieldCommanderRuntime>>;
  finished: boolean; winner: SiegeTeam | null;
}

// ── Formations ────────────────────────────────────────────────────────────────────────────────────────────

type Rank = 0 | 1 | 2;
/** 3 tactical ranks matching the 3 range bands (K9): 0 = Close/Front, 1 = Mid/Support & Control, 2 = Long/Artillery. */
const RANK: Readonly<Record<ShipType, Rank>> = {
  SHIELD: 0, BULWARK: 0, GUARDIAN: 0, SWARM: 0, HUNTER: 0, ASSASSIN: 0, MIRROR: 0,
  REPAIR: 1, SHREDDER: 1, VORTEX: 1, EMP: 1, BOMBER: 1, HOOK: 1, COLOSSUS: 1,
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
/** A Swarm's drones line up this far from its place, one ahead and two behind, hull beside hull. */
const PACK = 0.87;

/** Binary-exact rounding (1/1024 tile) so mirrored ATTACK/DEFENSE coordinates negate without IEEE-754 drift. */
const snapBin = (v: number): number => Math.round(v * 1024) / 1024;

export function inDeployZone(team: SiegeTeam, x: number, y: number): boolean {
  if (x < 0 || x > MEYDAN.width) return false;
  return team === 'ATTACK' ? y >= MEYDAN.depth - MEYDAN.deploy && y <= MEYDAN.depth : y >= 0 && y <= MEYDAN.deploy;
}

export const placeRoom = (ship: ShipType): number => (bodiesOf(ship) > 1 ? PACK + bodyRadius(ship) : bodyRadius(ship));

export function placeFits(fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], k: number, x: number, y: number, moving: readonly number[] = [k]): boolean {
  const f = fleet[k];
  if (!f || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const r = placeRoom(f.ship);
  if (!inDeployZone('ATTACK', x - r, y - r) || !inDeployZone('ATTACK', x + r, y + r)) return false;
  return places.every((p, j) => !p || moving.includes(j) || span(p.x - x, p.y - y) >= (r + placeRoom(fleet[j]!.ship)) * 0.99);
}

export const freeSpot = (fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], k: number, x: number, y: number, reach: number): FieldPlace | null =>
  nearestSpot((px, py) => placeFits(fleet, places, k, px, py), x, y, reach);

/** The nearest place to (x, y) that `fits`, ring by ring out to `reach`; on one ring the farthest back. */
export function nearestSpot(fits: (x: number, y: number) => boolean, x: number, y: number, reach: number): FieldPlace | null {
  if (fits(x, y)) return { x, y };
  for (let d = 0.2; d <= reach; d += 0.2) {
    const steps = Math.max(8, Math.ceil((2 * Math.PI * d) / 0.2));
    let best: FieldPlace | null = null;
    let bestBack = Infinity;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const p = { x: Math.round((x + detCos(a) * d) * 100) / 100, y: Math.round((y + detSin(a) * d) * 100) / 100 };
      if (fits(p.x, p.y) && -p.y < bestBack) { best = p; bestBack = -p.y; }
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
  let places = lay(fleet, formation, spread, team);
  while (places.deepest > MEYDAN.depth && spread < 4) { spread *= 1.1; places = lay(fleet, formation, spread, team); }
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

/** The widest a front opens, in tiles: what a 350 px phone shows with the ships readable (`SHIP_PX`, owner 2026-12-22). */
const FRONT_WIDEST = 33;
/** The rows a front stands in before it opens wider: guns farther back have no foe in reach. */
const FRONT_ROWS = 3;
/** How much wider a Standard front stands so its ships fit in `FRONT_ROWS`, up to `FRONT_WIDEST` (owner 2026-12-25). */
function frontSpread(fleet: readonly FleetShip[], formation: Formation): number {
  if (formation !== 'STANDARD') return 1;
  const rooms = fleet.filter((f) => RANK[f.ship] === 0).map((f) => 2 * placeRoom(f.ship) + GAP);
  const row = (rooms.reduce((a, w) => a + w, 0) + Math.max(0, ...rooms)) / FRONT_ROWS;
  const width = SHAPES.STANDARD[0]![0]!.width;
  return Math.min(FRONT_WIDEST / width, Math.max(1, row / width));
}

function lay(fleet: readonly FleetShip[], formation: Formation, spread: number, team: SiegeTeam): { at: FieldPlace[]; deepest: number } {
  const room = placeRoom;
  const places: FieldPlace[] = new Array<FieldPlace>(fleet.length);
  const front = MEYDAN.depth - MEYDAN.deploy;
  let lineY = front;
  for (const rank of [0, 1, 2] as const) {
    const members = fleet.map((f, i) => ({ f, i })).filter(({ f }) => RANK[f.ship] === rank)
      // The attacker's front stands by hp, toughest first (owner 2026-12-26). The home fleet's places are not stored with a battle: theirs change only with the engine.
      .sort((a, b) => (team === 'ATTACK' && rank === 0 ? shipLevelStats(b.f.ship, 1).hp - shipLevelStats(a.f.ship, 1).hp : 0)
        || room(b.f.ship) - room(a.f.ship) || a.f.ship.localeCompare(b.f.ship) || a.i - b.i);
    if (members.length === 0) continue;
    const wider = rank === 0 ? Math.max(spread, frontSpread(fleet, formation)) : spread;
    const segments = SHAPES[formation][rank]!.map((g) => {
      const width = Math.min(MEYDAN.width / SHAPES[formation][rank]!.length, g.width * wider);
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

const RING: readonly (readonly [number, number])[] = [[0, -PACK], [0.866 * PACK, 0.5 * PACK], [-0.866 * PACK, 0.5 * PACK]];

/** A side's ships at their places; `dmgPct` and `hpPct` are its own commander's Ship Guns and Hull Plate. */
function lineUp(state: FieldState, team: SiegeTeam, fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], dmgPct: number | undefined, hpPct: number | undefined): void {
  let localId = 0;
  fleet.forEach((f, fleetIdx) => {
    const p = places[fleetIdx];
    if (!p) return;
    const role = FIELD_ROLE[f.ship];
    const mult = levelMult(f.level);
    const share = Math.min(1, Math.max(0, f.hpLost / shipLevelStats(f.ship, f.level).hp));
    const fx = moduleEffects(f.modules);
    const maxHp = raisedHp(role.hp * mult, withPart(hpPct, fx.hpPct));
    const bodies = bodiesOf(f.ship);
    const toward = team === 'ATTACK' ? -1 : 1;
    const baseBarrier = (role.barrier ?? role.dome ?? 0) * mult;
    for (let b = 0; b < bodies; b++) {
      const [ox, oy] = bodies > 1 ? RING[b]! : [0, 0];
      const idx = state.ships.length;
      const lid = localId++;
      const attackTicks = attackTicksOf(f.ship);
      const blow = raisedBy(role.blow * mult, withPart(role.blow > 0 ? dmgPct : undefined, fx.dmgPct));
      const x = snapBin(p.x + ox);
      const sy = team === 'ATTACK'
        ? snapBin((p.y - MID_Y) + oy)
        : -snapBin(((MEYDAN.depth - p.y) - MID_Y) + oy);
      state.ships.push({
        idx, localId: lid, team, ship: f.ship, level: f.level, fleetIdx,
        x, y: MID_Y + sy, sy, vx: 0, vy: 0, face: toward > 0 ? Math.PI / 2 : -Math.PI / 2, spin: 0, onWay: false,
        hp: Math.max(1, maxHp * (1 - share)), maxHp, alive: true,
        armor: armourAt(f.ship, f.level), shredded: 0, shredTicks: 0,
        taunts: role.taunts, turnRate: role.turnRate,
        cleaveTargets: role.cleaveTargets ?? 1, cleaveRadius: role.cleaveRadius ?? 0,
        shredAmount: shredAt(f.ship, f.level), shredTicksApply: Math.round((role.shredSecs ?? 0) * MEYDAN.tickRate),
        incomingDmg: 0, aimedDmg: 0, focus: [], ward: -1, threat: 0, farThreat: 0, drawnOff: -1, peel: -1,
        radius: bodyRadius(f.ship), range: role.range, near: role.near, speed: role.speed, move: role.move, pick: role.pick,
        attackTicks, hitDamage: Math.max(0, blow), heal: Math.max(0, -blow),
        cooldown: Math.floor(chance(state.seed, lid, 7) * Math.min(attackTicks, 24)),
        target: -1, stealth: f.ship === 'ASSASSIN' ? STEALTH_TICKS : 0, struck: false, group: -1, leg: 0, jammed: 0, barred: 0, bar: -1, queued: false, wayX: 0, waySy: 0, pressed: false, crowded: 0,
        aiming: 0, aimAt: -1, aimTicks: Math.round(role.aim * MEYDAN.tickRate), fly: role.fly, aimToll: 0,
        barrier: baseBarrier, barrierMax: baseBarrier, down: 0, calm: 0, dome: role.dome !== undefined ? DOME.radius : 0, postX: 0, postSy: 0,
        vsBrokenPct: fx.vsBrokenPct, deathBlast: deathBlastOf(maxHp, fx.deathBlastPct, bodies),
        ricochetPct: fx.ricochetPct, plates: fx.plates, runUpPct: fx.runUpPct, run: 0, tetherPct: fx.tetherPct, evadeAt: fx.evadeAt,
        dash: 0, dashX: 0, dashSy: 0, avengePct: fx.avengePct, grief: 0, mourned: false,
      });
    }
  });
}

export function createField(input: {
  seed: number;
  /** A place for every ship of the fleet; null: kept back, not in the battle. */
  attack: { fleet: readonly FleetShip[]; places: readonly (FieldPlace | null)[] };
  /** The home fleet in a formation, or laid out by hand (`places`, public coordinates; the AI lab's scenarios). */
  defence: { fleet: readonly FleetShip[]; formation: Formation; places?: readonly FieldPlace[] };
  boosts?: SiegeBoosts;
  /** Optional first-class Commander Ships (independent of lab boosts, SB-04). */
  attackerCommander?: BattleCommander;
  defenderCommander?: BattleCommander;
  commanderPlace?: FieldPlace;
  /** Keep a trace of every ship's choices and reasons (`FieldState.trace`; the AI lab). */
  trace?: boolean;
}): FieldState {
  const state: FieldState = {
    seed: input.seed, tick: 0, ships: [], shells: [], bolts: [], wells: [], cables: [], zones: [], capsulesUsed: {}, events: [], finished: false, winner: null,
    groups: [],
    ...(input.trace ? { trace: [] } : {}), ...(input.boosts?.fieldMend !== undefined ? { fieldMend: input.boosts.fieldMend } : {}),
  };
  lineUp(state, 'ATTACK', input.attack.fleet, input.attack.places, input.boosts?.shipDmg, input.boosts?.shipHp);
  const homePlaces = input.defence.places ?? formationPlaces(input.defence.fleet, input.defence.formation, 'DEFENSE');
  lineUp(state, 'DEFENSE', input.defence.fleet, homePlaces, input.boosts?.homeDmg, input.boosts?.homeHp);
  if (input.attackerCommander) {
    injectFieldCommander(state, 'ATTACK', input.attackerCommander, input.commanderPlace ?? commanderSpot(input.attackerCommander.hull, input.attack.fleet, input.attack.places, 'ATTACK'));
  }
  if (input.defenderCommander) {
    injectFieldCommander(state, 'DEFENSE', input.defenderCommander, commanderSpot(input.defenderCommander.hull, input.defence.fleet, homePlaces, 'DEFENSE'));
  }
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

const centreGap = (a: { x: number; sy: number }, b: { x: number; sy: number }): number => span(a.x - b.x, a.sy - b.sy);
const seen = (u: FieldShip): boolean => u.alive && u.stealth === 0;
/** `by` may see `u`: alive, not cloaked, and (for a defender) no smoke cloud's edge between them (roles.ts smokeParts). */
const sees = (state: FieldState, by: FieldShip, u: FieldShip): boolean =>
  seen(u) && (by.team === 'ATTACK' || !smokeParts(state.zones, by.x, by.sy + MID_Y, u.x, u.sy + MID_Y));
const fights = (u: FieldShip): boolean => u.alive && u.hitDamage > 0;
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

/** The wounds a mend landing on `at` mends: `at`'s, and those of the ships within `MEND_SPLASH` of it. */
const woundsAround = (side: readonly FieldShip[], at: FieldShip): FieldShip[] =>
  side.filter((o) => o.heal === 0 && o.hp < o.maxHp && (o === at || span(o.x - at.x, o.sy - at.sy) <= MEND_SPLASH));

/**
 * Where a mender's mend lands (docs/savas-zekasi-plani-2026-12-16.md §6): on its patient — its side's commander's
 * choice, where it stands — when there is a wound there to mend in its reach; else on the ship in its reach that lacks
 * the most, a target of chance, as a turret picks its own (Endless Sky). A mend is never lost while a ship it can reach
 * is hurt, and its patient stays its patient.
 */
function mendLanding(u: FieldShip, patient: FieldShip | undefined, side: readonly FieldShip[]): FieldShip[] {
  if (patient?.alive && patient.team === u.team && gapOf(u, patient) <= u.range) {
    const there = woundsAround(side, patient);
    if (there.length > 0) return there;
  }
  let best: FieldShip | undefined;
  let lack = 0;
  for (const o of side) {
    if (o.heal > 0 || o.hp >= o.maxHp || gapOf(u, o) > u.range) continue;
    const l = 1 - o.hp / o.maxHp;
    if (!best || (Math.abs(l - lack) > EPS_TIE ? l > lack : o.localId < best.localId)) { best = o; lack = l; }
  }
  return best ? woundsAround(side, best) : [];
}

interface Choice { idx: number; why: string; meant?: number }
const NONE: Choice = { idx: -1, why: 'no foe in sight' };

/**
 * Drone locks on taunting tanks (`SWARM_LOCK_CAP`), a team's for one tick. A drone already on a tank keeps its lock
 * first (lowest `localId` first), so who holds the five does not depend on the order the drones think in.
 */
interface SwarmLocks { load: Map<number, number>; held: Set<number> }
function swarmLocks(state: FieldState, team: SiegeTeam): SwarmLocks {
  const load = new Map<number, number>(), held = new Set<number>();
  for (const u of state.ships) {
    if (!u.alive || u.team !== team || bodiesOf(u.ship) <= 1 || u.target < 0) continue;
    const t = state.ships[u.target]!;
    if (!t.alive || !t.taunts || t.jammed > 0 || t.team === team || (load.get(t.idx) ?? 0) >= SWARM_LOCK_CAP) continue;
    load.set(t.idx, (load.get(t.idx) ?? 0) + 1);
    held.add(u.idx);
  }
  return { load, held };
}

/** A gun turns on a foe this deep inside its near band, and lets it go only once it is out past `PRESS_LET_GO`. */
const PRESS = 0.55;
export const PRESS_LET_GO = 0.75;
/**
 * A gun whose job weighs its foes (mind/utility.ts `weighs`) and whose pick is out of its reach — on its way, or waiting
 * — thinks again on its turn this often, in ticks (twice a second, its turn set by its `localId`): Endless Sky's
 * "each ship only switches targets about twice a second, so that it can focus on one ship".
 */
const RETHINK_TICKS = 15;

/** What `team` sees of the field as its guns choose this tick (mind/utility.ts `Sight`). */
function sightOf(state: FieldState, team: SiegeTeam, index: TickIndex): Sight {
  const foeTeam = foeTeamOf(team);
  return { barriers: index.barriers[foeTeam], strikers: strikersOf(state, foeTeam), back: index.alive[team].filter(isBack), cabled: new Set(state.cables.map((c) => c.to)) };
}

/**
 * The Commander Ship another goes for before anything else (2026-12-30: in a full fleet the two never met, so
 * the edge of one on the other never told): the one it beats, and for Akıncı also Hisar, which draws it on. None else.
 */
export function quarryOf(u: FieldShip, foes: readonly FieldShip[]): Choice | null {
  if (!u.commander) return null;
  const foe = foes.find((o) => o.commander !== undefined);
  if (!foe) return null;
  if (commanderEdge(u.commander, foe.commander) > 1) return { idx: foe.idx, why: 'hunts the ship it beats' };
  return u.commander === 'AKINCI' && foe.commander === 'HISAR' ? { idx: foe.idx, why: 'drawn by Hisar' } : null;
}

function choose(state: FieldState, u: FieldShip, index: TickIndex, locks: SwarmLocks, sight: Sight, comesReady: boolean): Choice {
  const foeTeam = foeTeamOf(u.team);
  const foes = u.team === 'DEFENSE' && state.zones.length > 0 ? index.visible[foeTeam].filter((o) => sees(state, u, o)) : index.visible[foeTeam];
  // A focus order (owner 2026-12-15): the nearest seen ship of the group named. The group gone, its own mind again; the
  // group alive but unseen (cloaked), its own mind for now, the order kept.
  if (u.focus.length > 0) {
    if (!state.ships.some((o) => o.alive && o.team === foeTeam && u.focus.includes(o.fleetIdx))) u.focus = [];
    else {
      const pick = bestFor(u, foes, { admit: (o) => u.focus.includes(o.fleetIdx) });
      if (pick) return { idx: pick.idx, why: 'focus order' };
    }
  }
  if (foes.length === 0) return NONE;

  const quarry = quarryOf(u, foes);
  if (quarry) return quarry;

  // A foe on a Hook's cable is the whole side's mark while it is in reach: dragged out of its line, it is there to be brought down.
  if (sight.cabled.size > 0) {
    const caught = bestFor(u, foes, { admit: (o) => sight.cabled.has(o.idx) && gapOf(u, o) <= u.range + CABLE.slack && !finished(o, o.idx === u.target) });
    if (caught) return { idx: caught.idx, why: 'on the cable: the side turns on it' };
  }

  // Sent by its side's commander (mind/commander.ts) at a diver on the back line.
  // A drone sent off the tank it is locked on gives up its lock; one sent at that very tank keeps it, and one sent at a
  // tank from elsewhere takes a place in its lock, as `swarmLocks` counts them next tick.
  const sent = u.peel >= 0 ? state.ships[u.peel] : undefined;
  if (sent && foes.includes(sent)) {
    if (sent.idx !== u.target) {
      if (locks.held.delete(u.idx)) locks.load.set(u.target, locks.load.get(u.target)! - 1);
      if (bodiesOf(u.ship) > 1 && sent.taunts && sent.jammed === 0) locks.load.set(sent.idx, (locks.load.get(sent.idx) ?? 0) + 1);
    }
    return { idx: sent.idx, why: 'peel: turns on a diver at the back line' };
  }

  // Its way to its mark barred by a foe's hull (`barrer`) for a second: it turns on the foe in its way (a unit on the
  // move fights what blocks it). Two ships nose to nose of one mirror slide no way off each other: they fight it out.
  const bar = u.barred >= BARRED_TICKS ? state.ships[u.bar] : undefined;
  if (bar && foes.includes(bar)) return { idx: bar.idx, why: 'barred: turns on the foe in its way' };

  // A kiting backliner pressed at close quarters turns on its immediate threat, and stays on it until it is clear of it
  // (`PRESS_LET_GO`), so a threat on the edge of its near band does not pull it to and fro.
  if (u.move === 'KITE') {
    const now = u.target >= 0 ? state.ships[u.target] : undefined;
    if (now && foes.includes(now) && gapOf(u, now) < u.near * PRESS_LET_GO) {
      return { idx: now.idx, why: 'pressed: stays on its threat' };
    }
    const threat = bestFor(u, foes, { admit: (o) => gapOf(u, o) < u.near * PRESS });
    if (threat) return { idx: threat.idx, why: 'pressed: turns on the nearest threat' };
  }

  // Swarm tank lock overflow (`SWARM_LOCK_CAP`): at most 5 drones lock onto one front taunting tank;
  // excess drones ignore capped tanks and spill around the flanks into the backline.
  if (bodiesOf(u.ship) > 1) {
    const mine = locks.held.has(u.idx) ? u.target : -1;
    const pick = bestFor(u, foes, { admit: (o) => !(o.taunts && o.jammed === 0 && o.idx !== mine && (locks.load.get(o.idx) ?? 0) >= SWARM_LOCK_CAP) })
      ?? bestFor(u, foes)!;
    if (pick.idx !== mine) {
      if (mine >= 0) { locks.load.set(mine, locks.load.get(mine)! - 1); locks.held.delete(u.idx); }
      if (pick.taunts && pick.jammed === 0) locks.load.set(pick.idx, (locks.load.get(pick.idx) ?? 0) + 1);
    }
    return { idx: pick.idx, why: pick.idx === mine ? 'keeps its lock' : pick.taunts ? 'nearest tank with a free lock' : 'nearest (tanks full: overflow)' };
  }

  // Keep the ship it means to strike (its target, or the ship a taunt drew it off) while seen, in reach, and not
  // finished by shots already in flight. Another gun's aim at it does not part it from it: an aim can still be let go,
  // so it holds its fire until that aim flies or is let go, rather than turning away and back (A → B → A). A gun whose
  // job weighs its foes holds its pick out of reach too: it picks again as its gun comes ready on a pick in its reach
  // (its next shot's mark: one choice a shot, its nose and course steady while it reloads), and on its turn
  // (`RETHINK_TICKS`) while its pick is still out of reach; always its pick `KEEP` worthier.
  const mine = meantBy(u);
  const kept = mine >= 0 ? state.ships[mine] : undefined;
  const sure = kept !== undefined && sees(state, u, kept) && kept.team !== u.team && !finished(kept, true);
  const near = sure && gapOf(u, kept) <= u.range + 2.5;
  const holds = weighs(u) ? sure && !(near ? comesReady : (state.tick + u.localId) % RETHINK_TICKS === 0) : near;
  if (holds) return taunted(state, u, index, { idx: kept!.idx, why: near ? 'kept: in reach, not doomed' : 'kept: on its way' });
  const dropped = !state.trace || !kept?.alive || kept.team === u.team || sure ? ''
    : !sees(state, u, kept) ? ' (lost sight of its target)'
      : gapOf(u, kept) > u.range + 2.5 ? ' (its target out of reach)' : ' (its target doomed)';

  // The guns with a job: the foe worth most to it, the sooner the better (mind/utility.ts), none the ledger finishes.
  if (weighs(u)) {
    const best = bestFor(u, foes, {
      admit: (o) => !finished(o, o.idx === mine),
      weigh: (o, t) => worthOf(u, o, foes, sight, MEYDAN.tickRate) * soon(t),
    }) ?? bestFor(u, foes)!;
    return taunted(state, u, index, { idx: best.idx, why: `${u.pick.toLowerCase()}: worth most, soonest${dropped}` });
  }

  // The front keeps to the foe at hand (in reach, not finished); the flankers go for the back line.
  if (u.pick === 'BACKLINE') {
    const back = foes.filter(isBack);
    return taunted(state, u, index, { idx: bestFor(u, back.length > 0 ? back : foes)!.idx, why: `backline pick${dropped}` });
  }
  const reach = u.range + 4;
  const inReach: FieldShip[] = [];
  const notDoomed: FieldShip[] = [];
  for (const o of foes) {
    if (gapOf(u, o) <= reach) {
      inReach.push(o);
      if (!finished(o)) notDoomed.push(o);
    }
  }
  const pool = notDoomed.length > 0 ? notDoomed : (inReach.length > 0 ? inReach : foes);
  const best = bestFor(u, pool)!;
  return taunted(state, u, index, { idx: best.idx, why: `${u.pick.toLowerCase()} pick${pool === foes ? '' : pool === inReach ? ' in reach' : ' in reach, not doomed'}${dropped}` });
}

/**
 * A taunt, a physical rule on every decision (owner's call delegated, 2026-12-17: a Guardian that comes beside a ship
 * under fire takes that fire at once, as its card says): a seen, unjammed taunter within `TAUNT_RADIUS` of the ship a
 * gun means to strike draws its fire, and the gun remembers whom it meant (`drawnOff`). A gun already drawn holds on its
 * taunter until it is `KEEP` past that reach, so a tank on the edge of it does not pull the gun to and fro; once the
 * taunter is gone, the fire goes back to the ship it was meant for. Guns that strike the back line are not drawn.
 */
function taunted(state: FieldState, u: FieldShip, index: TickIndex, meant: Choice): Choice {
  const mark = state.ships[meant.idx]!;
  const tank = drawnTo(u, mark, index.taunters[foeTeamOf(u.team)], (t) => sees(state, u, t));
  return tank ? { idx: tank.idx, why: `taunted (meant: ${meant.why} #${String(mark.idx)})`, meant: mark.idx } : meant;
}

// ── Damage, Armor, True Nose-Facing Barrier ───────────────────────────────────────────────────────────────

/** A ship's blow as it looses it: raised in a Rage zone, its first a FIRST_STRIKE from an Assassin, weaker while jammed. */
function blowOf(state: FieldState, u: FieldShip): number {
  let blow = u.hitDamage;
  if (u.team === 'ATTACK' && inZone(state, 'RAGE', u)) blow *= RAGE_DAMAGE;
  if (u.ship === 'ASSASSIN' && !u.struck) blow *= FIRST_STRIKE;
  const lift = partLift(u, RUN_UP.tiles);
  return rawBlow(u, lift > 0 ? blow * (1 + lift / 100) : blow);
}

/** A ship stops aiming: what its aim held in its mark's ledger comes out. */
function letGo(state: FieldState, u: FieldShip): void {
  const mark = u.aimAt >= 0 ? state.ships[u.aimAt] : undefined;
  if (mark) mark.aimedDmg = Math.max(0, mark.aimedDmg - u.aimToll);
  u.aiming = 0; u.aimAt = -1; u.aimToll = 0;
}

/** A bolt leaves: it goes into its mark's ledger at once, so the next gun this tick sees it. */
function loose(u: FieldShip, to: FieldShip, land: number, blow: number, blocked: boolean, pendingBolts: FieldBolt[], cleave: boolean): void {
  const toll = tollOf(u, to, blow, blocked);
  to.incomingDmg += toll;
  pendingBolts.push({
    by: u.idx, to: to.idx, land, blow, blocked, toll,
    cleaveTargets: cleave ? u.cleaveTargets : 1, cleaveRadius: cleave ? u.cleaveRadius : 0,
    shred: cleave ? u.shredAmount : 0, shredTicks: cleave ? u.shredTicksApply : 0,
  });
}

/** A ship falls: it is down, and its aim, if it was aiming, comes out of its mark's ledger. */
function fall(state: FieldState, u: FieldShip): void {
  u.hp = 0;
  u.alive = false;
  if (u.aiming > 0) letGo(state, u);
  state.events.push({ kind: 'DOWN', to: u.idx });
}

/** A Commander Ship's own strike (its salvo, its shock), through the same road as a shot: a plate swallows it, else the hull takes it. */
export function strikeShip(state: FieldState, by: FieldShip, to: FieldShip, dealt: number): void {
  if (!to.alive || dealt <= 0) return;
  if (to.plates > 0) {
    to.plates--;
    state.events.push({ kind: 'PLATE', by: by.idx, to: to.idx, left: to.plates });
    return;
  }
  to.hp -= dealt;
  state.events.push({ kind: 'HIT', by: by.idx, to: to.idx, amount: dealt });
  if (to.hp <= 0) fall(state, to);
}

/** Flat armor mitigation with `ARMOR_FLOOR` (20%) penetration floor. */
function applyFlatArmor(raw: number, target: FieldShip): { dealt: number; absorbed: number } {
  const dealt = armourDealt(raw, target.armor - target.shredded);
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
  u.aimToll = tollOf(u, mark, blowOf(state, u), false);
  mark.aimedDmg += u.aimToll;
  state.events.push({ kind: 'AIM', by: u.idx, to: mark.idx, ticks: u.aimTicks });
}


function release(state: FieldState, u: FieldShip, mark: FieldShip, index: TickIndex, pendingBolts: FieldBolt[]): void {
  const blow = blowOf(state, u);
  u.stealth = 0;
  u.struck = true;
  u.run = 0;
  if (avenges(u)) { u.grief = 0; state.events.push({ kind: 'AVENGE', by: u.idx, to: mark.idx }); }
  const flight = flightOf(u, mark);
  if (u.ship === 'BOMBER') {
    // thrown where its burst takes the most round its mark when it lands (mind/utility.ts)
    // a dome on its way stops it at the edge, as it stops a bolt (Zero-K: a shell meets the shield and bursts there)
    const aimed = burstAt(u, mark, index.visible[mark.team], 0);
    const dome = domeInWay(u, aimed, index.barriers[mark.team]);
    const at = dome ? { x: u.x + (aimed.x - u.x) * dome.t, sy: u.sy + (aimed.sy - u.sy) * dome.t } : aimed;
    const fall = Math.max(Math.round(SHELL_MIN_FLIGHT * MEYDAN.tickRate), flightOf(u, at));
    state.shells.push({ x: at.x, y: MID_Y + at.sy, sy: at.sy, fromX: u.x, fromY: MID_Y + u.sy, land: state.tick + fall, damage: blow, team: u.team, by: u.idx, dome: dome ? dome.w.idx : -1 });
    state.events.push({ kind: 'SHELL', by: u.idx, x: at.x, y: MID_Y + at.sy, flight: fall });
    return;
  }
  if (u.ship === 'LANCER') { lance(state, u, mark, blow, index, pendingBolts); return; }
  if (u.ship === 'COLOSSUS') { sweep(state, u, blow, index, pendingBolts); return; }
  if (u.ship === 'HOOK') {
    const caught = cableTakes(u, mark, index.visible[mark.team]), out = flightOf(u, caught);
    loose(u, caught, state.tick + out, blow, false, pendingBolts, false);
    pendingBolts[pendingBolts.length - 1]!.cable = true;
    state.events.push({ kind: 'SHOT', by: u.idx, to: caught.idx, flight: out });
    return;
  }
  const wall = wallFor(u, mark, index.barriers[mark.team]);
  if (wall) {
    const stop = flightOf(u, wall), w = wall.by;
    // a blow a dome stops ends on it: nothing round its ship under the dome is cleaved, shredded or struck
    loose(u, w, state.tick + stop, blow, true, pendingBolts, w.dome === 0);
    if (w.dome > 0) pendingBolts[pendingBolts.length - 1]!.edge = { dx: wall.x - w.x, dsy: wall.sy - w.sy };
    state.events.push({ kind: 'SHOT', by: u.idx, to: w.idx, flight: stop });
    state.events.push({ kind: 'BLOCK', by: u.idx, to: w.idx, meant: mark.idx, flight: stop, x: wall.x, y: MID_Y + wall.sy });
    return;
  }
  loose(u, mark, state.tick + flight, blow, false, pendingBolts, true);
  state.events.push({ kind: 'SHOT', by: u.idx, to: mark.idx, flight });
}

function lance(state: FieldState, u: FieldShip, mark: FieldShip, blow: number, index: TickIndex, pendingBolts: FieldBolt[]): void {
  const len = centreGap(u, mark) || 1;
  const dx = (mark.x - u.x) / len, dy = (mark.sy - u.sy) / len;
  const reach = u.range + u.radius + LANCE.past;
  const through = lanceThrough(u, mark, index.visible[foeTeamOf(u.team)]);
  let left = blow;
  for (const v of through) {
    const stop = lanceStop(u, v, index.barriers[v.team]);
    loose(u, stop ?? v, state.tick + flightOf(u, v), left, stop !== undefined, pendingBolts, false);
    left *= LANCE.share;
  }
  const endX = u.x + dx * reach, endSy = u.sy + dy * reach;
  state.events.push({ kind: 'LANCE', by: u.idx, to: mark.idx, x: endX, y: MID_Y + endSy, flight: flightOf(u, { x: endX, sy: endSy }), through: through.map((v) => v.idx) });
}

/**
 * A Colossus's beam: it sweeps its arc round the nose from the field's low `x` to the high (alike for both sides) and
 * comes on each foe there once, as it passes; like a lance it runs through hulls and barriers, but ends on a Mirror.
 */
function sweep(state: FieldState, u: FieldShip, blow: number, index: TickIndex, pendingBolts: FieldBolt[]): void {
  const ticks = Math.round(SWEEP.seconds * MEYDAN.tickRate), way = u.team === 'ATTACK' ? 1 : -1;
  for (const { v, off } of sweptBy(u, u.face, index.visible[foeTeamOf(u.team)])) {
    const stop = lanceStop(u, v, index.barriers[v.team]);
    loose(u, stop ?? v, state.tick + 1 + Math.round((0.5 + (way * off) / SWEEP.arc) * ticks), blow, stop !== undefined, pendingBolts, false);
  }
  state.events.push({ kind: 'SWEEP', by: u.idx, face: u.face, reach: u.range + u.radius + SWEEP.past, ticks });
}

/** A foe is in the arc a Colossus's beam would sweep now; every other gun fires whichever way it faces. */
const bears = (u: FieldShip, o: FieldShip): boolean =>
  u.ship !== 'COLOSSUS' || Math.abs(wrapAngle(detAtan2(o.sy - u.sy, o.x - u.x) - u.face)) <= SWEEP.arc / 2;

/** A Mirror sends a far gun's straight shot back at it: a shot like any other, a barrier on its way stops it; it goes back once. */
function sendBack(state: FieldState, index: TickIndex, mirror: FieldShip, gun: FieldShip, blow: number): FieldBolt {
  const wall = wallFor(mirror, gun, index.barriers[gun.team]), to = wall ? wall.by : gun;
  const flight = Math.max(1, Math.round((centreGap(mirror, wall ?? gun) / gun.fly) * MEYDAN.tickRate));
  const carried = blow * MIRROR.share, toll = tollOf(mirror, to, carried, wall !== undefined);
  to.incomingDmg += toll;
  state.events.push({ kind: 'REFLECT', by: mirror.idx, to: to.idx, flight });
  return { by: mirror.idx, to: to.idx, land: state.tick + flight, blow: carried, blocked: wall !== undefined, toll, cleaveTargets: 1, cleaveRadius: 0, shred: 0, shredTicks: 0, hop: true };
}

/** The way each ship on a cable is dragged this tick (tiles a second), read before any ship moves: straight at its Hook. */
function towing(state: FieldState): Map<number, { vx: number; vy: number }> {
  const out = new Map<number, { vx: number; vy: number }>();
  for (const c of state.cables) {
    const by = state.ships[c.by]!, to = state.ships[c.to]!, d = Math.max(1e-6, centreGap(by, to));
    // drawn up to the Hook it is held there while the cable lasts
    const pull = gapOf(by, to) > CABLE.slack ? CABLE.pull[SHIPS[to.ship].armourClass] : 0;
    out.set(c.to, { vx: ((by.x - to.x) / d) * pull, vy: ((by.sy - to.sy) / d) * pull });
  }
  return out;
}

function mendBarrier(state: FieldState, w: FieldShip): void {
  const clock = barrierClock(w.dome);
  if (w.down > 0) {
    if (--w.down === 0) { w.barrier = w.barrierMax * clock.raised; w.calm = 0; state.events.push({ kind: 'RAISE', to: w.idx }); }
    return;
  }
  if (++w.calm >= clock.calmSeconds * MEYDAN.tickRate) w.barrier = Math.min(w.barrierMax, w.barrier + clock.mendPerSecond * DT);
}

/**
 * A Ricochet: from the hull `from` its shot landed on, to the nearest seen foe beside it. It is a shot like any other: a
 * barrier on its way stops it. It hops once.
 */
function hopFrom(state: FieldState, index: TickIndex, by: FieldShip, from: FieldShip, blow: number): FieldBolt | undefined {
  let next: FieldShip | undefined, best = Infinity;
  for (const o of index.visible[from.team]) {
    if (o === from) continue;
    const d = centreGap(from, o);
    if (d > RICOCHET.radius || d > best + EPS_TIE) continue;
    if (!next || d < best - EPS_TIE || o.localId < next.localId) { next = o; best = d; }
  }
  if (!next) return undefined;
  const wall = wallFor(from, next, index.barriers[from.team]), to = wall ? wall.by : next;
  const flight = Math.max(1, Math.round((centreGap(from, wall ?? next) / by.fly) * MEYDAN.tickRate));
  const carried = (blow * by.ricochetPct) / 100, toll = tollOf(by, to, carried, wall !== undefined);
  to.incomingDmg += toll;
  state.events.push({ kind: 'RICOCHET', by: by.idx, from: from.idx, to: to.idx, flight });
  return { by: by.idx, to: to.idx, land: state.tick + flight, blow: carried, blocked: wall !== undefined, toll, cleaveTargets: 1, cleaveRadius: 0, shred: 0, shredTicks: 0, hop: true };
}

/**
 * Tethered ships: of what each hull takes this tick, its share goes to its nearest linked partners, evenly, once. A
 * partner takes it on its barrier or dome while that stands, else on its hull.
 */
function shareHurt(state: FieldState, index: TickIndex, hurt: Float64Array, worn: Float64Array): void {
  const moved = new Float64Array(hurt.length);
  for (const team of ['ATTACK', 'DEFENSE'] as const) {
    const linked = index.alive[team].filter((u) => u.tetherPct > 0);
    for (const u of linked) {
      const took = hurt[u.idx]!;
      if (took <= 0) continue;
      const partners = linked.filter((o) => o !== u && centreGap(u, o) <= TETHER.radius)
        .sort((a, b) => { const d = centreGap(u, a) - centreGap(u, b); return Math.abs(d) > EPS_TIE ? d : a.localId - b.localId; })
        .slice(0, TETHER.partners);
      if (partners.length === 0) continue;
      const away = (took * u.tetherPct) / 100;
      moved[u.idx]! -= away;
      for (const o of partners) {
        if (barrierUp(o)) { worn[o.idx]! += away / partners.length; o.calm = 0; }
        else moved[o.idx]! += away / partners.length;
        state.events.push({ kind: 'TETHER', from: u.idx, to: o.idx, amount: away / partners.length });
      }
    }
  }
  for (let i = 0; i < hurt.length; i++) hurt[i]! += moved[i]!;
}

/** Evade: straight away from what struck it (straight back when hurt through a tether), its aim let go. */
function leap(state: FieldState, u: FieldShip, from: FieldShip | undefined): void {
  const dx = from ? u.x - from.x : 0, dy = from ? u.sy - from.sy : 0, d = span(dx, dy);
  u.dashX = d > 1e-6 ? dx / d : 0;
  u.dashSy = d > 1e-6 ? dy / d : u.team === 'ATTACK' ? 1 : -1;
  u.dash = Math.round(EVADE.seconds * MEYDAN.tickRate);
  u.evadeAt = 0;
  if (u.aiming > 0) { letGo(state, u); u.cooldown = 0; }
  state.cables = state.cables.filter((c) => c.to !== u.idx);
  // what was flying at it strikes where it was
  state.bolts = state.bolts.filter((b) => b.to !== u.idx || b.blocked);
  u.incomingDmg = state.bolts.reduce((n, b) => n + (b.to === u.idx ? b.toll : 0), 0);
  state.events.push({ kind: 'EVADE', by: u.idx });
}

/** Whoever fell since the last tick loads the Avengers of its side near it: a pip a ship, a share for each of its bodies. */
function mourn(state: FieldState): void {
  for (const d of state.ships) {
    if (d.alive || d.mourned) continue;
    d.mourned = true;
    for (const u of state.ships) if (u.alive && u.team === d.team && u.avengePct > 0 && centreGap(u, d) <= AVENGE.radius) u.grief += 1 / bodiesOf(d.ship);
  }
}

/** Simultaneous damage resolution for all due shells & bolts this tick (zero order-dependent mirror bias). */
function resolveIncomingDamage(state: FieldState, index: TickIndex, blasts: readonly FieldShip[]): void {
  const n = state.ships.length;
  const hpDeltas = new Float64Array(n);
  const barDeltas = new Float64Array(n);
  const shredApply: { by: number; to: number; amt: number; ticks: number }[] = [];
  // domes an EMP reached this tick: popped whole, however full (owner K2: "EMP kubbeyi tek vuruşta patlatır")
  const popped = new Set<number>();
  // ships a pulse reached this tick: jammed once every blow has landed, as all else here
  const jams: FieldShip[] = [];
  const hops: FieldBolt[] = [];
  // the heaviest blow on each hull this tick, and who struck it: what a ship leaps away from
  const worst = new Float64Array(n), striker = new Int32Array(n).fill(-1);

  /** `dealt` comes on a hull: a plate swallows it whole, else the hull takes it. */
  const bite = (by: FieldShip, target: FieldShip, dealt: number): boolean => {
    if (target.plates > 0) {
      target.plates--;
      state.events.push({ kind: 'PLATE', by: by.idx, to: target.idx, left: target.plates });
      return false;
    }
    hpDeltas[target.idx]! += dealt;
    if (dealt > worst[target.idx]!) { worst[target.idx] = dealt; striker[target.idx] = by.idx; }
    state.events.push({ kind: 'HIT', by: by.idx, to: target.idx, amount: dealt });
    return true;
  };

  const queueHit = (by: FieldShip, target: FieldShip, blow: number, blocked: boolean): void => {
    const raw = blowOn(by, target, blow);
    // R2-F8: a shot seen stopped as it left never leaks to the hull even if the barrier broke mid-flight.
    if (blocked) {
      if (target.down === 0) {
        barDeltas[target.idx]! += raw;
        target.calm = 0;
      }
      return;
    }
    const { dealt, absorbed } = applyFlatArmor(raw, target);
    if (bite(by, target, dealt) && absorbed >= raw * 0.4 && absorbed > 0.5) {
      state.events.push({ kind: 'DEFLECT', by: by.idx, to: target.idx, absorbed });
    }
  };

  // 1. Bomber shells due this tick
  if (state.shells.length > 0) {
    const kept: FieldShell[] = [];
    for (const s of state.shells) {
      if (s.land > state.tick) { kept.push(s); continue; }
      const by = state.ships[s.by]!;
      // on a dome's edge the dome takes it once, as it takes a bolt; what stands under it takes nothing
      const dome = s.dome >= 0 ? state.ships[s.dome]! : undefined;
      if (dome?.alive) queueHit(by, dome, s.damage, true);
      for (const o of index.alive[foeTeamOf(s.team)]) {
        if (dome && span(o.x - dome.x, o.sy - dome.sy) <= dome.dome) continue;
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
      to.incomingDmg = Math.max(0, to.incomingDmg - b.toll);
      if (!to.alive) continue;
      queueHit(by, to, b.blow, b.blocked);
      if (by.ricochetPct > 0 && !b.blocked && !b.hop) {
        const hop = hopFrom(state, index, by, to, b.blow);
        if (hop) hops.push(hop);
      }
      if (b.blocked && !b.hop && to.ship === 'MIRROR' && to.down === 0 && by.alive && returnable(by.ship)) hops.push(sendBack(state, index, to, by, b.blow));
      if (b.cable && by.alive && !state.cables.some((c) => c.to === to.idx)) {
        const ticks = Math.round(CABLE.seconds * MEYDAN.tickRate);
        state.cables.push({ by: by.idx, to: to.idx, until: state.tick + ticks });
        state.events.push({ kind: 'HOOKED', by: by.idx, to: to.idx, ticks });
      }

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

      // a well or a pulse comes about where the shot lands: on its mark, or on the dome's edge that stopped it
      const at = b.edge ? { x: to.x + b.edge.dx, sy: to.sy + b.edge.dsy } : to;
      if (by.ship === 'VORTEX') {
        state.wells.push({ x: at.x, y: MID_Y + at.sy, sy: at.sy, until: state.tick + WELL.ticks, team: by.team, by: by.idx, crush: b.blow * WELL.crush });
        state.events.push({ kind: 'WELL', by: by.idx, x: at.x, y: MID_Y + at.sy });
      } else if (by.ship === 'EMP') {
        if (b.edge) popped.add(to.idx);
        for (const o of index.alive[foeTeamOf(by.team)]) {
          if (centreGap(o, at) > PULSE.radius) continue;
          jams.push(o);
          if (o.dome > 0) popped.add(o.idx);
          if (o.commander === 'HISAR' && o.barrier > 0) barDeltas[o.idx]! += b.blow * 2;
        }
        state.events.push({ kind: 'PULSE', by: by.idx, x: at.x, y: MID_Y + at.sy });
      }
    }
    state.bolts = [...kept, ...hops];
  }

  // Wells closing this tick strike what is still in them: no barrier stands between a ship and the well it is in.
  for (const w of state.wells) {
    if (w.until > state.tick) continue;
    for (const o of index.alive[foeTeamOf(w.team)]) if (span(o.x - w.x, o.sy - w.sy) <= WELL.radius) queueHit(state.ships[w.by]!, o, w.crush, false);
    state.events.push({ kind: 'CRUSH', by: w.by, x: w.x, y: MID_Y + w.sy });
  }
  state.wells = state.wells.filter((w) => w.until > state.tick);

  // 3. Apply armor shred AoE (`SHRED_RADIUS`, so a Shredder cracks a clustered armoured front line)
  for (const sh of shredApply) {
    const center = state.ships[sh.to]!;
    for (const o of index.alive[center.team]) {
      if (span(o.x - center.x, o.sy - center.sy) <= SHRED_RADIUS) {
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
      bite(d, o, dealt);
    }
    state.events.push({ kind: 'SHRAPNEL', by: d.idx, x: d.x, y: MID_Y + d.sy, radius: DEATH_BLAST.radius });
    d.deathBlast = 0;
  }

  // 4. Commit all barrier & hull deltas and jams simultaneously
  for (const o of jams) o.jammed = PULSE.ticks;
  shareHurt(state, index, hpDeltas, barDeltas);
  for (const u of state.ships) {
    if (!u.alive) continue;
    const bd = barDeltas[u.idx]!;
    if ((bd > 0 || popped.has(u.idx)) && u.down === 0 && u.barrierMax > 0) {
      u.barrier = popped.has(u.idx) ? 0 : u.barrier - bd;
      if (u.barrier <= 0) {
        u.barrier = 0;
        u.down = Math.round(barrierClock(u.dome).downSeconds * MEYDAN.tickRate);
        state.events.push({ kind: 'OVERLOAD', to: u.idx });
      }
    }
    const hd = hpDeltas[u.idx]!;
    if (hd > 0) {
      u.hp -= hd;
      if (u.hp <= 0) fall(state, u);
      else if (u.evadeAt > 0 && u.hp < (u.maxHp * u.evadeAt) / 100) leap(state, u, state.ships[striker[u.idx]!]);
    }
  }
}

const healFatigue = (tick: number): number => mendFatigue(tick / MEYDAN.tickRate);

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

/**
 * Where a ship heads; `hold`: it stays where it is; `by`: a ship it keeps station on (it matches that ship's way);
 * `pace`: the share of its speed it goes at.
 */
interface Goal { x: number; sy: number; hold: boolean; by?: FieldShip; pace?: number }
interface GoalCtx { state: FieldState; u: FieldShip; index: TickIndex; mark: FieldShip | undefined; here: Goal }

/**
 * Where a ship wants to be this tick. Two layers: while its group advances (it has not yet met the foe) the front,
 * the escorts and the guns move with it; after that each kind of ship follows its own goal in `ROLE_GOAL`.
 */
function goalOf(state: FieldState, u: FieldShip, index: TickIndex): Goal {
  const here = { x: u.x, sy: u.sy, hold: true };
  const mark = u.target >= 0 ? state.ships[u.target] : undefined;
  const pressed = u.move === 'KITE' && mark?.alive === true && gapOf(u, mark) < u.near;
  const group = marching(state, u);
  if (group && !pressed && (u.move === 'CHARGE' || u.move === 'ESCORT' || u.move === 'KITE')) {
    if (u.move === 'KITE' && mark?.alive && gapOf(u, mark) <= u.range * 0.92) return here;
    if (group.dx === 0 && group.dy === 0) return here;
    return { x: u.x + group.dx * STRIDE, sy: u.sy + group.dy * STRIDE, hold: false };
  }
  return ROLE_GOAL[u.move]({ state, u, index, mark, here });
}

/** Each kind of ship's own goal once it fights: a new kind of ship is one new entry here. */
const ROLE_GOAL: Readonly<Record<Move, (c: GoalCtx) => Goal>> = {
  CHARGE: (c) => screenAcross(c) ?? approach(c),
  KITE: (c) => backOff(c) ?? approach(c),
  FLANK: (c) => wayRound(c.u) ?? swingRound(c) ?? approach(c),
  SUPPORT: ({ state, u, here }) => {
    // its patient, or the ship it stands by: its side's commander chose (mind/commander.ts)
    const w = u.target >= 0 ? state.ships[u.target] : undefined;
    if (!w?.alive || w.team !== u.team) return here;
    if (gapOf(u, w) <= u.range * 0.85) return here;
    const round = wayRound(u);
    if (round) return round;
    const back = u.team === 'ATTACK' ? 1 : -1;
    return { x: w.x, sy: w.sy + back * (w.radius + u.radius + 1.2), hold: false };
  },
  ESCORT: ({ state, u, mark, here }) => {
    const w = u.ward >= 0 ? state.ships[u.ward] : undefined;
    if (!w?.alive) return mark?.alive ? { x: mark.x, sy: mark.sy, hold: gapOf(u, mark) <= u.range } : here;
    // at its post (mind/commander.ts guard: where its dome takes the most under it), keeping station on its ward as it moves
    return { x: w.x + u.postX, sy: w.sy + u.postSy, hold: false, by: w };
  },
};

/** A Shield stands this far off the hull of the ship it screens, across the far fire. */
const SCREEN_GAP = 0.3;

/**
 * The way the far fire comes on the ship a Shield screens (`mind/commander.ts` `screen`): from the far guns striking it
 * now, else from those that could (a lull between their picks); none: it screens no ship.
 */
function screenSide(state: FieldState, u: FieldShip): { x: number; sy: number } | undefined {
  const w = hasFront(u) && u.ward >= 0 ? state.ships[u.ward] : undefined;
  if (!w?.alive || w.team !== u.team) return undefined;
  const stops = screensFrom(u);
  const striking = (f: FieldShip): boolean => stops(f) && f.target === w.idx && gapOf(f, w) <= f.range + STRIKE_SLACK;
  return threatSide(state, w, MEYDAN.tickRate, striking) ?? threatSide(state, w, MEYDAN.tickRate, stops);
}

/**
 * A Shield screening a ship stands against its hull across the far guns' fire on it, keeping station on it: every
 * line from those guns to the ship runs through its barrier (null: it screens none, or no far gun is in sight).
 */
function screenAcross({ state, u }: GoalCtx): Goal | null {
  const side = screenSide(state, u);
  if (!side) return null;
  const round = wayRound(u);
  if (round) return round;
  const w = state.ships[u.ward]!;
  const reach = w.radius + u.radius + SCREEN_GAP;
  return { x: w.x + side.x * reach, sy: w.sy + side.sy * reach, hold: false, by: w };
}

/** The way round its own side, for a ship it holds up (mind/crowd.ts; null: it is not, or nowhere is better). */
const wayRound = (u: FieldShip): Goal | null =>
  u.queued && (u.wayX !== 0 || u.waySy !== 0) ? { x: u.x + u.wayX * STRIDE, sy: u.sy + u.waySy * STRIDE, hold: false } : null;

/** Close to firing range of the mark; a ship of many bodies comes at a heavy mark from its side. */
function approach({ u, mark, here }: GoalCtx): Goal {
  if (!mark?.alive) return here;
  if (gapOf(u, mark) <= u.range * STOP) return u.pressed ? { x: mark.x, sy: mark.sy, hold: false, pace: PRESS_PACE } : here;
  if (u.queued) return wayRound(u) ?? here;
  if (bodiesOf(u.ship) > 1 && RANK[mark.ship] >= 1 && Math.abs(u.sy - mark.sy) > 4) {
    const side = u.x < MID ? -1 : 1;
    return { x: Math.min(MEYDAN.width - 2, Math.max(2, mark.x + side * 4.5)), sy: mark.sy, hold: false };
  }
  return { x: mark.x, sy: mark.sy, hold: false };
}


/** A gun pressed inside its near band backs off in the charge's first seconds (null: it does not). */
function backOff({ state, u, mark }: GoalCtx): Goal | null {
  if (!mark?.alive || gapOf(u, mark) >= u.near || state.tick >= MEYDAN.chargeSeconds * MEYDAN.tickRate) return null;
  const d = Math.max(1e-6, span(u.x - mark.x, u.sy - mark.sy));
  const away = { x: u.x + ((u.x - mark.x) / d) * 2.2, sy: u.sy + ((u.sy - mark.sy) / d) * 2.2, hold: false };
  // Backing off stops short of the far ends: pinned to a wall a gun has nowhere left to go; it stands and fires on its
  // stop line, and steps back onto it when its own ships crowd it past.
  const room = MID_Y - u.radius - KITE_WALL;
  if (Math.abs(away.sy) <= room) return away;
  return Math.abs(u.sy) < room ? { x: away.x, sy: Math.sign(away.sy) * room, hold: false } : { x: u.x, sy: Math.sign(u.sy) * room, hold: false };
}

/** A flanker's first leg: round the open end of the foe line level with its mark (null: it goes straight in). */
function swingRound({ index, u, mark }: GoalCtx): Goal | null {
  if (!mark?.alive || u.leg !== 0) return null;
  // Drawn by Hisar it comes straight on: round the end of the line the two walked past each other (measured 2026-12-30).
  if (u.commander && mark.commander === 'HISAR') return null;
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
/** A gun moving up for those behind it goes at this share of its speed. */
const PRESS_PACE = 0.45;

/** Every ship's place and way as the tick's moves begin, and the ships in each `CELL` of the field: all steer by these. */
interface Start { x: Float64Array; sy: Float64Array; vx: Float64Array; vy: Float64Array; cells: Cells }
function startOf(state: FieldState): Start {
  const n = state.ships.length;
  const start = { x: new Float64Array(n), sy: new Float64Array(n), vx: new Float64Array(n), vy: new Float64Array(n), cells: fillCells(newCells(state), state) };
  // a plain loop: `Float64Array.from` with a function took an eighth of a drone battle's time
  for (const u of state.ships) { start.x[u.idx] = u.x; start.sy[u.idx] = u.sy; start.vx[u.idx] = u.vx; start.vy[u.idx] = u.vy; }
  return start;
}

/** A ship closes on a hull of its own side no faster than would use up the room between them in this many seconds. */
const BRAKE = 0.22;
/** The ships near the one that brakes; more than ever stand within two cells of it. */
const near = new Int32Array(96);
/**
 * A ship does not fly into its own side (owner 2026-12-25): of its speed towards each hull near it, it keeps what the
 * room between them allows, and slides along the hull with the rest. Foes meet hull to hull (`settle`). A Guardian does
 * not brake: its post lies among its ships. Nor does a ship brake for its own screen, which moves on as it does.
 */
function brake(state: FieldState, u: FieldShip, start: Start): void {
  const wanted = span(u.vx, u.vy);
  if (wanted < 1e-3) return;
  const x = start.x[u.idx]!, sy = start.sy[u.idx]!, { cols, rows, head, next } = start.cells;
  const cx = colOf(x, cols), cy = rowOf(sy, rows);
  let n = 0;
  for (let r = Math.max(0, cy - 1); r <= Math.min(rows - 1, cy + 1); r++) for (let c = Math.max(0, cx - 1); c <= Math.min(cols - 1, cx + 1); c++) {
    for (let j = head[r * cols + c]!; j >= 0; j = next[j]!) {
      const o = state.ships[j]!;
      if (o === u || o.team !== u.team || o.ward === u.idx || n === near.length) continue;
      // kept in the order of the fleet, so that both sides brake alike
      let k = n++;
      while (k > 0 && near[k - 1]! > j) { near[k] = near[k - 1]!; k--; }
      near[k] = j;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < n; k++) {
      const j = near[k]!, dx = start.x[j]! - x, dy = start.sy[j]! - sy, along = u.vx * dx + u.vy * dy;
      if (along <= 0) continue;
      const d = span(dx, dy);
      if (d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, mine = along / d, theirs = start.vx[j]! * nx + start.vy[j]! * ny;
      const over = mine - theirs - Math.max(0, d - (u.radius + state.ships[j]!.radius) * HULL_ROOM) / BRAKE;
      if (over <= 0) continue;
      // meeting head on, each gives way by its share of the speed they close at
      const cut = Math.min(mine, theirs < 0 ? (over * mine) / (mine - theirs) : over);
      u.vx -= nx * cut; u.vy -= ny * cut;
    }
    const left = span(u.vx, u.vy);
    if (left < 0.9 * wanted) u.crowded = CROWDED;
    if (pass === 0 && u.onWay && left > 0.1 * wanted && left < wanted) { u.vx *= wanted / left; u.vy *= wanted / left; }
  }
}

function steer(state: FieldState, u: FieldShip, goal: Goal, start: Start): void {
  if (u.dash > 0) {
    u.dash--;
    u.onWay = false;
    u.vx = (u.dashX * EVADE.tiles) / EVADE.seconds;
    u.vy = (u.dashSy * EVADE.tiles) / EVADE.seconds;
    u.x += u.vx * DT;
    u.sy += u.vy * DT;
    if (u.dash === 0) { u.vx = 0; u.vy = 0; }
    return;
  }
  let speed = u.speed * (goal.pace ?? 1);
  const group = u.move === 'SUPPORT' ? undefined : marching(state, u);
  if (group) speed = Math.min(speed, group.speed);
  if (u.team === 'ATTACK' && inZone(state, 'RAGE', u)) speed *= RAGE_SPEED;
  if (u.team === 'DEFENSE' && inZone(state, 'BLIGHT', u)) speed *= BLIGHT_SPEED;
  for (const w of state.wells) if (w.team !== u.team && span(u.x - w.x, u.sy - w.sy) <= WELL.radius) { speed *= 1 - WELL.slow; break; }
  const dx = goal.x - u.x, dy = goal.sy - u.sy;
  const d = span(dx, dy);
  u.onWay = !goal.hold && !goal.by;
  const want = goal.hold || d < 1e-6 ? 0 : speed * Math.min(1, d / ARRIVE);
  let wx = d < 1e-6 ? 0 : (dx / d) * want, wy = d < 1e-6 ? 0 : (dy / d) * want;
  // keeping station (Reynolds' offset pursuit): its anchor's way, and the rest of the road closed as it arrives
  if (goal.by) {
    wx += goal.by.vx; wy += goal.by.vy;
    const w = span(wx, wy);
    if (w > speed) { wx *= speed / w; wy *= speed / w; }
  }
  const k = Math.min(1, DT * GRIP);
  u.vx += (wx - u.vx) * k;
  u.vy += (wy - u.vy) * k;
  if (u.move !== 'ESCORT') brake(state, u, start);
  u.x += u.vx * DT;
  u.sy += u.vy * DT;
  for (const w of state.wells) {
    if (w.team === u.team) continue;
    const ex = w.x - u.x, ey = w.sy - u.sy, e = span(ex, ey);
    if (e <= WELL.radius && e > 0.2) { u.x += (ex / e) * WELL.pull * DT; u.sy += (ey / e) * WELL.pull * DT; }
  }
}

/** A nose on its target stays on it this far past firing range (a ship on the edge of reach does not swing to and fro). */
export const AIM_SLACK = 1.5;
/** How much faster a turning nose may turn each tick, a share of `turnRate` (Endless Sky's turn damping, ×2 for 30 Hz). */
const SPIN_UP = 0.05;


/**
 * The nose turns to where it wants to look (`desiredFace`). It has weight
 * (Endless Sky, AI.cpp "Avoid turn jitter"): a nose that turns back, or wants to turn faster, speeds up `SPIN_UP` a tick
 * from where it was instead of snapping, so a small doubt shows as a stillness, never as a twitch.
 */
function turnNose(state: FieldState, u: FieldShip): void {
  // a Shield screening a ship holds its barrier into the fire it screens (plan §5.7)
  const fire = screenSide(state, u);
  const desired = fire ? detAtan2(fire.sy, fire.x) : desiredFace(u, u.target >= 0 ? state.ships[u.target] : undefined);
  const step = u.turnRate * DT;
  const want = step > 0 ? wrapAngle(desired - u.face) / step : 0;
  const last = Math.abs(u.spin), wanted = Math.abs(want);
  const turned = last > 0 && Math.sign(u.spin) !== Math.sign(want);
  let spin: number;
  if (last > 0 && wanted > 0 && (turned || (last < 1 && wanted > last))) spin = Math.sign(want) * ((turned ? 0 : last) + Math.min(SPIN_UP, wanted));
  else spin = Math.max(-1, Math.min(1, want));
  u.spin = spin;
  u.face += spin * step;
}

/** A nose at rest stays within this of its mark, in radians. */
const LOOK_REST = 0.35;
/** As far as a ship flies while its nose turns half round. */
const noseBand = (u: FieldShip): number => (u.speed * Math.PI) / u.turnRate;

/**
 * Where the nose wants to look (plan §5.7): along its flight, at its mark, or between the two by weight — never a
 * choice between two looks that a hair more way or distance would flip. The mark weighs in full from reach out to
 * `AIM_SLACK` past it, and less over a `noseBand` beyond, so that the nose is on its mark as the ship comes into reach.
 * That is on a way of its own (`onWay`); holding or keeping station it looks at its mark wherever it is (Starsector: in
 * a fight a ship faces its foe as it moves about, and turns along its way to travel), and with no mark keeps its look.
 * Held up by its own side (`crowded`) it looks at its mark too. There, and in reach of its mark, a
 * closing gun's marks change often: a nose within `LOOK_REST` of its mark rests.
 */
export function desiredFace(u: FieldShip, t: FieldShip | undefined): number {
  const flight = span(u.vx, u.vy) > 1e-9 ? detAtan2(u.vy, u.vx) : u.face;
  if (!t?.alive) return u.onWay ? flight : u.face;
  const bearing = detAtan2(t.sy - u.sy, t.x - u.x);
  const rests = u.crowded > 0 || (u.move === 'CHARGE' && gapOf(u, t) <= u.range);
  if (rests && Math.abs(wrapAngle(bearing - u.face)) < LOOK_REST) return u.face;
  if (!u.onWay || u.crowded > 0) return bearing;
  const past = gapOf(u, t) - u.range - AIM_SLACK;
  const near = past <= 0 ? 1 : Math.max(0, 1 - past / noseBand(u));
  return flight + near * wrapAngle(bearing - flight);
}

const CELL = 4;
const colOf = (x: number, cols: number): number => Math.min(cols - 1, Math.max(0, Math.floor(x / CELL)));
const rowOf = (sy: number, rows: number): number => Math.min(rows - 1, Math.max(0, Math.floor((sy + MID_Y) / CELL)));
/** The living ships in each `CELL` of the field: `head` its first, `next` the one after each; -1: no more. */
interface Cells { cols: number; rows: number; head: Int32Array; next: Int32Array }
const newCells = (state: FieldState): Cells => {
  const cols = Math.ceil(MEYDAN.width / CELL) + 1, rows = Math.ceil(MEYDAN.depth / CELL) + 1;
  return { cols, rows, head: new Int32Array(cols * rows), next: new Int32Array(state.ships.length) };
};
function fillCells(cells: Cells, state: FieldState): Cells {
  const { cols, rows, head, next } = cells;
  head.fill(-1);
  for (const u of state.ships) {
    if (!u.alive) continue;
    const c = rowOf(u.sy, rows) * cols + colOf(u.x, cols);
    next[u.idx] = head[c]!;
    head[c] = u.idx;
  }
  return cells;
}
/** A ship all but stopped stands firmer in a crowd (`settle`). */
const still = (u: FieldShip): boolean => u.vx * u.vx + u.vy * u.vy < 0.04;
function settle(state: FieldState): void {
  const cells = newCells(state), { cols, rows, head, next } = cells;
  const push = new Float64Array(state.ships.length * 2);
  for (let pass = 0; pass < 3; pass++) {
    fillCells(cells, state);
    push.fill(0);
    let met = false;
    for (const a of state.ships) {
      if (!a.alive) continue;
      const cx = colOf(a.x, cols), cy = rowOf(a.sy, rows);
      for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++) {
        for (let x = Math.max(0, cx - 1); x <= Math.min(cols - 1, cx + 1); x++) {
          for (let j = head[y * cols + x]!; j >= 0; j = next[j]!) {
            if (j <= a.idx) continue;
            const b = state.ships[j]!;
            const room = a.radius + b.radius + (a.team === b.team ? 0 : STANDOFF);
            let dx = b.x - a.x, dy = b.sy - a.sy;
            let d = span(dx, dy);
            if (d >= room) continue;
            met = true;
            if (d < 1e-6) {
              const pairKey = Math.min(a.localId, b.localId) * 131 + Math.max(a.localId, b.localId);
              dx = chance(state.seed, pairKey, pass) * 2 - 1;
              dy = (a.team === 'ATTACK' ? -1 : 1) * (1 - Math.abs(dx));
              d = span(dx, dy) || 1;
            }
            const over = room - Math.min(d, room);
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
    if (!met && pass > 0) return;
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
    if (z.capsule === 'MEND' || z.capsule === 'FIELD_MEND') {
      const rate = capsuleHeal(z.capsule, state) / 100 / MEYDAN.tickRate;
      for (const u of state.ships) if (u.team === 'ATTACK' && inside(u)) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * rate);
    } else if (z.capsule === 'BLIGHT') {
      const rate = (CAPSULES.BLIGHT.damagePctPerSecond ?? 0) / 100 / MEYDAN.tickRate;
      for (const u of state.ships) {
        if (u.team !== 'DEFENSE' || !inside(u)) continue;
        u.hp -= u.maxHp * rate;
        if (u.hp <= 0) fall(state, u);
      }
    } else if (z.capsule === 'PLASMA' && z.boltsLeft > 0 && state.tick >= z.nextBolt) {
      const share = (CAPSULES.PLASMA.boltMaxHpPct ?? 0) / 100;
      for (const u of state.ships) {
        if (u.team !== 'DEFENSE' || !inside(u)) continue;
        const mult = u.commander ? COMMANDER_HULL_SPECS[u.commander].plasmaShare : 1;
        u.hp -= u.maxHp * share * mult;
        if (u.hp <= 0) fall(state, u);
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
  for (const u of state.ships) if (u.alive && u.team === 'ATTACK' && takesOrders(u.ship) && ships.includes(u.fleetIdx)) u.focus = [...foes];
}

export function stepField(state: FieldState): void {
  state.events = [];
  if (state.finished) return;
  syncInternalY(state);
  if (end(state)) return;

  const blasts = state.ships.filter((u) => !u.alive && u.deathBlast > 0);
  actZones(state);
  const preIndex = buildTickIndex(state);
  resolveIncomingDamage(state, preIndex, blasts);
  mourn(state);
  if (state.cables.length > 0) {
    state.cables = state.cables.filter((c) => {
      const by = state.ships[c.by]!, to = state.ships[c.to]!;
      return by.alive && to.alive && c.until > state.tick;
    });
  }

  // Every ship's clocks run down before anything reads the field this tick, so every mind — the commanders, the drone
  // locks, each gun — reads the same field whatever its place in the order (mirror symmetry): a barrier raised, a jam
  // or a cloak run out this tick is seen alike by all.
  const comesReady = state.ships.map((u) => {
    if (!u.alive) return false;
    // its gun comes ready this tick: the moment a gun with a job picks its next mark
    const ready = u.cooldown === 1;
    if (u.cooldown > 0) u.cooldown--;
    if (u.jammed > 0) u.jammed--;
    if (u.stealth > 0) u.stealth--;
    if (u.shredTicks > 0 && --u.shredTicks === 0) u.shredded = 0;
    if (u.barrierMax > 0 && !u.commander) mendBarrier(state, u);
    return ready;
  });

  const index = buildTickIndex(state);
  advance(state, index);
  if (state.tick % COMMAND_TICKS === 0) {
    command(state, 'ATTACK', MEYDAN.tickRate);
    command(state, 'DEFENSE', MEYDAN.tickRate);
  }

  const locks = { ATTACK: swarmLocks(state, 'ATTACK'), DEFENSE: swarmLocks(state, 'DEFENSE') };
  const sights = { ATTACK: sightOf(state, 'ATTACK', index), DEFENSE: sightOf(state, 'DEFENSE', index) };
  // Every ship picks its mark, then every ship picks where to go: a ship's place may read the others' marks (a Shield
  // stands across the far guns striking its ship), and both sides read this tick's marks alike (mirror symmetry).
  for (const u of state.ships) {
    if (!u.alive || u.move === 'SUPPORT' || u.aiming > 0) continue;
    const c = choose(state, u, index, locks[u.team], sights[u.team], comesReady[u.idx]!);
    note(state, u, 'TARGET', u.target, c.idx, c.why);
    u.drawnOff = c.meant ?? -1;
    u.target = c.idx;
  }
  if (state.tick % CROWD_TICKS === 0) { crowd(state, 'ATTACK'); crowd(state, 'DEFENSE'); }
  const goals: (Goal | null)[] = state.ships.map((u) => (u.alive ? goalOf(state, u, index) : null));

  // 2-pass movement -> nose turn so both sides observe identical positions before aiming/blocking.
  const start = startOf(state);
  const tows = towing(state);
  for (const u of state.ships) {
    const goal = goals[u.idx], tow = tows.get(u.idx);
    if (u.crowded > 0) u.crowded--;
    if (tow && u.alive) {
      // on a cable it goes where it is dragged; its gun is its own
      u.onWay = false;
      u.vx = tow.vx; u.vy = tow.vy;
      u.x += u.vx * DT; u.sy += u.vy * DT;
    } else if (goal) steer(state, u, goal, start);
    else u.onWay = false;
  }
  for (const u of state.ships) if (u.alive) turnNose(state, u);

  // Actions: fire into pendingBolts buffer, mend into healDeltas buffer.
  const postIndex = buildTickIndex(state);
  const pendingBolts: FieldBolt[] = [];
  const healDeltas = new Float64Array(state.ships.length);
  const healEvents: { by: number; to: number; amount: number }[] = [];
  const fatigue = healFatigue(state.tick);

  for (const u of state.ships) {
    if (!u.alive || u.dash > 0) continue;
    if (u.aiming > 0) {
      let mark = state.ships[u.aimAt];
      // a Colossus charges for whoever stands in its arc: its mark gone or done for, the beam goes on for another there
      if (u.ship === 'COLOSSUS' && !(mark?.alive && sees(state, u, mark) && gapOf(u, mark) <= u.range + SWEEP.past && !finished(mark, true))) {
        mark = bestFor(u, postIndex.visible[foeTeamOf(u.team)], { admit: (o) => sees(state, u, o) && gapOf(u, o) <= u.range && bears(u, o) && !finished(o, true) });
      }
      // the mark gone, out of sight or reach, or finished by shots already flying: the aim is let go, the gun ready
      if (!mark?.alive || !sees(state, u, mark) || gapOf(u, mark) > u.range + 1.5 || finished(mark, true)) { letGo(state, u); u.cooldown = 0; continue; }
      if (--u.aiming === 0) { letGo(state, u); release(state, u, mark, postIndex, pendingBolts); }
      continue;
    }
    if (u.cooldown > 0) continue;
    const t = u.target >= 0 ? state.ships[u.target] : undefined;
    if (u.heal > 0) {
      const recipients = u.jammed === 0 ? mendLanding(u, t, postIndex.alive[u.team]) : [];
      if (recipients.length > 0) {
        u.cooldown = u.attackTicks;
        const amount = u.heal * fatigue;
        for (const o of recipients) {
          healDeltas[o.idx]! += amount;
          healEvents.push({ by: u.idx, to: o.idx, amount });
        }
      }
      continue;
    }
    if (!t?.alive) continue;
    // no shot at a ship the ledger already finishes (Zero-K's overkill prevention)
    if (t.team !== u.team && sees(state, u, t) && gapOf(u, t) <= u.range && !finished(t) && bears(u, t)) {
      aim(state, u, t, postIndex, pendingBolts);
    } else if ((u.focus.length > 0 || (u.queued && u.move !== 'KITE')) && u.stealth === 0 && gapOf(u, t) > u.range) {
      // On its way to the group the player named, or held up in its own crowd (owner 2026-12-25), it fires at the foe in its
      // reach it is soonest on (owner 2026-12-22): its mark and its way stay. A far gun keeps its shot for its mark, and a
      // cloaked ship holds its first strike.
      const near = bestFor(u, postIndex.visible[foeTeamOf(u.team)], { admit: (o) => sees(state, u, o) && gapOf(u, o) <= u.range && !finished(o) && bears(u, o) });
      if (near) aim(state, u, near, postIndex, pendingBolts);
    }
  }

  for (const b of pendingBolts) state.bolts.push(b);
  // A mend shows what it put back: menders on one ship share what fitted under its full hit points.
  const landed = new Float64Array(state.ships.length);
  for (const u of state.ships) {
    if (!u.alive) continue;
    const h = healDeltas[u.idx]!;
    if (h <= 0) continue;
    const put = Math.min(h, u.maxHp - u.hp);
    landed[u.idx] = put / h;
    u.hp += put;
  }
  for (const he of healEvents) state.events.push({ kind: 'HEAL', by: he.by, to: he.to, amount: he.amount * landed[he.to]! });

  settle(state);
  for (const u of state.ships) {
    const moved = span(u.x - start.x[u.idx]!, u.sy - start.sy[u.idx]!);
    // closing up for those behind it as it fires is no run
    if (u.runUpPct > 0 && u.onWay && !u.pressed) u.run = Math.min(RUN_UP.tiles, u.run + moved);
    const by = u.alive ? barrer(state, u, moved) : undefined;
    u.barred = by ? u.barred + 1 : 0;
    u.bar = by ? by.idx : -1;
  }
  syncPublicY(state);
  state.tick++;
  end(state);
}

/** A ship barred this long (`barred`) turns on the foe in its way. */
const BARRED_TICKS = MEYDAN.tickRate;
/** Getting on slower than this share of its pace, it is barred. */
const BARRED_PACE = 0.2;
/** A foe's hull this far past the standoff between foes still touches it. */
const BARRED_TOUCH = 0.25;
/** In its way: within 60° of the way it flies. */
const BARRED_AHEAD = 0.5;

/**
 * The foe that bars a ship's way this tick: on its own way to a mark out of its reach, it got on (`moved`, tiles this
 * tick) less than `BARRED_PACE` of its pace, a foe's hull touching it ahead — the nearest such, ties by `localId`.
 */
function barrer(state: FieldState, u: FieldShip, moved: number): FieldShip | undefined {
  const mark = u.target >= 0 ? state.ships[u.target] : undefined;
  if (!u.onWay || u.hitDamage <= 0 || !mark?.alive || mark.team === u.team || gapOf(u, mark) <= u.range) return undefined;
  const way = span(u.vx, u.vy);
  if (way < 1e-6 || moved >= BARRED_PACE * u.speed * DT) return undefined;
  let best: FieldShip | undefined, bestGap = Infinity;
  for (const o of state.ships) {
    if (!o.alive || o.team === u.team) continue;
    const g = gapOf(u, o), c = centreGap(u, o);
    if (g > STANDOFF + BARRED_TOUCH || c < 1e-6 || ((o.x - u.x) * u.vx + (o.sy - u.sy) * u.vy) / (c * way) < BARRED_AHEAD) continue;
    if (g < bestGap - EPS_TIE || (Math.abs(g - bestGap) <= EPS_TIE && o.localId < best!.localId)) { best = o; bestGap = g; }
  }
  return best;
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
    if (u.team !== team || u.commander !== undefined) continue;
    const bodies = state.ships.filter((x) => x.team === team && x.fleetIdx === u.fleetIdx);
    if (bodies[0] !== u) continue;
    const left = bodies.reduce((n, x) => n + (x.alive ? x.hp : 0), 0);
    const lostShare = 1 - left / (bodies.length * u.maxHp);
    out.push({ drop: u.fleetIdx, ship: u.ship, level: u.level, alive: bodies.some((x) => x.alive), hpLost: lostShare * shipLevelStats(u.ship, u.level).hp });
  }
  return out;
}
