import { DEFAULT_SHIP_BLUEPRINTS, fastDist, isBacklineClass } from './constants.js';
import { forEachInRadius, someInRadius } from './grid.js';
import type { CombatSimState, ShipBlueprint, SimShip, TeamId } from './types.js';

export interface TeamTickData {
  visEnemies: number[];
  enemyTaunters: number[];
  enemyBackliners: number[];
  enemyHasNonTaunt: boolean;
  enemyAliveCount: number;
  combatAllies: number[];
  injuredAllies: number[];
  ownTaunterCount: number;
  anchor: { x: number; hasShield: boolean } | null;
}

export interface PreparedTickData {
  teamA: TeamTickData;
  teamB: TeamTickData;
  aliveA: number;
  aliveB: number;
}

const TIE_EPS = 1e-9;

export function shipBp(_state: CombatSimState, s: SimShip): ShipBlueprint {
  return DEFAULT_SHIP_BLUEPRINTS[s.type];
}

/**
 * Canonical symmetric comparator (minimizing): breaks exact float ties using
 * team-local `localOrder` so `A <-> B` swaps produce identical mirror decisions (B2!).
 */
function isBetterMin(score: number, bestScore: number, cand: SimShip, bestIdx: number, ships: readonly SimShip[]): boolean {
  if (bestIdx === -1) return true;
  if (score < bestScore - TIE_EPS) return true;
  if (score > bestScore + TIE_EPS) return false;
  return cand.localOrder < ships[bestIdx]!.localOrder;
}

/**
 * Canonical symmetric comparator (maximizing): breaks exact float ties using `localOrder`.
 */
function isBetterMax(score: number, bestScore: number, cand: SimShip, bestIdx: number, ships: readonly SimShip[]): boolean {
  if (bestIdx === -1) return true;
  if (score > bestScore + TIE_EPS) return true;
  if (score < bestScore - TIE_EPS) return false;
  return cand.localOrder < ships[bestIdx]!.localOrder;
}

/**
 * Precomputes all O(N) per-tick partitions, incoming damage/EMP/Vortex maps,
 * BACKLINE 2× quotas, SWARM 10-per-tank saturation, and AoE cluster scores
 * inside the per-sim `SimContext` using per-stack resolved blueprints (fixes B1 & E11!).
 */
