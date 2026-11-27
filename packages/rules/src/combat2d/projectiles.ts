import { applyAegisDomeHit } from './aegis.js';
import { COMBAT2D_CONSTANTS, fastDist } from './constants.js';
import { applyDamageToShip, emitEvent } from './damage.js';
import { forEachInRadius, rebuildSpatialGrid } from './grid.js';
import { otherTeam, shipBp } from './targeting.js';
import type { CombatSimState, PendingShot, SimProjectile } from './types.js';

// Projectiles: launched from the shot buffer, advanced, and resolved atomically on arrival.

function spawnProjectileFromPending(state: CombatSimState, shot: PendingShot): void {
  const s = state.ships[shot.sourceIdx]!;
  const target = shot.targetIdx >= 0 && shot.targetIdx < state.ships.length ? state.ships[shot.targetIdx] : undefined;
  const bp = shot.bp;
  if (!s.alive) return;

  state.firstShotTick ??= state.tick;
  if (s.stealthed) {
    s.stealthed = false;
    emitEvent(state, { tick: state.tick, kind: 'REVEAL', team: s.team, shipIdx: s.idx });
  }

  const isMortar = bp.weapon.splashRadius > 0;
  const isVortex = bp.weapon.vortexRadius > 0;
  const isEmp = bp.weapon.empRadius > 0;

  let tx = shot.overrideTargetX ?? (target ? target.x : s.x);
  let ty = shot.overrideTargetY ?? (target ? target.y : s.y);
  if (!shot.targetAegisTeam && target && (isMortar || isVortex || isEmp)) {
    const rawDist = fastDist(target.x - s.x, target.y - s.y);
    const flightT = Math.min(0.6, rawDist / bp.weapon.projectileSpeed);
    const leadScale = isMortar ? 0.35 : 0.25;
    tx = Math.max(0.7, Math.min(state.arenaWidth - 0.7, target.x + target.vx * flightT * leadScale));
    ty = Math.max(0.7, Math.min(state.arenaHeight - 0.7, target.y + target.vy * flightT * leadScale));
  }

  const dist = fastDist(tx - s.x, ty - s.y);
  const duration = Math.max(0.05, dist / bp.weapon.projectileSpeed);
  const dmg = shot.isCrit ? bp.weapon.damage * bp.weapon.firstStrikeMult : bp.weapon.damage;
  if (shot.isCrit) s.critCount += 1;

  state.projectiles.push({
    id: `p_${state.nextId++}`,
    team: s.team,
    ownerId: s.ownerId,
    stackId: s.stackId,
    sourceIdx: s.idx,
    sourceType: s.type,
    targetIdx: target ? target.idx : -1,
    targetAegisTeam: shot.targetAegisTeam ?? null,
    style: bp.weapon.projectileStyle,
    isCrit: shot.isCrit,
    x: s.x,
    y: s.y,
    startX: s.x,
    startY: s.y,
    targetX: tx,
    targetY: ty,
    progress: 0,
    duration,
    damage: dmg,
    splashRadius: bp.weapon.splashRadius,
    splashFalloff: bp.weapon.splashFalloff,
    vortexRadius: bp.weapon.vortexRadius,
    vortexDuration: bp.weapon.vortexDuration,
    vortexPull: bp.weapon.vortexPull,
    vortexSlow: bp.weapon.vortexSlow,
    empRadius: bp.weapon.empRadius,
    empShieldBurn: bp.weapon.empShieldBurn,
    empArmorBreakFrac: bp.weapon.empArmorBreakFrac,
    empDuration: bp.weapon.empDuration,
    empJamDuration: bp.weapon.empJamDuration,
  });

  emitEvent(state, {
    tick: state.tick,
    kind: 'FIRE',
    team: s.team,
    sourceIdx: s.idx,
    targetIdx: target ? target.idx : -1,
    style: bp.weapon.projectileStyle,
    isCrit: shot.isCrit,
    flightTicks: Math.max(2, Math.round(duration * COMBAT2D_CONSTANTS.tickRate)),
    x: s.x,
    y: s.y,
    tx,
    ty,
  });
}

/** Launches every buffered shot. */
export function launchPendingShots(state: CombatSimState): void {
  const { ctx } = state;

  for (const shot of ctx.pendingShots) {
    spawnProjectileFromPending(state, shot);
  }
}

