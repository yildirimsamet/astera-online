import {
  MEYDAN, battleResult, createBattle, focusShips, formationPlaces, freeSpot, lessonSetup, orderShips, placeFits, queueBattleCapsules, stepBattle, fieldToWorld, validatePlan,
  type BaseSide, type BattleState, type FieldPlace, type FleetShip, type LessonId, type LessonSetup,
} from '../src/siege2d/index.js';
import { SHIP_TYPES, type CapsuleType, type ShipType } from '../src/base2d/index.js';

/**
 * HOW A LESSON IS PLAYED BY TWO PEOPLE WHO ARE NOT THERE (v2 growth phase 11). The thoughtless one takes the field the
 * screen offers first and the standard line-up, and gives no order. The learner does the same but for the lesson's one
 * thing. It stands here, not in the rules: what passes a lesson must never reach a phone.
 */
/** The field the line-up screen holds until another is touched. */
export const FIRST_SIDE: BaseSide = 'S';
/** How far a ship is shifted from its place, at most, along each axis (tiles). */
const SHIFT = 1.2;

export interface Play {
  side?: BaseSide;
  /** Where the ships stand; the standard line-up without it. */
  places?: (fleet: readonly FleetShip[]) => FieldPlace[];
  /** What the player does while it runs, asked before each step. */
  hand?: () => (b: BattleState) => void;
}

const random = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** The places with each ship nudged a little, as no hand lands twice on the same spot; run 0 is the line-up itself. */
export function nudged(fleet: readonly FleetShip[], at: readonly FieldPlace[], run: number): FieldPlace[] {
  const places = [...at];
  if (run === 0) return places;
  const rnd = random(run);
  places.forEach((p, k) => {
    for (let tries = 0; tries < 6; tries++) {
      const x = p.x + (rnd() * 2 - 1) * SHIFT, y = p.y + (rnd() * 2 - 1) * SHIFT;
      if (placeFits(fleet, places, k, x, y)) { places[k] = { x, y }; return; }
    }
  });
  return places;
}

export function begin(of: LessonId | Omit<LessonSetup, 'id'>, play: Play, run: number): { battle: BattleState; hand: (b: BattleState) => void } {
  const setup = typeof of === 'string' ? lessonSetup(of) : of, { fleet } = setup;
  const places = nudged(fleet, play.places?.(fleet) ?? formationPlaces(fleet, 'STANDARD', 'ATTACK'), run);
  const plan = { side: play.side ?? FIRST_SIDE, places };
  // The server refuses such a battle, so what it measures would be nothing a player can do.
  if (validatePlan(plan, fleet)) throw new Error('No screen allows this line-up');
  return { battle: createBattle({ ...setup, plan }), hand: play.hand?.() ?? (() => undefined) };
}
export function played(id: LessonId | Omit<LessonSetup, 'id'>, play: Play, run: number): { stars: number; percent: number; ticks: number; siege: boolean } {
  const { battle, hand } = begin(id, play, run);
  while (!battle.finished) { hand(battle); stepBattle(battle); }
  const { stars, percent, ticks } = battleResult(battle);
  return { stars, percent, ticks, siege: battle.siegeAt >= 0 };
}

