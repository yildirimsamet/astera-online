import {
  CAPSULE_TYPES, COMMANDER_HULL_SPECS, SHIP_TYPES, isEarlyQuit,
  type CapsuleCounts, type CapsuleType, type CommanderHull, type LootTable, type ShipType, type WornModule, type SiegeBoosts, type StoredResource,
} from '@astera/rules/base2d';
import { newTally, siegeBefore, tallyField, tallySiege, type FieldTally } from './fieldStory.js';
import {
  HERO_ABILITY_CD_TICKS, HERO_ABILITY_INITIAL_TICKS,
  SCOUT_STEP_S, SIEGE, battleResult, bodiesOf, commanderFits, createBattle, createField, fieldToWorld, formationPlaces, FIELD_FOCUS_GAP_S, FIELD_FOCUS_MAX, MEYDAN, focusShips,
  isCapsuleCommand, isFocusCommand, isHeroAbilityCommand, isPlanCommand, nearestSpot, onBattleGround, orderShips, placeFits, placeRoom, commanderAbilityBlocked,
  queueBattleCapsules, queueHeroAbility, stepBattle, surrenderBattle, takesCapsule, takesOrders, type BaseSide, type BattleCommand, type AbilityBlock,
  type BattleCommander, type BattleState, type CapsuleDrop, type FieldEvent, type FieldPlace, type FleetShip, type Formation, type SiegeEvent,
  type FieldShip, type FocusCommand, type HeroAbilityCommand, type OrderCommand, type PlanCommand, type SiegeLayoutItem, type SiegeState,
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
/** The Commander Ship's number beside the fleet's own 0…n, as the rules number it in an order (phase 14 D2). */
export const COMMANDER = -1;
/** Its card in the strip, beside the fleet's types. */
export const COMMANDER_CARD = 'COMMANDER';
export type TrayCard = ShipType | typeof COMMANDER_CARD;
/** A ship carried over the field (field tiles); `ok`, it can be set down there. */
export interface HeldShip { ship: TrayCard; x: number; y: number; ok: boolean }

export interface LiveRaid {
  raidId: string;
  phase: LivePhase;
  /** Scouting in two steps (owner 2026-12-06): the side to come in from, then the line-up on its field. */
  step: 'SIDE' | 'FORM';
  /** When the line-up began, in ms of the scout's clock (0 while choosing the side). */
  formFrom: number;
  /** A field was touched while choosing: "attack from here?" waits for yes or no. */
  asking: boolean;
  /** No base behind the field, a pirate fleet's battle (owner 2026-12-26): no side to choose, and the field's end is the battle's. */
  fieldOnly: boolean;
  layout: SiegeLayoutItem[];
  fleet: FleetShip[];
  capsules: CapsuleCounts;
  side: BaseSide;
  formation: Formation;
  /** Where each fleet ship lines up on the field (field tiles, by its place in the fleet); null until placed by hand. */
  places: (FieldPlace | null)[];
  /** The Commander Ship that came with the fleet, and where it was put by hand; null: none came, or not placed yet. */
  commander: BattleCommander | null;
  commanderPlace: FieldPlace | null;
  /** Lining up, the ship of the card being dragged, where letting go would set it down (`holdOver`); null, the hand is empty. */
  held: HeldShip | null;
  /**
   * Lining up, the placed ships being dragged while they are over a place they cannot have (owner 2026-12-27): where the
   * finger holds them. Let go there, they are back at `places`, the last good one. Null while they can stand.
   */
  dragged: { k: number; x: number; y: number }[] | null;
  battle: BattleState | null;
  /** The siege, once the battle is open (its buildings stand from the start; its ships come after the field). */
  siege: SiegeState | null;
  /** The plan first, then orders and capsules, as the server stores them. */
  commands: BattleCommand[];
  /** How many of `commands` the server has been sent. */
  sent: number;
  /** The fleet places the next order goes to. */
  chosen: number[];
  /** The type card chosen (its ships are `chosen`; lining up, the type a tap places), or none. */
  chosenType: TrayCard | null;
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
  /**
   * A live battle's start on this device's clock (ms): the battle keeps to the wall clock, so time lost in a hitch or
   * a hidden tab is caught up and the orders sent carry the server's own time (R2 S2). Null: stepped by the frame only.
   */
  startedAt: number | null;
  /** The home fleet in its line-up, shown once a field is touched (owner 2026-12-08); null when the server sent none. */
  defence: { fleet: FleetShip[]; formation: Formation; commander?: BattleCommander } | null;
  /** Where each ship stood before the last step, in base tiles, so the picture can run a step behind and blend. */
  before: Map<number, { x: number; y: number }>;
  /** What happened on the field since the picture last took it (`takeFieldEvents`). */
  fieldEvents: FieldEvent[];
  /** The same of the siege (`takeSiegeEvents`). */
  siegeEvents: SiegeEvent[];
  /** The report card's tally of the battle (`fieldStory`), every step, drawn or not. */
  tally: FieldTally;
  /** What the battle was begun with, to make it again from its start (`replayAgain`); null before it. */
  begun: BattleGiven | null;
  /** The tick the player asked how far the ability reaches (`showReach`): its ring is drawn from it on. */
  reachAt?: number;
  /** How many times a ship was put where none may stand: my strip shows its edge once for each (`FieldFrames`). */
  stripAsked?: number;
}

/** The server's answer to the commit. */
export interface BattleGiven {
  seed: number; layout: SiegeLayoutItem[]; garrisons: { buildingId: string; ships: FleetShip[] }[]; formation: Formation;
  loot?: LootTable; hold?: Record<StoredResource, number>; silenced?: boolean; fieldOnly?: boolean; boosts?: SiegeBoosts; startedAt?: number;
  attackerCommander?: BattleCommander; defenderCommander?: BattleCommander;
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
  fieldOnly?: boolean;
  commander?: BattleCommander;
  defence?: NonNullable<LiveRaid['defence']>;
}): LiveRaid {
  const fleet = input.fleet.map((f) => ({ ...f }));
  const s: LiveRaid = {
    raidId: input.raidId, phase: 'SCOUT', step: 'SIDE', formFrom: 0, asking: false, fieldOnly: input.fieldOnly ?? false, layout: input.layout, fleet, capsules: { ...input.capsules },
    side: 'S', formation: 'STANDARD', places: fleet.map(() => null), commander: input.commander ?? null, commanderPlace: null, held: null, dragged: null,
    battle: null, siege: null, commands: [], sent: 0, chosen: [], chosenType: null, selectedCapsule: null,
    carry: 0, startedAt: null, defence: input.defence ?? null, before: new Map(), fieldEvents: [], siegeEvents: [], tally: newTally(), begun: null, offer: input.offer ?? null, loot: null, hold: input.hold ?? null, silenced: input.silenced ?? false,
  };
  if (s.fieldOnly) confirmSide(s);
  return s;
}

