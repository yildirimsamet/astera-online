import { BASE_SIDES, MEYDAN, bodiesOf, bodyRadius, fieldToWorld, inDeployZone, worldToField, type BaseSide } from '@astera/rules/siege2d';
import { flightHeight } from './shipLook.js';
import { COMMANDER, canFocus, chooseKin, chooseSide, clearChoice, fleetIdxOf, focusAt, leadShip, nextOf, orderAt, orderable, placeAt, placeOf, roomAt, shipsAt, tapShip, throwAt, type LiveRaid, type ThrowAnswer } from './liveRaid.js';

/**
 * A FINGER ON THE BATTLE (meydan plan 2026-12-06, owner 2026-12-07), in base tiles. Choosing the field, a tap on one
 * asks "attack from here?"; lining up, a tap or a held finger on the strip puts ships of the card there, a tap on a
 * placed ship chooses it (again: its type), and a placed ship is gripped to drag it, its chosen fellows with it. Fighting: a chosen
 * capsule goes where the finger lands; on the field, while a focus order can be given, a tap on my ship chooses it and
 * its kind beside it and a tap on a foe sends them there (owner 2026-12-15); once the fleet advances on the base a tap
 * on one of my ships chooses it and a tap on a building sends the chosen ships at it. A tap on nothing it could act on lets
 * go of what is chosen (owner 2026-12-18), except while the field takes no order: that group is kept for the siege.
 */
export type TapAnswer =
  | { did: 'SIDE' | 'PLACED' | 'CHOSEN' | 'ORDER' | 'FOCUS' | 'CAPSULE' | 'CLEARED' }
  | { did: 'NONE'; why: 'CHOOSE_FIRST' | 'REPAIR_ORDER' | Exclude<ThrowAnswer, { ok: true }>['code'] | null };

/** A point of the ground in base tiles. */
interface Tile { x: number; y: number }

/**
 * Ships fly over their ground point, each at its own height (`flightHeight`), so a finger on a hull reads a different
 * ground point for each height along its line of sight (owner 2026-12-07 "tap the ship, not its shadow", 2026-12-15).
 * Picking and gripping ask that `Sight` for each ship's point at the ship's own height; fields, buildings and capsules
 * stay on the ground.
 */
export type Sight = (height: number) => Tile;

/** Room around a ship's body that still counts as a finger on it. */
const FINGER = 0.9;

/** A hull's own radius, by its fleet place. */
const bodyAt = (s: LiveRaid, k: number): number => (k === COMMANDER ? roomAt(s, k) : bodyRadius(s.fleet[k]!.ship));

/** Which side's field the point is on (none on the base or past the fields). */
export function sideAt(x: number, y: number): BaseSide | null {
  for (const side of BASE_SIDES) {
    const f = worldToField(side, x, y);
    if (f.x >= 0 && f.x <= MEYDAN.width && f.y >= 0 && f.y <= MEYDAN.depth) return side;
  }
  return null;
}

/** Lining up, the height fleet place `k`'s ship is drawn at (its lead body's number, as the line-up numbers it). */
export function lineUpHeight(s: LiveRaid, k: number): number {
  if (k === COMMANDER) {
    const mine = leadShip(s, { x: 0, y: 0 });
    return mine ? flightHeight(mine) : 0;
  }
  let lead = 0;
  for (let j = 0; j < k; j++) lead += bodiesOf(s.fleet[j]!.ship);
  return flightHeight({ idx: lead, ship: s.fleet[k]!.ship });
}

/** Lining up: the fleet place whose placed ship lies under the finger's sight, or none. */
export function gripShip(s: LiveRaid, sight: Sight): number | null {
  if (s.phase !== 'SCOUT' || s.step !== 'FORM') return null;
  let best: number | null = null;
  let bestGap = Infinity;
  [COMMANDER, ...s.places.keys()].forEach((k) => {
    const p = placeOf(s, k);
    if (!p) return;
    const at = fieldToWorld(s.side, p.x, p.y);
    const hull = sight(lineUpHeight(s, k));
    const gap = Math.hypot(at.x - hull.x, at.y - hull.y) - bodyAt(s, k) - FINGER;
    if (gap <= 0 && gap < bestGap) { best = k; bestGap = gap; }
  });
  return best;
}

/** Field tiles under the finger on the chosen side, for a dragged ship. */
export const onChosenField = (s: LiveRaid, x: number, y: number): { x: number; y: number } => worldToField(s.side, x, y);

/** Lining up, the finger on the strip, on no ship, with a card that has ships left: holding it streams them there. */
export function canStream(s: LiveRaid, x: number, y: number, sight: Sight = () => ({ x, y })): boolean {
  if (s.phase !== 'SCOUT' || s.step !== 'FORM' || !s.chosenType || gripShip(s, sight) !== null) return false;
  const f = onChosenField(s, x, y);
  return inDeployZone('ATTACK', f.x, f.y) && nextOf(s, s.chosenType) !== null;
}