export function prepareTickSpatialData(state: CombatSimState): PreparedTickData {
  const { ships, ctx, projectiles } = state;
  const nShips = ships.length;

  const visA: number[] = [];
  const visB: number[] = [];
  const tauntersA: number[] = [];
  const tauntersB: number[] = [];
  const backlinersA: number[] = [];
  const backlinersB: number[] = [];
  const assassinsA: number[] = [];
  const assassinsB: number[] = [];
  const swarmA: number[] = [];
  const swarmB: number[] = [];
  const combatAlliesA: number[] = [];
  const combatAlliesB: number[] = [];
  const injuredAlliesA: number[] = [];
  const injuredAlliesB: number[] = [];

  let aliveA = 0;
  let aliveB = 0;
  let nonTauntA = false;
  let nonTauntB = false;
  let maxBomberRA = 0;
  let maxBomberRB = 0;
  let maxVortexRA = 0;
  let maxVortexRB = 0;
  let maxEmpRA = 0;
  let maxEmpRB = 0;
  let maxEmpBurnA = 0;
  let maxEmpBurnB = 0;
  let sumTauntXA = 0;
  let sumTauntXB = 0;
  let sumVisXA = 0;
  let sumVisXB = 0;

  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    if (!s.alive) continue;
    const bp = shipBp(state, s);
    const isA = s.team === 'A';
    if (isA) aliveA++;
    else aliveB++;

    if (bp.support === null) {
      if (isA) combatAlliesA.push(i);
      else combatAlliesB.push(i);
      if (s.hp < s.maxHp - 0.5 || (s.maxShield > 0 && s.shield < s.maxShield - 0.5)) {
        if (isA) injuredAlliesA.push(i);
        else injuredAlliesB.push(i);
      }
    }
    if (bp.targeting === 'BACKLINE') {
      if (isA) assassinsA.push(i);
      else assassinsB.push(i);
    }
    if (bp.spawnCount > 1) {
      if (isA) swarmA.push(i);
      else swarmB.push(i);
    }
    if (bp.weapon.splashRadius > 0) {
      if (isA && bp.weapon.splashRadius > maxBomberRA) maxBomberRA = bp.weapon.splashRadius;
      if (!isA && bp.weapon.splashRadius > maxBomberRB) maxBomberRB = bp.weapon.splashRadius;
    }
    if (bp.weapon.vortexRadius > 0) {
      if (isA && bp.weapon.vortexRadius > maxVortexRA) maxVortexRA = bp.weapon.vortexRadius;
      if (!isA && bp.weapon.vortexRadius > maxVortexRB) maxVortexRB = bp.weapon.vortexRadius;
    }
    if (bp.weapon.empRadius > 0) {
      if (isA) {
        if (bp.weapon.empRadius > maxEmpRA) maxEmpRA = bp.weapon.empRadius;
        if (bp.weapon.empShieldBurn > maxEmpBurnA) maxEmpBurnA = bp.weapon.empShieldBurn;
      } else {
        if (bp.weapon.empRadius > maxEmpRB) maxEmpRB = bp.weapon.empRadius;
        if (bp.weapon.empShieldBurn > maxEmpBurnB) maxEmpBurnB = bp.weapon.empShieldBurn;
      }
    }

    if (!s.stealthed) {
      if (isA) {
        visA.push(i);
        sumVisXA += s.x;
        if (bp.defense.tauntRadius > 0) {
          tauntersA.push(i);
          sumTauntXA += s.x;
        } else {
          nonTauntA = true;
        }
        if (isBacklineClass(bp)) backlinersA.push(i);
      } else {
        visB.push(i);
        sumVisXB += s.x;
        if (bp.defense.tauntRadius > 0) {
          tauntersB.push(i);
          sumTauntXB += s.x;
        } else {
          nonTauntB = true;
        }
        if (isBacklineClass(bp)) backlinersB.push(i);
      }
    }
  }

  // Incoming projectile tracking (O(projectiles × localNeighbors))
  for (const p of projectiles) {
    if (p.splashRadius <= 0 && p.vortexRadius <= 0 && p.empRadius <= 0) {
      if (p.targetIdx >= 0 && p.targetIdx < nShips) {
        ctx.incomingDmg[p.targetIdx] = ctx.incomingDmg[p.targetIdx]! + p.damage;
      }
    } else if (p.empRadius > 0) {
      forEachInRadius(ctx.grid, p.targetX, p.targetY, p.empRadius + 0.5, (eIdx) => {
        const e = ships[eIdx]!;
        if (!e.alive || e.team === p.team || e.stealthed) return;
        const lim = p.empRadius + shipBp(state, e).radius;
        const dx = e.x - p.targetX;
        const dy = e.y - p.targetY;
        if (dx * dx + dy * dy <= lim * lim) {
          ctx.incomingEmp[eIdx] = ctx.incomingEmp[eIdx]! + 1;
        }
      });
    } else if (p.vortexRadius > 0) {
      forEachInRadius(ctx.grid, p.targetX, p.targetY, p.vortexRadius + 0.5, (eIdx) => {
        const e = ships[eIdx]!;
        if (!e.alive || e.team === p.team || e.stealthed) return;
        const lim = p.vortexRadius + shipBp(state, e).radius;
        const dx = e.x - p.targetX;
        const dy = e.y - p.targetY;
        if (dx * dx + dy * dy <= lim * lim) {
          ctx.coveredVortex[eIdx] = 1;
        }
      });
    }
  }

  // Backline 2× quota + guardedByTaunt using per-stack tauntRadius (fixes E11!)
  const prepBackline = (assassins: number[], enemyBackliners: number[], enemyTaunters: number[]) => {
    if (assassins.length === 0 || enemyBackliners.length === 0) return;
    if (enemyTaunters.length > 0) {
      for (const bIdx of enemyBackliners) {
        const b = ships[bIdx]!;
        const guarded = someInRadius(ctx.grid, b.x, b.y, 4.8, (tIdx) => {
          const t = ships[tIdx]!;
          if (!t.alive || t.team !== b.team || t.stealthed) return false;
          const tr = shipBp(state, t).defense.tauntRadius;
          if (tr <= 0) return false;
          const lim = tr + 0.6;
          const dx = t.x - b.x;
          const dy = t.y - b.y;
          return dx * dx + dy * dy <= lim * lim;
        });
        ctx.guardedByTaunt[bIdx] = guarded ? 1 : 0;
      }
    }
    const quota = enemyBackliners.length * 2;
    if (assassins.length <= quota) {
      for (const aIdx of assassins) ctx.allowedBackline[aIdx] = 1;
      return;
    }
    const ranked: { idx: number; dSq: number; order: number }[] = [];
    for (const aIdx of assassins) {
      const a = ships[aIdx]!;
      let minDSq = Infinity;
      for (const bIdx of enemyBackliners) {
        const b = ships[bIdx]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < minDSq) minDSq = dSq;
      }
      ranked.push({ idx: aIdx, dSq: minDSq, order: a.localOrder });
    }
    ranked.sort((x, y) => {
      const diff = x.dSq - y.dSq;
      if (Math.abs(diff) > TIE_EPS) return diff;
      return x.order - y.order;
    });
    for (let i = 0; i < quota && i < ranked.length; i++) {
      ctx.allowedBackline[ranked[i]!.idx] = 1;
    }
  };
  prepBackline(assassinsA, backlinersB, tauntersB);
  prepBackline(assassinsB, backlinersA, tauntersA);

  // Swarm 10-per-tank saturation
  const prepSwarmSat = (swarms: number[], enemyTaunters: number[], enemyHasNonTaunt: boolean) => {
    if (swarms.length === 0 || enemyTaunters.length === 0 || !enemyHasNonTaunt) return;
    if (swarms.length <= 10) {
      for (const tIdx of enemyTaunters) ctx.taunterSatDistSq[tIdx] = Infinity;
      return;
    }
    for (const tIdx of enemyTaunters) {
      const t = ships[tIdx]!;
      let count = 0;
      let maxInTop = 0;
      const top10: number[] = [];
      for (const swIdx of swarms) {
        const sw = ships[swIdx]!;
        const dx = t.x - sw.x;
        const dy = t.y - sw.y;
        const dSq = dx * dx + dy * dy;
        if (count < 10) {
          top10.push(dSq);
          count++;
          if (dSq > maxInTop) maxInTop = dSq;
        } else if (dSq < maxInTop) {
          let maxPos = 0;
          for (let k = 1; k < 10; k++) {
            if (top10[k]! > top10[maxPos]!) maxPos = k;
          }
          top10[maxPos] = dSq;
          maxInTop = top10[0]!;
          for (let k = 1; k < 10; k++) {
            if (top10[k]! > maxInTop) maxInTop = top10[k]!;
          }
        }
      }
      ctx.taunterSatDistSq[tIdx] = maxInTop;
    }
  };
  prepSwarmSat(swarmA, tauntersB, nonTauntB);
  prepSwarmSat(swarmB, tauntersA, nonTauntA);

  // Per-tick cluster scores (recomputed cleanly EVERY tick inside ctx — ZERO cross-tick leak! Fixes B1 & E11!)
  const prepClusters = (
    targets: number[],
    bomberR: number,
    vortexR: number,
    empR: number,
    empBurn: number,
  ) => {
    if (bomberR <= 0 && vortexR <= 0 && empR <= 0) return;
    const maxR = Math.max(bomberR, vortexR, empR) + 0.5;
    for (const eIdx of targets) {
      const e = ships[eIdx]!;
      let bSc = 0;
      let vSc = 0;
      let empSc = 0;
      forEachInRadius(ctx.grid, e.x, e.y, maxR, (oIdx) => {
        const o = ships[oIdx]!;
        if (!o.alive || o.team !== e.team || o.stealthed) return;
        const oBp = shipBp(state, o);
        const d = fastDist(o.x - e.x, o.y - e.y);
        if (bomberR > 0 && d <= bomberR + oBp.radius) {
          bSc += oBp.spawnCount > 1 ? 1.15 : 1.0;
        }
        if (vortexR > 0 && d <= vortexR + oBp.radius) {
          const w = oBp.defense.tauntRadius > 0 ? 1.35 : oBp.spawnCount > 1 ? 0.55 : 1.15;
          vSc += ctx.coveredVortex[oIdx] ? w * 0.28 : w;
        }
        if (empR > 0 && d <= empR + oBp.radius) {
          const spread = ctx.incomingEmp[oIdx]! > 0 ? 0.12 : 1.0;
          if (o.shield > 0) empSc += Math.min(o.shield, empBurn) * 1.1 * spread;
          if (oBp.defense.armor > 0) empSc += (o.armorBreakTimer > 1.2 ? 22 : 115) * spread;
          if (oBp.support !== null) empSc += (o.jamTimer > 0.6 ? 15 : 85) * spread;
        }
      });
      ctx.bomberScore[eIdx] = bSc;
      ctx.vortexScore[eIdx] = vSc;
      ctx.empScore[eIdx] = empSc;
    }
  };
  prepClusters(visB, maxBomberRA, maxVortexRA, maxEmpRA, maxEmpBurnA);
  prepClusters(visA, maxBomberRB, maxVortexRB, maxEmpRB, maxEmpBurnB);

  const anchorForA =
    tauntersB.length > 0
      ? { x: sumTauntXB / tauntersB.length, hasShield: true }
      : visB.length > 0
        ? { x: sumVisXB / visB.length, hasShield: false }
        : null;
  const anchorForB =
    tauntersA.length > 0
      ? { x: sumTauntXA / tauntersA.length, hasShield: true }
      : visA.length > 0
        ? { x: sumVisXA / visA.length, hasShield: false }
        : null;

  return {
    aliveA,
    aliveB,
    teamA: {
      visEnemies: visB,
      enemyTaunters: tauntersB,
      enemyBackliners: backlinersB,
      enemyHasNonTaunt: nonTauntB,
      enemyAliveCount: aliveB,
      combatAllies: combatAlliesA,
      injuredAllies: injuredAlliesA,
      ownTaunterCount: tauntersA.length,
      anchor: anchorForA,
    },
    teamB: {
      visEnemies: visA,
      enemyTaunters: tauntersA,
      enemyBackliners: backlinersA,
      enemyHasNonTaunt: nonTauntA,
      enemyAliveCount: aliveA,
      combatAllies: combatAlliesB,
      injuredAllies: injuredAlliesB,
      ownTaunterCount: tauntersB.length,
      anchor: anchorForB,
    },
  };
}