// ── The plan ──────────────────────────────────────────────────────────────────────────────────────────────

/** A field touched while choosing: it is the one asked about ("attack from here?"). */
export function chooseSide(s: LiveRaid, side: BaseSide): void {
  if (s.phase !== 'SCOUT' || s.step !== 'SIDE') return;
  s.side = side;
  s.asking = true;
}

/** "No": the field asked about is let go. */
export function cancelSide(s: LiveRaid): void {
  s.asking = false;
}

/** "Yes" at `ms` of the scout's clock: on to the line-up, the first card in hand; the side holds from now. */
export function confirmSide(s: LiveRaid, ms = 0): void {
  if (s.phase !== 'SCOUT' || s.step !== 'SIDE') return;
  s.step = 'FORM';
  s.asking = false;
  s.formFrom = ms;
  s.chosen = [];
  s.chosenType = firstToPlace(s);
}

/** Each scout step's seconds (owner 2026-12-07): look at the base and choose the field, then line up by hand. */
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

/** How much room a fleet ship takes on the field: a Swarm's drones stand round its place. */
/** How much room a fleet ship takes on the field (the rules' line-up rule, R2 S3: the server holds a plan to it too). */
export const roomOf = placeRoom;
/** The room of fleet place `k`, the Commander Ship's included. */
export const roomAt = (s: LiveRaid, k: number): number => (k !== COMMANDER ? roomOf(s.fleet[k]!.ship) : s.commander ? COMMANDER_HULL_SPECS[s.commander.hull].radius : 0);
/** Where fleet place `k` stands in the line-up (`COMMANDER`: the Commander Ship); null until it is put down. */
export const placeOf = (s: LiveRaid, k: number): FieldPlace | null => (k === COMMANDER ? s.commanderPlace : s.places[k] ?? null);
/**
 * The Commander Ship alone at a field point, as the rules build it, under the number the battle will give it: after both
 * fleets, mine before theirs. Null: none came.
 */
