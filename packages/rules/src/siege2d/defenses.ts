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
import type { ShotStop, SiegeBuilding, SiegeState, SiegeUnit } from './types.js';

/**
 * DEFENSES (v2 §10.2e; CoC weapons). Range and dead zone from the defense's centre; it keeps its
 * ship while that ship stays alive and inside, else takes the nearest one (ties by drop order).
 * A blow lands at once (the shell's flight is the client's picture) for DPS × reload, splashing
 * every attacker within the splash radius of the mark. A hidden one wakes when a ship comes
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

export function damageBuilding(state: SiegeState, b: SiegeBuilding, amount: number): void {
  if (!b.alive) return;
  if (state.boosts.shieldPct !== undefined) {
    state.shieldFrom ??= state.tick;
    if (state.tick - state.shieldFrom < FORTRESS_SHIELD_TICKS) amount = (amount * (100 - state.boosts.shieldPct)) / 100;
  }
  b.hp -= amount;
  if (b.hp <= 0) { b.hp = 0; b.alive = false; invalidateFields(state); }
}

export function killUnit(u: SiegeUnit): void {
  u.hp = 0;
  u.alive = false;
}

/** What a hull takes: a plate swallows it whole; of the rest, linked ships near it (`units`) take a Tether's share, once. `by`: the gun or trap it comes from (its id). */
export function hurtUnit(u: SiegeUnit, amount: number, units: readonly SiegeUnit[] = [], by?: string): void {
  if (!u.alive || amount <= 0) return;
  if (u.plates > 0) { u.plates--; return; }
  if (u.tetherPct > 0) {
    const apart = (o: SiegeUnit): number => (o.x - u.x) * (o.x - u.x) + (o.y - u.y) * (o.y - u.y);
    const mates = units.filter((o) => o !== u && o.alive && o.team === u.team && o.tetherPct > 0 && apart(o) <= sq(TETHER.siegeRadius))
      .sort((a, b) => apart(a) - apart(b) || a.idx - b.idx).slice(0, TETHER.partners);
    if (mates.length > 0) {
      const away = (amount * u.tetherPct) / 100;
      for (const o of mates) if (barrierUp(o)) wear(o, away / mates.length); else takeOff(o, away / mates.length, by);
      amount -= away;
    }
  }
  takeOff(u, amount, by);
}

/** Off its hull; hurt past its mark, one with an Evade left backs off (`units.ts` flies the leap). */
function takeOff(u: SiegeUnit, amount: number, by?: string): void {
  u.struckBy = by ?? null;
  u.hp -= amount;
  if (u.hp <= 0) { killUnit(u); return; }
  if (u.evadeAt > 0 && u.hp < (u.maxHp * u.evadeAt) / 100) { u.evadeAt = 0; u.dash = Math.round(EVADE.seconds * SIEGE.tickRate); }
}

const barrierUp = (w: SiegeUnit): boolean => w.alive && w.barrierMax > 0 && w.barrier > 0 && w.down === 0;

/**
 * The barrier a shot from (fx, fy) at (tx, ty), meant for `mark`, meets, as on the field, and how far along the line: a
 * raised dome of `mark`'s side it comes into from outside, or a raised front facing the shooter that stands in the line
 * of fire — the nearest to the shooter first; else the mark's own front; else none.
 */
