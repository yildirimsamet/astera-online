import { closestPointOnAegisDome, getAegisGeometry } from './aegis.js';
import { COMBAT2D_CONSTANTS, fastDist } from './constants.js';
import { emitEvent } from './damage.js';
import { forEachInRadius } from './grid.js';
import { otherTeam, selectRepairAllyUnified, shipBp } from './targeting.js';
import { canonicalAngleDiff, type ShipTurn } from './turn.js';
import type { CombatSimState } from './types.js';
import { detAtan2 } from './detMath.js';

// Support role (Şifacı): its steering and the committed heals.

/** A support ship with energy: repair, or defend itself. Returns true when it acted; false hands it to the combat role. */
export function steerSupportShip(state: CombatSimState, turn: ShipTurn): boolean {
  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx } = state;
  const arenaW = state.arenaWidth;
  const arenaH = state.arenaHeight;

  const { i, s, bp, td, dir, effectiveSpeed } = turn;
  if (bp.support !== null && s.supportEnergy > 0.5) {
    const { allyIdx, needsRepair } = selectRepairAllyUnified(state, s, td);
    let nearestEnemyIdx = -1;
    let nearestEnemyDist = Infinity;
    const repThreatR = Math.max(bp.weapon.range + 0.6, 3.6);
    forEachInRadius(ctx.grid, s.x, s.y, repThreatR, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === s.team || e.stealthed) return;
      const d = fastDist(e.x - s.x, e.y - s.y);
      if (d > repThreatR) return;
      if (d < nearestEnemyDist - 1e-9 || (Math.abs(d - nearestEnemyDist) <= 1e-9 && (nearestEnemyIdx === -1 || e.localOrder < ships[nearestEnemyIdx]!.localOrder))) {
        nearestEnemyDist = d;
        nearestEnemyIdx = eIdx;
      }
    });

    if (allyIdx !== -1) {
      const ally = ships[allyIdx]!;
      s.targetIdx = -1;
      const distToAlly = fastDist(ally.x - s.x, ally.y - s.y);
      const supRange = bp.support.range + shipBp(ally).radius;

      let goalX = Math.max(0.9, Math.min(arenaW - 0.9, ally.x - dir * 1.95));
      let goalY = ally.y;
      if (nearestEnemyIdx !== -1 && nearestEnemyDist < 2.4) {
        const ne = ships[nearestEnemyIdx]!;
        const ax = s.x - ne.x;
        const ay = s.y - ne.y;
        const ad = fastDist(ax, ay) || 0.001;
        goalX = Math.max(0.75, Math.min(arenaW - 0.75, s.x + (ax / ad) * 1.8));
        goalY = Math.max(0.75, Math.min(arenaH - 0.75, s.y + (ay / ad) * 1.8));
      }

      const gDist = fastDist(goalX - s.x, goalY - s.y);
      if (distToAlly > supRange * 0.92 || gDist > 0.45) {
        const moveX = distToAlly > supRange * 0.92 ? ally.x : goalX;
        const moveY = distToAlly > supRange * 0.92 ? ally.y : goalY;
        const mdx = moveX - s.x;
        const mdy = moveY - s.y;
        const md = fastDist(mdx, mdy) || 0.001;
        ctx.nextVx[i] = s.vx + ((mdx / md) * effectiveSpeed - s.vx) * Math.min(1, dt * 7);
        ctx.nextVy[i] = s.vy + ((mdy / md) * effectiveSpeed - s.vy) * Math.min(1, dt * 7);
      } else {
        ctx.nextVx[i] = s.vx * Math.max(0, 1 - dt * 8.5);
        ctx.nextVy[i] = s.vy * Math.max(0, 1 - dt * 8.5);
      }

      const faceAngle = detAtan2(ally.y - s.y, ally.x - s.x);
      const angDiff = canonicalAngleDiff(faceAngle, s.angle);
      const maxTurn = bp.mobility.turnRate * dt;
      ctx.nextAngle[i] = s.angle + Math.max(-maxTurn, Math.min(maxTurn, angDiff));

      if (s.jamTimer > 0) {
        s.healTargetIdx = -1;
        return true;
      }
      if (needsRepair && distToAlly <= supRange) {
        s.healTargetIdx = allyIdx;
        if (state.tick < state.maxTicks && s.supportCooldown <= 0) {
          s.supportCooldown = bp.support.cooldown;
          ctx.pendingHeals.push({
            healerIdx: i,
            targetIdx: allyIdx,
            hpCap: bp.support.healAmount,
            shieldCap: bp.support.shieldRestore,
          });
        }
        return true;
      }
      s.healTargetIdx = -1;
      const supEnemyTeam = otherTeam(s.team);
      if (state.aegis[supEnemyTeam].shield > 0) {
        const enemyGeom = getAegisGeometry(supEnemyTeam, arenaW, arenaH);
        const domePt = closestPointOnAegisDome(s.x, s.y, enemyGeom, arenaW, arenaH);
        const dDist = fastDist(domePt.x - s.x, domePt.y - s.y);
        if (dDist <= bp.weapon.range + 0.25 && state.tick < state.maxTicks && s.fireCooldown <= 0) {
          s.fireCooldown = bp.weapon.cooldown;
          ctx.pendingShots.push({
            sourceIdx: i,
            targetIdx: -1,
            targetAegisTeam: supEnemyTeam,
            overrideTargetX: domePt.x,
            overrideTargetY: domePt.y,
            isCrit: false,
            bp,
          });
        }
      } else if (nearestEnemyIdx !== -1) {
        const ne = ships[nearestEnemyIdx]!;
        if (nearestEnemyDist <= bp.weapon.range + shipBp(ne).radius) {
          s.targetIdx = nearestEnemyIdx;
          if (state.tick < state.maxTicks && s.fireCooldown <= 0) {
            s.fireCooldown = bp.weapon.cooldown;
            ctx.pendingShots.push({ sourceIdx: i, targetIdx: nearestEnemyIdx, isCrit: false, bp });
          }
        }
      }
      return true;
    }
    s.healTargetIdx = -1;
  } else if (bp.support !== null) {
    s.healTargetIdx = -1;
  }
  return false;
}

