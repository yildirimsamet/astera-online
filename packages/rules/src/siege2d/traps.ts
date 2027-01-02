import { COC_TRAPS } from '../base2d/cocData.generated.js';
import { SHIPS } from '../base2d/ships.js';
import { raisedBy } from '../base2d/tech.js';
import { safeSiegeStepBack } from './commanderBattle.js';
import { hitHull, killUnit } from './defenses.js';
import { levelMult } from './roles.js';
import type { SiegeState, SiegeTrap, SiegeUnit } from './types.js';
import { bodiesOf } from './units.js';

/**
 * TRAPS (v2 §10.2e; CoC traps; Phase 1 item 2.4a). One shot each, set off by the first attacking ship inside the
 * trigger radius. Plasma Mine and Pulse Spring fire immediately; EMP Trap arms a 0.7 s (21-tick) telegraph fuse
 * before detonating, giving attentive players time to dash, heal, or clear the 3-tile blast zone.
 */
export const EMP_TRAP_FUSE_TICKS = 21;

const sq = (v: number): number => v * v;
const dSq = (t: SiegeTrap, u: SiegeUnit): number => sq(u.x - t.cx) + sq(u.y - t.cy);
/**
 * What one body weighs against the Spring, split over its ship's bodies (a Swarm drone is a third of its Swarm). The room a
 * ship takes in the hangar went down by one (owner 2026-12-22); its weight here did not, so a Spring throws what it threw.
 */
const bodyWeight = (u: SiegeUnit): number => (SHIPS[u.ship].housing + 1) / bodiesOf(u.ship);

function fire(state: SiegeState, t: SiegeTrap, attackers: readonly SiegeUnit[]): void {
  const data = COC_TRAPS[t.type];
  const level = data.levels[t.level - 1]!;
  t.armed = false;
  const from = { by: null, trap: t.id, x: t.cx, y: t.cy };
  if (level.ejectHousing) {
    let room = level.ejectHousing;
    const near = attackers.filter((u) => dSq(t, u) <= sq(data.combat.ejectRadius / 100))
      .sort((a, b) => bodyWeight(b) - bodyWeight(a) || a.idx - b.idx);
    for (const u of near) {
      if (u.commander) {
        // Commander Ships are never permanently ejected by Pulse Spring: fixed damage + collision-safe push.
        hitHull(state, u, raisedBy(220 * levelMult(t.level), state.boosts.trapDmg), from);
        if (u.alive) safeSiegeStepBack(state, u, t.cx, t.cy, 1.5);
        continue;
      }
      if (bodyWeight(u) <= room) { room -= bodyWeight(u); killUnit(u); u.struckBy = t.id; }
    }
    for (const u of near) if (u.alive && !u.commander) hitHull(state, u, raisedBy(level.trapDamage ?? 0, state.boosts.trapDmg), from);
    return;
  }
  const r = sq(data.combat.damageRadius / 100);
  for (const u of attackers) if (dSq(t, u) <= r) hitHull(state, u, raisedBy(level.trapDamage ?? 0, state.boosts.trapDmg), from);
}

export function actTraps(state: SiegeState): void {
  const attackers = state.units.filter((u) => u.alive && u.team === 'ATTACK');
  for (const t of state.traps) {
    if (!t.armed) continue;
    if (t.fuse !== undefined) {
      t.fuse -= 1;
      if (t.fuse <= 0) {
        delete t.fuse;
        fire(state, t, attackers.filter((u) => u.alive));
      }
      continue;
    }
    const trigger = sq(COC_TRAPS[t.type].combat.trigger / 100);
    if (attackers.some((u) => u.alive && dSq(t, u) <= trigger)) {
      if (t.type === 'EMP_TRAP') {
        t.fuse = EMP_TRAP_FUSE_TICKS;
      } else {
        fire(state, t, attackers.filter((u) => u.alive));
      }
    }
  }
}
