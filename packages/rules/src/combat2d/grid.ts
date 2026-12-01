import { COMBAT2D_CONSTANTS } from './constants.js';
import type { SimContext, SimShip, SpatialGridData } from './types.js';

/**
 * Allocates an isolated per-simulation context.
 * ZERO module-level mutable scratch arrays exist anywhere in combat2d (fixes B1!).
 */
export function createSimContext(shipCount: number): SimContext {
  const cap = Math.max(1, shipCount);
  const cellSize = COMBAT2D_CONSTANTS.spatialGridCellSize;
  const grid: SpatialGridData = {
    cellSize,
    invCell: 1 / cellSize,
    cols: 1,
    rows: 1,
    heads: new Int32Array(64),
    next: new Int32Array(cap),
  };
  return {
    capacity: cap,
    grid,
    pullX: new Float64Array(cap),
    pullY: new Float64Array(cap),
    dispX: new Float64Array(cap),
    dispY: new Float64Array(cap),
    nextVx: new Float64Array(cap),
    nextVy: new Float64Array(cap),
    nextAngle: new Float64Array(cap),
    incomingDmg: new Float64Array(cap),
    incomingEmp: new Int32Array(cap),
    coveredVortex: new Uint8Array(cap),
    allowedBackline: new Uint8Array(cap),
    guardedByTaunt: new Uint8Array(cap),
    taunterSatDistSq: new Float64Array(cap),
    bomberScore: new Float64Array(cap),
    vortexScore: new Float64Array(cap),
    empScore: new Float64Array(cap),
    pendingDeath: new Uint8Array(cap),
    pendingKiller: new Int32Array(cap),
    pendingHeals: [],
    pendingShots: [],
    pendingEscapes: [],
    pendingReveals: [],
  };
}

/**
 * Resets ALL per-tick scratch arrays cleanly at the start of every tick.
 */
export function resetTickContext(ctx: SimContext, nShips: number): void {
  ctx.pullX.fill(0, 0, nShips);
  ctx.pullY.fill(0, 0, nShips);
  ctx.dispX.fill(0, 0, nShips);
  ctx.dispY.fill(0, 0, nShips);
  ctx.incomingDmg.fill(0, 0, nShips);
  ctx.incomingEmp.fill(0, 0, nShips);
  ctx.coveredVortex.fill(0, 0, nShips);
  ctx.allowedBackline.fill(0, 0, nShips);
  ctx.guardedByTaunt.fill(0, 0, nShips);
  ctx.taunterSatDistSq.fill(0, 0, nShips);
  ctx.bomberScore.fill(0, 0, nShips);
  ctx.vortexScore.fill(0, 0, nShips);
  ctx.empScore.fill(0, 0, nShips);
  ctx.pendingDeath.fill(0, 0, nShips);
  ctx.pendingKiller.fill(-1, 0, nShips);
  ctx.pendingHeals.length = 0;
  ctx.pendingShots.length = 0;
  ctx.pendingEscapes.length = 0;
  ctx.pendingReveals.length = 0;
}

export function rebuildSpatialGrid(
  grid: SpatialGridData,
  ships: readonly SimShip[],
  arenaW: number,
  arenaH: number,
): void {
  const cols = Math.max(1, Math.ceil(arenaW * grid.invCell) + 1);
  const rows = Math.max(1, Math.ceil(arenaH * grid.invCell) + 1);
  grid.cols = cols;
  grid.rows = rows;
  const neededCells = cols * rows;
  if (grid.heads.length < neededCells) {
    grid.heads = new Int32Array(neededCells);
  }
  grid.heads.fill(-1, 0, neededCells);
  const n = ships.length;
  if (grid.next.length < n) {
    grid.next = new Int32Array(n);
  }
  for (let i = 0; i < n; i++) {
    const s = ships[i]!;
    if (!s.alive) {
      grid.next[i] = -1;
      continue;
    }
    let cx = (s.x * grid.invCell) | 0;
    let cy = (s.y * grid.invCell) | 0;
    if (cx < 0) cx = 0;
    else if (cx >= cols) cx = cols - 1;
    if (cy < 0) cy = 0;
    else if (cy >= rows) cy = rows - 1;
    const cell = cy * cols + cx;
    grid.next[i] = grid.heads[cell]!;
    grid.heads[cell] = i;
  }
}

/**
 * True as soon as `test` accepts one candidate in the cells covering the radius; the rest
 * are not visited. Visits candidates in exactly `forEachInRadius`'s order.
 */
export function someInRadius(
  grid: SpatialGridData,
  x: number,
  y: number,
  radius: number,
  test: (idx: number) => boolean,
): boolean {
  const inv = grid.invCell;
  const cols = grid.cols;
  const rows = grid.rows;
  let minX = ((x - radius) * inv) | 0;
  let maxX = ((x + radius) * inv) | 0;
  let minY = ((y - radius) * inv) | 0;
  let maxY = ((y + radius) * inv) | 0;
  if (minX < 0) minX = 0;
  if (maxX >= cols) maxX = cols - 1;
  if (minY < 0) minY = 0;
  if (maxY >= rows) maxY = rows - 1;
  const heads = grid.heads;
  const next = grid.next;
  for (let cy = minY; cy <= maxY; cy++) {
    const rowBase = cy * cols;
    for (let cx = minX; cx <= maxX; cx++) {
      let idx = heads[rowBase + cx]!;
      while (idx !== -1) {
        if (test(idx)) return true;
        idx = next[idx]!;
      }
    }
  }
  return false;
}

export function forEachInRadius(
  grid: SpatialGridData,
  x: number,
  y: number,
  radius: number,
  cb: (idx: number) => void,
): void {
  const inv = grid.invCell;
  const cols = grid.cols;
  const rows = grid.rows;
  let minX = ((x - radius) * inv) | 0;
  let maxX = ((x + radius) * inv) | 0;
  let minY = ((y - radius) * inv) | 0;
  let maxY = ((y + radius) * inv) | 0;
  if (minX < 0) minX = 0;
  if (maxX >= cols) maxX = cols - 1;
  if (minY < 0) minY = 0;
  if (maxY >= rows) maxY = rows - 1;
  const heads = grid.heads;
  const next = grid.next;
  for (let cy = minY; cy <= maxY; cy++) {
    const rowBase = cy * cols;
    for (let cx = minX; cx <= maxX; cx++) {
      let idx = heads[rowBase + cx]!;
      while (idx !== -1) {
        cb(idx);
        idx = next[idx]!;
      }
    }
  }
}
