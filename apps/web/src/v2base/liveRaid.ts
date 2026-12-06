import {
  CAPSULE_TYPES, SHIP_TYPES,
  type CapsuleCounts, type CapsuleType, type LootTable, type ShipType, type SiegeBoosts, type StoredResource,
} from '@astera/rules/base2d';
import {
  SIEGE, bodyRadius, bodiesOf, createBattle, fieldToWorld, formationPlaces, inDeployZone, isCapsuleCommand, isPlanCommand,
  onBattleGround, orderShips, queueBattleCapsules, stepBattle, surrenderBattle,
  type BaseSide, type BattleCommand, type BattleState, type CapsuleDrop, type FieldEvent, type FieldPlace, type FleetShip, type Formation,
  type OrderCommand, type PlanCommand, type SiegeLayoutItem, type SiegeState,
} from '@astera/rules/siege2d';

/**
 * THE LIVE RAID ON THE PHONE (meydan plan 2026-12-06). Scouting the base the attacker picks a side and lines its
 * fleet up on that side's field: one of four formations, then any ship dragged where it is wanted. "Attack" sends
 * that plan; the server's answer — the seed, the whole base, the home fleet and its formation — starts the battle
 * the server will fight again (EN-21): the fleets meet on the field, whoever is left flies in and the siege runs.
 * In the siege a ship, or every ship of a type, is told to strike a building; capsules go on the field or the base.
 * Orders and capsules wait in the outbox for the next checkpoint.
 */
export type LivePhase = 'SCOUT' | 'COMMITTING' | 'LIVE' | 'OVER';
export interface LiveRaid {
  raidId: string;
  phase: LivePhase;
  /** Scouting in two steps (owner 2026-12-06): the side to come in from, then the line-up on its field. */
  step: 'SIDE' | 'FORM';
  /** When the line-up began, in ms of the scout's clock (0 while choosing the side). */
  formFrom: number;
  layout: SiegeLayoutItem[];
  fleet: FleetShip[];
  capsules: CapsuleCounts;
  side: BaseSide;
  formation: Formation;
  /** Where each fleet ship lines up on the field (field tiles, by its place in the fleet). */
  places: FieldPlace[];
  battle: BattleState | null;
  /** The siege, once the battle is open (its buildings stand from the start; its ships come after the field). */
  siege: SiegeState | null;
  /** The plan first, then orders and capsules, as the server stores them. */
  commands: BattleCommand[];
  /** How many of `commands` the server has been sent. */
  sent: number;
  /** The fleet places the next order goes to. */
  chosen: number[];
  /** The type card chosen (its ships are `chosen`), or none. */
  chosenType: ShipType | null;
  selectedCapsule: CapsuleType | null;
  /** What the base holds to be taken: the whole of it while scouting, each building's share once committed. */
  offer: Record<StoredResource, number> | null;
  loot: LootTable | null;
  /** What the cargo rocket carries home (owner 2026-12-04, L10); null when the server did not say. */
  hold: Record<StoredResource, number> | null;
  /** An EMP holds the base: its guns are out for the whole battle. */
  silenced: boolean;
  /** Elapsed time not yet turned into ticks, in ms × 30. */
  carry: number;
  /** Where each ship stood before the last step, in base tiles, so the picture can run a step behind and blend. */
  before: Map<number, { x: number; y: number }>;
  /** What happened on the field since the picture last took it (`takeFieldEvents`). */
  fieldEvents: FieldEvent[];
}

/** At most a second of catch-up per call, so a stalled tab does not freeze the page on return. */
const MAX_STEPS_PER_CALL = 30;

export function scoutSession(input: {
  raidId: string;
  layout: SiegeLayoutItem[];
  fleet: FleetShip[];
  capsules?: CapsuleCounts;
  offer?: Record<StoredResource, number>;
  hold?: Record<StoredResource, number>;
  silenced?: boolean;
}): LiveRaid {
  const fleet = input.fleet.map((f) => ({ ...f }));
  return {
    raidId: input.raidId, phase: 'SCOUT', step: 'SIDE', formFrom: 0, layout: input.layout, fleet, capsules: { ...input.capsules },
    side: 'S', formation: 'STANDARD', places: formationPlaces(fleet, 'STANDARD', 'ATTACK'),
    battle: null, siege: null, commands: [], sent: 0, chosen: [], chosenType: null, selectedCapsule: null,
    carry: 0, before: new Map(), fieldEvents: [], offer: input.offer ?? null, loot: null, hold: input.hold ?? null, silenced: input.silenced ?? false,
  };
}