/** Commits this tick's heals in canonical order (100% symmetric). */
export function applyPendingHeals(state: CombatSimState): void {
  const { ships, ctx } = state;

  // Canonical sort of heals by (target.localOrder, healer.localOrder) for 100% symmetry
  if (ctx.pendingHeals.length > 0) {
    ctx.pendingHeals.sort((a, b) => {
      const ta = ships[a.targetIdx]!;
      const tb = ships[b.targetIdx]!;
      if (ta.team !== tb.team) return ta.team < tb.team ? -1 : 1;
      if (ta.localOrder !== tb.localOrder) return ta.localOrder - tb.localOrder;
      return ships[a.healerIdx]!.localOrder - ships[b.healerIdx]!.localOrder;
    });
    for (const h of ctx.pendingHeals) {
      const healer = ships[h.healerIdx]!;
      const ally = ships[h.targetIdx]!;
      if (!healer.alive || !ally.alive || healer.supportEnergy <= 0.25) continue;
      let hpAdded = 0;
      let shieldAdded = 0;
      const hpNeed = Math.max(0, ally.maxHp - ally.hp);
      if (hpNeed > 0.25 && h.hpCap > 0) {
        hpAdded = Math.min(hpNeed, h.hpCap, healer.supportEnergy);
        ally.hp = Math.min(ally.maxHp, ally.hp + hpAdded);
        healer.supportEnergy = Math.max(0, healer.supportEnergy - hpAdded);
      } else if (ally.maxShield > 0 && ally.shield < ally.maxShield - 0.25 && h.shieldCap > 0) {
        shieldAdded = Math.min(ally.maxShield - ally.shield, h.shieldCap, healer.supportEnergy);
        ally.shield = Math.min(ally.maxShield, ally.shield + shieldAdded);
        healer.supportEnergy = Math.max(0, healer.supportEnergy - shieldAdded);
      }
      if (hpAdded + shieldAdded > 0) {
        healer.healingDone += hpAdded + shieldAdded;
        emitEvent(state, {
          tick: state.tick,
          kind: 'HEAL',
          team: healer.team,
          healerIdx: healer.idx,
          targetIdx: ally.idx,
          hpAdded,
          shieldAdded,
        });
      }
    }
  }
}