export function leadShip(s: LiveRaid, at: FieldPlace): FieldShip | null {
  if (!s.commander) return null;
  const ship = createField({ seed: 0, attack: { fleet: [], places: [] }, defence: { fleet: [], formation: 'STANDARD' }, attackerCommander: s.commander, commanderPlace: at }).ships[0];
  return ship ? { ...ship, idx: [...s.fleet, ...s.defence?.fleet ?? []].reduce((n, f) => n + bodiesOf(f.ship), 0) } : null;
}
function setPlace(s: LiveRaid, k: number, at: FieldPlace): void {
  if (k === COMMANDER) s.commanderPlace = at;
  else s.places[k] = at;
}
/** The server holds the plan to both rules: ships clear of each other, and the Commander Ship clear of every one of them. */
function fits(s: LiveRaid, k: number, x: number, y: number, moving: readonly number[] = [k]): boolean {
  if (k === COMMANDER) return s.commander !== null && commanderFits(s.commander.hull, s.fleet, s.places.map((p, j) => (moving.includes(j) ? null : p)), x, y);
  if (!placeFits(s.fleet, s.places, k, x, y, moving)) return false;
  const lead = moving.includes(COMMANDER) ? null : s.commanderPlace;
  return !lead || !s.commander || commanderFits(s.commander.hull, [s.fleet[k]!], [{ x, y }], lead.x, lead.y);
}
const freeSpot = (s: LiveRaid, k: number, x: number, y: number, reach: number): FieldPlace | null => nearestSpot((px, py) => fits(s, k, px, py), x, y, reach);

/** The first card whose type still has a ship to place: in hand when lining up starts. */
const firstToPlace = (s: LiveRaid): TrayCard | null => ([COMMANDER_CARD, ...SHIP_TYPES] as const).find((card) => unplacedOf(s, card) > 0) ?? null;

/** How many ships of a type still wait to be placed. */
export const unplacedOf = (s: LiveRaid, card: TrayCard): number =>
  card === COMMANDER_CARD ? (s.commander && !s.commanderPlace ? 1 : 0) : s.fleet.filter((f, k) => f.ship === card && s.places[k] === null).length;
/** The fleet place of the card's next ship to put down; null: none is left. */
export function nextOf(s: LiveRaid, card: TrayCard): number | null {
  if (unplacedOf(s, card) === 0) return null;
  return card === COMMANDER_CARD ? COMMANDER : s.fleet.findIndex((f, j) => f.ship === card && s.places[j] === null);
}

/** The Commander Ship's card, first in the strip: 1 while it waits to be placed, and in the fight while it flies. Null: none came. */
export function commanderCard(s: LiveRaid): { hull: CommanderHull; level: number; left: number } | null {
  if (!s.commander) return null;
  return { hull: s.commander.hull, level: s.commander.level, left: s.battle ? (aliveFleet(s).has(COMMANDER) ? 1 : 0) : unplacedOf(s, COMMANDER_CARD) };
}

/** Lining up, the cards: every type of the fleet with the ships still to place. */
export function scoutTray(s: LiveRaid): { ship: ShipType; left: number; level: number; parts: readonly WornModule[] }[] {
  return fleetTray(s).map((c) => ({ ship: c.ship, left: unplacedOf(s, c.ship), level: c.level, parts: c.parts }));
}

/**
 * Lining up, one ship of the card in hand goes under the finger, or the nearest free spot by it (owner 2026-12-07):
 * its fleet place, or null where none fits. The last of a type leaves no card in hand: the player taps the next one
 * (owner 2026-12-09).
 */
export function placeAt(s: LiveRaid, x: number, y: number): number | null {
  const ship = s.chosenType;
  if (s.phase !== 'SCOUT' || s.step !== 'FORM' || !ship) return null;
  const k = nextOf(s, ship);
  if (k === null) return null;
  const spot = freeSpot(s, k, x, y, 2 * roomAt(s, k) + 1);
  if (!spot) return null;
  setPlace(s, k, spot);
  if (unplacedOf(s, ship) === 0) s.chosenType = null;
  return k;
}

/**
 * A card dragged over the field (owner 2026-12-22): its next ship stays under the finger as a placed one does (owner
 * 2026-12-31: carried to the nearest free spot it stuck to the ships already placed), not `ok` where it cannot stand. Off
 * the field the hand is empty.
 */
export function holdOver(s: LiveRaid, ship: TrayCard, at: { x: number; y: number } | null): void {
  const k = nextOf(s, ship);
  if (!at || k === null || at.x < 0 || at.x > MEYDAN.width || at.y < 0 || at.y > MEYDAN.depth) { s.held = null; return; }
  s.held = { ship, x: at.x, y: at.y, ok: fits(s, k, at.x, at.y) };
}

/** Put fleet ship `k` at field point (x, y): only inside the strip and clear of every other ship. */
export function moveShip(s: LiveRaid, k: number, x: number, y: number): boolean {
  if (s.phase !== 'SCOUT' || !placeOf(s, k) || !fits(s, k, x, y)) return false;
  setPlace(s, k, { x, y });
  return true;
}

/**
 * Ship `k` dragged to (x, y): with it every other chosen ship, in its shape; one not chosen goes alone. Where one of them
 * cannot stand none is moved, but all stay under the finger (`dragged`).
 */