// ── The plan ──────────────────────────────────────────────────────────────────────────────────────────────

export function chooseSide(s: LiveRaid, side: BaseSide): void {
  if (s.phase === 'SCOUT' && s.step === 'SIDE') s.side = side;
}

/** "From this side" at `ms` of the scout's clock: on to the line-up; the side holds from now. */
export function confirmSide(s: LiveRaid, ms = 0): void {
  if (s.phase !== 'SCOUT' || s.step !== 'SIDE') return;
  s.step = 'FORM';
  s.formFrom = ms;
}

/** Each scout step's seconds (owner 2026-12-06): look at the base and choose the side, then line up. */
export const SCOUT_STEP_S = { SIDE: 60, FORM: 30 } as const;

/** Whole seconds left of this step at `ms` of the scout's clock; `due` at zero (the next step comes by itself). */
export function scoutLeft(s: LiveRaid, ms: number): { seconds: number; due: boolean } {
  const from = s.step === 'SIDE' ? 0 : s.formFrom;
  const left = SCOUT_STEP_S[s.step] * 1000 - (ms - from);
  return { seconds: Math.max(0, Math.ceil(left / 1000)), due: left <= 0 };
}

export function chooseFormation(s: LiveRaid, formation: Formation): void {
  if (s.phase !== 'SCOUT') return;
  s.formation = formation;
  s.places = formationPlaces(s.fleet, formation, 'ATTACK');
}

/** How much room a fleet ship takes on the field: a Swarm's five drones stand round its place. */
const roomOf = (ship: ShipType): number => (bodiesOf(ship) > 1 ? 1.2 + bodyRadius(ship) : bodyRadius(ship));

