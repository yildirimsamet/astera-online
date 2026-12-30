import { CAPSULES } from '../base2d/capsules.js';
import { COC_BUILDINGS } from '../base2d/cocData.generated.js';
import { isAsteraBuilding } from '../base2d/asteraBuildings.js';
import { levelsOf } from '../base2d/settle.js';
import { FORTRESS_SHIELD_TICKS, raisedBy } from '../base2d/tech.js';
import { SHIP_SIZE } from '../base2d/ships.js';
import { EVADE, TETHER } from './modifiers.js';
import { invalidateFields } from './flow.js';
import { BARRIER_REACH, HISAR_AEGIS_COS, MIRROR, armourDealt, barrierClock, domeEntry, facesFrom, frontOf, smokeParts } from './roles.js';
import { SIEGE } from './setup.js';
import { fireGun, lasts, sendBack } from './rounds.js';
import type { ShotStop, SiegeBuilding, SiegeMark, SiegeState, SiegeUnit } from './types.js';

/**
 * DEFENSES (v2 §10.2e; CoC weapons). Range and dead zone from the defense's centre; it keeps its
 * ship while that ship stays alive and inside, else takes the nearest one (ties by drop order).
 * A blow of DPS × reload flies to its mark (rounds.ts) and splashes, where the mark is as it lands, every attacker
 * within the splash radius; a ship the rounds in the air will finish is passed over. A hidden one wakes when a ship comes
 * within its trigger radius. An EMP-locked defense waits; a Vortex-slowed one reloads at half speed; one a Blight cloud
 * touches reloads 20 % slower (owner 2026-12-16: the siege holds no home ship, so Blight works on the guns);
 * a cloaked Assassin is seen only by the Thorn.
 */
const sq = (v: number): number => v * v;
const distSq = (b: SiegeBuilding, u: SiegeUnit): number => (u.x - b.cx) * (u.x - b.cx) + (u.y - b.cy) * (u.y - b.cy);
const BLIGHT_FIRE = 1 + (CAPSULES.BLIGHT.fireSlowPct ?? 0) / 100;

/** Whether a Blight cloud reaches any part of the building. */
function blighted(state: SiegeState, b: SiegeBuilding): boolean {
  for (const z of state.zones) {
    if (z.capsule !== 'BLIGHT') continue;
    const dx = Math.max(b.x - z.x, 0, z.x - (b.x + b.w)), dy = Math.max(b.y - z.y, 0, z.y - (b.y + b.h));
    if (dx * dx + dy * dy <= z.radius * z.radius) return true;
  }
  return false;
}

/** What a blow on a building comes to under the base's Fortress Shield, which its first blow raises. */
export const shielded = (state: SiegeState, amount: number): number =>
  (state.boosts.shieldPct !== undefined && state.tick - (state.shieldFrom ?? state.tick) < FORTRESS_SHIELD_TICKS ? (amount * (100 - state.boosts.shieldPct)) / 100 : amount);

/** Where a blow came from: whose (null: a trap, its id in `trap`, a capsule, a wreck) and the point it left. */
export interface BlowFrom { by: SiegeMark | null; trap?: string; x: number; y: number }

export function damageBuilding(state: SiegeState, b: SiegeBuilding, blow: number, from: BlowFrom = { by: null, x: b.cx, y: b.cy }): void {
  if (!b.alive) return;
  const amount = shielded(state, blow);
  if (state.boosts.shieldPct !== undefined) state.shieldFrom ??= state.tick;
  state.events.push({ kind: 'HIT', ...from, to: { kind: 'BUILDING', idx: b.idx }, amount, absorbed: 0 });
  b.hp -= amount;
  if (b.hp <= 0) { b.hp = 0; b.alive = false; invalidateFields(state); }
}

export function killUnit(u: SiegeUnit): void {
  u.hp = 0;
  u.alive = false;
}

