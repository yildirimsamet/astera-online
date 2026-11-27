import { clampInsideAegisDome, getAegisGeometry } from './aegis.js';
import { COMBAT2D_CONSTANTS, DEFAULT_SHIP_BLUEPRINTS, SHIP_TYPE_ORDER, SHIP_VALUE, computeArenaDimensions } from './constants.js';
import { commitPendingDeaths } from './damage.js';
import { advanceTimersAndOverheat, advanceVortexZones, revealStealthedShips } from './field.js';
import { createSimContext, rebuildSpatialGrid, resetTickContext } from './grid.js';
import { integrateMovement } from './movement.js';
import { launchPendingShots, resolveProjectiles } from './projectiles.js';
import { applyPendingEscapes, checkRetreatThresholds, steerRetreatingShip } from './retreat.js';
import { seatStack, spawnTeam } from './spawn.js';
import { applyPendingHeals, steerSupportShip } from './support.js';
import { steerCombatShip } from './engage.js';
import { prepareTickSpatialData, shipBp, type TeamTickData } from './targeting.js';
import type { ShipTurn } from './turn.js';
import type { CombatSimConfig, CombatSimState, FormationPresetId, SimShip, StackRuntime, TeamId } from './types.js';

export function createCombatSim(config: CombatSimConfig): CombatSimState {
  const bps = DEFAULT_SHIP_BLUEPRINTS;
  const stacks: StackRuntime[] = [];
  let unitsA = 0;
  let unitsB = 0;

  for (let i = 0; i < config.stacks.length; i++) {
    const s = config.stacks[i]!;
    let initialValue = 0;
    for (const type of SHIP_TYPE_ORDER) {
      const count = Math.max(0, Math.floor(s.counts[type]));
      if (count <= 0) continue;
      // Retreat threshold tracks MOBILE fleet value only (ground turrets never retreat!)
      if (!bps[type].isGround) {
        initialValue += count * SHIP_VALUE[type];
      }
      if (s.team === 'A') unitsA += count;
      else unitsB += count;
    }
    stacks.push({
      stackIdx: i,
      team: s.team,
      ownerId: s.ownerId,
      stackId: s.stackId,
      retreatThreshold: s.retreatThreshold,
      initialValue,
      retreating: false,
      retreatTriggeredSec: null,
    });
  }

  const totalUnits = unitsA + unitsB;
  const arena = computeArenaDimensions(totalUnits, Math.max(unitsA, unitsB));
  const ships: SimShip[] = [];
  const teamLocalOrderRef: Record<TeamId, number> = { A: 0, B: 0 };

  const formations: Record<TeamId, FormationPresetId> = {
    A: config.formations?.A ?? 'STANDARD',
    B: config.formations?.B ?? 'STANDARD',
  };
  // A side spawns as one fleet; the side of the first stack spawns first.
  const seats = config.stacks.map((input, i) => seatStack(input, stacks[i]!));
  const teamOrder = [...new Set(config.stacks.map((s) => s.team))];
  for (const team of teamOrder) {
    const own = seats.filter((seat) => seat.input.team === team);
    spawnTeam(team, formations[team], own, arena.width, arena.height, arena.scale, teamLocalOrderRef, ships);
  }

  const maxAegisA = Math.max(0, config.aegis?.A?.maxShield ?? 0);
  const maxAegisB = Math.max(0, config.aegis?.B?.maxShield ?? 0);

  // Ensure every defending unit starts strictly inside its own intact Aegis dome!
  if (maxAegisA > 0 || maxAegisB > 0) {
    const geomA = maxAegisA > 0 ? getAegisGeometry('A', arena.width, arena.height) : null;
    const geomB = maxAegisB > 0 ? getAegisGeometry('B', arena.width, arena.height) : null;
    for (const s of ships) {
      const r = bps[s.type].radius;
      if (s.team === 'A' && geomA) {
        const clamped = clampInsideAegisDome(s.x, s.y, r, geomA, arena.width, arena.height);
        s.x = clamped.x;
        s.y = clamped.y;
      } else if (s.team === 'B' && geomB) {
        const clamped = clampInsideAegisDome(s.x, s.y, r, geomB, arena.width, arena.height);
        s.x = clamped.x;
        s.y = clamped.y;
      }
    }
  }
  const maxTicks =
    config.maxTicks ??
    (totalUnits > COMBAT2D_CONSTANTS.largeBattleUnitThreshold
      ? COMBAT2D_CONSTANTS.maxTicksLarge
      : COMBAT2D_CONSTANTS.maxTicksNormal);

  const canStartFight =
    (unitsA > 0 && (unitsB > 0 || maxAegisB > 0)) || (unitsB > 0 && (unitsA > 0 || maxAegisA > 0));
  const initialWinner: TeamId | 'DRAW' | null = canStartFight
    ? null
    : unitsA === 0 && unitsB === 0
      ? maxAegisA > maxAegisB
        ? 'A'
        : maxAegisB > maxAegisA
          ? 'B'
          : 'DRAW'
      : unitsA === 0
        ? 'B'
        : 'A';

  return {
    formations,
    tick: 0,
    maxTicks,
    firstShotTick: null,
    overheatStarted: false,
    timedOut: false,
    finished: !canStartFight,
    winner: initialWinner,
    arenaWidth: arena.width,
    arenaHeight: arena.height,
    arenaScale: arena.scale,
    recordEvents: config.recordEvents ?? false,
    nextId: 1,
    stacks,
    ships,
    projectiles: [],
    vortexZones: [],
    aegis: {
      A: { maxShield: maxAegisA, shield: maxAegisA, absorbed: 0, absorbedWhileArmed: 0, armedStanding: false, empBurned: 0 },
      B: { maxShield: maxAegisB, shield: maxAegisB, absorbed: 0, absorbedWhileArmed: 0, armedStanding: false, empBurned: 0 },
    },
    events: [],
    ctx: createSimContext(ships.length),
  };
}