/** Lining up with a card in hand, the finger on no ship and off my strip: the tap is told why nothing lands (design audit A8). */
export function offLimits(s: LiveRaid, x: number, y: number, sight: Sight = () => ({ x, y })): boolean {
  if (s.phase !== 'SCOUT' || s.step !== 'FORM' || s.chosenType === null || gripShip(s, sight) !== null) return false;
  const f = onChosenField(s, x, y);
  return !inDeployZone('ATTACK', f.x, f.y);
}

/** One more ship of the card under a held finger (or the nearest free spot by it). */
export function streamAt(s: LiveRaid, x: number, y: number): boolean {
  const f = onChosenField(s, x, y);
  return placeAt(s, Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10) !== null;
}

/** On the field, the ship (either side's) whose hull lies under the finger's sight, or none. */
function shipUnder(s: LiveRaid, sight: Sight): number | null {
  const b = s.battle!;
  let best: number | null = null;
  let near = Infinity;
  for (const [idx, at] of shipsAt(b)) {
    const { ship, commander, radius } = b.field.ships[idx]!;
    const hull = sight(flightHeight({ idx, ship }));
    const gap = Math.hypot(at.x - hull.x, at.y - hull.y) - (commander ? radius : bodyRadius(ship)) - FINGER;
    if (gap <= 0 && gap < near) { best = idx; near = gap; }
  }
  return best;
}

/** Nothing to act on under the finger: what is chosen is let go (`card` too: the lining-up card or the fight's type). */
function letGo(s: LiveRaid, card: boolean): TapAnswer {
  if (s.chosen.length === 0 && (!card || s.chosenType === null)) return { did: 'NONE', why: null };
  if (card) clearChoice(s);
  else s.chosen = [];
  return { did: 'CLEARED' };
}

export function tapBattle(s: LiveRaid, x: number, y: number, sight: Sight = () => ({ x, y })): TapAnswer {
  if (s.phase === 'SCOUT') {
    if (s.step === 'SIDE') {
      const side = sideAt(x, y);
      if (!side) return { did: 'NONE', why: null };
      chooseSide(s, side);
      return { did: 'SIDE' };
    }
    const k = gripShip(s, sight);
    if (k !== null) { tapShip(s, k); return { did: 'CHOSEN' }; }
    const f = onChosenField(s, x, y);
    if (!inDeployZone('ATTACK', f.x, f.y)) return letGo(s, true);
    // A placed ship chosen: the tap beside it lets it go; the card stays for the next tap.
    if (s.chosen.length > 0) return letGo(s, false);
    return placeAt(s, Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10) === null ? { did: 'NONE', why: null } : { did: 'PLACED' };
  }
  const b = s.battle;
  if (s.phase !== 'LIVE' || !b) return { did: 'NONE', why: null };
  if (s.selectedCapsule) {
    const answer = throwAt(s, x, y);
    if (!answer.ok) return { did: 'NONE', why: answer.code };
    s.selectedCapsule = null;
    return { did: 'CAPSULE' };
  }
  if (b.phase === 'FIELD') {
    // A focus order (owner 2026-12-15): only while one can be given; otherwise the fleets fight on their own.
    if (!canFocus(s)) return { did: 'NONE', why: null };
    const hit = shipUnder(s, sight);
    if (hit === null) return letGo(s, true);
    if (b.field.ships[hit]!.team === 'ATTACK') { chooseKin(s, hit); return { did: 'CHOSEN' }; }
    if (s.chosen.length === 0) return { did: 'NONE', why: 'CHOOSE_FIRST' };
    if (orderable(s).length === 0) return { did: 'NONE', why: 'REPAIR_ORDER' };
    return focusAt(s, hit) ? { did: 'FOCUS' } : { did: 'NONE', why: null };
  }
  // One of my ships under the finger.
  let mine: number | null = null;
  let near = Infinity;
  for (const [idx, at] of shipsAt(b)) {
    const k = fleetIdxOf(s, idx);
    if (k === null) continue;
    const unit = b.siege.units[idx]!;
    const hull = sight(flightHeight({ idx, ship: unit.ship }, unit));
    const gap = Math.hypot(at.x - hull.x, at.y - hull.y) - bodyAt(s, k) - FINGER;
    if (gap <= 0 && gap < near) { mine = k; near = gap; }
  }
  if (mine !== null) { tapShip(s, mine); return { did: 'CHOSEN' }; }
  const building = b.siege.buildings.find((u) => u.alive && x >= u.x && x < u.x + u.w && y >= u.y && y < u.y + u.h);
  if (!building) return letGo(s, true);
  if (s.chosen.length === 0) return { did: 'NONE', why: 'CHOOSE_FIRST' };
  if (orderable(s).length === 0) return { did: 'NONE', why: 'REPAIR_ORDER' };
  return orderAt(s, building.id) ? { did: 'ORDER' } : { did: 'NONE', why: null };
}
