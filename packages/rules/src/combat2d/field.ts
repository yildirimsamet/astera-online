import { COMBAT2D_CONSTANTS, fastDist } from './constants.js';
import { commitPendingDeaths, emitEvent } from './damage.js';
import { forEachInRadius, someInRadius } from './grid.js';
import { shipBp } from './targeting.js';
import type { CombatSimState } from './types.js';

// Per-tick field effects: timers, the 60 s reactor overheat (E9), gravity wells, stealth radar.

/** Timers, debuff expiry and the 60 s reactor overheat endgame decay (E9). */
export function advanceTimersAndOverheat(state: CombatSimState): void {
  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx } = state;
  const nShips = state.ships.length;

  const elapsedSec = state.tick * dt;
  const overheatActive = elapsedSec >= COMBAT2D_CONSTANTS.overheatStartSec;
  if (overheatActive && !state.overheatStarted) {
    state.overheatStarted = true;
    emitEvent(state, { tick: state.tick, kind: 'OVERHEAT_START', tickStarted: state.tick });
  }
  if (overheatActive) {
    for (const team of ['A', 'B'] as const) {
      const ag = state.aegis[team];
      if (ag.shield > 0) {
        ag.shield = Math.max(0, ag.shield - ag.maxShield * COMBAT2D_CONSTANTS.overheatShieldDecayPerSec * dt);
        if (ag.shield <= 0) emitEvent(state, { tick: state.tick, kind: 'AEGIS_BREAK', team });
      }
    }
  }

  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    s.vortexSlowActive = 0;
    if (s.armorBreakTimer > 0) {
      s.armorBreakTimer = Math.max(0, s.armorBreakTimer - dt);
      if (s.armorBreakTimer <= 0) s.armorBreakFrac = 0;
    }
    if (s.jamTimer > 0) {
      s.jamTimer = Math.max(0, s.jamTimer - dt);
    }
    if (s.alive && overheatActive) {
      if (s.shield > 0) {
        s.shield = Math.max(0, s.shield - s.maxShield * COMBAT2D_CONSTANTS.overheatShieldDecayPerSec * dt);
      }
      if (s.supportEnergy > 0) {
        s.supportEnergy = Math.max(0, s.supportEnergy - s.maxSupportEnergy * 0.08 * dt);
      }
      if (elapsedSec >= COMBAT2D_CONSTANTS.overheatHpDrainStartSec) {
        s.hp = Math.max(0, s.hp - s.maxHp * COMBAT2D_CONSTANTS.overheatHpDrainPerSec * dt);
        if (s.hp <= 0) {
          ctx.pendingDeath[i] = 1;
          ctx.pendingKiller[i] = -1;
        }
      }
    }
  }
  if (overheatActive) commitPendingDeaths(state);
}

/** Ages every gravity well and marks the pull and slow it applies this tick. */
export function advanceVortexZones(state: CombatSimState): void {
  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx } = state;
  const nShips = state.ships.length;

  for (let i = state.vortexZones.length - 1; i >= 0; i--) {
    const z = state.vortexZones[i]!;
    z.life += dt;
    if (z.life >= z.maxLife) {
      state.vortexZones.splice(i, 1);
      continue;
    }
    const src = z.sourceIdx >= 0 && z.sourceIdx < nShips ? ships[z.sourceIdx] : undefined;
    const markCover = z.life < z.maxLife * 0.72;
    forEachInRadius(ctx.grid, z.x, z.y, z.radius + 0.5, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === z.team || e.stealthed) return;
      const eBp = shipBp(e);
      // Fixed ground turrets are immune to Gravity Vortex pull & slow!
      if (eBp.isGround) return;
      const dx = z.x - e.x;
      const dy = z.y - e.y;
      const d = fastDist(dx, dy);
      if (d <= z.radius + eBp.radius) {
        if (markCover) ctx.coveredVortex[eIdx] = 1;
        e.vortexSlowActive = Math.min(COMBAT2D_CONSTANTS.vortexMaxSlow, Math.max(e.vortexSlowActive, z.slowFactor));
        if (src) src.vortexControlSec += dt;
        if (d > 0.25) {
          const factor = Math.min(1, d / 0.8);
          ctx.pullX[eIdx] = ctx.pullX[eIdx]! + (dx / d) * z.pullStrength * factor;
          ctx.pullY[eIdx] = ctx.pullY[eIdx]! + (dy / d) * z.pullStrength * factor;
        }
      }
    });
  }
}

/** Double-buffered symmetric stealth radar pass: who is revealed this tick. */
export function revealStealthedShips(state: CombatSimState): void {
  const { ships, ctx } = state;
  const nShips = state.ships.length;

  let hasVisibleA = false;
  let hasVisibleB = false;
  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    if (!s.alive || s.stealthed) continue;
    if (s.team === 'A') hasVisibleA = true;
    else hasVisibleB = true;
  }

  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    if (!s.alive || !s.stealthed) continue;
    const bp = shipBp(s);
    const enemyHasVisible = s.team === 'A' ? hasVisibleB : hasVisibleA;
    const searchR = Math.max(4.6 + bp.radius, bp.weapon.range + 0.75);
    const revealed = someInRadius(ctx.grid, s.x, s.y, searchR, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === s.team) return false;
      const eBp = shipBp(e);
      const d = fastDist(e.x - s.x, e.y - s.y);
      const radarR = Math.max(eBp.defense.tauntRadius, eBp.defense.stealthRadarRadius ?? 0);
      if (radarR > 0 && d <= radarR + bp.radius) return true;
      if (!e.stealthed && d <= bp.weapon.range + eBp.radius + 0.18) return true;
      return !enemyHasVisible && e.stealthed && d <= 2.1;
    });
    if (revealed) ctx.pendingReveals.push(i);
  }
  for (const revealIdx of ctx.pendingReveals) {
    const s = ships[revealIdx]!;
    if (s.stealthed) {
      s.stealthed = false;
      emitEvent(state, { tick: state.tick, kind: 'REVEAL', team: s.team, shipIdx: s.idx });
    }
  }
  ctx.pendingReveals.length = 0;
}