/** What a hull takes: a plate swallows it whole; of the rest, linked ships near it take a Tether's share, once. `absorbed`: what its armour kept out. */
export function hurtUnit(state: SiegeState, u: SiegeUnit, amount: number, from: BlowFrom = { by: null, x: u.x, y: u.y }, absorbed = 0): void {
  if (!u.alive || amount <= 0) return;
  if (u.plates > 0) { u.plates--; return; }
  const striker = from.trap ?? (from.by?.kind === 'BUILDING' ? state.buildings[from.by.idx]!.id : null);
  if (u.tetherPct > 0) {
    const apart = (o: SiegeUnit): number => (o.x - u.x) * (o.x - u.x) + (o.y - u.y) * (o.y - u.y);
    const mates = state.units.filter((o) => o !== u && o.alive && o.team === u.team && o.tetherPct > 0 && apart(o) <= sq(TETHER.siegeRadius))
      .sort((a, b) => apart(a) - apart(b) || a.idx - b.idx).slice(0, TETHER.partners);
    if (mates.length > 0) {
      const away = (amount * u.tetherPct) / 100;
      for (const o of mates) {
        state.events.push({ kind: 'TETHER', from: u.idx, to: o.idx, amount: away / mates.length });
        if (barrierUp(o)) wear(o, away / mates.length); else takeOff(o, away / mates.length, striker);
      }
      amount -= away;
    }
  }
  state.events.push({ kind: 'HIT', by: from.by, x: from.x, y: from.y, to: { kind: 'UNIT', idx: u.idx }, amount, absorbed });
  takeOff(u, amount, striker);
}

/** Off its hull; hurt past its mark, one with an Evade left backs off (`units.ts` flies the leap). */
function takeOff(u: SiegeUnit, amount: number, by: string | null): void {
  u.struckBy = by;
  u.hp -= amount;
  if (u.hp <= 0) { killUnit(u); return; }
  if (u.evadeAt > 0 && u.hp < (u.maxHp * u.evadeAt) / 100) { u.evadeAt = 0; u.dash = Math.round(EVADE.seconds * SIEGE.tickRate); }
}

const barrierUp = (w: SiegeUnit): boolean => w.alive && w.barrierMax > 0 && w.barrier > 0 && w.down === 0;

/**
 * The barrier a shot from (fx, fy) meant for `mark` meets, as on the field, and how far along the line: a raised dome of
 * `mark`'s side it comes into from outside, or a raised front facing the shooter that stands in the line of fire — the
 * nearest to the shooter first; else the mark's own front; else none. `up`: whether a barrier counts as raised.
 */
function barrierInWay(state: SiegeState, mark: SiegeUnit, fx: number, fy: number, up: (w: SiegeUnit) => boolean): { w: SiegeUnit; t: number } | undefined {
  const lx = mark.x - fx, ly = mark.y - fy, len2 = lx * lx + ly * ly;
  let best: SiegeUnit | undefined, bestT = Infinity;
  if (len2 > 1e-9) {
    for (const w of state.units) {
      if (w.team !== mark.team || !up(w)) continue;
      if (w.dome > 0) {
        const t = domeEntry(fx, fy, mark.x, mark.y, w.x, w.y, w.dome);
        if (t !== undefined && t < bestT) { best = w; bestT = t; }
        continue;
      }
      if (w === mark) continue;
      const t = ((w.x - fx) * lx + (w.y - fy) * ly) / len2;
      if (t <= 0 || t >= Math.min(1, bestT)) continue;
      const px = fx + lx * t - w.x, py = fy + ly * t - w.y, reach = 0.5 * SHIP_SIZE[w.ship] + BARRIER_REACH;
      const arc = w.commander === 'HISAR' ? HISAR_AEGIS_COS : frontOf(w.ship);
      if (px * px + py * py > reach * reach || !facesFrom(w.face, fx - w.x, fy - w.y, arc)) continue;
      best = w; bestT = t;
    }
  }
  if (best) return { w: best, t: bestT };
  const markArc = mark.commander === 'HISAR' ? HISAR_AEGIS_COS : frontOf(mark.ship);
  return up(mark) && mark.dome === 0 && facesFrom(mark.face, fx - mark.x, fy - mark.y, markArc) ? { w: mark, t: 1 } : undefined;
}

