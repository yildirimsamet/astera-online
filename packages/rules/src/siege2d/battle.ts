import type { CapsuleDrop, CapsuleDropRefusal, FleetShip } from './drops.js';
import { CANNOT_FIGHT, shipMaxHp } from '../base2d/army.js';
import { CAPSULE_TYPES, type CapsuleCounts } from '../base2d/capsules.js';
import { MEYDAN, createField, fieldOutcome, focusField, placeFits, stepField, throwCapsule, type FieldPlace, type FieldState, type Formation } from './field.js';
import { siegeResult, type SiegeResult } from './result.js';
import { hashSiege } from './hash.js';
import { SIEGE, createSiege } from './setup.js';
import type { SiegeLayoutItem, SiegeState } from './types.js';
import { bodiesOf, deployShip, stepSiege, surrender } from './units.js';
import { roomOf } from './ways.js';

/**
 * A RAID IN TWO PHASES (owner 2026-12-06, docs/meydan-kusatma-plani-2026-12-06.md §2). The attacker picks a side of
 * the base and lines its fleet up on the field outside it; the defender's home fleet meets it there in its saved
 * formation. Whoever is left of the attacker goes on from where it stands, in its line, over that edge (`ENTRY`) and
 * the siege begins: no walls,
 * no hangars opening, the towers and traps as before, and ships go for the building their commander points at.
 * One clock runs through all of it (`tick`), three minutes at most; the siege's own tick is the same clock.
 */
export type BaseSide = 'N' | 'E' | 'S' | 'W';
export const BASE_SIDES = ['N', 'E', 'S', 'W'] as const satisfies readonly BaseSide[];
/** How far off the base's edge the field begins. */
export const FIELD_GAP = 4;
/** The advance on the base: tiles a second, so the eye follows it (owner 2026-12-06), and its shortest and longest. */
export const ENTRY = { speed: 8, minTicks: 30, maxTicks: 300 } as const;

export interface BattlePlan { side: BaseSide; places: readonly FieldPlace[] }
/** Fleet ships (by their place in the fleet) told to strike a building (its layout id) from `tick` on. */
export interface OrderCommand { tick: number; ships: readonly number[]; building: string }
/**
 * Fleet ships (by their place in the fleet) told on the field to strike a group of the home fleet (by their places in it)
 * from `tick` on (owner 2026-12-15, docs/meydan-odak-emri-plani-2026-12-15.md).
 */
export interface FocusCommand { tick: number; ships: readonly number[]; foes: readonly number[] }
/** Focus orders one battle may hold, and the least time between two (owner 2026-12-15: decisions, not reflexes). */
export const FIELD_FOCUS_MAX = 3;
export const FIELD_FOCUS_GAP_S = 6;
export interface HeldShips { buildingId: string; ships: readonly FleetShip[] }

export interface BattleState {
  seed: number; side: BaseSide; fleet: readonly FleetShip[]; held: readonly HeldShips[];
  tick: number;
  phase: 'FIELD' | 'ENTRY' | 'SIEGE';
  field: FieldState;
  /** The siege, waiting until `siegeAt` (−1 until the field is decided). */
  siege: SiegeState;
  siegeAt: number;
  /** When the advance on the base began (−1 before). */
  entryAt: number;
  /** Where each fleet ship stood when the field ended (world tiles) and where it comes in (NaN: lost there). */
  entries: { fromX: number; fromY: number; x: number; y: number }[];
  orders: OrderCommand[];
  /** Focus orders not given yet (`focusShips`); one due after the field is over is dropped. */
  focuses: FocusCommand[];
  /** Capsules not thrown yet: on the field while the fleets fight there, else into the siege. */
  capsules: CapsuleDrop[];
  surrendered: boolean;
  finished: boolean;
}