const every = (b: BattleState): number[] => b.fleet.map((_, k) => k);
/** The whole fleet sent at these buildings, one after another, once the siege is on. */
export const strike = (...buildings: readonly string[]) => () => {
  let sent: string | undefined;
  return (b: BattleState): void => {
    if (b.phase !== 'SIEGE') return;
    const next = buildings.find((id) => b.siege.buildings.some((x) => x.id === id && x.alive));
    if (next === undefined || next === sent) return;
    sent = next;
    orderShips(b, { tick: b.tick, ships: every(b), building: next });
  };
};
/** The fleet, or its ships of one type, sent at every home ship of a type, this long after the field opens. */
export const focusOn = (ship: ShipType, seconds: number, own?: ShipType) => (b: BattleState): void => {
  if (b.phase !== 'FIELD' || b.tick !== Math.round(seconds * MEYDAN.tickRate)) return;
  const foes = b.held.flatMap((h) => h.ships).flatMap((s, k) => (s.ship === ship ? [k] : []));
  focusShips(b, { tick: b.tick, ships: every(b).filter((k) => own === undefined || b.fleet[k]!.ship === own), foes });
};
/** A capsule over the middle of the fleet, once, the moment its hulls are down to this share. */
export const throwAt = (capsule: CapsuleType, share: number) => () => {
  let thrown = false;
  return (b: BattleState): void => {
    if (thrown) return;
    const mine = b.phase === 'SIEGE' ? b.siege.units : b.field.ships.filter((u) => u.team === 'ATTACK');
    const alive = mine.filter((u) => u.alive), whole = mine.reduce((n, u) => n + u.maxHp, 0), left = alive.reduce((n, u) => n + u.hp, 0);
    if (alive.length === 0 || left > share * whole) return;
    thrown = true;
    const mid = alive.map((u) => (b.phase === 'SIEGE' ? { x: u.x, y: u.y } : fieldToWorld(b.side, u.x, u.y)));
    queueBattleCapsules(b, [{ tick: b.tick, capsule, x: mid.reduce((n, p) => n + p.x, 0) / mid.length, y: mid.reduce((n, p) => n + p.y, 0) / mid.length }]);
  };
};
/** The ships set down one after another where they are wished, each on the free place nearest to it, as the screen does. */
const setDown = (fleet: readonly FleetShip[], wished: readonly FieldPlace[]): FieldPlace[] => {
  const at: FieldPlace[] = [];
  wished.forEach((p, k) => {
    const spot = freeSpot(fleet, at, k, p.x, p.y, 20);
    if (!spot) throw new Error('No room for this line-up');
    at[k] = spot;
  });
  return at;
};
/** Two rows: these types across the front edge of the strip, the others at its back edge. */
export const ahead = (first: readonly ShipType[], front = 40, back = 49) => (fleet: readonly FleetShip[]): FieldPlace[] => {
  const row = (of: number[], y: number, at: FieldPlace[]): void => { of.forEach((k, i) => { at[k] = { x: MEYDAN.width / 2 + (i - (of.length - 1) / 2) * 2.9, y }; }); };
  const at: FieldPlace[] = [];
  row(fleet.flatMap((f, k) => (first.includes(f.ship) ? [k] : [])), front, at);
  row(fleet.flatMap((f, k) => (first.includes(f.ship) ? [] : [k])), back, at);
  return setDown(fleet, at);
};

export const THOUGHTLESS: Play = {};
/** The fleet's ships type by type, as the cards stand in the tray. */
const byCard = (fleet: readonly FleetShip[]): number[][] => SHIP_TYPES.flatMap((ship) => { const of = fleet.flatMap((f, k) => (f.ship === ship ? [k] : [])); return of.length > 0 ? [of] : []; });
/** Rows of ships, one row a `group`, the first across `y`. */
const rows = (fleet: readonly FleetShip[], groups: readonly number[][], y: number): FieldPlace[] => {
  const at: FieldPlace[] = [];
  groups.forEach((g, r) => { g.forEach((k, i) => { at[k] = { x: MEYDAN.width / 2 + (i - (g.length - 1) / 2) * Math.min(2.9, 44 / g.length), y: y + r * 4 }; }); });
  return setDown(fleet, at);
};
/** Two more thoughtless hands: a phone has no standard line-up, its player taps the cards one after another, all in one row or a row a card. */
export const HANDS: Readonly<Record<'ONE_ROW' | 'ROW_A_CARD', Play>> = {
  ONE_ROW: { places: (fleet) => rows(fleet, [byCard(fleet).flat()], 48) },
  ROW_A_CARD: { places: (fleet) => rows(fleet, byCard(fleet), 44) },
};
export const LEARNER: Readonly<Record<LessonId, Play>> = {
  TWO_BATTERIES: { side: 'E' },
  HAIL: { places: ahead(['BULWARK']) },
  MENDERS: { hand: () => focusOn('REPAIR', 3) },
  LONE_TOWER: { hand: strike('harpoon-1') },
  CAULDRON: { hand: () => { const first = throwAt('MEND', 0.7)(), second = throwAt('MEND', 0.45)(); return (b) => { first(b); second(b); }; } },
  STRONGHOLD: {
    side: 'E', places: ahead(['BULWARK'], 40, 54),
    hand: () => {
      const focus = focusOn('REPAIR', 2, 'SNIPER'), order = strike('harpoon-1', 'cc')(), mend = throwAt('MEND', 0.6)();
      return (b) => { focus(b); order(b); mend(b); };
    },
  },
};
