import { closestPointOnAegisDome, getAegisGeometry } from './aegis.js';
import { COMBAT2D_CONSTANTS, FORMATION_PRESETS, fastDist, isBacklineClass } from './constants.js';
import { forEachInRadius } from './grid.js';
import { otherTeam, selectTargetUnified, shipBp } from './targeting.js';
import { canonicalAngleDiff, type ShipTurn } from './turn.js';
import type { CombatSimState } from './types.js';
import { detAtan2 } from './detMath.js';

// Combat and control roles: siege an intact Aegis dome, or pick a target, close in and fire.

/** A combat ship's decision for this tick (B2: read-only snapshot; effects go to the action buffers). */
export function steerCombatShip(state: CombatSimState, turn: ShipTurn): void {
  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx } = state;
  const arenaW = state.arenaWidth;
  const arenaH = state.arenaHeight;

  const { i, s, bp, td, dir, effectiveSpeed } = turn;
  const enemyTeam = otherTeam(s.team);
  const enemyAegisUp = state.aegis[enemyTeam].shield > 0;

  // 💠 2-WAY IMPASSABLE PHYSICAL AEGIS DOME: attackers MUST siege the dome wall until it breaks!
  if (enemyAegisUp) {
    const enemyGeom = getAegisGeometry(enemyTeam, arenaW, arenaH);
    const domePt = closestPointOnAegisDome(s.x, s.y, enemyGeom, arenaW, arenaH);
    const ddx = domePt.x - s.x;
    const ddy = domePt.y - s.y;
    const dDist = fastDist(ddx, ddy) || 0.001;
    const aimAngle = detAtan2(ddy, ddx);
    const angDiff = canonicalAngleDiff(aimAngle, s.angle);
    const maxTurn = bp.mobility.turnRate * dt;
    ctx.nextAngle[i] = s.angle + Math.max(-maxTurn, Math.min(maxTurn, angDiff));
    const remainingAngDiff = Math.abs(angDiff) - maxTurn;
    const effRange = bp.weapon.range + 0.25;
    s.targetIdx = -1;

    if (dDist > effRange) {
      if (bp.isGround) {
        ctx.nextVx[i] = 0;
        ctx.nextVy[i] = 0;
      } else {
        ctx.nextVx[i] = s.vx + ((ddx / dDist) * effectiveSpeed - s.vx) * Math.min(1, dt * 7.5);
        ctx.nextVy[i] = s.vy + ((ddy / dDist) * effectiveSpeed - s.vy) * Math.min(1, dt * 7.5);
      }
      s.burstRemaining = 0;
    } else {
      ctx.nextVx[i] = bp.isGround ? 0 : s.vx * Math.max(0, 1 - dt * 8.5);
      ctx.nextVy[i] = bp.isGround ? 0 : s.vy * Math.max(0, 1 - dt * 8.5);
      const barrelAligned = remainingAngDiff <= 0.35;
      if (state.tick < state.maxTicks && barrelAligned) {
        if (s.burstRemaining > 0) {
          s.burstTimer -= dt;
          if (s.burstTimer <= 0) {
            ctx.pendingShots.push({
              sourceIdx: i,
              targetIdx: -1,
              targetAegisTeam: enemyTeam,
              overrideTargetX: domePt.x,
              overrideTargetY: domePt.y,
              isCrit: s.burstIsCrit,
              bp,
            });
            s.burstRemaining -= 1;
            s.burstTimer = bp.weapon.burstSpacing;
          }
        } else if (s.fireCooldown <= 0) {
          const burstCount = Math.max(1, Math.round(bp.weapon.burst));
          s.fireCooldown = bp.weapon.cooldown;
          const isCrit = s.firstStrikeReady && bp.weapon.firstStrikeMult > 1;
          if (isCrit) s.firstStrikeReady = false;
          s.burstIsCrit = isCrit;
          ctx.pendingShots.push({
            sourceIdx: i,
            targetIdx: -1,
            targetAegisTeam: enemyTeam,
            overrideTargetX: domePt.x,
            overrideTargetY: domePt.y,
            isCrit,
            bp,
          });
          if (burstCount > 1) {
            s.burstRemaining = burstCount - 1;
            s.burstTimer = bp.weapon.burstSpacing;
          }
        }
      }
    }
    return;
  }

  const targetIdx = selectTargetUnified(state, i, s, bp, td);
  s.targetIdx = targetIdx;

  if (targetIdx === -1) {
    s.burstRemaining = 0;
    // O(1) alive check (fixes O(N²) ships.some bug!)
    if (td.enemyAliveCount > 0 && bp.mobility.behavior === 'FLANK') {
      const patrolX = arenaW * 0.5 + dir * 2.5;
      const patrolY = s.flankWing < 0 ? 1.4 : s.flankWing > 0 ? arenaH - 1.4 : arenaH * 0.5;
      const pdx = patrolX - s.x;
      const pdy = patrolY - s.y;
      const pd = fastDist(pdx, pdy) || 0.001;
      ctx.nextVx[i] = s.vx + ((pdx / pd) * effectiveSpeed - s.vx) * Math.min(1, dt * 7.5);
      ctx.nextVy[i] = s.vy + ((pdy / pd) * effectiveSpeed - s.vy) * Math.min(1, dt * 7.5);
      ctx.nextAngle[i] = detAtan2(pdy, pdx);
    } else if (td.enemyAliveCount > 0 && bp.mobility.behavior === 'CHARGE') {
      const holdX = arenaW * 0.5 - dir * 1.4;
      const dxCenter = holdX - s.x;
      if (Math.abs(dxCenter) > 0.35) {
        ctx.nextVx[i] = s.vx + (Math.sign(dxCenter) * effectiveSpeed * 0.72 - s.vx) * Math.min(1, dt * 6);
        ctx.nextVy[i] = s.vy * 0.85;
      } else {
        ctx.nextVx[i] = s.vx * 0.82;
        ctx.nextVy[i] = s.vy * 0.82;
      }
    } else {
      ctx.nextVx[i] = s.vx * 0.85;
      ctx.nextVy[i] = s.vy * 0.85;
    }
    return;
  }

  const target = ships[targetIdx]!;
  const dx = target.x - s.x;
  const dy = target.y - s.y;
  const dist = fastDist(dx, dy) || 0.001;
  const targetBp = shipBp(target);
  const effectiveRange = bp.weapon.range + targetBp.radius;

  let nearestVisIdx = -1;
  let nearestVisDist = Infinity;
  let nearestVisRadius = 0;
  if (bp.weapon.minOptimalRange > 0) {
    const localCheckR = bp.weapon.minOptimalRange + 0.9;
    forEachInRadius(ctx.grid, s.x, s.y, localCheckR, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === s.team || e.stealthed) return;
      const d = fastDist(e.x - s.x, e.y - s.y);
      if (d > localCheckR) return;
      if (d < nearestVisDist - 1e-9 || (Math.abs(d - nearestVisDist) <= 1e-9 && (nearestVisIdx === -1 || e.localOrder < ships[nearestVisIdx]!.localOrder))) {
        nearestVisDist = d;
        nearestVisIdx = eIdx;
        nearestVisRadius = shipBp(e).radius;
      }
    });
  }

  let moveX = target.x;
  let moveY = target.y;
  if (bp.mobility.behavior === 'FLANK' && !s.flankCommitted && s.flankWing !== 0) {
    const anchor = td.anchor;
    const targetIsBackline = isBacklineClass(targetBp);
    if (anchor && targetIsBackline) {
      const diveThresholdX = anchor.hasShield ? anchor.x + dir * 1.45 : anchor.x - dir * 2.8;
      const pastLine = dir > 0 ? s.x >= diveThresholdX : s.x <= diveThresholdX;
      if (pastLine || dist < 3.6) {
        s.flankCommitted = true;
      } else {
        moveX = diveThresholdX + dir * 1.2;
        moveY = s.flankWing < 0 ? 1.1 : arenaH - 1.1;
      }
    } else {
      s.flankCommitted = true;
    }
  }

  const mdx = moveX - s.x;
  const mdy = moveY - s.y;
  const mDist = fastDist(mdx, mdy) || 0.001;
  const aimAngle = dist <= effectiveRange ? detAtan2(dy, dx) : detAtan2(mdy, mdx);
  const angDiff = canonicalAngleDiff(aimAngle, s.angle);
  const maxTurn = bp.mobility.turnRate * dt;
  ctx.nextAngle[i] = s.angle + Math.max(-maxTurn, Math.min(maxTurn, angDiff));
  const remainingAngDiff = Math.abs(angDiff) - maxTurn;

  if (dist > effectiveRange) {
    if (bp.isGround) {
      ctx.nextVx[i] = 0;
      ctx.nextVy[i] = 0;
    } else {
      const holdBackGuard =
        bp.defense.tauntRadius > 0 &&
        FORMATION_PRESETS[state.formations[s.team]][s.type].depth === 'BACK' &&
        dist > bp.defense.tauntRadius + 2.4 &&
        td.combatAllies.length > td.ownTaunterCount;
      if (holdBackGuard) {
        ctx.nextVx[i] = s.vx * Math.max(0, 1 - dt * 8);
        ctx.nextVy[i] = s.vy * Math.max(0, 1 - dt * 8);
      } else {
        ctx.nextVx[i] = s.vx + ((mdx / mDist) * effectiveSpeed - s.vx) * Math.min(1, dt * 7.5);
        ctx.nextVy[i] = s.vy + ((mdy / mDist) * effectiveSpeed - s.vy) * Math.min(1, dt * 7.5);
      }
    }
    s.burstRemaining = 0;
  } else {
    const closeThreshold = bp.weapon.minOptimalRange + nearestVisRadius;
    const shouldKite =
      !bp.isGround &&
      bp.mobility.behavior === 'HOLD_RANGE' &&
      bp.weapon.minOptimalRange > 0 &&
      nearestVisIdx !== -1 &&
      nearestVisDist < closeThreshold + 0.35;

    if (shouldKite) {
      const nv = ships[nearestVisIdx]!;
      const awayX = s.x - nv.x;
      const awayY = s.y - nv.y;
      const awayD = fastDist(awayX, awayY) || 0.001;
      const kiteSpeed = effectiveSpeed * 0.58;
      ctx.nextVx[i] = s.vx + ((awayX / awayD) * kiteSpeed - s.vx) * Math.min(1, dt * 7);
      ctx.nextVy[i] = s.vy + ((awayY / awayD) * kiteSpeed - s.vy) * Math.min(1, dt * 7);
    } else {
      ctx.nextVx[i] = bp.isGround ? 0 : s.vx * Math.max(0, 1 - dt * 8.5);
      ctx.nextVy[i] = bp.isGround ? 0 : s.vy * Math.max(0, 1 - dt * 8.5);
    }

    const barrelAligned = remainingAngDiff <= 0.35;
    if (state.tick < state.maxTicks && barrelAligned) {
      if (s.burstRemaining > 0) {
        s.burstTimer -= dt;
        if (s.burstTimer <= 0) {
          ctx.pendingShots.push({ sourceIdx: i, targetIdx, isCrit: s.burstIsCrit, bp });
          s.burstRemaining -= 1;
          s.burstTimer = bp.weapon.burstSpacing;
        }
      } else if (s.fireCooldown <= 0) {
        const burstCount = Math.max(1, Math.round(bp.weapon.burst));
        const penaltyMult = bp.weapon.splashRadius > 0 ? 1.6 : 1.35;
        const closePenalty =
          bp.weapon.minOptimalRange > 0 && nearestVisDist <= closeThreshold ? penaltyMult : 1;
        s.fireCooldown = bp.weapon.cooldown * closePenalty;
        const isCrit = s.firstStrikeReady && bp.weapon.firstStrikeMult > 1;
        if (isCrit) s.firstStrikeReady = false;
        s.burstIsCrit = isCrit;
        ctx.pendingShots.push({ sourceIdx: i, targetIdx, isCrit, bp });
        if (burstCount > 1) {
          s.burstRemaining = burstCount - 1;
          s.burstTimer = bp.weapon.burstSpacing;
        }
      }
    }
  }
}