export function moveChosen(s: LiveRaid, k: number, x: number, y: number): boolean {
  const at = placeOf(s, k);
  if (s.phase !== 'SCOUT' || !at) return false;
  const group = s.chosen.includes(k) ? s.chosen.filter((j) => placeOf(s, j)) : [k];
  const dx = x - at.x, dy = y - at.y;
  const to = group.flatMap((j) => {
    const p = placeOf(s, j);
    return p ? [{ k: j, x: Math.round((p.x + dx) * 100) / 100, y: Math.round((p.y + dy) * 100) / 100 }] : [];
  });
  const ok = to.every((p) => fits(s, p.k, p.x, p.y, group));
  s.dragged = ok ? null : to;
  if (ok) for (const p of to) setPlace(s, p.k, { x: p.x, y: p.y });
  return ok;
}

/**
 * A tap on one of my ships (owner 2026-12-07): it alone is chosen; tapped again, every ship of its type (placed while
 * lining up, still flying in the battle); tapped again on one of those, that one alone.
 */
export function tapShip(s: LiveRaid, k: number): void {
  if (k === COMMANDER) {
    // One of a kind: there is no type to widen the choice to.
    s.chosen = [COMMANDER];
    if (s.phase !== 'SCOUT') s.chosenType = COMMANDER_CARD;
    s.selectedCapsule = null;
    return;
  }
  const f = s.fleet[k];
  if (!f) return;
  const lining = s.phase === 'SCOUT';
  if (s.chosen.length === 1 && s.chosen[0] === k) {
    const alive = aliveFleet(s);
    s.chosen = s.fleet.flatMap((g, j) => (g.ship === f.ship && (lining ? s.places[j] : alive.has(j)) ? [j] : []));
    if (!lining) s.chosenType = f.ship;
  } else {
    s.chosen = [k];
    if (!lining) s.chosenType = null;
  }
  s.selectedCapsule = null;
}

/** Whether a ship of the fleet stands on the field yet: without one there is no attack. The Commander Ship does not attack alone. */
export const anyPlaced = (s: LiveRaid): boolean => s.places.some((p) => p !== null);

/**
 * "Attack": the plan goes to the server (once); the battle waits for its answer. What stands on the field fights, and
 * nothing else (owner 2026-12-31): a ship left on its card stays out, the Commander Ship too, and flies home as it came.
 */
