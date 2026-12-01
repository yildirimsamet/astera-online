import { COC_TROOP_COMBAT, COC_TROOPS } from '../base2d/cocData.generated.js';
import { SHIPS, type ShipType } from '../base2d/ships.js';
import { actDefenses } from './defenses.js';
import { flowField, invalidateFields, nextStep } from './flow.js';
import { actTraps } from './traps.js';
import { SIEGE } from './setup.js';
import type { SiegeBuilding, SiegeState, SiegeTeam, SiegeUnit } from './types.js';

/**
 * SHIPS IN A SIEGE (v2 §10.2e). Numbers are the CoC archetype's at the ship's Lab level: hit
 * points and DPS by level; speed and reach in CoC units (÷100 = tiles); a blow every `attackMs`.
 */
const N = SIEGE.size;
/** Ships a drop puts on the field: a Swarm is five drones (plan §3.5). */
const BODIES: Partial<Record<ShipType, number>> = { SWARM: 5 };

export function deployShip(state: SiegeState, drop: { ship: ShipType; level: number; x: number; y: number; hpLost?: number; team?: SiegeTeam }): void {
  const archetype = SHIPS[drop.ship].archetype;
  const row = COC_TROOPS[archetype]![drop.level - 1]!;
  const c = COC_TROOP_COMBAT[archetype]!;
  const attackTicks = Math.round((c.attackMs * SIEGE.tickRate) / 1000);
  const dropIdx = state.drops++;
  for (let i = 0; i < (BODIES[drop.ship] ?? 1); i++) {
    state.units.push({
      idx: state.units.length, team: drop.team ?? 'ATTACK', ship: drop.ship, level: drop.level, drop: dropIdx, x: drop.x, y: drop.y,
      hp: Math.max(1, row.hp - (drop.hpLost ?? 0)), maxHp: row.hp, alive: true,
      speed: c.speed / 100, range: c.range / 100, attackTicks, hitDamage: (row.dps * c.attackMs) / 1000, splash: c.splash / 100,
      jumper: c.jumper, prefersDefense: c.prefersDefense, cooldown: 0, target: null,
    });
  }
}

/** Squared distance from a point to a rectangle's edge (0 inside). */
function edgeDistSq(px: number, py: number, x: number, y: number, w: number, h: number): number {
  const dx = Math.max(x - px, 0, px - (x + w));
  const dy = Math.max(y - py, 0, py - (y + h));
  return dx * dx + dy * dy;
}

const centreDistSq = (u: SiegeUnit, b: SiegeBuilding): number => (b.cx - u.x) * (b.cx - u.x) + (b.cy - u.y) * (b.cy - u.y);

/** The nearest standing building it can reach (defenses first for those that prefer them); ties by index. */
function chooseBuilding(state: SiegeState, u: SiegeUnit): number {
  const pick = (defenseOnly: boolean): number => {
    const order = state.buildings.filter((b) => b.alive && b.revealed && (!defenseOnly || b.isDefense))
      .sort((a, b) => centreDistSq(u, a) - centreDistSq(u, b) || a.idx - b.idx);
    for (const b of order) {
      if (flowField(state, b.idx, u.jumper)[Math.floor(u.y) * N + Math.floor(u.x)]! < Number.POSITIVE_INFINITY) return b.idx;
    }
    return -1;
  };
  const defense = u.prefersDefense ? pick(true) : -1;
  return defense >= 0 ? defense : pick(false);
}

function damageBuilding(state: SiegeState, b: SiegeBuilding, amount: number): void {
  if (!b.alive) return;
  b.hp -= amount;
  if (b.hp <= 0) { b.hp = 0; b.alive = false; invalidateFields(state); }
}

function damageWall(state: SiegeState, tile: number, amount: number): void {
  if (state.walls[tile]! <= 0) return;
  state.walls[tile] = Math.max(0, state.walls[tile]! - amount);
  if (state.walls[tile] === 0) invalidateFields(state);
}

function moveToward(u: SiegeUnit, tx: number, ty: number): void {
  const dx = tx - u.x, dy = ty - u.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const step = u.speed * SIEGE.dt;
  if (d <= step) { u.x = tx; u.y = ty; return; }
  u.x += (dx / d) * step;
  u.y += (dy / d) * step;
}

/** One tick of an attacking ship: (re)target, then hit if in reach, else walk the shared path. */
function actAttacker(state: SiegeState, u: SiegeUnit): void {
  if (u.cooldown > 0) u.cooldown--;
  const t = u.target;
  if (!t || (t.kind === 'BUILDING' && !state.buildings[t.idx]!.alive) || (t.kind === 'WALL' && state.walls[t.idx]! <= 0)) {
    const idx = chooseBuilding(state, u);
    u.target = idx >= 0 ? { kind: 'BUILDING', idx } : null;
  }
  if (!u.target || u.hitDamage <= 0) return;
  const reach = u.range * u.range;
  if (u.target.kind === 'WALL') {
    const wx = u.target.idx % N, wy = (u.target.idx - wx) / N;
    if (edgeDistSq(u.x, u.y, wx, wy, 1, 1) <= reach) {
      if (u.cooldown === 0) { damageWall(state, u.target.idx, u.hitDamage); u.cooldown = u.attackTicks; }
    } else moveToward(u, wx + 0.5, wy + 0.5);
    return;
  }
  const b = state.buildings[u.target.idx]!;
  if (edgeDistSq(u.x, u.y, b.x, b.y, b.size, b.size) <= reach) {
    if (u.cooldown === 0) { damageBuilding(state, b, u.hitDamage); u.cooldown = u.attackTicks; }
    return;
  }
  const step = nextStep(flowField(state, b.idx, u.jumper), u.x, u.y);
  if (!step) return;
  const tile = step.y * N + step.x;
  if (!u.jumper && state.walls[tile]! > 0) { u.target = { kind: 'WALL', idx: tile }; return; }
  moveToward(u, step.x + 0.5, step.y + 0.5);
}

/** Advance the siege one tick: due drops land, ships act in drop order, then traps, then defenses. */
export function stepSiege(state: SiegeState): void {
  if (state.finished) return;
  if (state.surrendered) { state.finished = true; return; }
  let landed = 0;
  while (landed < state.pending.length && state.pending[landed]!.tick <= state.tick) {
    const drop = state.pending[landed++]!;
    deployShip(state, drop);
    state.reserve = Math.max(0, state.reserve - 1);
    state.firstDropTick ??= state.tick;
  }
  if (landed > 0) state.pending.splice(0, landed);
  for (const u of state.units) if (u.alive && u.team === 'ATTACK') actAttacker(state, u);
  actTraps(state);
  actDefenses(state);
  state.tick++;
  const allDown = state.countedBuildings > 0 && state.buildings.every((b) => !b.alive);
  const spent = state.firstDropTick !== null && state.pending.length === 0 && state.reserve === 0
    && !state.units.some((u) => u.alive && u.team === 'ATTACK');
  if (state.tick >= SIEGE.maxTicks || allDown || spent) state.finished = true;
}

/** The attacker calls it off; the battle ends on the next step. */
export function surrender(state: SiegeState): void {
  state.surrendered = true;
}
