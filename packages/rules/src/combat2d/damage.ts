import { COMBAT2D_CONSTANTS, isInsideShieldArc, resolveArmorDamage } from './constants.js';
import { shipBp } from './targeting.js';
import type { CombatSimState, SimEvent, SimShip, TeamId } from './types.js';

export function emitEvent(state: CombatSimState, event: SimEvent): void {
  if (state.recordEvents) {
    state.events.push(event);
  }
}

/**
 * Computes effective armor degradation from 60s Reactor Overheat Endgame Decay (E9).
 * Returns multiplier in [0, 1].
 */
export function overheatArmorFactor(state: CombatSimState): number {
  const sec = state.tick * COMBAT2D_CONSTANTS.dt;
  if (sec < COMBAT2D_CONSTANTS.overheatStartSec) return 1;
  const elapsed = sec - COMBAT2D_CONSTANTS.overheatStartSec;
  return Math.max(0, 1 - elapsed / COMBAT2D_CONSTANTS.overheatArmorDecayDurationSec);
}

/**
 * Applies layered physical damage to a ship:
 *   Layer 0: Retreat Warp Evasive Field (0.5×, 0.7× in Vortex)
 *   Layer 0.5: Planetary Aegis Dome
 *   Layer 1: Directional Energy Shield (200° front arc → 360° Lv 10)
 *            NOTE (E10 fix): `originX/Y` is the projectile's launch origin for frontal mortars
 *            so forward-moving Kalkan shields honestly block frontal mortar volleys!
 *   Layer 2: Flat Armor (reduced by EMP Armor Break & 60s Overheat Decay) + Hull HP
 *
 * Deaths are buffered in `ctx.pendingDeath` so simultaneous same-tick impacts are 100% symmetric (B2!).
 */
export function applyDamageToShip(
  state: CombatSimState,
  sourceIdx: number,
  target: SimShip,
  rawDamage: number,
  originX: number,
  originY: number,
  isCrit: boolean,
  attackerTeam: TeamId,
): void {
  const targetBp = shipBp(state, target);
  const src = sourceIdx >= 0 && sourceIdx < state.ships.length ? state.ships[sourceIdx] : undefined;
  let remaining = rawDamage;
  let shieldHit = 0;
  let shieldBypassedHit = false;

  // Layer 0: Emergency Retreat Evasive Warp Field
  if (target.isRetreating) {
    remaining *= target.vortexSlowActive > 0 ? 0.7 : 0.5;
  }

  // Layer 0.5: Planetary Aegis Shield Dome
  const aegis = state.aegis[target.team];
  if (aegis.shield > 0 && remaining > 0) {
    const prevAegis = aegis.shield;
    const aegisHit = Math.min(prevAegis, remaining);
    aegis.shield = Math.max(0, prevAegis - aegisHit);
    aegis.absorbed += aegisHit;
    remaining -= aegisHit;
    if (src) src.damageDealt += aegisHit;
    emitEvent(state, {
      tick: state.tick,
      kind: 'AEGIS_HIT',
      team: target.team,
      absorbed: aegisHit,
      isEmp: false,
      remaining: aegis.shield,
    });
    if (prevAegis > 0 && aegis.shield <= 0) {
      emitEvent(state, { tick: state.tick, kind: 'AEGIS_BREAK', team: target.team });
    }
    if (remaining <= 0.01) return;
  }

  // Layer 1: Directional Energy Shield
  if (target.shield > 0 && remaining > 0) {
    const incomingAngle = Math.atan2(originY - target.y, originX - target.x);
    const hitsShield = isInsideShieldArc(target.angle, incomingAngle, targetBp.defense.shieldArcDeg);
    if (hitsShield) {
      const prevShield = target.shield;
      shieldHit = Math.min(prevShield, remaining);
      target.shield = Math.max(0, prevShield - shieldHit);
      target.shieldAbsorbed += shieldHit;
      remaining -= shieldHit;
      if (prevShield > 0 && target.shield <= 0) {
        emitEvent(state, {
          tick: state.tick,
          kind: 'SHIELD_BREAK',
          team: target.team,
          targetIdx: target.idx,
          x: target.x,
          y: target.y,
        });
      }
    } else {
      shieldBypassedHit = true;
    }
  }

  // Layer 2: Flat Armor (EMP Break + 60s Overheat Decay) + Hull HP
  let landedHull = 0;
  let armorBlocked = 0;
  let overkill = 0;

  if (remaining > 0) {
    const empFactor = target.armorBreakTimer > 0 ? Math.max(0, 1 - target.armorBreakFrac) : 1;
    const effectiveArmor = targetBp.defense.armor * empFactor * overheatArmorFactor(state);
    const hit = resolveArmorDamage(remaining, effectiveArmor);
    const hpBefore = target.hp;
    landedHull = Math.min(hpBefore, hit.net);
    overkill = Math.max(0, hit.net - hpBefore);
    armorBlocked = hit.blocked;
    target.hp = Math.max(0, hpBefore - landedHull);
    target.armorBlocked += armorBlocked;
    if (shieldBypassedHit) {
      target.shieldBypassed += landedHull;
    }
  }

  const totalLanded = shieldHit + landedHull;
  target.damageTaken += totalLanded;
  if (src) {
    src.damageDealt += totalLanded;
    src.overkillWasted += overkill;
  }

  emitEvent(state, {
    tick: state.tick,
    kind: 'HIT',
    team: attackerTeam,
    sourceIdx,
    targetIdx: target.idx,
    shieldHit,
    hullHit: landedHull,
    armorBlocked,
    bypassedShield: shieldBypassedHit,
    isCrit,
  });

  if (target.hp <= 0 && !state.ctx.pendingDeath[target.idx]) {
    state.ctx.pendingDeath[target.idx] = 1;
    state.ctx.pendingKiller[target.idx] = sourceIdx;
  }
}

/**
 * Commits all buffered deaths from the current tick atomically (fixes simultaneous-kill side bias!).
 */
export function commitPendingDeaths(state: CombatSimState): void {
  const { ships, ctx } = state;
  for (let i = 0; i < ships.length; i++) {
    if (!ctx.pendingDeath[i]) continue;
    const s = ships[i]!;
    if (!s.alive) continue;
    s.alive = false;
    s.hp = 0;
    s.healTargetIdx = -1;
    const killerIdx = ctx.pendingKiller[i]!;
    if (killerIdx >= 0 && killerIdx < ships.length) {
      ships[killerIdx]!.kills += 1;
    }
    emitEvent(state, {
      tick: state.tick,
      kind: 'DEATH',
      team: s.team,
      shipIdx: s.idx,
      killerIdx,
      x: s.x,
      y: s.y,
    });
  }
}
