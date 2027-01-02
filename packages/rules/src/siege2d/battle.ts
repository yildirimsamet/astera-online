import type { CapsuleDrop, CapsuleDropRefusal, FleetShip } from './drops.js';
import { CAPSULE_TYPES, type CapsuleCounts, type CapsuleType } from '../base2d/capsules.js';
import {
  HERO_ABILITY_CD_TICKS,
  HERO_ABILITY_INITIAL_TICKS,
  HERO_ABILITY_MAX,
  castAbility,
  commanderAbilityBlocked,
  commanderFits,
  handoffSiegeCommander,
  stepFieldCommanders,
  stepSiegeCommander,
  type BattleCommander,
  type HeroAbilityCommand,
} from './commanderBattle.js';
import { createField, fieldOutcome, focusField, placeFits, stepField, throwCapsule, type FieldPlace, type FieldState, type Formation } from './field.js';
import { MEYDAN, takesOrders } from './roles.js';
import { siegeResult, type SiegeResult } from './result.js';
import { hashSiege } from './hash.js';
import { SIEGE, createSiege } from './setup.js';
import type { SiegeLayoutItem, SiegeState } from './types.js';
import { deployShip, stepSiege, surrender } from './units.js';

/**
 * A RAID IN TWO PHASES (owner 2026-12-06, docs/meydan-kusatma-plani-2026-12-06.md §2). The attacker picks a side of
 * the base and lines its fleet up on the field outside it; the defender's home fleet meets it there in its saved
 * formation. The field won, the siege begins there and then (owner 2026-12-17): whoever is left of the attacker goes on
 * from where it stands, each ship at its own pace, the ships ahead striking first — no hangars opening, the towers and
 * traps as before, and ships go for the building their commander points at.
 * One clock runs through all of it (`tick`), three minutes at most; the siege's own tick is the same clock.
 */
export type BaseSide = 'N' | 'E' | 'S' | 'W';
export const BASE_SIDES = ['N', 'E', 'S', 'W'] as const satisfies readonly BaseSide[];
/** How far off the base's edge the field begins. */
export const FIELD_GAP = 4;

export interface BattlePlan {
  side: BaseSide;
  /** One entry for every ship of the fleet; null: kept back, it does not fight (owner 2026-12-31). */
  places: readonly (FieldPlace | null)[];
  /** Null: the Commander Ship is kept back. Not named: it takes the place its hull likes (`commanderSpot`). */
  commanderPlace?: FieldPlace | null;
}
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
  phase: 'FIELD' | 'SIEGE';
  field: FieldState;
  /** The siege, from the tick the field is won (`siegeAt`, −1 before). */
  siege: SiegeState;
  siegeAt: number;
  /** The field is all of it (`BattleInput.fieldOnly`). */
  fieldOnly: boolean;
  orders: OrderCommand[];
  /** Focus orders not given yet (`focusShips`); one due after the field is over is dropped. */
  focuses: FocusCommand[];
  /** Capsules not thrown yet (`takesCapsule`: on the field only, while the fleets fight there). */
  capsules: CapsuleDrop[];
  /** Manual Hero Ability taps queued for replay or live input (`HeroAbilityCommand`). */
  heroAbilities: HeroAbilityCommand[];
  /** Explicit auto-battle flag (K3 determinism: never inferred from command count). */
  autoCommanderFrom: number | null;
  /** The ticks at which the ship used its ability with nobody commanding: stored as commands, they play the battle again as it was. */
  soloCasts: number[];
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

/** A heading on the field (radians, x across, y deep) as a heading on the base's map, turned with the side's field. */
export function faceToWorld(side: BaseSide, face: number): number {
  const turned = side === 'S' ? face : side === 'E' ? face - Math.PI / 2 : side === 'N' ? face + Math.PI : face + Math.PI / 2;
  return turned > Math.PI ? turned - 2 * Math.PI : turned <= -Math.PI ? turned + 2 * Math.PI : turned;
}