export function commitPlan(s: LiveRaid): PlanCommand | null {
  if (s.phase !== 'SCOUT' || !anyPlaced(s)) return null;
  s.dragged = null;
  s.held = null;
  const plan: PlanCommand = { tick: 0, side: s.side, places: [...s.places], ...(s.commander ? { commanderPlace: s.commanderPlace } : {}) };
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
export function beginBattle(s: LiveRaid, battle: BattleGiven): void {
  s.begun = battle;
  s.silenced = battle.silenced ?? false;
  s.fieldOnly = battle.fieldOnly ?? false;
  s.startedAt = battle.startedAt ?? null;
  if (battle.hold) s.hold = battle.hold;
  s.loot = battle.loot ?? null;
  s.layout = battle.layout;
  s.commander = battle.attackerCommander ?? null;
  const plan = s.commands.find(isPlanCommand) ?? { tick: 0 as const, side: s.side, places: formationPlaces(s.fleet, s.formation, 'ATTACK') };
  s.battle = createBattle({
    layout: battle.layout, seed: battle.seed, fleet: s.fleet, plan, held: battle.garrisons, formation: battle.formation,
    silenced: s.silenced, ...(s.fieldOnly ? { fieldOnly: true } : {}), ...(battle.boosts ? { boosts: battle.boosts } : {}),
    ...(battle.attackerCommander ? { attackerCommander: battle.attackerCommander } : {}),
    ...(battle.defenderCommander ? { defenderCommander: battle.defenderCommander } : {}),
  });
  s.siege = s.battle.siege;
  if (s.commands.length === 0) { s.commands = [plan]; s.sent = 1; }
  for (const c of s.commands) if (!isPlanCommand(c)) {
    if (isCapsuleCommand(c)) queueBattleCapsules(s.battle, [c]);
    else if (isHeroAbilityCommand(c)) queueHeroAbility(s.battle, c);
    else if (isFocusCommand(c)) focusShips(s.battle, c);
    else orderShips(s.battle, c);
  }
  // The mother ship stands behind the line-up its escort began in (`motherSpot`), however the battle was opened.
  if (s.fieldOnly) Object.assign(s, { side: plan.side, defence: { fleet: battle.garrisons.flatMap((g) => g.ships), formation: battle.formation } });
  // The ships chosen while lining up stay chosen (a group picked there is sent at a building); the card in hand goes.
  s.chosenType = null;
  s.phase = 'LIVE';
}

export interface HeroAbilityStatus {
  hull: CommanderHull;
  level: number;
  alive: boolean;
  hpRatio: number;
  cdSeconds: number;
  cdTotalSeconds: number;
  activeSeconds: number;
  ready: boolean;
  /** Why it cannot be used now: no ship, on its way back, or nothing it would do anything to. */
  blocked: AbilityBlock | null;
  /** NO_TARGET because nothing at all is within its reach; false: something is, but the ability does nothing to it. */
  far: boolean;
  activesUsed: number;
}

/**
 * How far each ability reaches, tiles, on the field and over the base (design audit A7). Told here to the player only: the
 * engine keeps its own (`commanderAbilityBlocked`), and `v2base-commander-runway.test.ts` holds the two together.
 */
export const ABILITY_REACH: Readonly<Record<CommanderHull, { field: number; siege: number }>> = {
  AKINCI: { field: COMMANDER_HULL_SPECS.AKINCI.salvo.reach, siege: COMMANDER_HULL_SPECS.AKINCI.salvo.siegeReach },
  HISAR: { field: COMMANDER_HULL_SPECS.HISAR.aegis.reach, siege: 7.5 },
  KILAVUZ: { field: COMMANDER_HULL_SPECS.KILAVUZ.breaker.reach, siege: COMMANDER_HULL_SPECS.KILAVUZ.breaker.siegeReach },
};

/** Whether anything the ability is for stands within its reach. A hidden ship does not count: the key must not give it away. */
function anyInReach(b: BattleState, hull: CommanderHull, idx: number): boolean {
  if (b.phase === 'SIEGE') {
    const u = b.siege.units[idx];
    return u !== undefined && b.siege.buildings.some((x) => x.alive && x.revealed && (hull === 'AKINCI' || x.isDefense) && Math.hypot(x.cx - u.x, x.cy - u.y) <= ABILITY_REACH[hull].siege);
  }
  const u = b.field.ships[idx];
  return u !== undefined && b.field.ships.some((f) => f.alive && f.stealth === 0 && f.team !== u.team && Math.hypot(f.x - u.x, f.sy - u.sy) <= ABILITY_REACH[hull].field);
}

/** Live HUD status of the attacking Commander Ship's active ability (fixed slot; stays visible on death with `alive: false`). */
export function heroAbilityStatus(s: LiveRaid): HeroAbilityStatus | null {
  const b = s.battle;
  if (!b) return null;
  const inSiege = b.phase === 'SIEGE';
  const siegeRt = inSiege ? b.siege.commanderRuntime : undefined;
  const fieldRt = b.field.commanderRuntime?.ATTACK;
  if (!fieldRt) return null;
  const unit = siegeRt ? b.siege.units[siegeRt.unitIdx] : b.field.ships[fieldRt.shipIdx];
  const alive = Boolean(unit?.alive);
  const hpRatio = alive && unit && unit.maxHp > 0 ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : 0;
  const activeCd = siegeRt ? siegeRt.activeCd : fieldRt.activeCd;
  const activeLeft = siegeRt ? siegeRt.activeLeft : fieldRt.activeLeft;
  const activesUsed = siegeRt ? siegeRt.activesUsed : fieldRt.activesUsed;
  const last = s.commands.findLast(isHeroAbilityCommand);
  const cdSeconds = activeCd / MEYDAN.tickRate;
  const cdTotalSeconds = (activesUsed === 0 ? HERO_ABILITY_INITIAL_TICKS : HERO_ABILITY_CD_TICKS) / MEYDAN.tickRate;
  // The engine's own rule: an open button always works, and a shut one says why. A tap given and not played yet shuts it too.
  const blocked = last && last.tick >= b.tick ? 'COOLDOWN' : commanderAbilityBlocked(b);
  const ready = s.phase === 'LIVE' && blocked === null;
  return {
    hull: fieldRt.hull,
    level: fieldRt.level,
    alive,
    hpRatio,
    cdSeconds,
    cdTotalSeconds,
    activeSeconds: activeLeft / MEYDAN.tickRate,
    ready,
    blocked,
    far: blocked === 'NO_TARGET' && !anyInReach(b, fieldRt.hull, siegeRt ? siegeRt.unitIdx : fieldRt.shipIdx),
    activesUsed,
  };
}

/** A press on the shut key: the ability's reach is drawn round the ship for a while. No order, nothing is stored or sent. */
export function showReach(s: LiveRaid): void {
  if (s.battle) s.reachAt = s.battle.tick;
}

/** Fires the Commander Ship's manual active ability at the current battle tick and queues `HeroAbilityCommand` for checkpoints. */
export function triggerHeroAbility(s: LiveRaid): HeroAbilityCommand | null {
  const b = s.battle;
  const st = heroAbilityStatus(s);
  if (!b || !st?.ready) return null;
  const cmd: HeroAbilityCommand = { tick: b.tick, hero: true };
  s.commands.push(cmd);
  queueHeroAbility(b, cmd);
  return cmd;
}

/** The opening's hold: the ships stand where they were set while the camera comes over them and the screen changes. */
export const OPENING_MS = 700;

/**
 * A battle just started by this commander (owner 2026-12-22: the picture froze, then the ships had jumped off their
 * places). Its first step, where both fleets think at once and the dearest of all, is worked out now, before anything
 * moves; the battle's clock runs only after `OPENING_MS`, so what the change of screens costs is not caught up in a leap.
 * The server allows a commander 5 s behind (`LATE_TICKS`).
 */
export function openBattle(s: LiveRaid): void {
  if (!s.battle) return;
  stepOnce(s, s.battle, false);
  if (s.startedAt !== null) s.startedAt += OPENING_MS;
  s.carry = -OPENING_MS * 30 - 1000;
}

/** Ships that go on under another number: the old one to the new. What is remembered of a ship by its number moves along. */
export type Renumbering = ReadonlyMap<number, number>;

/**
 * The line-up numbers the whole fleet, on the field or not, and both sides' Commander Ships after it; the battle numbers
 * only what fights. Null: everything came, and every number stays.
 */
export function numbersAtStart(s: LiveRaid): Renumbering | null {
  if (!s.battle) return null;
  const { ships, commanderRuntime } = s.battle.field;
  if (ships.length === 0 || (s.battle.fleet.every((_, k) => ships.some((u) => u.team === 'ATTACK' && u.fleetIdx === k)) && (!s.commander || commanderRuntime?.ATTACK))) return null;
  const first: number[] = [];
  const whole = s.fleet.reduce((n, f) => { first.push(n); return n + bodiesOf(f.ship); }, 0);
  const home = ships.filter((u) => u.team === 'DEFENSE' && u.commander === undefined);
  const lead = new Map<number, number>();
  return new Map(ships.map((u) => {
    if (u.commander !== undefined) return [whole + home.length + (u.team === 'DEFENSE' && s.commander ? 1 : 0), u.idx];
    if (u.team === 'DEFENSE') return [whole + u.idx - home[0]!.idx, u.idx];
    if (!lead.has(u.fleetIdx)) lead.set(u.fleetIdx, u.idx);
    return [first[u.fleetIdx]! + u.idx - lead.get(u.fleetIdx)!, u.idx];
  }));
}

/**
 * The Commander Ship's number on the field and the one it takes in the siege: the rules number it after both fleets there,
 * after its own fleet here, where a foe's stood. Null: there is no ship, or its number stays.
 */
export function numbersAtSiege(b: BattleState): Renumbering | null {
  const from = b.field.commanderRuntime?.ATTACK?.shipIdx, to = b.siege.commanderRuntime?.unitIdx;
  return from === undefined || to === undefined || from === to ? null : new Map([[from, to]]);
}
/** What was kept under the old numbers, kept under the new. */
export function moveNumbers<T>(kept: Map<number, T>, moved: Renumbering): void {
  const was = [...moved].map(([from, to]) => ({ to, had: kept.has(from), value: kept.get(from) as T }));
  for (const [from, to] of moved) { kept.delete(from); kept.delete(to); }
  for (const { to, had, value } of was) if (had) kept.set(to, value);
}

/** One step of the battle, the field's news of it kept; `quiet`, it is counted but not shown. */
function stepOnce(s: LiveRaid, b: BattleState, quiet: boolean): void {
  s.before = shipsAt(b);
  const onField = b.phase === 'FIELD';
  const siege = onField ? null : siegeBefore(b.siege);
  stepBattle(b);
  if (siege) tallySiege(s.tally, b.tick, siege, b.siege);
  const moved = onField && b.phase === 'SIEGE' ? numbersAtSiege(b) : null;
  if (moved) moveNumbers(s.before, moved);
  if (onField && b.field.events.length > 0) {
    tallyField(s.tally, b.field.tick, b.field.events, b.field.ships);
    if (!quiet) s.fieldEvents.push(...b.field.events);
  }
  if (!onField && !quiet) s.siegeEvents.push(...b.siege.events);
}

// ── The battle ────────────────────────────────────────────────────────────────────────────────────────────

/** Every ship of the fleet by type: how many there are, how many still fly, at what level. */
export function fleetTray(s: LiveRaid): { ship: ShipType; total: number; alive: number; level: number; parts: readonly WornModule[] }[] {
  const alive = aliveFleet(s);
  return SHIP_TYPES.flatMap((ship) => {
    const mine = s.fleet.flatMap((f, k) => (f.ship === ship ? [k] : []));
    if (mine.length === 0) return [];
    const first = s.fleet[mine[0]!]!;
    // The parts a type wears were frozen on every ship of it when the fleet left (C1): the first one names them.
    return [{ ship, total: mine.length, alive: mine.filter((k) => alive.has(k)).length, level: first.level, parts: first.modules ?? [] }];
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

/** The fleet place a drawn ship belongs to (`COMMANDER`: the Commander Ship); null for a defender. */
export function fleetIdxOf(s: LiveRaid, unitIdx: number): number | null {
  const b = s.battle;
  if (!b) return null;
  const u = b.phase === 'SIEGE' ? b.siege.units[unitIdx] : b.field.ships[unitIdx];
  if (u?.team !== 'ATTACK') return null;
  return 'fleetIdx' in u ? u.fleetIdx : u.drop;
}

export function chooseShips(s: LiveRaid, ks: readonly number[]): void {
  const alive = aliveFleet(s);
  s.chosen = ks.filter((k) => alive.has(k));
  s.chosenType = null;
  s.selectedCapsule = null;
}

/** Ships of one kind this close (tiles) on the field are one group to a tap (owner 2026-12-15). */
export const FOCUS_KIN = 6;

/** Focus orders this battle still holds (owner 2026-12-15: three on the field). */
export const focusLeft = (s: LiveRaid): number => FIELD_FOCUS_MAX - s.commands.filter(isFocusCommand).length;

/** Seconds until the field takes another focus order (0: now). */
export function focusWait(s: LiveRaid): number {
  const last = s.commands.filter(isFocusCommand).at(-1);
  if (!s.battle || !last) return 0;
  return Math.max(0, (last.tick + FIELD_FOCUS_GAP_S * MEYDAN.tickRate - s.battle.tick) / MEYDAN.tickRate);
}

/** The field takes a focus order now: fought, one left, the last one long enough ago. */
export function canFocus(s: LiveRaid): boolean {
  const b = s.battle;
  return s.phase === 'LIVE' && b?.phase === 'FIELD' && !b.field.finished && focusLeft(s) > 0 && focusWait(s) === 0;
}

/** The living ships of the kind of field ship `idx`, on its side, within `FOCUS_KIN` of it. */
function kinOf(b: BattleState, idx: number): FieldShip[] {
  const u = b.field.ships[idx];
  if (!u) return [];
  return b.field.ships.filter((o) => o.alive && o.team === u.team && o.ship === u.ship && o.commander === u.commander && Math.hypot(o.x - u.x, o.y - u.y) <= FOCUS_KIN);
}

/** A tap on my field ship `idx`: it and its kind beside it are chosen. */
export function chooseKin(s: LiveRaid, idx: number): void {
  if (!s.battle) return;
  s.chosen = [...new Set(kinOf(s.battle, idx).map((u) => u.fleetIdx))];
  s.chosenType = null;
  s.selectedCapsule = null;
}

/** The living of `ships` an order moves: every ship but a Repair ship, which strikes nothing (owner 2026-12-22). */
export function orderable(s: LiveRaid, ships: readonly number[] = s.chosen): number[] {
  const alive = aliveFleet(s);
  return ships.filter((k) => alive.has(k) && (k === COMMANDER || takesOrders(s.fleet[k]!.ship)));
}

/** The chosen ships go for foe `idx` and its kind beside it: refused when the field takes no order now. */
export function focusAt(s: LiveRaid, idx: number): FocusCommand | null {
  const b = s.battle;
  if (!b || !canFocus(s) || b.field.ships[idx]?.team !== 'DEFENSE') return null;
  const ships = orderable(s);
  if (ships.length === 0) return null;
  const order: FocusCommand = { tick: b.tick, ships, foes: [...new Set(kinOf(b, idx).map((u) => u.fleetIdx))] };
  s.commands.push(order);
  focusShips(b, order);
  return order;
}

/**
 * The ship cards are shut while the field takes no order (owner 2026-12-09 M8; from 2026-12-15 open while a focus order
 * can be given): from the siege on a card chooses ships to send at a building again.
 */
export const cardsLocked = (s: LiveRaid): boolean => s.battle?.phase === 'FIELD' && !canFocus(s);

export function chooseType(s: LiveRaid, ship: TrayCard): void {
  if (cardsLocked(s)) return;
  // Lining up, a card is the type the next tap places (one with ships left to place).
  if (s.phase === 'SCOUT') {
    if (unplacedOf(s, ship) > 0) s.chosenType = ship;
    return;
  }
  const alive = aliveFleet(s);
  s.chosen = ship === COMMANDER_CARD ? (alive.has(COMMANDER) ? [COMMANDER] : []) : s.fleet.flatMap((f, k) => (f.ship === ship && alive.has(k) ? [k] : []));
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
  const to = orderable(s, ships);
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

export type ThrowAnswer = { ok: true; capsule: CapsuleDrop } | { ok: false; code: 'NO_CAPSULE_CHOSEN' | 'NOT_COMMITTED' | 'BAD_POSITION' | 'FIELD_FIRST' | 'SIEGE_ONLY' | 'NO_CAPSULE_LEFT' | 'FINISHED' };

/** Throw the chosen capsule at base tiles (x, y), while any is left: on the chosen side's field, and from the siege on the base. */
export function throwAt(s: LiveRaid, x: number, y: number): ThrowAnswer {
  const b = s.battle;
  if (!s.selectedCapsule) return { ok: false, code: 'NO_CAPSULE_CHOSEN' };
  if (s.phase === 'OVER' || b?.finished) return { ok: false, code: 'FINISHED' };
  if (s.phase !== 'LIVE' || !b) return { ok: false, code: 'NOT_COMMITTED' };
  if (!onBattleGround(s.side, x, y)) return { ok: false, code: 'BAD_POSITION' };
  if (!takesCapsule(b, s.selectedCapsule, x, y)) return { ok: false, code: s.selectedCapsule === 'BREAKER' ? 'SIEGE_ONLY' : 'FIELD_FIRST' };
  if ((capsuleTrayOf(s).find((c) => c.capsule === s.selectedCapsule)?.left ?? 0) <= 0) return { ok: false, code: 'NO_CAPSULE_LEFT' };
  const capsule: CapsuleDrop = { tick: b.tick, capsule: s.selectedCapsule, x, y };
  s.commands.push(capsule);
  queueBattleCapsules(b, [capsule]);
  return { ok: true, capsule };
}

/**
 * A checkpoint that did not get through is never a surrender (R2 S5; owner 2026-12-08: an early quit is punished, a
 * dropped line is not). A lost line puts its commands back to go again (one checkpoint is in flight at a time); a battle
 * the server already settled is read; any other refusal lets the battle play out with what the server has.
 */
export function checkpointFailed(s: LiveRaid, commands: readonly BattleCommand[], code: string): 'RETRY' | 'SETTLED' | 'PLAY_OUT' {
  if (code === 'NOT_ACTIVE') return 'SETTLED';
  if (code !== 'NETWORK' && code !== 'UNREACHABLE') return 'PLAY_OUT';
  s.sent -= commands.length;
  return 'RETRY';
}

/** Giving up now would be an early quit (owner 2026-12-08): the first 30 s of the battle, no star yet. */
export const quitsEarly = (s: LiveRaid): boolean => s.battle !== null && !s.battle.finished && isEarlyQuit(s.battle.tick, battleResult(s.battle).stars);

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
  for (const u of b.field.ships) if (u.alive) out.set(u.idx, fieldToWorld(b.side, u.x, u.y));
  return out;
}

/** More than this far behind the clock, the steps are caught up without their effects (they are long gone). */
const QUIET_BEHIND = 2 * 30 * 1000;

/**
 * Run the battle for `ms` of real time; returns the ticks stepped. A live battle with a start keeps to the wall clock
 * (`now`) instead: what it is behind is caught up a second per call, and only the last two seconds show their effects.
 * The field's effects are taken only from the ticks that ran the field (R2 F2: its last ones stay on it afterwards).
 */
export function advanceLive(s: LiveRaid, ms: number, now = Date.now()): number {
  const b = s.battle;
  if (s.phase !== 'LIVE' || !b) return 0;
  const clocked = s.startedAt !== null;
  s.carry = clocked ? (now - (s.startedAt ?? now)) * 30 - b.tick * 1000 : s.carry + ms * 30;
  const quiet = s.carry > QUIET_BEHIND;
  let steps = 0;
  while (s.carry >= 1000 && steps < MAX_STEPS_PER_CALL && !ended(b)) {
    const was = b.tick;
    stepOnce(s, b, quiet);
    // On the clock, a step that moved no tick (a phase changing hands) owes nothing.
    s.carry -= clocked ? (b.tick - was) * 1000 : 1000;
    steps++;
  }
  if (steps === MAX_STEPS_PER_CALL && !clocked) s.carry = 0;
  if (steps > 0) letLostGo(s);
  return steps;
}

/** The chosen that died are chosen no more, and a card whose last ship died is put down (owner 2026-12-22). */
function letLostGo(s: LiveRaid): void {
  if (s.chosen.length === 0) return;
  const alive = aliveFleet(s);
  s.chosen = s.chosen.filter((k) => alive.has(k));
  if (s.chosen.length === 0) s.chosenType = null;
}

/** The field's events since the last call (the picture's to draw). */
export function takeFieldEvents(s: LiveRaid): FieldEvent[] {
  const out = s.fieldEvents;
  s.fieldEvents = [];
  return out;
}

/** The siege's events since the last call. */
export function takeSiegeEvents(s: LiveRaid): SiegeEvent[] {
  const out = s.siegeEvents;
  s.siegeEvents = [];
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
export function endBattle(s: LiveRaid, surrender = true): { commands: BattleCommand[]; endTick?: number } {
  const b = s.battle;
  const commands = takeOutbox(s);
  s.phase = 'OVER';
  if (!b || b.finished || !surrender) return { commands };
  const endTick = b.tick;
  surrenderBattle(b);
  stepBattle(b);
  return { commands, endTick };
}