/** A barrier takes a blow whole; worn through, it is down for its overload. */
function wear(w: SiegeUnit, blow: number): void {
  w.barrier -= blow;
  w.calm = 0;
  if (w.barrier <= 0) { w.barrier = 0; w.down = Math.round(barrierClock(w.dome).downSeconds * SIEGE.tickRate); }
}

/** Where a shot from (fx, fy) at `mark` will be stopped, seen as it leaves; null: nowhere. A barrier the shots in the air will break no longer counts. */
export function stopOf(state: SiegeState, mark: SiegeUnit, fx: number, fy: number): ShotStop | null {
  const stop = barrierInWay(state, mark, fx, fy, (w) => barrierUp(w) && w.soaking < w.barrier);
  return stop ? stopAt(stop, mark, fx, fy) : null;
}
const stopAt = ({ w, t }: { w: SiegeUnit; t: number }, mark: SiegeUnit, fx: number, fy: number): ShotStop =>
  ({ by: w.idx, x: fx + (mark.x - fx) * t, y: fy + (mark.y - fy) * t });

/**
 * A barrier takes a blow from (fx, fy) whole. One broken or lost meanwhile lets nothing through: a shot seen stopped as
 * it left is stopped (R2-F8, as on the field). A Mirror's front sends a share of a gun's straight shot (`gun`) back at it.
 */
export function blockShot(state: SiegeState, stop: ShotStop, blow: number, fx: number, fy: number, gun?: SiegeBuilding): void {
  const w = state.units[stop.by]!;
  state.events.push({ kind: 'BLOCK', by: w.idx, from: { x: fx, y: fy }, x: stop.x, y: stop.y });
  if (!barrierUp(w)) return;
  wear(w, blow);
  if (gun && w.ship === 'MIRROR') sendBack(state, w, gun, blow * MIRROR.share);
}

/** A blow from (fx, fy) comes on a ship: a barrier in the way takes it whole, and it tells where; else the hull, less its armour. `by`: whose it is. */
export function shootShip(state: SiegeState, mark: SiegeUnit, blow: number, fx: number, fy: number, gun?: SiegeBuilding, by: SiegeMark | null = gun ? { kind: 'BUILDING', idx: gun.idx } : null): ShotStop | null {
  const met = barrierInWay(state, mark, fx, fy, barrierUp);
  if (!met) { hitHull(state, mark, blow, { by, x: fx, y: fy }); return null; }
  const stop = stopAt(met, mark, fx, fy);
  blockShot(state, stop, blow, fx, fy, gun);
  return stop;
}

/** A blow on a ship's hull, less its armour. */
export function hitHull(state: SiegeState, u: SiegeUnit, blow: number, from: BlowFrom): void {
  const dealt = armourDealt(blow, u.armor);
  hurtUnit(state, u, dealt, from, Math.max(0, blow - dealt));
}

/**
 * A burst of `r` (squared) from (fx, fy) at (mx, my) on the ships of `team`: a dome on its way stops it at the edge and
 * takes it once, and nothing under that dome is touched (as a Bomber's shell on the field), and it tells where; else each
 * ship in the burst takes it as a shot from (fx, fy).
 */
export function burstOn(state: SiegeState, ships: readonly SiegeUnit[], blow: number, fx: number, fy: number, mx: number, my: number, r: number, whose: SiegeMark): ShotStop | null {
  let dome: SiegeUnit | undefined, at = 1;
  for (const w of ships) {
    if (w.dome <= 0 || !barrierUp(w)) continue;
    const t = domeEntry(fx, fy, mx, my, w.x, w.y, w.dome);
    if (t !== undefined && t < at) { dome = w; at = t; }
  }
  if (!dome) {
    for (const u of ships) if ((u.x - mx) * (u.x - mx) + (u.y - my) * (u.y - my) <= r) shootShip(state, u, blow, fx, fy, undefined, whose);
    return null;
  }
  const bx = fx + (mx - fx) * at, by = fy + (my - fy) * at, d = dome;
  blockShot(state, { by: d.idx, x: bx, y: by }, blow, fx, fy);
  for (const u of ships) {
    if ((u.x - d.x) * (u.x - d.x) + (u.y - d.y) * (u.y - d.y) <= d.dome * d.dome) continue;
    if ((u.x - bx) * (u.x - bx) + (u.y - by) * (u.y - by) <= r) shootShip(state, u, blow, fx, fy, undefined, whose);
  }
  return { by: d.idx, x: bx, y: by };
}