function barrierInWay(state: SiegeState, mark: SiegeUnit, fx: number, fy: number, tx = mark.x, ty = mark.y): { w: SiegeUnit; t: number } | undefined {
  const lx = tx - fx, ly = ty - fy, len2 = lx * lx + ly * ly;
  let best: SiegeUnit | undefined, bestT = Infinity;
  if (len2 > 1e-9) {
    for (const w of state.units) {
      if (w.team !== mark.team || !barrierUp(w)) continue;
      if (w.dome > 0) {
        const t = domeEntry(fx, fy, tx, ty, w.x, w.y, w.dome);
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
  return barrierUp(mark) && mark.dome === 0 && facesFrom(mark.face, fx - mark.x, fy - mark.y, markArc) ? { w: mark, t: 1 } : undefined;
}

/** A barrier takes a blow whole; worn through, it is down for its overload. */
function wear(w: SiegeUnit, blow: number): void {
  w.barrier -= blow;
  w.calm = 0;
  if (w.barrier <= 0) { w.barrier = 0; w.down = Math.round(barrierClock(w.dome).downSeconds * SIEGE.tickRate); }
}

/**
 * A blow from (fx, fy) on a ship: a barrier in the way takes it whole, and it tells where; else the hull, less its armour.
 * A Mirror's front sends a share of the straight shot of a gun of the base (`gun`) back into it. `by`: the gun it comes from, a burst's too.
 */
export function shootShip(state: SiegeState, mark: SiegeUnit, blow: number, fx: number, fy: number, gun?: SiegeBuilding, by = gun?.id): ShotStop | null {
  const stop = barrierInWay(state, mark, fx, fy);
  if (!stop) { hurtUnit(mark, armourDealt(blow, mark.armor), state.units, by); return null; }
  wear(stop.w, blow);
  if (gun && stop.w.ship === 'MIRROR') {
    damageBuilding(state, gun, blow * MIRROR.share);
    stop.w.sentBack = { tick: state.tick, to: gun.idx };
  }
  return { by: stop.w.idx, x: fx + (mark.x - fx) * stop.t, y: fy + (mark.y - fy) * stop.t };
}

/**
 * A burst of `r` (squared) from (fx, fy) at (mx, my) on the ships of `team`: a dome on its way stops it at the edge and
 * takes it once, and nothing under that dome is touched (as a Bomber's shell on the field), and it tells where; else each
 * ship in the burst takes it as a shot from (fx, fy).
 */
export function burstOn(state: SiegeState, ships: readonly SiegeUnit[], blow: number, fx: number, fy: number, mx: number, my: number, r: number, from?: string): ShotStop | null {
  let dome: SiegeUnit | undefined, at = 1;
  for (const w of ships) {
    if (w.dome <= 0 || !barrierUp(w)) continue;
    const t = domeEntry(fx, fy, mx, my, w.x, w.y, w.dome);
    if (t !== undefined && t < at) { dome = w; at = t; }
  }
  if (!dome) {
    for (const u of ships) if ((u.x - mx) * (u.x - mx) + (u.y - my) * (u.y - my) <= r) shootShip(state, u, blow, fx, fy, undefined, from);
    return null;
  }
  wear(dome, blow);
  const bx = fx + (mx - fx) * at, by = fy + (my - fy) * at, d = dome;
  for (const u of ships) {
    if ((u.x - d.x) * (u.x - d.x) + (u.y - d.y) * (u.y - d.y) <= d.dome * d.dome) continue;
    if ((u.x - bx) * (u.x - bx) + (u.y - by) * (u.y - by) <= r) shootShip(state, u, blow, fx, fy, undefined, from);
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
    if (!kept?.alive || !fits(kept)) {
      let best: SiegeUnit | undefined;
      for (const u of attackers) if (fits(u) && (!best || distSq(b, u) < distSq(b, best))) best = u;
      b.targetIdx = best ? best.idx : -1;
    }
  }
  if (b.targetIdx < 0 || b.cooldown > 0) return;
  const mark = state.units[b.targetIdx]!;
  const { blow, reload } = shotOf(state, b)!;
  b.cooldown = blighted(state, b) ? Math.round(reload * BLIGHT_FIRE) : reload;
  b.stopped = weapon.splash > 0
    ? burstOn(state, attackers, blow, b.cx, b.cy, mark.x, mark.y, sq(weapon.splash / 100), b.id)
    : shootShip(state, mark, blow, b.cx, b.cy, b);
}

/** Every standing defense, in layout order. */
export function actDefenses(state: SiegeState): void {
  for (const b of state.buildings) if (b.alive && b.isDefense) actDefense(state, b);
}