const size = SIEGE.size;
/** Field (x across, y deep from the base) to base tiles. The south field lies below the base; the rest turn with it. */
export function fieldToWorld(side: BaseSide, x: number, y: number): { x: number; y: number } {
  const sx = (size - MEYDAN.width) / 2 + x, sy = size + FIELD_GAP + y;
  switch (side) {
    case 'S': return { x: sx, y: sy };
    case 'E': return { x: sy, y: size - sx };
    case 'N': return { x: size - sx, y: size - sy };
    default: return { x: size - sy, y: sx };
  }
}

/** Base tiles to that side's field (the inverse of `fieldToWorld`). */
export function worldToField(side: BaseSide, x: number, y: number): { x: number; y: number } {
  const [sx, sy] = side === 'S' ? [x, y] : side === 'E' ? [size - y, x] : side === 'N' ? [size - x, size - y] : [y, size - x];
  return { x: sx - (size - MEYDAN.width) / 2, y: sy - size - FIELD_GAP };
}
const onField = (p: { x: number; y: number }): boolean => p.x >= 0 && p.x <= MEYDAN.width && p.y >= 0 && p.y <= MEYDAN.depth;
/** Where a capsule may go: the base, or the field of the side the attacker chose. */
export function onBattleGround(side: BaseSide, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return (x >= 0 && y >= 0 && x < size && y < size) || onField(worldToField(side, x, y));
}

/**
 * Where a ship that stood at field (x, y) comes in: inside the edge strip, the front of the line deepest. `front` is
 * the field depth of the fleet's foremost ship and `per` how much inside depth a tile of field depth keeps.
 */
function entryOf(x: number, y: number, front: number, per: number): { x: number; y: number } {
  // 3.4 tiles in for the foremost, 1 at the least: the line keeps its order and its depth, squeezed into the strip.
  const inside = Math.min(3.4, Math.max(1, 3.4 - (y - front) * per));
  return { x: Math.min(size - 1, Math.max(1, (size - MEYDAN.width) / 2 + x)), y: size - inside };
}

/** Half the room a ship takes coming in: a many-bodied ship's drones land on a ring round it (`dropPlace`). */
const entryRoom = (ship: FleetShip['ship']): number => (bodiesOf(ship) > 1 ? 0.8 : 0) + roomOf(ship);
const ENTRY_STEP = 0.25;

/** How far in from the edge a ship may come when the strip has no room left for it (R2-F10). */
const ENTRY_DEEPEST = 8;

/**
 * The strip is three tiles deep and the line's depth is squeezed into it, so ships a row apart would land in one
 * another (owner 2026-12-07: "üst üste"). Front first, each takes the nearest spot with room for it, sideways or
 * further out, never ahead of a ship that was ahead of it, and never over a building or a wall (`solid`, R2-F10). With
 * no such spot it gives up its place in the line before its room: anywhere free on the strip, then further in.
 */
function spreadEntries(spots: readonly ({ x: number; y: number; room: number; from: number } | null)[], solid: (x: number, y: number, room: number) => boolean): void {
  const done: { x: number; y: number; room: number; from: number }[] = [];
  const queue = spots.filter((p) => p !== null).sort((a, z) => a.from - z.from);
  for (const p of queue) {
    // Behind whoever was ahead of it, by a little if that one was a tile or more ahead (the line keeps its depth).
    let least = p.y;
    for (const o of done) if (o.from < p.from - 0.01) least = Math.max(least, o.y + (o.from < p.from - 1 ? 0.01 : 0));
    const fits = (x: number, y: number): boolean => !solid(x, y, p.room)
      && done.every((o) => (x - o.x) * (x - o.x) + (y - o.y) * (y - o.y) >= (p.room + o.room) * (p.room + o.room));
    if (p.y >= least && fits(p.x, p.y)) {
      done.push(p);
      continue;
    }
    const nearest = (from: number): { x: number; y: number } | null => {
      let best: { x: number; y: number } | null = null, bestD = Infinity;
      for (let y = from; y <= size - 1 + 1e-9; y += ENTRY_STEP) {
        for (let x = 1; x <= size - 1 + 1e-9; x += ENTRY_STEP) {
          const d = (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y);
          if (d >= bestD || !fits(x, y)) continue;
          best = { x, y };
          bestD = d;
        }
      }
      return best;
    };
    const best = nearest(least) ?? nearest(size - 3.4) ?? nearest(size - ENTRY_DEEPEST);
    if (best) Object.assign(p, best);
    done.push(p);
  }
}

