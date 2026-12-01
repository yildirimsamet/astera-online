import { COMBAT2D_CONSTANTS } from './constants.js';
import { emitEvent } from './damage.js';
import type { CombatSimState, TeamId } from './types.js';

export interface AegisGeometry {
  team: TeamId;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

/**
 * Computes the physical Planetary Aegis Dome ellipse enclosing a defending team's home half.
 * Scales dynamically with arena dimensions (`22×13` -> `43×25`) so 200 defending ships fit cleanly inside!
 */
export function getAegisGeometry(team: TeamId, arenaW: number, arenaH: number): AegisGeometry {
  return {
    team,
    cx: team === 'A' ? 0 : arenaW,
    cy: arenaH * 0.5,
    rx: arenaW * COMBAT2D_CONSTANTS.aegisRadiusXFrac,
    ry: arenaH * COMBAT2D_CONSTANTS.aegisRadiusYFrac,
  };
}

/**
 * Normalized radial metric `u = sqrt(((x - cx)/rx)^2 + ((y - cy)/ry)^2)`.
 * `u <= 1` is strictly inside the dome; `u > 1` is strictly outside.
 */
export function aegisNormalizedRadius(x: number, y: number, geom: AegisGeometry): number {
  const nx = (x - geom.cx) / geom.rx;
  const ny = (y - geom.cy) / geom.ry;
  return Math.sqrt(nx * nx + ny * ny);
}

export function isInsideAegisDome(x: number, y: number, geom: AegisGeometry): boolean {
  return aegisNormalizedRadius(x, y, geom) <= 1.0 + 1e-9;
}

/**
 * Projects an external point `(x, y)` radially onto the Aegis dome surface (clamped inside arena).
 */
export function closestPointOnAegisDome(
  x: number,
  y: number,
  geom: AegisGeometry,
  arenaW: number,
  arenaH: number,
): { x: number; y: number } {
  const dx = x - geom.cx;
  const dy = y - geom.cy;
  const u = aegisNormalizedRadius(x, y, geom);
  if (u < 1e-6) {
    const px = geom.team === 'A' ? geom.cx + geom.rx : geom.cx - geom.rx;
    return { x: Math.max(0.55, Math.min(arenaW - 0.55, px)), y: geom.cy };
  }
  const px = geom.cx + dx / u;
  const py = geom.cy + dy / u;
  return {
    x: Math.max(0.55, Math.min(arenaW - 0.55, px)),
    y: Math.max(0.55, Math.min(arenaH - 0.55, py)),
  };
}

/**
 * Clamps a defending ship strictly INSIDE its own intact Aegis dome (`u <= 1 - margin`).
 */
export function clampInsideAegisDome(
  x: number,
  y: number,
  shipRadius: number,
  geom: AegisGeometry,
  arenaW: number,
  arenaH: number,
): { x: number; y: number } {
  const margin = Math.max(0.025, (shipRadius + 0.08) / Math.min(geom.rx, geom.ry));
  const maxU = Math.max(0.2, 1 - margin);
  const u = aegisNormalizedRadius(x, y, geom);
  if (u <= maxU) return { x, y };
  const scale = maxU / u;
  return {
    x: Math.max(0.55, Math.min(arenaW - 0.55, geom.cx + (x - geom.cx) * scale)),
    y: Math.max(0.55, Math.min(arenaH - 0.55, geom.cy + (y - geom.cy) * scale)),
  };
}

/**
 * Clamps an attacking ship strictly OUTSIDE an intact enemy Aegis dome (`u >= 1 + margin`).
 */
export function clampOutsideAegisDome(
  x: number,
  y: number,
  shipRadius: number,
  geom: AegisGeometry,
  arenaW: number,
  arenaH: number,
): { x: number; y: number } {
  const margin = Math.max(0.025, (shipRadius + 0.08) / Math.min(geom.rx, geom.ry));
  const minU = 1 + margin;
  const u = aegisNormalizedRadius(x, y, geom);
  if (u >= minU) return { x, y };
  if (u < 1e-6) {
    const px = geom.team === 'A' ? geom.cx + geom.rx * minU : geom.cx - geom.rx * minU;
    return { x: Math.max(0.55, Math.min(arenaW - 0.55, px)), y: geom.cy };
  }
  const scale = minU / u;
  let outX = geom.cx + (x - geom.cx) * scale;
  const outY = Math.max(0.55, Math.min(arenaH - 0.55, geom.cy + (y - geom.cy) * scale));

  // If clamping Y to the top/bottom arena walls pulled the point back inside the ellipse,
  // resolve horizontally along the exact ellipse perimeter so attackers NEVER leak inside!
  if (aegisNormalizedRadius(outX, outY, geom) < minU) {
    const ny = (outY - geom.cy) / geom.ry;
    const dxNeeded = geom.rx * Math.sqrt(Math.max(0, minU * minU - ny * ny));
    outX = geom.team === 'A' ? geom.cx + dxNeeded : geom.cx - dxNeeded;
  }

  return {
    x: Math.max(0.55, Math.min(arenaW - 0.55, outX)),
    y: outY,
  };
}

/**
 * Applies direct attacker fire or EMP burn to a team's active Planetary Aegis Dome.
 */
export function applyAegisDomeHit(
  state: CombatSimState,
  defenderTeam: TeamId,
  sourceIdx: number,
  /** The shot's own damage. */
  normalDamage: number,
  /** An EMP's extra dome burn (already multiplied); 0 for any other shot. */
  empBonus: number,
): number {
  const rawDamage = normalDamage + empBonus;
  const isEmp = empBonus > 0;
  const aegis = state.aegis[defenderTeam];
  if (aegis.shield <= 0 || rawDamage <= 0) return 0;
  const prev = aegis.shield;
  const hit = Math.min(prev, rawDamage);
  aegis.shield = Math.max(0, prev - hit);
  aegis.absorbed += hit;
  if (isEmp) aegis.empBurned += hit;
  // Honor's Aegis share counts normal fire only, never an EMP's bonus burn (live: the Nullifier bonus).
  if (aegis.armedStanding) aegis.absorbedWhileArmed += Math.min(hit, normalDamage);

  const src = sourceIdx >= 0 && sourceIdx < state.ships.length ? state.ships[sourceIdx] : undefined;
  if (src) {
    src.damageDealt += hit;
    if (isEmp) src.empShieldBurned += hit;
  }

  emitEvent(state, {
    tick: state.tick,
    kind: 'AEGIS_HIT',
    team: defenderTeam,
    absorbed: hit,
    isEmp,
    remaining: aegis.shield,
  });
  if (prev > 0 && aegis.shield <= 0) {
    emitEvent(state, { tick: state.tick, kind: 'AEGIS_BREAK', team: defenderTeam });
  }
  return hit;
}