function decideWinner(state: CombatSimState): TeamId | 'DRAW' {
  let aliveValA = 0;
  let aliveValB = 0;
  let ehpA = 0;
  let ehpB = 0;
  for (const s of state.ships) {
    if (!s.alive) continue;
    const unitVal = SHIP_VALUE[s.type];
    if (s.team === 'A') {
      aliveValA += unitVal;
      ehpA += s.hp + s.shield;
    } else {
      aliveValB += unitVal;
      ehpB += s.hp + s.shield;
    }
  }
  if (Math.abs(aliveValA - aliveValB) > 1e-6) {
    return aliveValA > aliveValB ? 'A' : 'B';
  }
  if (Math.abs(ehpA - ehpB) > 1e-6) {
    return ehpA > ehpB ? 'A' : 'B';
  }
  if (Math.abs(state.aegis.A.shield - state.aegis.B.shield) > 1e-6) {
    return state.aegis.A.shield > state.aegis.B.shield ? 'A' : 'B';
  }
  return 'DRAW';
}

/**
 * Advances the simulation by exactly one fixed 30 Hz step (`dt = 1/30 s`)
 * using strict Two-Phase symmetric updates (fixes B1, B2, E9, E10, E11, O(N²)!).
 */
export function stepCombatSim(state: CombatSimState): void {
  if (state.finished) return;

  const dt = COMBAT2D_CONSTANTS.dt;
  const { ships, ctx, stacks } = state;
  const nShips = ships.length;

  // ── 0. RESET ISOLATED PER-SIM CONTEXT ────────────────────────────
  resetTickContext(ctx, nShips);
  advanceTimersAndOverheat(state);
  state.aegis.A.armedStanding = false;
  state.aegis.B.armedStanding = false;
  for (const s of ships) if (s.alive && !s.isRetreating) state.aegis[s.team].armedStanding = true;
  rebuildSpatialGrid(ctx.grid, ships, state.arenaWidth, state.arenaHeight);
  advanceVortexZones(state);
  revealStealthedShips(state);
  const prep = prepareTickSpatialData(state);
  checkRetreatThresholds(state);

  // ── PHASE 1: FROZEN READ-ONLY DECISIONS FOR ALL ALIVE SHIPS (B2!) ─
  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    ctx.nextVx[i] = s.vx;
    ctx.nextVy[i] = s.vy;
    ctx.nextAngle[i] = s.angle;
    if (!s.alive) {
      s.healTargetIdx = -1;
      continue;
    }

    const st = stacks[s.stackIdx]!;
    const bp = shipBp(s);
    const effectiveSpeed = bp.mobility.speed * Math.max(0.45, 1 - s.vortexSlowActive);
    if (s.fireCooldown > 0) s.fireCooldown = Math.max(0, s.fireCooldown - dt);
    if (s.supportCooldown > 0 && s.jamTimer <= 0) {
      s.supportCooldown = Math.max(0, s.supportCooldown - dt);
    }

    const dir = s.team === 'A' ? 1 : -1;
    const td: TeamTickData = s.team === 'A' ? prep.teamA : prep.teamB;

    const turn: ShipTurn = { i, s, bp, st, td, dir, effectiveSpeed };
    if (st.retreating && !bp.isGround) {
      steerRetreatingShip(state, turn);
      continue;
    }
    if (steerSupportShip(state, turn)) continue;
    steerCombatShip(state, turn);
  }

  // ── PHASE 2a: ATOMIC COMMIT OF VELOCITIES, HEALS, ESCAPES, SHOTS ─
  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    if (!s.alive) continue;
    s.vx = ctx.nextVx[i]!;
    s.vy = ctx.nextVy[i]!;
    s.angle = ctx.nextAngle[i]!;
  }
  applyPendingHeals(state);
  applyPendingEscapes(state);
  launchPendingShots(state);
  integrateMovement(state);
  resolveProjectiles(state);

  // Commit all deaths from this tick atomically!
  commitPendingDeaths(state);

  // ── 4. ADVANCE TICK & CHECK COMPLETION ───────────────────────────
  state.tick += 1;

  let remA = 0;
  let remB = 0;
  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    if (!s.alive) continue;
    if (s.team === 'A') remA++;
    else remB++;
  }

  const aegisAUp = state.aegis.A.shield > 0;
  const aegisBUp = state.aegis.B.shield > 0;
  const canContinue =
    (remA > 0 && (remB > 0 || aegisBUp)) || (remB > 0 && (remA > 0 || aegisAUp));
  const naturallyDone = !canContinue && state.projectiles.length === 0;
  const hitLimit = state.tick >= state.maxTicks;
  if (naturallyDone || hitLimit) {
    state.timedOut = !naturallyDone && hitLimit;
    state.finished = true;
    state.winner = decideWinner(state);
  }
}

export function runCombatSim(state: CombatSimState): CombatSimState {
  while (!state.finished) {
    stepCombatSim(state);
  }
  return state;
}