export type PlanRefusal = 'BAD_PLAN';
export function validatePlan(plan: BattlePlan, fleet: readonly FleetShip[], commander?: BattleCommander): PlanRefusal | null {
  if (!BASE_SIDES.includes(plan.side) || plan.places.length !== fleet.length) return 'BAD_PLAN';
  // The line-up screen's rule (R2 S3): every room inside the strip, none on another, so no head start out of a stack.
  // The Commander Ship does not attack alone, as it does not fly alone: one ship of the fleet stands on the ground at least.
  if (plan.places.every((p) => p === null)) return 'BAD_PLAN';
  for (let k = 0; k < plan.places.length; k++) {
    const p = plan.places[k];
    if (p && !placeFits(fleet, plan.places.slice(0, k), k, p.x, p.y)) return 'BAD_PLAN';
  }
  if (plan.commanderPlace && !(commander && commanderFits(commander.hull, fleet, plan.places, plan.commanderPlace.x, plan.commanderPlace.y))) return 'BAD_PLAN';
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
// v4.2: the fleet's craft (docs/savas-zekasi-plani-2026-12-16.md): ships commit to their picks, the nose has weight.
// v4.2.1: a Swarm is four drones, not five, each with a blow of 11.5, not 11 (owner 2026-12-22).
// v4.3: a ship's armour and a Shredder's armour break grow with its level (owner 2026-12-22); a Guardian strikes the building
//       its ship strikes, looks the way it flies, and with no fighter left fights on instead of guarding a Repair ship.
//       Ships sent at a group fire on the way there; an Assassin's cloak runs only over the base; the base takes no capsule
//       while the fleets fight on the field; a Repair ship takes no order.
// v4.4: ships sent at a building that others close in on every side break through what stands in the way; they stood
//       still for the whole siege (owner 2026-12-24). A Fortress Shield's 30 s run from the first hit on a building: counted
//       from the battle's start, the field and the flight used them up. The base owner's Ship Guns and Hull Plate raise the
//       home fleet as a raider's raise a raid (owner 2026-12-24). The free capsule heals by its thrower's research, 2 to 5 %
//       a second within 3.5 tiles, not 2.5, and no research brings a lost ship back (owner 2026-12-24). The field takes no Shield Breaker.
// v4.5: ships no longer crowd into each other (owner 2026-12-25, docs/kalabalik-savas-plani-2026-12-25.md): a ship brakes for
//       its own side's hulls, one held up goes round or fires at what it reaches, the front moves up and closes ranks for
//       those behind, and a Standard front of more than three rows opens to 33 tiles. A Swarm is three drones of 78 hit
//       points firing every 0.75 s, not four of 62 every 0.85 (owner 2026-12-25).
// v5.0: the mid and end game (docs/orta-son-oyun-savas-plani-2026-12-24.md). Three ships (Hook, Mirror, Colossus) and six parts
//       (Ricochet, Reactive Plates, Run-up, Tether, Evade, Avenger). A lance leaves half its blow in each hull it runs
//       through, and the Lancer is frailer and slower to reload: no line-up answered it. A Vortex's well pulls harder and
//       strikes what is still in it as it closes; an EMP's pulse is wider and its shot heavier: both cost a fleet more than
//       they brought.
// v5.1: a base's five guns deal and stand a tenth more (owner 2026-12-26, docs/v2-buyume/faz-06-savunma.md).
// v5.2: the Commander Ship (docs/v2-buyume/faz-14-komutan-gemisi.md). A battle without one ends bit for bit as on v5.1.
// v5.3: the siege strikes as the field does (owner 2026-12-29, docs/kusatma-atis-plani-2026-12-29.md, rounds.ts): a ship's blow
//       and a gun's round fly, and hurt as they land; a shell bursts where its mark is by then; an Assassin is seen as its
//       first blow lands. Reach, pace, blow and reload stand; over 788 battles the base lost 0.3 % less than on v5.0.
//       Only the ships the attacker set on the field fight (owner 2026-12-31): one kept back goes home as it came.
// v5.4: EMP Trap arms a 0.7 s (21-tick) telegraph fuse before detonating (Phase 1 item 2.4a, 2027-01-02); Plasma Mine
//       and Pulse Spring remain instant.
export const BATTLE_ENGINE = 'v5.4';

export interface BattleInput {
  layout: readonly SiegeLayoutItem[]; seed: number; fleet: readonly FleetShip[]; plan: BattlePlan;
  held: readonly HeldShips[]; formation: Formation;
  silenced?: boolean; boosts?: Parameters<typeof createSiege>[0]['boosts'];
  /** No base stands behind the fleet met here (a pirate fleet, 2026-12-28): the battle ends with the field, won or lost. */
  fieldOnly?: boolean;
  attackerCommander?: BattleCommander;
  defenderCommander?: BattleCommander;
  /** From this tick on nobody commands (the line was lost; 0: the fleet attacks alone) and the ship uses its ability itself. */
  autoCommanderFrom?: number;
}

/** Exact-bit fingerprint of a battle (R2 D1): the field's every ship and bolt, then the siege's (hashSiege). */
export function hashBattle(state: BattleState): string {
  const view = new DataView(new ArrayBuffer(8));
  let h = 0x811c9dc5;
  const mix = (n: number): void => { h = Math.imul(h ^ n, 0x01000193); };
  const bits = (v: number): void => { view.setFloat64(0, v); mix(view.getUint32(0)); mix(view.getUint32(4)); };
  mix(state.tick); mix(state.siegeAt);
  const f = state.field;
  mix(f.tick);
  for (const u of f.ships) { bits(u.x); bits(u.y); bits(u.face); bits(u.hp); bits(u.barrier); mix(u.alive ? 1 : 0); mix(u.target); mix(u.cooldown); mix(u.aiming); }
  for (const b of f.bolts) { mix(b.by); mix(b.to); mix(b.land); bits(b.blow); mix(b.blocked ? 1 : 0); }
  for (const s of f.shells) { bits(s.x); bits(s.y); mix(s.land); }
  if (f.commanderRuntime) {
    for (const team of ['ATTACK', 'DEFENSE'] as const) {
      const rt = f.commanderRuntime[team];
      if (!rt) continue;
      mix(rt.activeCd); mix(rt.activeLeft); mix(rt.hisarHits); mix(rt.hisarShockCd); mix(rt.activesUsed);
    }
  }
  mix(Number.parseInt(hashSiege(state.siege), 16));
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function createBattle(input: BattleInput): BattleState {
  const defence = input.held.flatMap((h) => h.ships);
  const field = createField({
    seed: input.seed,
    attack: { fleet: input.fleet, places: input.plan.places },
    defence: { fleet: defence, formation: input.formation },
    ...(input.boosts ? { boosts: input.boosts } : {}),
    ...(input.attackerCommander && input.plan.commanderPlace !== null ? { attackerCommander: input.attackerCommander } : {}),
    ...(input.defenderCommander ? { defenderCommander: input.defenderCommander } : {}),
    ...(input.plan.commanderPlace ? { commanderPlace: input.plan.commanderPlace } : {}),
  });
  // The home fleet has had its fight on the field; walls stand in the siege (owner 2026-12-13).
  const siege = createSiege({
    layout: input.layout, seed: input.seed,
    ...(input.silenced ? { silenced: true } : {}), ...(input.boosts ? { boosts: input.boosts } : {}),
  });
  return {
    seed: input.seed, side: input.plan.side, fleet: input.fleet, held: input.held, tick: 0, phase: 'FIELD', field, siege,
    siegeAt: -1, fieldOnly: input.fieldOnly ?? false, heroAbilities: [], autoCommanderFrom: input.autoCommanderFrom ?? null, soloCasts: [], orders: [], focuses: [], capsules: [], surrendered: false, finished: false,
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

export function queueHeroAbility(state: BattleState, cmd: HeroAbilityCommand): void {
  state.heroAbilities.push(cmd);
  state.heroAbilities.sort((a, b) => a.tick - b.tick);
}

function heroDue(state: BattleState): boolean {
  let triggered = false;
  while (state.heroAbilities.length > 0 && state.heroAbilities[0]!.tick <= state.tick) {
    state.heroAbilities.shift();
    triggered = true;
  }
  return triggered;
}

/**
 * Whether this capsule may be thrown at (x, y) now: while the fleets fight on the field, only there (owner 2026-12-22). One
 * thrown at the base then was spent unseen and landed as the siege began, before any ship was near it. A Shield Breaker
 * strikes walls and buildings only: the field takes none (it was spent there for nothing, audit 2026-12-24).
 */
export function takesCapsule(state: BattleState, capsule: CapsuleType, x: number, y: number): boolean {
  return onBattleGround(state.side, x, y) && (state.phase === 'SIEGE' || (capsule !== 'BREAKER' && onField(worldToField(state.side, x, y))));
}

/**
 * Capsules due now: on the field while the fleets fight there, into the siege from then on. One the ground does not take
 * yet is not thrown and not spent; it waits out its own tick only, for a siege that begins within it.
 */
function throwDue(state: BattleState): void {
  if (state.capsules.length === 0) return;
  state.capsules = state.capsules.filter((c) => {
    if (c.tick > state.tick) return true;
    if (!takesCapsule(state, c.capsule, c.x, c.y)) return c.tick === state.tick;
    const at = worldToField(state.side, c.x, c.y);
    if (state.phase === 'FIELD') throwCapsule(state.field, c.capsule, at.x, at.y);
    else state.siege.pendingCapsules.push(c);
    return false;
  });
}

export function surrenderBattle(state: BattleState): void {
  state.surrendered = true;
  surrender(state.siege);
}

/**
 * The field is decided. Beaten there (a Repair left alive does not fight, R2-F3) or out of time, the raid ends; won,
 * the siege begins this tick (owner 2026-12-17: no gathering at the edge): every fleet ship takes its drop number (its
 * place in the fleet), each of its bodies where the field left it, its nose, hull and barrier as they were. Off the base, each
 * flies on to it at its own pace (`units.ts`), so the ships ahead strike first.
 */
function leaveField(state: BattleState): void {
  if (state.field.winner !== 'ATTACK' || state.fieldOnly) { state.finished = true; return; }
  const s = state.siege;
  s.tick = state.tick;
  const bodies = state.field.ships.filter((u) => u.team === 'ATTACK');
  state.fleet.forEach((f, k) => {
    const mine = bodies.filter((u) => u.fleetIdx === k);
    // Kept back: not over the base either, but the drop numbers stay the fleet's own.
    if (mine.length === 0) { s.drops++; return; }
    const at = mine.map((u) => ({ ...fieldToWorld(state.side, u.x, u.y), face: faceToWorld(state.side, u.face) }));
    const first = s.units.length;
    deployShip(s, { ship: f.ship, level: f.level, x: at[0]!.x, y: at[0]!.y, hpLost: f.hpLost, ...(f.modules ? { modules: f.modules } : {}) }, at);
    for (let i = first; i < s.units.length; i++) {
      const u = s.units[i]!, from = mine[i - first];
      if (!from?.alive) { u.alive = false; u.hp = 0; u.deathBlast = 0; u.mourned = true; continue; }
      u.hp = u.maxHp * (from.hp / from.maxHp);
      // what its parts had left: a plate lost, a leap used, allies mourned
      u.plates = from.plates; u.evadeAt = from.evadeAt; u.grief = from.grief;
      // its barrier or dome as the field left it, broken or not (owner 2026-12-18: no free refill at the base's edge);
      // an Assassin is unseen again and strikes first again: the towers have not seen it
      if (u.barrierMax > 0) { u.barrier = u.barrierMax * (from.barrier / from.barrierMax); u.down = from.down; u.calm = from.calm; }
    }
  });
  const atkRt = state.field.commanderRuntime?.ATTACK;
  if (atkRt) {
    const fieldCmdr = state.field.ships[atkRt.shipIdx];
    if (fieldCmdr) {
      const worldPos = fieldToWorld(state.side, fieldCmdr.x, fieldCmdr.y);
      handoffSiegeCommander(s, fieldCmdr, atkRt, worldPos.x, worldPos.y, faceToWorld(state.side, fieldCmdr.face));
    }
  }
  s.firstDropTick = state.tick;
  s.reserve = 0;
  state.siegeAt = state.tick;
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
      if (!u.alive || u.team !== 'ATTACK' || !takesOrders(u.ship) || !o.ships.includes(u.drop)) continue;
      u.order = b.idx;
      u.inWay = -1;
      if (u.target?.kind === 'WALL') u.target = null;
    }
  }
}

export function stepBattle(state: BattleState): void {
  if (state.finished) return;
  if (state.surrendered && state.phase !== 'SIEGE') { state.finished = true; return; }
  throwDue(state);
  focusDue(state);
  // On the state the commander saw as they tapped, before this tick moves anything: the button and the engine never disagree.
  const tapped = heroDue(state), alone = state.autoCommanderFrom !== null && state.tick >= state.autoCommanderFrom;
  let struck: FieldState['events'] = [];
  if ((tapped || alone) && commanderAbilityBlocked(state, !tapped) === null) {
    state.field.events = [];
    castAbility(state, !tapped);
    if (!tapped) state.soloCasts.push(state.tick);
    struck = state.field.events;
  }
  if (state.phase === 'FIELD') {
    stepField(state.field);
    if (struck.length > 0) state.field.events.unshift(...struck);
    if (state.field.commanderRuntime) stepFieldCommanders(state.field);
    state.tick = state.field.tick;
    state.siege.tick = state.tick;
    if (state.field.finished) leaveField(state);
    return;
  }
  applyOrders(state);
  stepSiege(state.siege);
  if (state.siege.commanderRuntime) stepSiegeCommander(state.siege);
  state.tick = state.siege.tick;
  state.finished = state.siege.finished;
}

/** Stars, destruction and loot from the siege (none if it never began); every fleet ship by its place; defenders by bay order. */
export function battleResult(state: BattleState): SiegeResult {
  const r = siegeResult(state.siege);
  const inSiege = state.phase === 'SIEGE';
  const atkRt = state.field.commanderRuntime?.ATTACK;
  const defRt = state.field.commanderRuntime?.DEFENSE;
  const atkSurvived = atkRt
    ? (inSiege
      ? Boolean(state.siege.commanderRuntime && state.siege.units[state.siege.commanderRuntime.unitIdx]?.alive)
      : Boolean(state.field.ships[atkRt.shipIdx]?.alive))
    : undefined;
  const defSurvived = defRt ? Boolean(state.field.ships[defRt.shipIdx]?.alive) : undefined;
  return {
    ...(inSiege ? r : { ...r, percent: 0, stars: 0, commandCenterDestroyed: false, ccDamagePct: 0, destroyed: Object.fromEntries(state.siege.buildings.map((b) => [b.id, 0])) }),
    ships: inSiege ? r.ships : fieldOutcome(state.field, 'ATTACK'),
    defenders: fieldOutcome(state.field, 'DEFENSE'),
    capsulesUsed: Object.fromEntries(CAPSULE_TYPES.flatMap((c) => {
      const n = (state.field.capsulesUsed[c] ?? 0) + (r.capsulesUsed[c] ?? 0);
      return n > 0 ? [[c, n]] : [];
    })),
    ticks: state.tick,
    ...(state.fieldOnly ? { won: state.field.winner === 'ATTACK' } : {}),
    ...(atkSurvived !== undefined ? { attackerCommanderSurvived: atkSurvived } : {}),
    ...(defSurvived !== undefined ? { defenderCommanderSurvived: defSurvived } : {}),
  };
}

/**
 * What each fleet ship comes home as: the wounded with their wounds, the lost not at all (owner 2026-12-24: no
 * research brings one back), one kept back from the battle as it came.
 */
export function fleetAfterBattle(fleet: readonly FleetShip[], result: SiegeResult): FleetShip[] {
  const by = new Map(result.ships.map((o) => [o.drop, o]));
  return fleet.flatMap((f, k) => {
    const o = by.get(k);
    if (!o) return [{ ...f }];
    return o.alive ? [{ ...f, hpLost: o.hpLost }] : [];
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
export type BattleCommand = PlanCommand | OrderCommand | FocusCommand | CapsuleDrop | HeroAbilityCommand;
export const isPlanCommand = (c: BattleCommand): c is PlanCommand => 'side' in c;
export const isOrderCommand = (c: BattleCommand): c is OrderCommand => 'building' in c;
export const isFocusCommand = (c: BattleCommand): c is FocusCommand => 'foes' in c;
export const isCapsuleCommand = (c: BattleCommand): c is CapsuleDrop => 'capsule' in c;
export const isHeroAbilityCommand = (c: BattleCommand): c is HeroAbilityCommand => 'hero' in c;
export type BattleRefusal =
  | 'NO_PLAN' | 'BAD_PLAN' | 'BAD_ORDER' | 'BAD_FOCUS' | 'TOO_MANY_FOCUS' | 'FOCUS_TOO_SOON'
  | 'NO_COMMANDER' | 'HERO_TOO_SOON' | 'TOO_MANY_HERO'
  | 'OUT_OF_ORDER' | 'TOO_MANY' | CapsuleDropRefusal;

/** Orders and capsules one battle may hold (R2 S1): far above a player's three minutes, far below a flood. */
export const MAX_BATTLE_COMMANDS = 600;

/** One plan first; then orders, focuses, hero abilities, and capsules in time order, at most `MAX_BATTLE_COMMANDS`. */
export function validateBattle(
  cmds: readonly BattleCommand[],
  fleet: readonly FleetShip[],
  brought: CapsuleCounts,
  held: readonly HeldShips[] = [],
  /** The Commander Ships in it: the ability, a place, orders and focuses on or by one are for a battle that has it. */
  ships: { attacker?: BattleCommander; defender?: BattleCommander } = {},
): { ok: true } | { ok: false; index: number; code: BattleRefusal } {
  const first = cmds[0];
  if (!first || !isPlanCommand(first)) return { ok: false, index: 0, code: 'NO_PLAN' };
  if (validatePlan(first, fleet, ships.attacker)) return { ok: false, index: 0, code: 'BAD_PLAN' };
  const left: CapsuleCounts = { ...brought };
  const homeFleet = held.reduce((n, h) => n + h.ships.length, 0);
  /** Places in a fleet, each once; −1 is its Commander Ship. */
  const listOf = (list: readonly number[], size: number, commander: BattleCommander | undefined): boolean =>
    list.length > 0 && list.every((k) => Number.isInteger(k) && (k >= 0 || (k === -1 && commander !== undefined)) && k < size) && new Set(list).size === list.length;
  let focuses = 0;
  let lastFocus = -Infinity;
  let heroes = 0;
  let lastHero = -Infinity;
  let last = 0;
  for (let index = 1; index < cmds.length; index++) {
    const c = cmds[index]!;
    // The ability has its own limit, and the ship's own uses are added at the end of a full list.
    if (index - heroes > MAX_BATTLE_COMMANDS) return { ok: false, index, code: 'TOO_MANY' };
    if (isPlanCommand(c)) return { ok: false, index, code: 'BAD_PLAN' };
    if (!Number.isInteger(c.tick) || c.tick < 0 || c.tick >= SIEGE.maxTicks) return { ok: false, index, code: 'BAD_TICK' };
    if (c.tick < last) return { ok: false, index, code: 'OUT_OF_ORDER' };
    last = c.tick;
    if (isHeroAbilityCommand(c)) {
      if (!ships.attacker) return { ok: false, index, code: 'NO_COMMANDER' };
      if (++heroes > HERO_ABILITY_MAX) return { ok: false, index, code: 'TOO_MANY_HERO' };
      if (c.tick < HERO_ABILITY_INITIAL_TICKS || c.tick - lastHero < HERO_ABILITY_CD_TICKS) {
        return { ok: false, index, code: 'HERO_TOO_SOON' };
      }
      lastHero = c.tick;
      continue;
    }
    if (isFocusCommand(c)) {
      if (!listOf(c.ships, fleet.length, ships.attacker) || !listOf(c.foes, homeFleet, ships.defender)) return { ok: false, index, code: 'BAD_FOCUS' };
      if (++focuses > FIELD_FOCUS_MAX) return { ok: false, index, code: 'TOO_MANY_FOCUS' };
      if (c.tick - lastFocus < FIELD_FOCUS_GAP_S * MEYDAN.tickRate) return { ok: false, index, code: 'FOCUS_TOO_SOON' };
      lastFocus = c.tick;
      continue;
    }
    if (isOrderCommand(c)) {
      if (!listOf(c.ships, fleet.length, ships.attacker)) return { ok: false, index, code: 'BAD_ORDER' };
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
  for (const c of cmds) {
    if (isOrderCommand(c)) orderShips(state, c);
    else if (isFocusCommand(c)) focusShips(state, c);
    else if (isHeroAbilityCommand(c)) queueHeroAbility(state, c);
  }
  queueBattleCapsules(state, cmds.filter(isCapsuleCommand));
  while (!state.finished) {
    if (endTick !== null && state.tick >= endTick) surrenderBattle(state);
    stepBattle(state);
  }
  return state;
}