/** Tiles a ship may not come in over: under any standing building (a hidden one too) or a wall. */
function solidOf(siege: SiegeState, side: BaseSide): (x: number, y: number, room: number) => boolean {
  const solid = new Uint8Array(size * size);
  for (const b of siege.buildings) {
    if (!b.alive) continue;
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) solid[y * size + x] = 1;
  }
  for (let i = 0; i < siege.walls.length; i++) if (siege.walls[i]! > 0) solid[i] = 1;
  // Does the ship's round room (centre turned to its side) touch a solid tile?
  return (x, y, room) => {
    const w = onSide(side, { x, y });
    for (let ty = Math.max(0, Math.floor(w.y - room)); ty <= Math.min(size - 1, Math.floor(w.y + room)); ty++) {
      for (let tx = Math.max(0, Math.floor(w.x - room)); tx <= Math.min(size - 1, Math.floor(w.x + room)); tx++) {
        if (solid[ty * size + tx] !== 1) continue;
        const nx = Math.max(tx, Math.min(w.x, tx + 1)) - w.x, ny = Math.max(ty, Math.min(w.y, ty + 1)) - w.y;
        if (nx * nx + ny * ny < room * room) return true;
      }
    }
    return false;
  };
}

/** A spot on the south strip, turned to the side the fleet comes in from. */
function onSide(side: BaseSide, s: { x: number; y: number }): { x: number; y: number } {
  switch (side) {
    case 'S': return s;
    case 'E': return { x: s.y, y: size - s.x };
    case 'N': return { x: size - s.x, y: size - s.y };
    default: return { x: size - s.y, y: s.x };
  }
}

export type PlanRefusal = 'BAD_PLAN';
export function validatePlan(plan: BattlePlan, fleet: readonly FleetShip[]): PlanRefusal | null {
  if (!BASE_SIDES.includes(plan.side) || plan.places.length !== fleet.length) return 'BAD_PLAN';
  // The line-up screen's rule (R2 S3): every room inside the strip, none on another, so no head start out of a stack.
  for (let k = 0; k < plan.places.length; k++) {
    const p = plan.places[k]!;
    if (!placeFits(fleet, plan.places.slice(0, k), k, p.x, p.y)) return 'BAD_PLAN';
  }
  return null;
}

/**
 * The battle rules in play (R2 S4). A stored raid replays only on the engine it was fought on, so every change to how a
 * battle plays is a new engine: the golden battles (test/siege2d-battle-golden.test.ts) hold their pins per engine.
 * v2.3: ships fly straight along their paths (2026-12-05). v3.0: the field, then the siege (meydan plan 2026-12-06).
 * v3.1: the field's own numbers, aimed and flying shots, ship sizes close together, least reach (2026-12-07).
 * v3.2: R2 F1–F10 and S3: one-step field, lances through barriers, the line-up rule on the server (2026-12-08).
 * v3.3: each side's deploy strip half again as deep (18 → 27, field 46 → 64), the advance up to 10 s (owner 2026-12-08).
 * v3.4: a formation's front stands 6 tiles behind its strip's front edge (owner 2026-12-09: not up at the edge).
 * v3.5: a Repair ship keeps its ward until it is whole, lost, out of reach or another is a quarter lower (owner 2026-12-09).
 * v3.6: foes keep a tile between hulls, not 1.2, so lines shove each other a fifth less (owner 2026-12-09 M6).
 * v3.7: rectangular buildings (owner 2026-12-11): the Fleet Hangar stands on 4 × 3 tiles, turned or not; a Guardian
 *       flies back only to the edge of its slack, so a neighbour's push no longer makes it shake.
 * v3.8: walls restored in the siege phase (owner 2026-12-13).
 */
