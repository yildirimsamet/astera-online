import { COC_BUILDINGS } from '../base2d/cocData.generated.js';
import { isAsteraBuilding } from '../base2d/asteraBuildings.js';
import { levelsOf } from '../base2d/settle.js';
import { invalidateFields } from './flow.js';
import { SIEGE } from './setup.js';
import type { SiegeBuilding, SiegeState, SiegeUnit } from './types.js';

/**
 * DEFENSES (v2 §10.2e; CoC weapons). Range and dead zone from the defense's centre; it keeps its
 * ship while that ship stays alive and inside, else takes the nearest one (ties by drop order).
 * A blow lands at once (the shell's flight is the client's picture) for DPS × reload, splashing
 * every attacker within the splash radius of the mark. A hidden one wakes when a ship comes
 * within its trigger radius. An EMP-locked defense waits; a Vortex-slowed one reloads at half speed;
 * an Assassin in its first 5 s is seen only by the Thorn.
 */
const sq = (v: number): number => v * v;
const distSq = (b: SiegeBuilding, u: SiegeUnit): number => (u.x - b.cx) * (u.x - b.cx) + (u.y - b.cy) * (u.y - b.cy);

export function killUnit(u: SiegeUnit): void {
  u.hp = 0;
  u.alive = false;
}

export function hurtUnit(u: SiegeUnit, amount: number): void {
  if (!u.alive) return;
  u.hp -= amount;
  if (u.hp <= 0) killUnit(u);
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
  const fits = (u: SiegeUnit): boolean => { const d = distSq(b, u); return d <= max && d >= min && (u.stealth === 0 || seesStealth); };
  if (b.cooldown > 0 && (b.slowed === 0 || state.tick % 2 === 0)) b.cooldown--;
  const kept = b.targetIdx >= 0 ? state.units[b.targetIdx] : undefined;
  if (!kept?.alive || !fits(kept)) {
    let best: SiegeUnit | undefined;
    for (const u of attackers) if (fits(u) && (!best || distSq(b, u) < distSq(b, best))) best = u;
    b.targetIdx = best ? best.idx : -1;
  }
  if (b.targetIdx < 0 || b.cooldown > 0) return;
  const mark = state.units[b.targetIdx]!;
  const blow = (level.dps * weapon.attackMs) / 1000;
  b.cooldown = Math.round((weapon.attackMs * SIEGE.tickRate) / 1000);
  if (weapon.splash > 0) {
    const r = sq(weapon.splash / 100);
    const mx = mark.x, my = mark.y;
    for (const u of attackers) if ((u.x - mx) * (u.x - mx) + (u.y - my) * (u.y - my) <= r) hurtUnit(u, blow);
  } else hurtUnit(mark, blow);
}

/** Every standing defense, in layout order. */
export function actDefenses(state: SiegeState): void {
  for (const b of state.buildings) if (b.alive && b.isDefense) actDefense(state, b);
}
