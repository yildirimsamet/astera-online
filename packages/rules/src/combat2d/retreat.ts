import { COMBAT2D_CONSTANTS, SHIP_VALUE, fastDist } from './constants.js';
import { emitEvent } from './damage.js';
import { selectRepairAllyUnified, shipBp } from './targeting.js';
import { canonicalAngleDiff, type ShipTurn } from './turn.js';
import type { CombatSimState } from './types.js';

// Per-stack retreat: the threshold check, the retreating ship's steering, and committed escapes.

/**
 * Per-stack retreat threshold check (multi-owner). A stack retreats once it has lost the share
 * of its strength its commander set: the worth of its dead ships plus, for every survivor, the
 * same share of its worth as the HP and shield it has lost (plan §4.7; no hidden weights).
 */
export function checkRetreatThresholds(state: CombatSimState): void {
  const { ships, stacks } = state;
  const nShips = state.ships.length;

  const stackEffLost = new Float64Array(stacks.length);
  let anyRetreatTracking = false;
  for (const stack of stacks) {
    if (stack.retreatThreshold < 1 || stack.retreating) {
      anyRetreatTracking = true;
      break;
    }
  }
  if (anyRetreatTracking) {
    for (let i = 0; i < nShips; i++) {
      const s = ships[i]!;
      const bp = shipBp(s);
      // Ground turrets NEVER count toward mobile retreat threshold and NEVER retreat!
      if (bp.isGround) continue;
      const uVal = SHIP_VALUE[s.type];
      if (!s.alive && !s.escaped) {
        stackEffLost[s.stackIdx] = stackEffLost[s.stackIdx]! + uVal;
      } else if (s.alive) {
        const startEhp = Math.max(1, s.initialHp + s.maxShield);
        const lostEhp = Math.max(0, s.initialHp - s.hp) + Math.max(0, s.maxShield - s.shield);
        const missingFrac = Math.max(0, Math.min(1, lostEhp / startEhp));
        stackEffLost[s.stackIdx] = stackEffLost[s.stackIdx]! + uVal * missingFrac;
      }
    }
    for (let k = 0; k < stacks.length; k++) {
      const st = stacks[k]!;
      if (!st.retreating && st.retreatThreshold < 1 && st.initialValue > 0 && stackEffLost[k]! / st.initialValue >= st.retreatThreshold) {
        st.retreating = true;
        st.retreatTriggeredSec = +(state.tick / COMBAT2D_CONSTANTS.tickRate).toFixed(2);
        emitEvent(state, {
          tick: state.tick,
          kind: 'RETREAT_TRIGGER',
          team: st.team,
          stackId: st.stackId,
          threshold: st.retreatThreshold,
        });
      }
    }
    for (let i = 0; i < nShips; i++) {
      const s = ships[i]!;
      if (s.alive && stacks[s.stackIdx]!.retreating && !shipBp(s).isGround) {
        s.isRetreating = true;
      }
    }
  }
}

/** A retreating mobile ship runs for its own edge (a Şifacı still mends on the way). */
export function steerRetreatingShip(state: CombatSimState, turn: ShipTurn): void {
  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx } = state;
  const arenaW = state.arenaWidth;

  const { i, s, bp, td, dir, effectiveSpeed } = turn;
  const escapeX = s.team === 'A' ? 0.6 : arenaW - 0.6;
  const distToEdge = s.team === 'A' ? s.x - 0.55 : arenaW - 0.55 - s.x;

  s.targetIdx = -1;
  s.burstRemaining = 0;

  if (bp.support !== null && s.supportEnergy > 0.5 && s.jamTimer <= 0) {
    const { allyIdx, needsRepair } = selectRepairAllyUnified(state, s, td);
    if (allyIdx !== -1 && needsRepair) {
      const ally = ships[allyIdx]!;
      const supRange = bp.support.range + shipBp(ally).radius;
      if (fastDist(ally.x - s.x, ally.y - s.y) <= supRange) {
        s.healTargetIdx = allyIdx;
        if (s.supportCooldown <= 0) {
          s.supportCooldown = bp.support.cooldown;
          ctx.pendingHeals.push({
            healerIdx: i,
            targetIdx: allyIdx,
            hpCap: bp.support.healAmount,
            shieldCap: 0,
          });
        }
      } else {
        s.healTargetIdx = -1;
      }
    } else {
      s.healTargetIdx = -1;
    }
  } else {
    s.healTargetIdx = -1;
  }

  const fleeAngle = s.team === 'A' ? Math.PI : 0;
  const angDiff = canonicalAngleDiff(fleeAngle, s.angle);
  const maxTurn = bp.mobility.turnRate * 1.6 * dt;
  ctx.nextAngle[i] = s.angle + Math.max(-maxTurn, Math.min(maxTurn, angDiff));

  const fleeSpeed = effectiveSpeed * 2.15;
  const dxEsc = escapeX - s.x;
  ctx.nextVx[i] = s.vx + (Math.sign(dxEsc || -dir) * fleeSpeed - s.vx) * Math.min(1, dt * 11);
  ctx.nextVy[i] = s.vy * Math.max(0, 1 - dt * 6);

  const vortexPenalty = s.vortexSlowActive > 0 ? 0.55 : 1.0;
  const spoolRate = distToEdge <= 2.8 ? 1.15 : 0.26;
  s.retreatSpool += dt * spoolRate * vortexPenalty;
  if (s.retreatSpool >= 0.34) {
    ctx.pendingEscapes.push(i);
  }
  return;
}

/** Commits this tick's escapes. */
export function applyPendingEscapes(state: CombatSimState): void {
  const { ships, ctx } = state;

  for (const escapeIdx of ctx.pendingEscapes) {
    const s = ships[escapeIdx]!;
    if (!s.alive) continue;
    s.escaped = true;
    s.alive = false;
    s.healTargetIdx = -1;
    emitEvent(state, { tick: state.tick, kind: 'ESCAPE', team: s.team, shipIdx: s.idx, x: s.x, y: s.y });
  }
}
