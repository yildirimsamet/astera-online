import { clampInsideAegisDome, clampOutsideAegisDome, getAegisGeometry } from './aegis.js';
import { COMBAT2D_CONSTANTS, fastDist } from './constants.js';
import { rebuildSpatialGrid } from './grid.js';
import { shipBp } from './targeting.js';
import type { CombatSimState, SimShip } from './types.js';

// Phase 2b: integrate positions, symmetric Jacobi separation and the two-way Aegis wall.

/** Moves every ship, separates overlaps and keeps both sides on their side of an intact dome. */
export function integrateMovement(state: CombatSimState): void {
  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx } = state;
  const nShips = state.ships.length;
  const arenaW = state.arenaWidth;
  const arenaH = state.arenaHeight;

  const aegisGeomA = state.aegis.A.shield > 0 ? getAegisGeometry('A', arenaW, arenaH) : null;
  const aegisGeomB = state.aegis.B.shield > 0 ? getAegisGeometry('B', arenaW, arenaH) : null;

  const applyAegisWallClamp = (s: SimShip, r: number) => {
    if (aegisGeomA) {
      const p =
        s.team === 'A'
          ? clampInsideAegisDome(s.x, s.y, r, aegisGeomA, arenaW, arenaH)
          : clampOutsideAegisDome(s.x, s.y, r, aegisGeomA, arenaW, arenaH);
      s.x = p.x;
      s.y = p.y;
    }
    if (aegisGeomB) {
      const p =
        s.team === 'B'
          ? clampInsideAegisDome(s.x, s.y, r, aegisGeomB, arenaW, arenaH)
          : clampOutsideAegisDome(s.x, s.y, r, aegisGeomB, arenaW, arenaH);
      s.x = p.x;
      s.y = p.y;
    }
  };

  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    if (!s.alive) continue;
    const bp = shipBp(s);
    if (bp.isGround) {
      s.vx = 0;
      s.vy = 0;
      continue;
    }
    let px = ctx.pullX[i]!;
    let py = ctx.pullY[i]!;
    const pMag = fastDist(px, py);
    if (pMag > COMBAT2D_CONSTANTS.vortexPullCap) {
      px = (px / pMag) * COMBAT2D_CONSTANTS.vortexPullCap;
      py = (py / pMag) * COMBAT2D_CONSTANTS.vortexPullCap;
    }
    s.x = Math.max(0.55, Math.min(arenaW - 0.55, s.x + (s.vx + px) * dt));
    s.y = Math.max(0.55, Math.min(arenaH - 0.55, s.y + (s.vy + py) * dt));
    applyAegisWallClamp(s, bp.radius);
  }

  rebuildSpatialGrid(ctx.grid, ships, arenaW, arenaH);
  const gInv = ctx.grid.invCell;
  const gCols = ctx.grid.cols;
  const gRows = ctx.grid.rows;
  const gHeads = ctx.grid.heads;
  const gNext = ctx.grid.next;
  for (let pass = 0; pass < 2; pass++) {
    ctx.dispX.fill(0, 0, nShips);
    ctx.dispY.fill(0, 0, nShips);
    for (let i = 0; i < nShips; i++) {
      const a = ships[i]!;
      if (!a.alive) continue;
      const aBp = shipBp(a);
      const ra = aBp.radius;
      const ax = a.x;
      const ay = a.y;
      let minX = ((ax - 1.2) * gInv) | 0;
      let maxX = ((ax + 1.2) * gInv) | 0;
      let minY = ((ay - 1.2) * gInv) | 0;
      let maxY = ((ay + 1.2) * gInv) | 0;
      if (minX < 0) minX = 0;
      if (maxX >= gCols) maxX = gCols - 1;
      if (minY < 0) minY = 0;
      if (maxY >= gRows) maxY = gRows - 1;
      for (let cy = minY; cy <= maxY; cy++) {
        const rowBase = cy * gCols;
        for (let cx = minX; cx <= maxX; cx++) {
          let j = gHeads[rowBase + cx]!;
          while (j !== -1) {
            if (j > i) {
              const b = ships[j]!;
              const sameRetreatWarp =
                a.team === b.team &&
                (a.isRetreating || b.isRetreating) &&
                ((a.team === 'A' && (a.x < 2.2 || b.x < 2.2)) ||
                  (a.team === 'B' && (a.x > arenaW - 2.2 || b.x > arenaW - 2.2)));
              if (b.alive && !sameRetreatWarp && (a.team === b.team || (!a.stealthed && !b.stealthed))) {
                const bBp = shipBp(b);
                if (aBp.isGround && bBp.isGround) {
                  j = gNext[j]!;
                  continue;
                }
                const rb = bBp.radius;
                const softDist = (ra + rb) * 1.18;
                const dx = b.x - ax;
                const rawDy = b.y - ay;
                const dy = rawDy < 1e-6 && rawDy > -1e-6 ? 0 : rawDy;
                const dSq = dx * dx + dy * dy;
                if (dSq < softDist * softDist) {
                  const d = Math.sqrt(dSq);
                  const hardDist = (ra + rb) * 0.98;
                  const fallbackNx = a.team === b.team ? (a.localOrder < b.localOrder ? 1 : -1) : a.team === 'A' ? 1 : -1;
                  const nx = d > 0.0001 ? dx / d : fallbackNx;
                  const ny = d > 0.0001 ? dy / d : 0;
                  let push = (softDist - d) * 10.5 * dt;
                  if (d < hardDist) {
                    const hp = (hardDist - d) * 0.52;
                    if (hp > push) push = hp;
                  }
                  if (aBp.isGround) {
                    ctx.dispX[j] = ctx.dispX[j]! + nx * push * 2;
                    ctx.dispY[j] = ctx.dispY[j]! + ny * push * 2;
                  } else if (bBp.isGround) {
                    ctx.dispX[i] = ctx.dispX[i]! - nx * push * 2;
                    ctx.dispY[i] = ctx.dispY[i]! - ny * push * 2;
                  } else {
                    ctx.dispX[i] = ctx.dispX[i]! - nx * push;
                    ctx.dispY[i] = ctx.dispY[i]! - ny * push;
                    ctx.dispX[j] = ctx.dispX[j]! + nx * push;
                    ctx.dispY[j] = ctx.dispY[j]! + ny * push;
                  }
                }
              }
            }
            j = gNext[j]!;
          }
        }
      }
    }
    for (let i = 0; i < nShips; i++) {
      const s = ships[i]!;
      if (!s.alive) continue;
      const bp = shipBp(s);
      if (bp.isGround) continue;
      s.x = Math.max(0.55, Math.min(arenaW - 0.55, s.x + ctx.dispX[i]!));
      s.y = Math.max(0.55, Math.min(arenaH - 0.55, s.y + ctx.dispY[i]!));
      applyAegisWallClamp(s, bp.radius);
    }
  }
}
