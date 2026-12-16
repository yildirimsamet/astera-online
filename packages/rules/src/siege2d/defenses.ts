import { CAPSULES } from '../base2d/capsules.js';
import { COC_BUILDINGS } from '../base2d/cocData.generated.js';
import { isAsteraBuilding } from '../base2d/asteraBuildings.js';
import { levelsOf } from '../base2d/settle.js';
import { raisedBy } from '../base2d/tech.js';
import { SHIP_SIZE } from '../base2d/ships.js';
import { invalidateFields } from './flow.js';
import { BARRIER, BARRIER_REACH, armourDealt, facesFrom, smokeParts } from './roles.js';
import { SIEGE } from './setup.js';
import type { SiegeBuilding, SiegeState, SiegeUnit } from './types.js';

/**
 * DEFENSES (v2 §10.2e; CoC weapons). Range and dead zone from the defense's centre; it keeps its
 * ship while that ship stays alive and inside, else takes the nearest one (ties by drop order).
 * A blow lands at once (the shell's flight is the client's picture) for DPS × reload, splashing
 * every attacker within the splash radius of the mark. A hidden one wakes when a ship comes
 * within its trigger radius. An EMP-locked defense waits; a Vortex-slowed one reloads at half speed; one a Blight cloud
 * touches reloads 20 % slower (owner 2026-12-16: the siege holds no home ship, so Blight works on the guns);
 * an Assassin in its first 5 s is seen only by the Thorn.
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

export function killUnit(u: SiegeUnit): void {
  u.hp = 0;
  u.alive = false;
}

export function hurtUnit(u: SiegeUnit, amount: number): void {
  if (!u.alive) return;
  u.hp -= amount;
  if (u.hp <= 0) killUnit(u);
}

const barrierUp = (w: SiegeUnit): boolean => w.alive && w.barrierMax > 0 && w.barrier > 0 && w.down === 0;

/**
 * The barrier a shot from (fx, fy) at `mark` meets, as on the field: a raised one whose arc faces the shooter and
 * that stands in the line of fire, the nearest to the shooter first; else the mark's own; else none.
 */
function barrierInWay(state: SiegeState, mark: SiegeUnit, fx: number, fy: number): SiegeUnit | undefined {
  const lx = mark.x - fx, ly = mark.y - fy, len2 = lx * lx + ly * ly;
  let best: SiegeUnit | undefined, bestT = 1;
  if (len2 > 1e-9) {
    for (const w of state.units) {
      if (w === mark || w.team !== mark.team || !barrierUp(w)) continue;
      const t = ((w.x - fx) * lx + (w.y - fy) * ly) / len2;
      if (t <= 0 || t >= bestT) continue;
      const px = fx + lx * t - w.x, py = fy + ly * t - w.y, reach = 0.5 * SHIP_SIZE[w.ship] + BARRIER_REACH;
      if (px * px + py * py > reach * reach || !facesFrom(w.face, fx - w.x, fy - w.y)) continue;
      best = w; bestT = t;
    }
  }
  if (best) return best;
  return barrierUp(mark) && facesFrom(mark.face, fx - mark.x, fy - mark.y) ? mark : undefined;
}

/** A blow from (fx, fy) on a ship: a barrier in the way takes it whole; else the hull, less its armour. */
export function shootShip(state: SiegeState, mark: SiegeUnit, blow: number, fx: number, fy: number): void {
  const w = barrierInWay(state, mark, fx, fy);
  if (!w) { hurtUnit(mark, armourDealt(blow, mark.armor)); return; }
  w.barrier -= blow;
  w.calm = 0;
  if (w.barrier <= 0) { w.barrier = 0; w.down = Math.round(BARRIER.downSeconds * SIEGE.tickRate); }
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
  const fits = (u: SiegeUnit): boolean => {
    const d = distSq(b, u);
    return d <= max && d >= min && (u.stealth === 0 || seesStealth) && !smokeParts(state.zones, b.cx, b.cy, u.x, u.y);
  };
  if (b.cooldown > 0 && (b.slowed === 0 || state.tick % 2 === 0)) b.cooldown--;
  const kept = b.targetIdx >= 0 ? state.units[b.targetIdx] : undefined;
  if (!kept?.alive || !fits(kept)) {
    let best: SiegeUnit | undefined;
    for (const u of attackers) if (fits(u) && (!best || distSq(b, u) < distSq(b, best))) best = u;
    b.targetIdx = best ? best.idx : -1;
  }
  if (b.targetIdx < 0 || b.cooldown > 0) return;
  const mark = state.units[b.targetIdx]!;
  const blow = raisedBy((level.dps * weapon.attackMs) / 1000, state.boosts.turretDmg);
  const reload = Math.round((weapon.attackMs * SIEGE.tickRate) / 1000);
  b.cooldown = blighted(state, b) ? Math.round(reload * BLIGHT_FIRE) : reload;
  if (weapon.splash > 0) {
    const r = sq(weapon.splash / 100);
    const mx = mark.x, my = mark.y;
    for (const u of attackers) if ((u.x - mx) * (u.x - mx) + (u.y - my) * (u.y - my) <= r) shootShip(state, u, blow, b.cx, b.cy);
  } else shootShip(state, mark, blow, b.cx, b.cy);
}

/** Every standing defense, in layout order. */
export function actDefenses(state: SiegeState): void {
  for (const b of state.buildings) if (b.alive && b.isDefense) actDefense(state, b);
}