export const BATTLE_ENGINE = 'v4.0.4';

export interface BattleInput {
  layout: readonly SiegeLayoutItem[]; seed: number; fleet: readonly FleetShip[]; plan: BattlePlan;
  held: readonly HeldShips[]; formation: Formation;
  silenced?: boolean; boosts?: Parameters<typeof createSiege>[0]['boosts'];
}

/** Exact-bit fingerprint of a battle (R2 D1): the field's every ship and bolt, then the siege's (hashSiege). */
export function hashBattle(state: BattleState): string {
  const view = new DataView(new ArrayBuffer(8));
  let h = 0x811c9dc5;
  const mix = (n: number): void => { h = Math.imul(h ^ n, 0x01000193); };
  const bits = (v: number): void => { view.setFloat64(0, v); mix(view.getUint32(0)); mix(view.getUint32(4)); };
  mix(state.tick); mix(state.siegeAt); mix(state.entryAt);
  const f = state.field;
  mix(f.tick);
  for (const u of f.ships) { bits(u.x); bits(u.y); bits(u.face); bits(u.hp); bits(u.barrier); mix(u.alive ? 1 : 0); mix(u.target); mix(u.cooldown); mix(u.aiming); }
  for (const b of f.bolts) { mix(b.by); mix(b.to); mix(b.land); bits(b.blow); mix(b.blocked ? 1 : 0); }
  for (const s of f.shells) { bits(s.x); bits(s.y); mix(s.land); }
  mix(Number.parseInt(hashSiege(state.siege), 16));
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function createBattle(input: BattleInput): BattleState {
  const defence = input.held.flatMap((h) => h.ships);
  const field = createField({ seed: input.seed, attack: { fleet: input.fleet, places: input.plan.places }, defence: { fleet: defence, formation: input.formation }, ...(input.boosts ? { boosts: input.boosts } : {}) });
  // The home fleet has had its fight on the field; walls stand in the siege (owner 2026-12-13).
  const siege = createSiege({
    layout: input.layout, seed: input.seed,
    ...(input.silenced ? { silenced: true } : {}), ...(input.boosts ? { boosts: input.boosts } : {}),
  });
  return {
    seed: input.seed, side: input.plan.side, fleet: input.fleet, held: input.held, tick: 0, phase: 'FIELD', field, siege,
    siegeAt: -1, entryAt: -1, entries: [], orders: [], focuses: [], capsules: [], surrendered: false, finished: false,
  };
}

export function orderShips(state: BattleState, order: OrderCommand): void {
  state.orders.push(order);
  state.orders.sort((a, b) => a.tick - b.tick);
}

export function focusShips(state: BattleState, order: FocusCommand): void {
  state.focuses.push(order);
  state.focuses.sort((a, b) => a.tick - b.tick);
}

/** Focus orders due now: given on the field while the fleets fight there, dropped once it is over. */
function focusDue(state: BattleState): void {
  while (state.focuses.length > 0 && state.focuses[0]!.tick <= state.tick) {
    const o = state.focuses.shift()!;
    if (state.phase === 'FIELD' && !state.field.finished) focusField(state.field, o.ships, o.foes);
  }
}

export function queueBattleCapsules(state: BattleState, drops: readonly CapsuleDrop[]): void {
  state.capsules.push(...drops);
  state.capsules.sort((a, b) => a.tick - b.tick);
}

/** Capsules due now: on the field while the fleets fight there (if thrown on it), into the siege otherwise. */
function throwDue(state: BattleState): void {
  while (state.capsules.length > 0 && state.capsules[0]!.tick <= state.tick) {
    const c = state.capsules.shift()!;
    const at = worldToField(state.side, c.x, c.y);
    if (state.phase === 'FIELD' && onField(at)) throwCapsule(state.field, c.capsule, at.x, at.y);
    else state.siege.pendingCapsules.push(c);
  }
}

export function surrenderBattle(state: BattleState): void {
  state.surrendered = true;
  surrender(state.siege);
}

/** The field is decided: who lives flies in; a fleet with nobody left ends the raid there. */
function leaveField(state: BattleState): void {
  const bodies = state.field.ships.filter((u) => u.team === 'ATTACK');
  const leads = state.fleet.map((_, k) => {
    const mine = bodies.filter((u) => u.fleetIdx === k);
    return { lead: mine.find((u) => u.alive) ?? mine[0]!, alive: mine.some((u) => u.alive) };
  });
  const depths = leads.filter((l) => l.alive).map((l) => l.lead.y);
  const front = Math.min(...depths), span = Math.max(...depths) - front;
  const per = span > 0 ? Math.min(0.35, 2.4 / span) : 0;
  const spots = leads.map(({ lead, alive }, k) => (alive ? { ...entryOf(lead.x, lead.y, front, per), room: entryRoom(state.fleet[k]!.ship), from: lead.y } : null));
  spreadEntries(spots, solidOf(state.siege, state.side));
  state.entries = leads.map(({ lead }, k) => {
    const from = fieldToWorld(state.side, lead.x, lead.y);
    const spot = spots[k];
    if (!spot) return { fromX: from.x, fromY: from.y, x: Number.NaN, y: Number.NaN };
    const to = onSide(state.side, spot);
    return { fromX: from.x, fromY: from.y, x: to.x, y: to.y };
  });
  // Only a fleet that won the field goes on: beaten there (a Repair left alive does not fight, R2-F3), or the three minutes ran out.
  if (state.field.winner !== 'ATTACK') { state.finished = true; return; }
  // As long as the furthest ship needs at the advance's speed.
  const far = Math.max(...state.entries.filter((e) => Number.isFinite(e.x)).map((e) => Math.sqrt((e.x - e.fromX) * (e.x - e.fromX) + (e.y - e.fromY) * (e.y - e.fromY))));
  state.phase = 'ENTRY';
  state.entryAt = state.tick;
  state.siegeAt = state.tick + Math.min(ENTRY.maxTicks, Math.max(ENTRY.minTicks, Math.ceil((far / ENTRY.speed) * 30)));
}

/** Into the siege: every fleet ship takes its drop number (its place in the fleet), its bodies as the field left them. */
function enterSiege(state: BattleState): void {
  const s = state.siege;
  s.tick = state.tick;
  const bodies = state.field.ships.filter((u) => u.team === 'ATTACK');
  state.fleet.forEach((f, k) => {
    const e = state.entries[k]!;
    const at = Number.isFinite(e.x) ? e : { x: e.fromX, y: e.fromY };
    const first = s.units.length;
    deployShip(s, { ship: f.ship, level: f.level, x: Math.min(size - 0.01, Math.max(0.01, at.x)), y: Math.min(size - 0.01, Math.max(0.01, at.y)), hpLost: f.hpLost, ...(f.modules ? { modules: f.modules } : {}) });
    const mine = bodies.filter((u) => u.fleetIdx === k);
    for (let i = first; i < s.units.length; i++) {
      const u = s.units[i]!, from = mine[i - first];
      if (!from?.alive) { u.alive = false; u.hp = 0; u.deathBlast = 0; } else u.hp = u.maxHp * (from.hp / from.maxHp);
    }
  });
  s.firstDropTick = state.tick;
  s.reserve = 0;
  state.phase = 'SIEGE';
}

function applyOrders(state: BattleState): void {
  while (state.orders.length > 0 && state.orders[0]!.tick <= state.tick) {
    const o = state.orders.shift()!;
    const b = state.siege.buildings.find((x) => x.id === o.building);
    // Not to a building not yet seen (R2-F4): a hidden pylon is no one's to point at until it shows itself.
    if (!b?.alive || !b.revealed) continue;
    // Told now, it leaves what it was striking, a wall piece too, for the building.
    for (const u of state.siege.units) {
      if (!u.alive || u.team !== 'ATTACK' || !o.ships.includes(u.drop)) continue;
      u.order = b.idx;
      if (u.target?.kind === 'WALL') u.target = null;
    }
  }
}

export function stepBattle(state: BattleState): void {
  if (state.finished) return;
  if (state.surrendered && state.phase !== 'SIEGE') { state.finished = true; return; }
  throwDue(state);
  focusDue(state);
  if (state.phase === 'FIELD') {
    stepField(state.field);
    state.tick = state.field.tick;
    state.siege.tick = state.tick;
    if (state.field.finished) leaveField(state);
    return;
  }
  if (state.phase === 'ENTRY') {
    state.tick++;
    state.siege.tick = state.tick;
    if (state.tick >= state.siegeAt) enterSiege(state);
    return;
  }
  applyOrders(state);
  stepSiege(state.siege);
  state.tick = state.siege.tick;
  state.finished = state.siege.finished;
}

/** Stars, destruction and loot from the siege (none if it never began); every fleet ship by its place; defenders by bay order. */
export function battleResult(state: BattleState): SiegeResult {
  const r = siegeResult(state.siege);
  const inSiege = state.phase === 'SIEGE';
  return {
    ...(inSiege ? r : { ...r, percent: 0, stars: 0, commandCenterDestroyed: false, destroyed: Object.fromEntries(state.siege.buildings.map((b) => [b.id, 0])) }),
    ships: inSiege ? r.ships : fieldOutcome(state.field, 'ATTACK'),
    defenders: fieldOutcome(state.field, 'DEFENSE'),
    capsulesUsed: Object.fromEntries(CAPSULE_TYPES.flatMap((c) => {
      const n = (state.field.capsulesUsed[c] ?? 0) + (r.capsulesUsed[c] ?? 0);
      return n > 0 ? [[c, n]] : [];
    })),
    ticks: state.tick,
  };
}

/**
 * What each fleet ship comes home as: the wounded with their wounds, the lost not at all. FIELD_REPAIR (`repairPct`)
 * brings a share of the lost ones back, rounded half up, in fleet order, so wounded they cannot fight until repaired.
 */
export function fleetAfterBattle(fleet: readonly FleetShip[], result: SiegeResult, repairPct = 0): FleetShip[] {
  const lost = fleet.filter((_, k) => result.ships[k]?.alive === false).length;
  let saved = Math.floor((lost * repairPct + 50) / 100);
  return fleet.flatMap((f, k) => {
    const o = result.ships[k];
    if (!o) return [{ ...f }];
    if (o.alive) return [{ ...f, hpLost: o.hpLost }];
    if (saved <= 0) return [];
    saved--;
    return [{ ...f, hpLost: shipMaxHp(f.ship, f.level) * CANNOT_FIGHT }];
  });
}

/** What each bay keeps: its ships in order, the wounded with their wounds, the lost gone. */
export function heldAfterBattle(held: readonly HeldShips[], result: SiegeResult): { buildingId: string; ships: FleetShip[] }[] {
  let k = 0;
  return held.map((h) => ({
    buildingId: h.buildingId,
    ships: h.ships.flatMap((ship) => {
      const o = result.defenders[k++];
      if (!o) return [{ ...ship }];
      return o.alive ? [{ ...ship, hpLost: o.hpLost }] : [];
    }),
  }));
}

/** The first command of every battle: the side and where each fleet ship lines up (it is sent with the commit). */
export interface PlanCommand extends BattlePlan { tick: 0 }
export type BattleCommand = PlanCommand | OrderCommand | FocusCommand | CapsuleDrop;
export const isPlanCommand = (c: BattleCommand): c is PlanCommand => 'side' in c;
export const isOrderCommand = (c: BattleCommand): c is OrderCommand => 'building' in c;
export const isFocusCommand = (c: BattleCommand): c is FocusCommand => 'foes' in c;
export const isCapsuleCommand = (c: BattleCommand): c is CapsuleDrop => 'capsule' in c;
export type BattleRefusal = 'NO_PLAN' | 'BAD_PLAN' | 'BAD_ORDER' | 'BAD_FOCUS' | 'TOO_MANY_FOCUS' | 'FOCUS_TOO_SOON' | 'OUT_OF_ORDER' | 'TOO_MANY' | CapsuleDropRefusal;

/** Orders and capsules one battle may hold (R2 S1): far above a player's three minutes, far below a flood. */
export const MAX_BATTLE_COMMANDS = 600;

/** One plan first; then orders (known fleet places, each once, one at least) and capsules (within what was brought), in time order, at most `MAX_BATTLE_COMMANDS`. */
export function validateBattle(cmds: readonly BattleCommand[], fleet: readonly FleetShip[], brought: CapsuleCounts, held: readonly HeldShips[] = []):
  { ok: true } | { ok: false; index: number; code: BattleRefusal } {
  const first = cmds[0];
  if (!first || !isPlanCommand(first)) return { ok: false, index: 0, code: 'NO_PLAN' };
  if (validatePlan(first, fleet)) return { ok: false, index: 0, code: 'BAD_PLAN' };
  const left: CapsuleCounts = { ...brought };
  const homeFleet = held.reduce((n, h) => n + h.ships.length, 0);
  const listOf = (list: readonly number[], size: number): boolean =>
    list.length > 0 && list.every((k) => Number.isInteger(k) && k >= 0 && k < size) && new Set(list).size === list.length;
  let focuses = 0;
  let lastFocus = -Infinity;
  let last = 0;
  for (let index = 1; index < cmds.length; index++) {
    const c = cmds[index]!;
    if (index > MAX_BATTLE_COMMANDS) return { ok: false, index, code: 'TOO_MANY' };
    if (isPlanCommand(c)) return { ok: false, index, code: 'BAD_PLAN' };
    if (!Number.isInteger(c.tick) || c.tick < 0 || c.tick >= SIEGE.maxTicks) return { ok: false, index, code: 'BAD_TICK' };
    if (c.tick < last) return { ok: false, index, code: 'OUT_OF_ORDER' };
    last = c.tick;
    if (isFocusCommand(c)) {
      if (!listOf(c.ships, fleet.length) || !listOf(c.foes, homeFleet)) return { ok: false, index, code: 'BAD_FOCUS' };
      if (++focuses > FIELD_FOCUS_MAX) return { ok: false, index, code: 'TOO_MANY_FOCUS' };
      if (c.tick - lastFocus < FIELD_FOCUS_GAP_S * MEYDAN.tickRate) return { ok: false, index, code: 'FOCUS_TOO_SOON' };
      lastFocus = c.tick;
      continue;
    }
    if (isOrderCommand(c)) {
      if (c.ships.length === 0 || c.ships.some((k) => !Number.isInteger(k) || k < 0 || k >= fleet.length) || new Set(c.ships).size !== c.ships.length) {
        return { ok: false, index, code: 'BAD_ORDER' };
      }
      continue;
    }
    if (!onBattleGround(first.side, c.x, c.y)) return { ok: false, index, code: 'BAD_POSITION' };
    const have = left[c.capsule] ?? 0;
    if (have <= 0) return { ok: false, index, code: 'NO_CAPSULE_LEFT' };
    left[c.capsule] = have - 1;
  }
  return { ok: true };
}

/** The battle from its stored inputs, to its end (or called off at `endTick`): what the server and a replay both run. */
export function runBattle(input: Omit<Parameters<typeof createBattle>[0], 'plan'>, cmds: readonly BattleCommand[], endTick: number | null): BattleState {
  const plan = cmds.find(isPlanCommand);
  if (!plan) throw new Error('a battle needs its plan');
  const state = createBattle({ ...input, plan });
  for (const c of cmds) if (isOrderCommand(c)) orderShips(state, c); else if (isFocusCommand(c)) focusShips(state, c);
  queueBattleCapsules(state, cmds.filter(isCapsuleCommand));
  while (!state.finished) {
    if (endTick !== null && state.tick >= endTick) surrenderBattle(state);
    stepBattle(state);
  }
  return state;
}