/** A defense's blow and the ticks between two (a Blight cloud aside); undefined: it does not fire. */
function shotOf(state: SiegeState, b: SiegeBuilding): { blow: number; reload: number } | undefined {
  if (isAsteraBuilding(b.type)) return undefined;
  const weapon = COC_BUILDINGS[b.type].combat;
  const level = levelsOf(b.type)[b.level - 1];
  if (!weapon || !level?.dps) return undefined;
  return { blow: raisedBy((level.dps * weapon.attackMs) / 1000, state.boosts.turretDmg), reload: Math.round((weapon.attackMs * SIEGE.tickRate) / 1000) };
}

/**
 * The fire on each ship, by its index: what the defenses aiming at it take off its hull a second, after its armour
 * (a barrier in the way aside: the fire is on the ship all the same). The siege's board (mind/siegeCommander.ts).
 */
export function fireOn(state: SiegeState): Float64Array {
  const fire = new Float64Array(state.units.length);
  for (const b of state.buildings) {
    if (!b.alive || !b.isDefense || b.targetIdx < 0) continue;
    const shot = shotOf(state, b), mark = state.units[b.targetIdx]!;
    if (shot && mark.alive) fire[mark.idx] = fire[mark.idx]! + (armourDealt(shot.blow, mark.armor) * SIEGE.tickRate) / shot.reload;
  }
  return fire;
}

function actDefense(state: SiegeState, b: SiegeBuilding): void {
  if (isAsteraBuilding(b.type)) return;
  const weapon = COC_BUILDINGS[b.type].combat;
  const level = levelsOf(b.type)[b.level - 1];
  if (!weapon || !level?.dps) return;
  const attackers = state.units.filter((u) => u.alive && u.team === 'ATTACK');
  if (!b.revealed) {
    const trigger = sq(weapon.trigger / 100);
    if (!attackers.some((u) => distSq(b, u) <= trigger)) return;
    b.revealed = true;
    invalidateFields(state);
  }
  if (b.locked > 0) { b.locked--; return; }
  if (b.slowed > 0) b.slowed--;
  const max = sq(weapon.range / 100);
  const min = sq(weapon.minRange / 100);
  const seesStealth = b.type === 'THORN';
  if (b.held && (b.held.until <= state.tick || !state.units[b.held.by]!.alive)) b.held = null;
  const fits = (u: SiegeUnit): boolean => {
    if (b.held && u.idx !== b.held.by) return false;
    const d = distSq(b, u);
    return d <= max && d >= min && (u.stealth === 0 || seesStealth) && !smokeParts(state.zones, b.cx, b.cy, u.x, u.y);
  };
  if (b.cooldown > 0 && (b.slowed === 0 || state.tick % 2 === 0)) b.cooldown--;
  if (b.held && state.tick >= b.held.until) b.held = null;
  const pinned = b.held ? state.units[b.held.by] : undefined;
  if (pinned?.alive && fits(pinned)) {
    b.targetIdx = pinned.idx;
  } else {
    const kept = b.targetIdx >= 0 ? state.units[b.targetIdx] : undefined;
    if (!kept || !lasts(kept) || !fits(kept)) {
      let best: SiegeUnit | undefined;
      for (const u of attackers) if (lasts(u) && fits(u) && (!best || distSq(b, u) < distSq(b, best))) best = u;
      b.targetIdx = best ? best.idx : -1;
    }
  }
  if (b.targetIdx < 0 || b.cooldown > 0) return;
  const mark = state.units[b.targetIdx]!;
  const { blow, reload } = shotOf(state, b)!;
  b.cooldown = blighted(state, b) ? Math.round(reload * BLIGHT_FIRE) : reload;
  fireGun(state, b, mark, blow, weapon.splash / 100);
}

/** Every standing defense, in layout order. */
export function actDefenses(state: SiegeState): void {
  for (const b of state.buildings) if (b.alive && b.isDefense) actDefense(state, b);
}