/**
 * Unified SpatialGrid target selector for ALL battle sizes (no >90 branch divergence!).
 * Reads per-stack blueprints (`shipBp`) and breaks float ties canonically via `localOrder`.
 */
export function selectTargetUnified(
  state: CombatSimState,
  shipIdx: number,
  ship: SimShip,
  bp: ShipBlueprint,
  td: TeamTickData,
): number {
  const { ships, ctx } = state;
  const visEnemies = td.visEnemies;
  if (visEnemies.length === 0) return -1;

  // 1. Taunt ring override (uses per-stack tauntRadius — fixes E11!)
  if (td.enemyTaunters.length > 0 && !ship.stealthed) {
    let bestTauntIdx = -1;
    let bestTauntDist = Infinity;
    forEachInRadius(ctx.grid, ship.x, ship.y, 4.6, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === ship.team || e.stealthed) return;
      const eBp = shipBp(state, e);
      if (eBp.defense.tauntRadius <= 0) return;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      if (d <= eBp.defense.tauntRadius + bp.radius && isBetterMin(d, bestTauntDist, e, bestTauntIdx, ships)) {
        bestTauntDist = d;
        bestTauntIdx = eIdx;
      }
    });
    if (bestTauntIdx !== -1) return bestTauntIdx;
  }

  let curValidIdx = -1;
  if (ship.targetIdx >= 0 && ship.targetIdx < ships.length) {
    const cur = ships[ship.targetIdx]!;
    if (cur.alive && !cur.stealthed && cur.team !== ship.team) {
      curValidIdx = ship.targetIdx;
    }
  }

  // 2. SHIELD_ARMOR (EMP Disruptor)
  if (bp.targeting === 'SHIELD_ARMOR') {
    const searchR = bp.weapon.range + 1.0;
    let bestInIdx = -1;
    let bestInScore = -Infinity;
    forEachInRadius(ctx.grid, ship.x, ship.y, searchR, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === ship.team || e.stealthed) return;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      if (d > bp.weapon.range + shipBp(state, e).radius) return;
      const empVal = ctx.empScore[eIdx]!;
      if (empVal <= 0) return;
      const sticky = curValidIdx === eIdx ? 18 : 0;
      const score = empVal * 10 - d * 12 + sticky;
      if (isBetterMax(score, bestInScore, e, bestInIdx, ships)) {
        bestInScore = score;
        bestInIdx = eIdx;
      }
    });
    if (bestInIdx !== -1) return bestInIdx;

    let bestAnyIdx = -1;
    let bestAnyScore = -Infinity;
    for (const eIdx of visEnemies) {
      const e = ships[eIdx]!;
      const empVal = ctx.empScore[eIdx]!;
      if (empVal <= 0) continue;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      const sticky = curValidIdx === eIdx ? 18 : 0;
      const score = empVal * 10 - d * 12 + sticky;
      if (isBetterMax(score, bestAnyScore, e, bestAnyIdx, ships)) {
        bestAnyScore = score;
        bestAnyIdx = eIdx;
      }
    }
    if (bestAnyIdx !== -1) return bestAnyIdx;

    let nearIdx = -1;
    let nearD = Infinity;
    for (const eIdx of visEnemies) {
      const e = ships[eIdx]!;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      if (isBetterMin(d, nearD, e, nearIdx, ships)) {
        nearD = d;
        nearIdx = eIdx;
      }
    }
    return nearIdx;
  }

  // 3. DENSEST (Bomber / Vortex)
  if (bp.targeting === 'DENSEST') {
    const isVortex = bp.weapon.vortexRadius > 0;
    const scoreArr = isVortex ? ctx.vortexScore : ctx.bomberScore;
    const searchR = bp.weapon.range + 1.0;

    let bestInIdx = -1;
    let bestInScore = -Infinity;
    forEachInRadius(ctx.grid, ship.x, ship.y, searchR, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === ship.team || e.stealthed) return;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      if (d > bp.weapon.range + shipBp(state, e).radius) return;
      const sticky = curValidIdx === eIdx ? 1.8 : 0;
      const score = scoreArr[eIdx]! * 10 - d * 0.45 + sticky;
      if (isBetterMax(score, bestInScore, e, bestInIdx, ships)) {
        bestInScore = score;
        bestInIdx = eIdx;
      }
    });
    if (bestInIdx !== -1) return bestInIdx;

    let bestIdx = -1;
    let bestScore = -Infinity;
    for (const eIdx of visEnemies) {
      const e = ships[eIdx]!;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      const sticky = curValidIdx === eIdx ? 1.8 : 0;
      const score = scoreArr[eIdx]! * 10 - d * 0.45 + sticky;
      if (isBetterMax(score, bestScore, e, bestIdx, ships)) {
        bestScore = score;
        bestIdx = eIdx;
      }
    }
    return bestIdx;
  }

  // 4. BACKLINE (Assassin flanker with 2× anti-decoy quota)
  if (bp.targeting === 'BACKLINE') {
    if (td.enemyBackliners.length > 0 && ctx.allowedBackline[shipIdx]) {
      let bestIdx = -1;
      let bestScore = Infinity;
      for (const eIdx of td.enemyBackliners) {
        const e = ships[eIdx]!;
        const d = fastDist(e.x - ship.x, e.y - ship.y);
        const guardPen = ctx.guardedByTaunt[eIdx] ? 2.8 : 0;
        const sticky = curValidIdx === eIdx ? 1.0 : 0;
        const score = d + guardPen - sticky;
        if (isBetterMin(score, bestScore, e, bestIdx, ships)) {
          bestScore = score;
          bestIdx = eIdx;
        }
      }
      if (bestIdx !== -1) return bestIdx;
    }

    let bestIdx = -1;
    let bestScore = Infinity;
    for (const eIdx of visEnemies) {
      const e = ships[eIdx]!;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      const sticky = curValidIdx === eIdx ? 0.75 : 0;
      const score = d - sticky;
      if (isBetterMin(score, bestScore, e, bestIdx, ships)) {
        bestScore = score;
        bestIdx = eIdx;
      }
    }
    return bestIdx;
  }

  // 5. HEAVIEST (Sniper — range-aware, avoids doomed overkill)
  if (bp.targeting === 'HEAVIEST') {
    const searchR = bp.weapon.range + 1.0;
    let maxWIn = 0;
    let bestInIdx = -1;
    let bestInScore = -Infinity;
    /** `curValidIdx` when the current target passed the in-range test below, else -1. */
    let curInRangeIdx = -1;

    forEachInRadius(ctx.grid, ship.x, ship.y, searchR, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === ship.team || e.stealthed) return;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      if (d > bp.weapon.range + shipBp(state, e).radius) return;
      if (eIdx === curValidIdx) curInRangeIdx = eIdx;
      const w = e.maxHp + e.maxShield;
      if (w > maxWIn) maxWIn = w;
      const doomedPen = ctx.incomingDmg[eIdx]! >= e.hp + e.shield ? 2400 : 0;
      const sticky = curValidIdx === eIdx ? 20 : 0;
      const score = w * 10 - d * 12 - doomedPen + sticky;
      if (isBetterMax(score, bestInScore, e, bestInIdx, ships)) {
        bestInScore = score;
        bestInIdx = eIdx;
      }
    });

    if (bestInIdx !== -1) {
      if (curInRangeIdx !== -1) {
        const c = ships[curInRangeIdx]!;
        if (c.maxHp + c.maxShield >= maxWIn * 0.85 && ctx.incomingDmg[curInRangeIdx]! < c.hp + c.shield) {
          return curInRangeIdx;
        }
      }
      return bestInIdx;
    }

    let maxW = 0;
    for (const visIdx of visEnemies) {
      const e = ships[visIdx]!;
      const w = e.maxHp + e.maxShield;
      if (w > maxW) maxW = w;
    }
    if (curValidIdx !== -1) {
      const c = ships[curValidIdx]!;
      if (c.maxHp + c.maxShield >= maxW * 0.85 && ctx.incomingDmg[curValidIdx]! < c.hp + c.shield) {
        return curValidIdx;
      }
    }
    let bestIdx = -1;
    let bestScore = -Infinity;
    for (const eIdx of visEnemies) {
      const e = ships[eIdx]!;
      const w = e.maxHp + e.maxShield;
      const d = fastDist(e.x - ship.x, e.y - ship.y);
      const doomedPen = ctx.incomingDmg[eIdx]! >= e.hp + e.shield ? 2400 : 0;
      const sticky = curValidIdx === eIdx ? 20 : 0;
      const score = w * 10 - d * 12 - doomedPen + sticky;
      if (isBetterMax(score, bestScore, e, bestIdx, ships)) {
        bestScore = score;
        bestIdx = eIdx;
      }
    }
    return bestIdx;
  }

  // 6. NEAREST (Shield frontline discipline + Swarm 10-per-tank saturation) — UNIFIED SpatialGrid-first path!
  const isShield = bp.defense.tauntRadius > 0;
  const isSwarm = bp.spawnCount > 1 && td.enemyHasNonTaunt;
  const shieldFlankRange = bp.defense.tauntRadius + 1.5;

  let bestIdx = -1;
  let bestScore = Infinity;
  let fallbackFlankIdx = -1;
  let fallbackFlankScore = Infinity;
  let fallbackSatIdx = -1;
  let fallbackSatScore = Infinity;

  const evalCandidate = (eIdx: number) => {
    const e = ships[eIdx]!;
    const eBp = shipBp(state, e);
    const dx = e.x - ship.x;
    const dy = e.y - ship.y;
    const dSq = dx * dx + dy * dy;
    const d = Math.sqrt(dSq);
    const sticky = curValidIdx === eIdx ? 0.75 : 0;
    const score = d - sticky;

    if (isShield && eBp.mobility.behavior === 'FLANK' && d > shieldFlankRange) {
      if (isBetterMin(score, fallbackFlankScore, e, fallbackFlankIdx, ships)) {
        fallbackFlankScore = score;
        fallbackFlankIdx = eIdx;
      }
      return;
    }
    if (isSwarm && eBp.defense.tauntRadius > 0) {
      const satDistSq = ctx.taunterSatDistSq[eIdx]!;
      if (dSq > satDistSq + 1e-6) {
        if (isBetterMin(score, fallbackSatScore, e, fallbackSatIdx, ships)) {
          fallbackSatScore = score;
          fallbackSatIdx = eIdx;
        }
        return;
      }
    }
    if (isBetterMin(score, bestScore, e, bestIdx, ships)) {
      bestScore = score;
      bestIdx = eIdx;
    }
  };

  // Unified local SpatialGrid ring first (exact radius 7.5u), then full visEnemies fallback if empty
  forEachInRadius(ctx.grid, ship.x, ship.y, 7.5, (eIdx) => {
    const e = ships[eIdx]!;
    if (!e.alive || e.team === ship.team || e.stealthed) return;
    const dx = e.x - ship.x;
    const dy = e.y - ship.y;
    if (dx * dx + dy * dy > 7.5 * 7.5) return;
    evalCandidate(eIdx);
  });
  if (bestIdx === -1) {
    for (const visIdx of visEnemies) {
      evalCandidate(visIdx);
    }
  }
  return bestIdx !== -1 ? bestIdx : fallbackSatIdx !== -1 ? fallbackSatIdx : fallbackFlankIdx;
}