/** Put fleet ship `k` at field point (x, y): only inside the strip and clear of every other ship. */
export function moveShip(s: LiveRaid, k: number, x: number, y: number): boolean {
  const f = s.fleet[k];
  if (s.phase !== 'SCOUT' || !f || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const r = roomOf(f.ship);
  if (!inDeployZone('ATTACK', x - r, y - r) || !inDeployZone('ATTACK', x + r, y + r)) return false;
  const clear = s.places.every((p, j) => j === k || Math.hypot(p.x - x, p.y - y) >= (r + roomOf(s.fleet[j]!.ship)) * 0.99);
  if (!clear) return false;
  s.places = s.places.map((p, j) => (j === k ? { x, y } : p));
  return true;
}

/** "Attack": the plan goes to the server (once); the battle waits for its answer. */
export function commitPlan(s: LiveRaid): PlanCommand | null {
  if (s.phase !== 'SCOUT') return null;
  const plan: PlanCommand = { tick: 0, side: s.side, places: s.places };
  s.commands = [plan];
  s.sent = 1;
  s.phase = 'COMMITTING';
  return plan;
}

/** The commit was refused: back to the plan, to be changed or sent again. */
export function commitRefused(s: LiveRaid): void {
  s.commands = [];
  s.sent = 0;
  s.phase = 'SCOUT';
}

/** The server's answer to the commit: the whole base, the home fleet, its formation and the seed; the battle starts. */
export function beginBattle(s: LiveRaid, battle: {
  seed: number; layout: SiegeLayoutItem[]; garrisons: { buildingId: string; ships: FleetShip[] }[]; formation: Formation;
  loot?: LootTable; hold?: Record<StoredResource, number>; silenced?: boolean; boosts?: SiegeBoosts;
}): void {
  s.silenced = battle.silenced ?? false;
  if (battle.hold) s.hold = battle.hold;
  s.loot = battle.loot ?? null;
  s.layout = battle.layout;
  const plan = s.commands.find(isPlanCommand) ?? { tick: 0 as const, side: s.side, places: s.places };
  s.battle = createBattle({
    layout: battle.layout, seed: battle.seed, fleet: s.fleet, plan, held: battle.garrisons, formation: battle.formation,
    silenced: s.silenced, ...(battle.boosts ? { boosts: battle.boosts } : {}),
  });
  s.siege = s.battle.siege;
  if (s.commands.length === 0) { s.commands = [plan]; s.sent = 1; }
  for (const c of s.commands) if (!isPlanCommand(c)) {
    if (isCapsuleCommand(c)) queueBattleCapsules(s.battle, [c]);
    else orderShips(s.battle, c);
  }
  s.phase = 'LIVE';
}

// ── The battle ────────────────────────────────────────────────────────────────────────────────────────────

/** Every ship of the fleet by type: how many there are, how many still fly, at what level. */
export function fleetTray(s: LiveRaid): { ship: ShipType; total: number; alive: number; level: number }[] {
  const alive = aliveFleet(s);
  return SHIP_TYPES.flatMap((ship) => {
    const mine = s.fleet.flatMap((f, k) => (f.ship === ship ? [k] : []));
    if (mine.length === 0) return [];
    return [{ ship, total: mine.length, alive: mine.filter((k) => alive.has(k)).length, level: s.fleet[mine[0]!]!.level }];
  });
}

/** The fleet places with a body still flying (all of them before the battle). */
export function aliveFleet(s: LiveRaid): Set<number> {
  const b = s.battle;
  if (!b) return new Set(s.fleet.map((_, k) => k));
  const out = new Set<number>();
  if (b.phase === 'SIEGE') { for (const u of b.siege.units) if (u.alive && u.team === 'ATTACK') out.add(u.drop); }
  else for (const u of b.field.ships) if (u.alive && u.team === 'ATTACK') out.add(u.fleetIdx);
  return out;
}

/** The fleet place a drawn ship belongs to (attackers only; −1 for a defender). */
export function fleetIdxOf(s: LiveRaid, unitIdx: number): number {
  const b = s.battle;
  if (!b) return -1;
  const u = b.phase === 'SIEGE' ? b.siege.units[unitIdx] : b.field.ships[unitIdx];
  if (u?.team !== 'ATTACK') return -1;
  return 'fleetIdx' in u ? u.fleetIdx : u.drop;
}

export function chooseShips(s: LiveRaid, ks: readonly number[]): void {
  const alive = aliveFleet(s);
  s.chosen = ks.filter((k) => alive.has(k));
  s.chosenType = null;
  s.selectedCapsule = null;
}

export function chooseType(s: LiveRaid, ship: ShipType): void {
  const alive = aliveFleet(s);
  s.chosen = s.fleet.flatMap((f, k) => (f.ship === ship && alive.has(k) ? [k] : []));
  s.chosenType = ship;
  s.selectedCapsule = null;
}

export function clearChoice(s: LiveRaid): void {
  s.chosen = [];
  s.chosenType = null;
  s.selectedCapsule = null;
}

/** The ships chosen (or `ships`) go for building `id` from now: refused when the battle is not live or it has fallen. */
export function orderAt(s: LiveRaid, id: string, ships: readonly number[] = s.chosen): OrderCommand | null {
  const b = s.battle;
  if (s.phase !== 'LIVE' || !b || b.finished) return null;
  const target = b.siege.buildings.find((x) => x.id === id);
  const alive = aliveFleet(s);
  const to = ships.filter((k) => alive.has(k));
  if (!target?.alive || !target.revealed || to.length === 0) return null;
  const order: OrderCommand = { tick: b.tick, ships: to, building: id };
  s.commands.push(order);
  orderShips(b, order);
  return order;
}

export function capsuleTrayOf(s: LiveRaid): { capsule: CapsuleType; left: number }[] {
  const used = s.commands.filter(isCapsuleCommand);
  return CAPSULE_TYPES.flatMap((capsule) => {
    const total = s.capsules[capsule] ?? 0;
    if (total <= 0) return [];
    return [{ capsule, left: Math.max(0, total - used.filter((d) => d.capsule === capsule).length) }];
  });
}

export function selectCapsule(s: LiveRaid, capsule: CapsuleType): void {
  s.selectedCapsule = capsule;
  s.chosen = [];
  s.chosenType = null;
}

export type ThrowAnswer = { ok: true; capsule: CapsuleDrop } | { ok: false; code: 'NO_CAPSULE_CHOSEN' | 'NOT_COMMITTED' | 'BAD_POSITION' | 'NO_CAPSULE_LEFT' | 'FINISHED' };

/** Throw the chosen capsule at base tiles (x, y): on the base or the chosen side's field, while any is left. */
export function throwAt(s: LiveRaid, x: number, y: number): ThrowAnswer {
  const b = s.battle;
  if (!s.selectedCapsule) return { ok: false, code: 'NO_CAPSULE_CHOSEN' };
  if (s.phase === 'OVER' || b?.finished) return { ok: false, code: 'FINISHED' };
  if (s.phase !== 'LIVE' || !b) return { ok: false, code: 'NOT_COMMITTED' };
  if (!onBattleGround(s.side, x, y)) return { ok: false, code: 'BAD_POSITION' };
  if ((capsuleTrayOf(s).find((c) => c.capsule === s.selectedCapsule)?.left ?? 0) <= 0) return { ok: false, code: 'NO_CAPSULE_LEFT' };
  const capsule: CapsuleDrop = { tick: b.tick, capsule: s.selectedCapsule, x, y };
  s.commands.push(capsule);
  queueBattleCapsules(b, [capsule]);
  return { ok: true, capsule };
}

/** Commands the server has not been sent yet; they count as sent from here. */
export function takeOutbox(s: LiveRaid): BattleCommand[] {
  const out = s.commands.slice(s.sent);
  s.sent = s.commands.length;
  return out;
}

/** Where every ship of the battle is now, in base tiles (the field's turned onto its side of the base). */
export function shipsAt(b: BattleState): Map<number, { x: number; y: number }> {
  const out = new Map<number, { x: number; y: number }>();
  if (b.phase === 'SIEGE') { for (const u of b.siege.units) if (u.alive) out.set(u.idx, { x: u.x, y: u.y }); return out; }
  if (b.phase === 'ENTRY') {
    // The advance: from where each stood on the field to its place inside the edge.
    const k = Math.min(1, Math.max(0, (b.tick - b.entryAt) / Math.max(1, b.siegeAt - b.entryAt)));
    const ease = k * k * (3 - 2 * k);
    for (const u of b.field.ships) {
      if (!u.alive || u.team !== 'ATTACK') continue;
      const e = b.entries[u.fleetIdx]!;
      const from = fieldToWorld(b.side, u.x, u.y);
      out.set(u.idx, Number.isFinite(e.x) ? { x: from.x + (e.x - e.fromX) * ease, y: from.y + (e.y - e.fromY) * ease } : from);
    }
    return out;
  }
  for (const u of b.field.ships) if (u.alive) out.set(u.idx, fieldToWorld(b.side, u.x, u.y));
  return out;
}

/** Run the battle for `ms` of real time; returns the ticks stepped. */
export function advanceLive(s: LiveRaid, ms: number): number {
  const b = s.battle;
  if (s.phase !== 'LIVE' || !b) return 0;
  s.carry += ms * 30;
  let steps = 0;
  while (s.carry >= 1000 && steps < MAX_STEPS_PER_CALL && !ended(b)) {
    s.before = shipsAt(b);
    stepBattle(b);
    if (b.field.events.length > 0) s.fieldEvents.push(...b.field.events);
    s.carry -= 1000;
    steps++;
  }
  if (steps === MAX_STEPS_PER_CALL) s.carry = 0;
  return steps;
}

/** The field's events since the last call (the picture's to draw). */
export function takeFieldEvents(s: LiveRaid): FieldEvent[] {
  const out = s.fieldEvents;
  s.fieldEvents = [];
  return out;
}

/**
 * Where to draw a ship: the battle steps 30 times a second, so the picture runs one step behind and blends the last two
 * positions by how far into the next step the clock is. A ship with no past is drawn where it is.
 */
export function drawnAt(s: LiveRaid, u: { idx: number; x: number; y: number }): { x: number; y: number } {
  const was = s.before.get(u.idx) ?? u;
  const k = Math.min(1, Math.max(0, s.carry / 1000));
  return { x: was.x + (u.x - was.x) * k, y: was.y + (u.y - was.y) * k };
}

/** Read through a call: a step can end the battle, which a narrowed property would hide. */
const ended = (b: BattleState): boolean => b.finished;

/** Seconds left on the battle's clock (three minutes from the start, the field included). */
export const secondsLeft = (b: BattleState): number => Math.max(0, Math.ceil((SIEGE.maxTicks - b.tick) / SIEGE.tickRate));

/**
 * The end: what to tell the server. A battle that played itself out ends where the server's own run will; one the
 * attacker stops ends at this tick (surrender).
 */
export function endBattle(s: LiveRaid): { commands: BattleCommand[]; endTick?: number } {
  const b = s.battle;
  const commands = takeOutbox(s);
  s.phase = 'OVER';
  if (!b || b.finished) return { commands };
  const endTick = b.tick;
  surrenderBattle(b);
  stepBattle(b);
  return { commands, endTick };
}
