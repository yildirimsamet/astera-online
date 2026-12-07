import { BASE_SIDES, MEYDAN, bodyRadius, fieldToWorld, inDeployZone, worldToField, type BaseSide } from '@astera/rules/siege2d';
import { chooseSide, fleetIdxOf, orderAt, placeAt, shipsAt, tapShip, throwAt, type LiveRaid, type ThrowAnswer } from './liveRaid.js';

/**
 * A FINGER ON THE BATTLE (meydan plan 2026-12-06, owner 2026-12-07), in base tiles. Choosing the field, a tap on one
 * asks "attack from here?"; lining up, a tap or a held finger on the strip puts ships of the card there, a tap on a
 * placed ship chooses it (again: its type), and a placed ship is gripped to drag it, its chosen fellows with it. Fighting: a chosen
 * capsule goes where the finger lands, a tap on one of my ships chooses it, and once the fleet advances on the base
 * a tap on a building sends the chosen ships at it.
 */
export type TapAnswer =
  | { did: 'SIDE' | 'PLACED' | 'CHOSEN' | 'ORDER' | 'CAPSULE' }
  | { did: 'NONE'; why: 'CHOOSE_FIRST' | Exclude<ThrowAnswer, { ok: true }>['code'] | null };

/** A point of the ground in base tiles. */
interface Tile { x: number; y: number }

/**
 * Ships fly `SHIP_H` above their ground point (`siegeFx.ts`), so a finger on a hull reads as a ground point `SHIP_H`
 * short of the ship (owner 2026-12-07: "tap the ship, not its shadow"). Picking and gripping compare the ships with that
 * hull-height point (`hull`, default the finger's ground); fields, buildings and capsules stay on the ground.
 */
/** Room around a ship's body that still counts as a finger on it. */
const FINGER = 0.9;

/** Which side's field the point is on (none on the base or past the fields). */
export function sideAt(x: number, y: number): BaseSide | null {
  for (const side of BASE_SIDES) {
    const f = worldToField(side, x, y);
    if (f.x >= 0 && f.x <= MEYDAN.width && f.y >= 0 && f.y <= MEYDAN.depth) return side;
  }
  return null;
}

/** Lining up: the fleet place whose placed ship lies under the finger (its hull-height point `x, y`), or none. */
export function gripShip(s: LiveRaid, x: number, y: number): number | null {
  if (s.phase !== 'SCOUT' || s.step !== 'FORM') return null;
  let best: number | null = null;
  let bestGap = Infinity;
  s.places.forEach((p, k) => {
    if (!p) return;
    const at = fieldToWorld(s.side, p.x, p.y);
    const gap = Math.hypot(at.x - x, at.y - y) - bodyRadius(s.fleet[k]!.ship) - FINGER;
    if (gap <= 0 && gap < bestGap) { best = k; bestGap = gap; }
  });
  return best;
}

/** Field tiles under the finger on the chosen side, for a dragged ship. */
export const onChosenField = (s: LiveRaid, x: number, y: number): { x: number; y: number } => worldToField(s.side, x, y);

/** Lining up, the finger on the strip, on no ship, with a card that has ships left: holding it streams them there. */
export function canStream(s: LiveRaid, x: number, y: number, hull: Tile = { x, y }): boolean {
  if (s.phase !== 'SCOUT' || s.step !== 'FORM' || !s.chosenType || gripShip(s, hull.x, hull.y) !== null) return false;
  const f = onChosenField(s, x, y);
  return inDeployZone('ATTACK', f.x, f.y) && s.places.some((p, k) => !p && s.fleet[k]!.ship === s.chosenType);
}

/** One more ship of the card under a held finger (or the nearest free spot by it). */
export function streamAt(s: LiveRaid, x: number, y: number): boolean {
  const f = onChosenField(s, x, y);
  return placeAt(s, Math.round(f.x * 10) / 10, Math.round(f.y * 10) / 10) !== null;
}

export function tapBattle(s: LiveRaid, x: number, y: number, hull: Tile = { x, y }): TapAnswer {
  if (s.phase === 'SCOUT') {
    if (s.step === 'SIDE') {
      const side = sideAt(x, y);
      if (!side) return { did: 'NONE', why: null };
      chooseSide(s, side);
      return { did: 'SIDE' };
    }
    const k = gripShip(s, hull.x, hull.y);
    if (k !== null) { tapShip(s, k); return { did: 'CHOSEN' }; }
    const f = onChosenField(s, x, y);
    if (!inDeployZone('ATTACK', f.x, f.y)) return { did: 'NONE', why: null };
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
  // One of my ships under the finger.
  let mine: number | null = null;
  let near = Infinity;
  for (const [idx, at] of shipsAt(b)) {
    const k = fleetIdxOf(s, idx);
    if (k < 0) continue;
    const gap = Math.hypot(at.x - hull.x, at.y - hull.y) - bodyRadius(s.fleet[k]!.ship) - FINGER;
    if (gap <= 0 && gap < near) { mine = k; near = gap; }
  }
  if (mine !== null) { tapShip(s, mine); return { did: 'CHOSEN' }; }
  // On the field there is nothing to point at; from the advance on, the buildings.
  if (b.phase === 'FIELD') return { did: 'NONE', why: null };
  const building = b.siege.buildings.find((u) => u.alive && x >= u.x && x < u.x + u.size && y >= u.y && y < u.y + u.size);
  if (!building) return { did: 'NONE', why: null };
  if (s.chosen.length === 0) return { did: 'NONE', why: 'CHOOSE_FIRST' };
  return orderAt(s, building.id) ? { did: 'ORDER' } : { did: 'NONE', why: null };
}