export function selectRepairAllyUnified(
  state: CombatSimState,
  healer: SimShip,
  td: TeamTickData,
): { allyIdx: number; needsRepair: boolean } {
  const { ships } = state;
  const injured = td.injuredAllies;
  if (injured.length > 0) {
    let bestIdx = -1;
    let bestScore = Infinity;
    for (const aIdx of injured) {
      const a = ships[aIdx]!;
      const d = fastDist(a.x - healer.x, a.y - healer.y);
      const hpFrac = a.hp / a.maxHp;
      const shFrac = a.maxShield > 0 ? a.shield / a.maxShield : 1;
      const tankBonus = shipBp(state, a).defense.tauntRadius > 0 ? -0.25 : 0;
      const sticky = healer.healTargetIdx === aIdx ? -0.18 : 0;
      const score = hpFrac * 1.45 + shFrac * 0.45 + d * 0.14 + tankBonus + sticky;
      if (isBetterMin(score, bestScore, a, bestIdx, ships)) {
        bestScore = score;
        bestIdx = aIdx;
      }
    }
    if (bestIdx !== -1) return { allyIdx: bestIdx, needsRepair: true };
  }

  const allies = td.combatAllies;
  if (allies.length === 0) return { allyIdx: -1, needsRepair: false };
  let bestIdx = -1;
  let bestScore = Infinity;
  for (const aIdx of allies) {
    const a = ships[aIdx]!;
    const d = fastDist(a.x - healer.x, a.y - healer.y);
    const tankBonus = shipBp(state, a).defense.tauntRadius > 0 ? -1.4 : 0;
    const score = d + tankBonus;
    if (isBetterMin(score, bestScore, a, bestIdx, ships)) {
      bestScore = score;
      bestIdx = aIdx;
    }
  }
  return { allyIdx: bestIdx, needsRepair: false };
}

export function otherTeam(team: TeamId): TeamId {
  return team === 'A' ? 'B' : 'A';
}