/** Advances projectiles and resolves every arrival in canonical order. */
export function resolveProjectiles(state: CombatSimState): void {
  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx } = state;
  const nShips = state.ships.length;
  const arenaW = state.arenaWidth;
  const arenaH = state.arenaHeight;

  const arrived: SimProjectile[] = [];
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i]!;
    p.progress += dt / p.duration;
    const target = p.targetIdx >= 0 && p.targetIdx < nShips ? ships[p.targetIdx] : undefined;
    const isGround = p.splashRadius > 0 || p.vortexRadius > 0 || p.empRadius > 0;
    if (!isGround && target?.alive) {
      p.targetX = target.x;
      p.targetY = target.y;
    }
    const t = Math.min(1, p.progress);
    p.x = p.startX + (p.targetX - p.startX) * t;
    p.y = p.startY + (p.targetY - p.startY) * t;

    if (p.progress >= 1) {
      arrived.push(p);
      state.projectiles.splice(i, 1);
    }
  }

  // Sort arriving projectiles canonically by (source.localOrder, style, target.localOrder, team) for 100% mirror symmetry!
  if (arrived.length > 1) {
    arrived.sort((a, b) => {
      const oa = a.sourceIdx >= 0 && a.sourceIdx < nShips ? ships[a.sourceIdx]!.localOrder : -1;
      const ob = b.sourceIdx >= 0 && b.sourceIdx < nShips ? ships[b.sourceIdx]!.localOrder : -1;
      if (oa !== ob) return oa - ob;
      if (a.style !== b.style) return a.style < b.style ? -1 : 1;
      const ta = a.targetIdx >= 0 && a.targetIdx < nShips ? ships[a.targetIdx]!.localOrder : -1;
      const tb = b.targetIdx >= 0 && b.targetIdx < nShips ? ships[b.targetIdx]!.localOrder : -1;
      if (ta !== tb) return ta - tb;
      return a.team < b.team ? -1 : a.team > b.team ? 1 : 0;
    });
  }

  if (arrived.length > 0) {
    rebuildSpatialGrid(ctx.grid, ships, arenaW, arenaH);
  }

  for (const p of arrived) {
    const src = p.sourceIdx >= 0 && p.sourceIdx < nShips ? ships[p.sourceIdx] : undefined;
    const target = p.targetIdx >= 0 && p.targetIdx < nShips ? ships[p.targetIdx] : undefined;

    // 💠 Direct physical impact against an intact enemy Aegis dome wall (zero penetration inside!)
    if (p.targetAegisTeam) {
      if (state.aegis[p.targetAegisTeam].shield > 0) {
        if (p.empRadius > 0) {
          emitEvent(state, {
            tick: state.tick,
            kind: 'EMP',
            team: p.team,
            sourceIdx: p.sourceIdx,
            x: p.targetX,
            y: p.targetY,
            radius: p.empRadius,
          });
          applyAegisDomeHit(
            state,
            p.targetAegisTeam,
            p.sourceIdx,
            p.empShieldBurn * COMBAT2D_CONSTANTS.empAegisMultiplier + p.damage,
            true,
          );
        } else {
          applyAegisDomeHit(state, p.targetAegisTeam, p.sourceIdx, p.damage, false);
        }
      }
      continue;
    }

    if (p.vortexRadius > 0) {
      state.vortexZones.push({
        id: `v_${state.nextId++}`,
        team: p.team,
        sourceIdx: p.sourceIdx,
        x: p.targetX,
        y: p.targetY,
        radius: p.vortexRadius,
        pullStrength: p.vortexPull,
        slowFactor: p.vortexSlow,
        life: 0,
        maxLife: p.vortexDuration,
      });
      emitEvent(state, {
        tick: state.tick,
        kind: 'VORTEX',
        team: p.team,
        sourceIdx: p.sourceIdx,
        x: p.targetX,
        y: p.targetY,
        radius: p.vortexRadius,
      });
      if (target && target.alive && target.team !== p.team) {
        const tBp = shipBp(target);
        if (fastDist(target.x - p.targetX, target.y - p.targetY) <= p.vortexRadius + tBp.radius) {
          applyDamageToShip(state, p.sourceIdx, target, p.damage, p.startX, p.startY, false, p.team);
        }
      }
    } else if (p.empRadius > 0) {
      emitEvent(state, {
        tick: state.tick,
        kind: 'EMP',
        team: p.team,
        sourceIdx: p.sourceIdx,
        x: p.targetX,
        y: p.targetY,
        radius: p.empRadius,
      });
      const enemyTeam = otherTeam(p.team);
      const enemyAegis = state.aegis[enemyTeam];
      if (enemyAegis.shield > 0 && p.empShieldBurn > 0) {
        const prevAegis = enemyAegis.shield;
        const aegisBurn = Math.min(prevAegis, p.empShieldBurn * COMBAT2D_CONSTANTS.empAegisMultiplier);
        enemyAegis.shield = Math.max(0, prevAegis - aegisBurn);
        enemyAegis.absorbed += aegisBurn;
        enemyAegis.empBurned += aegisBurn;
        if (src) {
          src.empShieldBurned += aegisBurn;
          src.damageDealt += aegisBurn;
        }
        emitEvent(state, {
          tick: state.tick,
          kind: 'AEGIS_HIT',
          team: enemyTeam,
          absorbed: aegisBurn,
          isEmp: true,
          remaining: enemyAegis.shield,
        });
        if (prevAegis > 0 && enemyAegis.shield <= 0) {
          emitEvent(state, { tick: state.tick, kind: 'AEGIS_BREAK', team: enemyTeam });
        }
      }

      const empTargets: number[] = [];
      forEachInRadius(ctx.grid, p.targetX, p.targetY, p.empRadius + 0.5, (eIdx) => {
        const e = ships[eIdx]!;
        if (!e.alive || e.team === p.team) return;
        const lim = p.empRadius + shipBp(e).radius;
        const dx = e.x - p.targetX;
        const dy = e.y - p.targetY;
        if (dx * dx + dy * dy <= lim * lim) empTargets.push(eIdx);
      });
      empTargets.sort((a, b) => ships[a]!.localOrder - ships[b]!.localOrder);

      for (const empIdx of empTargets) {
        const e = ships[empIdx]!;
        const eBp = shipBp(e);
        if (e.shield > 0 && p.empShieldBurn > 0) {
          const prevSh = e.shield;
          const burned = Math.min(prevSh, p.empShieldBurn);
          e.shield = Math.max(0, prevSh - burned);
          e.shieldAbsorbed += burned;
          e.damageTaken += burned;
          if (src) {
            src.empShieldBurned += burned;
            src.damageDealt += burned;
          }
          if (prevSh > 0 && e.shield <= 0) {
            emitEvent(state, { tick: state.tick, kind: 'SHIELD_BREAK', team: e.team, targetIdx: e.idx, x: e.x, y: e.y });
          }
        }
        if (eBp.defense.armor > 0 && p.empArmorBreakFrac > 0) {
          e.armorBreakTimer = Math.max(e.armorBreakTimer, p.empDuration);
          e.armorBreakFrac = Math.max(e.armorBreakFrac, p.empArmorBreakFrac);
          if (src) src.empDebuffsApplied += 1;
        }
        if (eBp.support !== null && p.empJamDuration > 0) {
          e.jamTimer = Math.max(e.jamTimer, p.empJamDuration);
          e.healTargetIdx = -1;
          if (src) src.empDebuffsApplied += 1;
        }
      }
      if (target && target.alive && target.team !== p.team) {
        const tBp = shipBp(target);
        if (fastDist(target.x - p.targetX, target.y - p.targetY) <= p.empRadius + tBp.radius) {
          applyDamageToShip(state, p.sourceIdx, target, p.damage, p.startX, p.startY, false, p.team);
        }
      }
    } else if (p.splashRadius > 0) {
      // AoE Mortar (E10 FIX): shield direction uses projectile launch origin `(p.startX, p.startY)`!
      const hitIndices: number[] = [];
      forEachInRadius(ctx.grid, p.targetX, p.targetY, p.splashRadius + 0.5, (eIdx) => {
        const e = ships[eIdx]!;
        if (!e.alive || e.team === p.team) return;
        const lim = p.splashRadius + shipBp(e).radius;
        const dx = e.x - p.targetX;
        const dy = e.y - p.targetY;
        if (dx * dx + dy * dy <= lim * lim) hitIndices.push(eIdx);
      });
      hitIndices.sort((a, b) => ships[a]!.localOrder - ships[b]!.localOrder);
      let hitsCount = 0;
      for (const hitIdx of hitIndices) {
        const e = ships[hitIdx]!;
        const d = fastDist(e.x - p.targetX, e.y - p.targetY);
        const effLim = p.splashRadius + shipBp(e).radius;
        const tFall = Math.min(1, d / Math.max(0.01, effLim));
        const mult = 1 - (1 - p.splashFalloff) * tFall;
        applyDamageToShip(state, p.sourceIdx, e, p.damage * mult, p.startX, p.startY, false, p.team);
        hitsCount++;
      }
      if (src && hitsCount > 1) src.splashHits += hitsCount - 1;
    } else if (target?.alive) {
      applyDamageToShip(state, p.sourceIdx, target, p.damage, p.startX, p.startY, p.isCrit, p.team);
    }
  }
}
