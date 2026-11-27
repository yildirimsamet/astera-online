import {
  applyAegisDomeHit,
  clampInsideAegisDome,
  clampOutsideAegisDome,
  closestPointOnAegisDome,
  getAegisGeometry,
} from './aegis.js';
import {
  COMBAT2D_CONSTANTS,
  DEFAULT_SHIP_BLUEPRINTS,
  SHIP_ECONOMY,
  SHIP_TYPE_ORDER,
  computeArenaDimensions,
  fastDist,
  isBacklineClass,
  resolveStackBlueprints,
  resourceValue,
} from './constants.js';
import { applyDamageToShip, commitPendingDeaths, emitEvent } from './damage.js';
import { createSimContext, forEachInRadius, rebuildSpatialGrid, resetTickContext, someInRadius } from './grid.js';
import {
  otherTeam,
  prepareTickSpatialData,
  selectRepairAllyUnified,
  selectTargetUnified,
  shipBp,
  type TeamTickData,
} from './targeting.js';
import type {
  CombatSimConfig,
  CombatSimState,
  FleetStackInput,
  FormationDepth,
  FormationLane,
  PendingShot,
  ShipTypeId,
  SimProjectile,
  SimShip,
  StackRuntime,
  TeamId,
} from './types.js';

function canonicalAngleDiff(targetAngle: number, currentAngle: number): number {
  let diff = targetAngle - currentAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Deterministic symmetric spawner: Team B coordinates are exact mirror reflections
 * (`arenaWidth - localX`) of Team A coordinates with ZERO random jitter (fixes B2!).
 */
function spawnStackShips(
  stack: FleetStackInput,
  stackRt: StackRuntime,
  arenaWidth: number,
  arenaHeight: number,
  arenaScale: number,
  teamLocalOrderRef: Record<TeamId, number>,
  ships: SimShip[],
): void {
  const team = stack.team;
  const bps = stackRt.blueprints;
  const midX = arenaWidth * 0.5;
  const halfGap = arenaScale <= 1.001 ? 5.8 : Math.min(9.6, 5.8 * Math.sqrt(arenaScale));
  const canonicalFrontX = midX - halfGap;

  const mirrorX = (canonicalX: number): number => {
    const clamped = Math.max(0.65, Math.min(midX - 0.65, canonicalX));
    return team === 'A' ? clamped : arenaWidth - clamped;
  };

  const makeShip = (type: ShipTypeId, canonicalX: number, y: number, flankWing: -1 | 0 | 1): SimShip => {
    const bp = bps[type];
    const localOrder = teamLocalOrderRef[team]++;
    const idx = ships.length;
    const hpFrac = Math.max(0.05, Math.min(1, stack.initialHpFraction?.[type] ?? 1));
    const maxHp = bp.defense.maxHp;
    const maxShield = bp.defense.maxShield;
    const maxEnergy = bp.support ? bp.support.maxEnergy : 0;
    // 1-tick deterministic stagger for AoE control units so simultaneous EMP/Vortex spread targets cleanly without Phase-1 mutation!
    const initFireCd =
      bp.weapon.empRadius > 0 || bp.weapon.vortexRadius > 0
        ? (localOrder % 3) * COMBAT2D_CONSTANTS.dt
        : 0;

    return {
      idx,
      id: `${team}_${stackRt.stackIdx}_${type}_${localOrder}`,
      team,
      ownerId: stack.ownerId,
      stackId: stack.stackId,
      stackIdx: stackRt.stackIdx,
      localOrder,
      type,
      level: stack.levels[type],
      x: mirrorX(canonicalX),
      y: Math.max(0.65, Math.min(arenaHeight - 0.65, y)),
      vx: 0,
      vy: 0,
      angle: team === 'A' ? 0 : Math.PI,
      initialHp: maxHp * hpFrac,
      hp: maxHp * hpFrac,
      maxHp,
      shield: maxShield,
      maxShield,
      supportEnergy: maxEnergy,
      maxSupportEnergy: maxEnergy,
      alive: true,
      escaped: false,
      isRetreating: false,
      retreatSpool: 0,
      stealthed: bp.mobility.stealthFlank,
      armorBreakTimer: 0,
      armorBreakFrac: 0,
      jamTimer: 0,
      vortexSlowActive: 0,
      fireCooldown: initFireCd,
      supportCooldown: 0,
      burstRemaining: 0,
      burstTimer: 0,
      firstStrikeReady: bp.weapon.firstStrikeMult > 1,
      burstIsCrit: false,
      flankWing,
      flankCommitted: false,
      targetIdx: -1,
      healTargetIdx: -1,
      damageDealt: 0,
      damageTaken: 0,
      shieldAbsorbed: 0,
      shieldBypassed: 0,
      armorBlocked: 0,
      overkillWasted: 0,
      critCount: 0,
      splashHits: 0,
      healingDone: 0,
      empShieldBurned: 0,
      empDebuffsApplied: 0,
      vortexControlSec: 0,
      kills: 0,
    };
  };

  // Custom / Tactical 3×3 Sector Spawner
  if (stack.formation !== 'STANDARD') {
    const depthCanonicalX = (depth: FormationDepth, type: ShipTypeId): number => {
      const baseDepthOffset = depth === 'FRONT' ? 0 : depth === 'MID' ? 1.85 : 3.25;
      const roleMicro =
        type === 'SWARM'
          ? -0.75
          : type === 'SHIELD'
            ? -0.45
            : type === 'BASTION'
              ? 0.6
              : type === 'EMP'
                ? -0.15
                : type === 'REPAIR'
                  ? 0.05
                  : type === 'VORTEX'
                    ? 0.25
                    : type === 'BOMBER'
                      ? 0.45
                      : type === 'THORN'
                        ? 0.0
                        : type === 'HARPOON'
                          ? 0.15
                          : type === 'SNIPER'
                            ? 0.65
                            : 0.1;
      return Math.max(1.1, Math.min(midX - 1.2, canonicalFrontX - (baseDepthOffset + roleMicro)));
    };

    const spawnBand = (
      type: ShipTypeId,
      unitCount: number,
      baseCanonicalX: number,
      yMin: number,
      yMax: number,
      wing: -1 | 0 | 1,
    ) => {
      if (unitCount <= 0) return;
      const bp = bps[type];
      const isSwarm = bp.spawnCount > 1;
      const colStep = isSwarm ? 0.55 : bp.radius * 2.4;
      const yStepMax = isSwarm ? 0.72 : Math.max(0.85, bp.radius * 2.75);
      const bandH = Math.max(1.2, yMax - yMin);
      const fitPerCol = Math.max(3, Math.floor(bandH / Math.max(0.45, yStepMax * 0.78)) + 1);
      const maxPerCol = Math.min(fitPerCol, Math.max(3, Math.ceil(Math.sqrt(unitCount * 2.2))));
      for (let i = 0; i < unitCount; i++) {
        const col = Math.floor(i / maxPerCol);
        const inCol = i % maxPerCol;
        const nInCol = Math.min(maxPerCol, unitCount - col * maxPerCol);
        const yStep = nInCol > 1 ? Math.min(yStepMax, bandH / (nInCol - 1)) : 0;
        const yStart = (yMin + yMax - yStep * (nInCol - 1)) * 0.5;
        ships.push(makeShip(type, baseCanonicalX - col * colStep, yStart + inCol * yStep, wing));
      }
    };

    const laneBand = (lane: Exclude<FormationLane, 'SPLIT'>): [number, number] => {
      if (lane === 'TOP') return [1.1, arenaHeight * 0.31];
      if (lane === 'BOTTOM') return [arenaHeight * 0.69, arenaHeight - 1.1];
      return [arenaHeight * 0.33, arenaHeight * 0.67];
    };

    for (const type of SHIP_TYPE_ORDER) {
      const totalUnits = Math.max(0, Math.floor(stack.counts[type])) * Math.max(1, bps[type].spawnCount);
      if (totalUnits <= 0) continue;
      const slot = stack.slots[type];
      const baseCanonicalX = depthCanonicalX(slot.depth, type);
      const isFlanker = bps[type].mobility.behavior === 'FLANK';
      if (slot.lane === 'SPLIT') {
        const topN = Math.ceil(totalUnits / 2);
        const botN = totalUnits - topN;
        const [tMin, tMax] = laneBand('TOP');
        const [bMin, bMax] = laneBand('BOTTOM');
        spawnBand(type, topN, baseCanonicalX, tMin, tMax, isFlanker ? -1 : 0);
        spawnBand(type, botN, baseCanonicalX, bMin, bMax, isFlanker ? 1 : 0);
      } else {
        const [yMin, yMax] = laneBand(slot.lane);
        const wing: -1 | 0 | 1 = isFlanker ? (slot.lane === 'TOP' ? -1 : slot.lane === 'BOTTOM' ? 1 : 0) : 0;
        spawnBand(type, totalUnits, baseCanonicalX, yMin, yMax, wing);
      }
    }
    return;
  }

  // STANDARD role-aware symmetric spawner
  const spawnGrid = (
    type: ShipTypeId,
    totalUnits: number,
    baseCanonicalX: number,
    colSpacing: number,
    maxYStep: number,
    usablePad: number,
  ) => {
    if (totalUnits <= 0) return;
    const usableH = Math.max(2.0, arenaHeight - usablePad);
    const maxFitPerCol = Math.max(4, Math.floor(usableH / Math.max(0.55, maxYStep * 0.82)) + 1);
    const maxPerCol =
      arenaScale <= 1.001
        ? Math.min(12, Math.max(4, Math.ceil(Math.sqrt(totalUnits * 2.1))))
        : Math.min(maxFitPerCol, Math.max(6, Math.ceil(Math.sqrt(totalUnits * 2.4))));
    for (let i = 0; i < totalUnits; i++) {
      const col = Math.floor(i / maxPerCol);
      const inCol = i % maxPerCol;
      const nInCol = Math.min(maxPerCol, totalUnits - col * maxPerCol);
      const yStep = nInCol > 1 ? Math.min(maxYStep, usableH / (nInCol - 1)) : 0;
      const yStart = (arenaHeight - yStep * (nInCol - 1)) * 0.5;
      ships.push(makeShip(type, baseCanonicalX - col * colSpacing, yStart + inCol * yStep, 0));
    }
  };

  spawnGrid('SHIELD', Math.max(0, Math.floor(stack.counts.SHIELD)) * Math.max(1, bps.SHIELD.spawnCount), canonicalFrontX, 1.2, 1.35, 3.0);

  const swarmUnits = Math.max(0, Math.floor(stack.counts.SWARM)) * Math.max(1, bps.SWARM.spawnCount);
  if (swarmUnits > 0) {
    const baseCanonicalX = canonicalFrontX + 1.2;
    const usableH = Math.max(2.5, arenaHeight - 1.5);
    const maxPerCol =
      arenaScale <= 1.001
        ? Math.min(18, Math.max(8, Math.ceil(Math.sqrt(swarmUnits * 3.2))))
        : Math.min(Math.floor(usableH / 0.58), Math.max(12, Math.ceil(Math.sqrt(swarmUnits * 3.8))));
    for (let i = 0; i < swarmUnits; i++) {
      const col = Math.floor(i / maxPerCol);
      const inCol = i % maxPerCol;
      const nInCol = Math.min(maxPerCol, swarmUnits - col * maxPerCol);
      const yStep = nInCol > 1 ? Math.min(0.85, usableH / (nInCol - 1)) : 0;
      const yStart = (arenaHeight - yStep * (nInCol - 1)) * 0.5;
      ships.push(makeShip('SWARM', baseCanonicalX - col * 0.55, yStart + inCol * yStep, 0));
    }
  }

  spawnGrid('REPAIR', Math.max(0, Math.floor(stack.counts.REPAIR)) * Math.max(1, bps.REPAIR.spawnCount), canonicalFrontX - 1.7, 0.9, 1.15, 3.2);
  spawnGrid('EMP', Math.max(0, Math.floor(stack.counts.EMP)) * Math.max(1, bps.EMP.spawnCount), canonicalFrontX - 1.2, 0.95, 1.2, 2.8);
  spawnGrid('VORTEX', Math.max(0, Math.floor(stack.counts.VORTEX)) * Math.max(1, bps.VORTEX.spawnCount), canonicalFrontX - 2.0, 0.95, 1.18, 2.8);
  spawnGrid('BOMBER', Math.max(0, Math.floor(stack.counts.BOMBER)) * Math.max(1, bps.BOMBER.spawnCount), canonicalFrontX - 2.55, 0.95, 1.12, 2.8);
  spawnGrid('SNIPER', Math.max(0, Math.floor(stack.counts.SNIPER)) * Math.max(1, bps.SNIPER.spawnCount), canonicalFrontX - 3.25, 0.9, 1.05, 2.6);

  // 3 Fixed Ground Defense Turrets (positioned cleanly inside home Aegis dome!)
  spawnGrid('BASTION', Math.max(0, Math.floor(stack.counts.BASTION)), canonicalFrontX - 0.55, 1.4, 1.75, 3.0);
  spawnGrid('THORN', Math.max(0, Math.floor(stack.counts.THORN)), canonicalFrontX - 1.7, 1.1, 1.35, 2.6);
  spawnGrid('HARPOON', Math.max(0, Math.floor(stack.counts.HARPOON)), canonicalFrontX - 3.35, 1.15, 1.45, 2.6);

  const assassinUnits = Math.max(0, Math.floor(stack.counts.ASSASSIN)) * Math.max(1, bps.ASSASSIN.spawnCount);
  if (assassinUnits > 0) {
    const baseCanonicalX = canonicalFrontX - 0.9;
    // Use canonicalFrontX (symmetric for BOTH A and B!)
    const perRow = arenaScale <= 1.001 ? 4 : Math.max(5, Math.floor((canonicalFrontX - 1.2) / 0.92));
    const topCount = Math.ceil(assassinUnits / 2);
    const botCount = assassinUnits - topCount;
    for (let i = 0; i < topCount; i++) {
      const row = Math.floor(i / perRow);
      const slot = i % perRow;
      ships.push(makeShip('ASSASSIN', baseCanonicalX - slot * 0.9, 1.35 + row * 0.85, -1));
    }
    for (let i = 0; i < botCount; i++) {
      const row = Math.floor(i / perRow);
      const slot = i % perRow;
      ships.push(makeShip('ASSASSIN', baseCanonicalX - slot * 0.9, arenaHeight - 1.35 - row * 0.85, 1));
    }
  }
}

export function createCombatSim(config: CombatSimConfig): CombatSimState {
  const baseBlueprints = config.baseBlueprints ?? DEFAULT_SHIP_BLUEPRINTS;
  const stacks: StackRuntime[] = [];
  let unitsA = 0;
  let unitsB = 0;

  for (let i = 0; i < config.stacks.length; i++) {
    const s = config.stacks[i]!;
    const bps = resolveStackBlueprints(baseBlueprints, s.levels);
    let initialValue = 0;
    for (const type of SHIP_TYPE_ORDER) {
      const count = Math.max(0, Math.floor(s.counts[type]));
      if (count <= 0) continue;
      const eco = SHIP_ECONOMY[type];
      // Retreat threshold tracks MOBILE fleet value only (ground turrets never retreat!)
      if (!bps[type].isGround) {
        initialValue += count * resourceValue(eco.alloy, eco.crystal, eco.deuterium);
      }
      const spawned = count * Math.max(1, bps[type].spawnCount);
      if (s.team === 'A') unitsA += spawned;
      else unitsB += spawned;
    }
    stacks.push({
      stackIdx: i,
      team: s.team,
      ownerId: s.ownerId,
      stackId: s.stackId,
      formation: s.formation,
      slots: s.slots,
      retreatThreshold: s.retreatThreshold,
      levels: { ...s.levels },
      blueprints: bps,
      initialValue,
      retreating: false,
      retreatTriggeredSec: null,
    });
  }

  const totalUnits = unitsA + unitsB;
  const arena = computeArenaDimensions(totalUnits, Math.max(unitsA, unitsB));
  const ships: SimShip[] = [];
  const teamLocalOrderRef: Record<TeamId, number> = { A: 0, B: 0 };

  for (let i = 0; i < config.stacks.length; i++) {
    spawnStackShips(config.stacks[i]!, stacks[i]!, arena.width, arena.height, arena.scale, teamLocalOrderRef, ships);
  }

  const maxAegisA = Math.max(0, config.aegis?.A?.maxShield ?? 0);
  const maxAegisB = Math.max(0, config.aegis?.B?.maxShield ?? 0);

  // Ensure every defending unit starts strictly inside its own intact Aegis dome!
  if (maxAegisA > 0 || maxAegisB > 0) {
    const geomA = maxAegisA > 0 ? getAegisGeometry('A', arena.width, arena.height) : null;
    const geomB = maxAegisB > 0 ? getAegisGeometry('B', arena.width, arena.height) : null;
    for (const s of ships) {
      const r = stacks[s.stackIdx]!.blueprints[s.type].radius;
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
    seed: config.seed ?? 1337,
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
    baseBlueprints,
    stacks,
    ships,
    projectiles: [],
    vortexZones: [],
    aegis: {
      A: { maxShield: maxAegisA, shield: maxAegisA, absorbed: 0, empBurned: 0 },
      B: { maxShield: maxAegisB, shield: maxAegisB, absorbed: 0, empBurned: 0 },
    },
    events: [],
    ctx: createSimContext(ships.length),
  };
}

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

function decideWinner(state: CombatSimState): TeamId | 'DRAW' {
  let aliveValA = 0;
  let aliveValB = 0;
  let ehpA = 0;
  let ehpB = 0;
  for (const s of state.ships) {
    if (!s.alive) continue;
    const bp = shipBp(state, s);
    const eco = SHIP_ECONOMY[s.type];
    const unitVal = resourceValue(eco.alloy, eco.crystal, eco.deuterium) / Math.max(1, bp.spawnCount);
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
  const arenaW = state.arenaWidth;
  const arenaH = state.arenaHeight;

  // ── 0. RESET ISOLATED PER-SIM CONTEXT ────────────────────────────
  resetTickContext(ctx, nShips);

  // ── 0a. TIMERS & 60s REACTOR OVERHEAT ENDGAME DECAY (E9) ─────────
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

  // ── 0b. REBUILD SPATIAL GRID & ADVANCE VORTEX ZONES ──────────────
  rebuildSpatialGrid(ctx.grid, ships, arenaW, arenaH);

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
      const eBp = shipBp(state, e);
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

  // ── 0c. DOUBLE-BUFFERED SYMMETRIC STEALTH RADAR PASS ─────────────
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
    const bp = shipBp(state, s);
    const enemyHasVisible = s.team === 'A' ? hasVisibleB : hasVisibleA;
    const searchR = Math.max(4.6 + bp.radius, bp.weapon.range + 0.75);
    const revealed = someInRadius(ctx.grid, s.x, s.y, searchR, (eIdx) => {
      const e = ships[eIdx]!;
      if (!e.alive || e.team === s.team) return false;
      const eBp = shipBp(state, e);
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

  // ── 0d. PRECOMPUTE ALL SPATIAL PARTITIONS & CLUSTER SCORES ───────
  const prep = prepareTickSpatialData(state);

  // ── 0e. PER-STACK RETREAT THRESHOLD CHECK (MULTI-OWNER READY) ────
  const stackEscapingNonShield = new Uint8Array(stacks.length);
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
      const bp = shipBp(state, s);
      // Ground turrets NEVER count toward mobile retreat threshold and NEVER retreat!
      if (bp.isGround) continue;
      const eco = SHIP_ECONOMY[s.type];
      const uVal = resourceValue(eco.alloy, eco.crystal, eco.deuterium) / Math.max(1, bp.spawnCount);
      if (!s.alive && !s.escaped) {
        stackEffLost[s.stackIdx] = stackEffLost[s.stackIdx]! + uVal;
      } else if (s.alive) {
        const startEhp = Math.max(1, s.initialHp + s.maxShield);
        const lostEhp = Math.max(0, s.initialHp - s.hp) + Math.max(0, s.maxShield - s.shield);
        const missingFrac = Math.max(0, Math.min(1, lostEhp / startEhp));
        stackEffLost[s.stackIdx] = stackEffLost[s.stackIdx]! + uVal * missingFrac * 0.88;
        if (bp.defense.tauntRadius <= 0) stackEscapingNonShield[s.stackIdx] = 1;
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
      if (s.alive && stacks[s.stackIdx]!.retreating && !shipBp(state, s).isGround) {
        s.isRetreating = true;
      }
    }
  }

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
    const bp = shipBp(state, s);
    const effectiveSpeed = bp.mobility.speed * Math.max(0.45, 1 - s.vortexSlowActive);
    if (s.fireCooldown > 0) s.fireCooldown = Math.max(0, s.fireCooldown - dt);
    if (s.supportCooldown > 0 && s.jamTimer <= 0) {
      s.supportCooldown = Math.max(0, s.supportCooldown - dt);
    }

    const dir = s.team === 'A' ? 1 : -1;
    const td: TeamTickData = s.team === 'A' ? prep.teamA : prep.teamB;

    // ── PHYSICAL RETREAT & KALKAN REARGUARD (Mobile ships only; ground turrets hold!) ──
    if (st.retreating && !bp.isGround) {
      const escapeX = s.team === 'A' ? 0.6 : arenaW - 0.6;
      const distToEdge = s.team === 'A' ? s.x - 0.55 : arenaW - 0.55 - s.x;
      const alliesStillEscaping = stackEscapingNonShield[s.stackIdx] === 1;
      const retreatElapsed = state.tick / COMBAT2D_CONSTANTS.tickRate - (st.retreatTriggeredSec ?? 0);
      const isRearguard =
        bp.defense.tauntRadius > 0 && alliesStillEscaping && s.hp > s.maxHp * 0.45 && retreatElapsed < 1.25;

      if (isRearguard) {
        const rearEnemyTeam = otherTeam(s.team);
        const rearEnemyAegisUp = state.aegis[rearEnemyTeam].shield > 0;
        const targetIdx = rearEnemyAegisUp ? -1 : selectTargetUnified(state, i, s, bp, td);
        s.targetIdx = targetIdx;
        const threat = targetIdx !== -1 ? ships[targetIdx]! : null;
        const faceAngle = threat ? Math.atan2(threat.y - s.y, threat.x - s.x) : s.team === 'A' ? 0 : Math.PI;
        const angDiff = canonicalAngleDiff(faceAngle, s.angle);
        const maxTurn = bp.mobility.turnRate * dt;
        ctx.nextAngle[i] = s.angle + Math.max(-maxTurn, Math.min(maxTurn, angDiff));
        ctx.nextVx[i] = s.vx + (-dir * effectiveSpeed * 1.15 - s.vx) * Math.min(1, dt * 7.5);
        ctx.nextVy[i] = s.vy * Math.max(0, 1 - dt * 6);

        if (threat && state.tick < state.maxTicks) {
          const dist = fastDist(threat.x - s.x, threat.y - s.y);
          const effR = bp.weapon.range + shipBp(state, threat).radius;
          if (dist <= effR && Math.abs(angDiff) - maxTurn <= 0.35 && s.fireCooldown <= 0) {
            s.fireCooldown = bp.weapon.cooldown;
            ctx.pendingShots.push({ sourceIdx: i, targetIdx, isCrit: false, bp });
          }
        }
        continue;
      }

      s.targetIdx = -1;
      s.burstRemaining = 0;

      if (bp.support !== null && s.supportEnergy > 0.5 && s.jamTimer <= 0) {
        const { allyIdx, needsRepair } = selectRepairAllyUnified(state, s, td);
        if (allyIdx !== -1 && needsRepair) {
          const ally = ships[allyIdx]!;
          const supRange = bp.support.range + shipBp(state, ally).radius;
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
      continue;
    }

    // ── SUPPORT ROLE (REPAIR) ──────────────────────────────────────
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
        const supRange = bp.support.range + shipBp(state, ally).radius;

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

        const faceAngle = Math.atan2(ally.y - s.y, ally.x - s.x);
        const angDiff = canonicalAngleDiff(faceAngle, s.angle);
        const maxTurn = bp.mobility.turnRate * dt;
        ctx.nextAngle[i] = s.angle + Math.max(-maxTurn, Math.min(maxTurn, angDiff));

        if (s.jamTimer > 0) {
          s.healTargetIdx = -1;
          continue;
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
          continue;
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
          if (nearestEnemyDist <= bp.weapon.range + shipBp(state, ne).radius) {
            s.targetIdx = nearestEnemyIdx;
            if (state.tick < state.maxTicks && s.fireCooldown <= 0) {
              s.fireCooldown = bp.weapon.cooldown;
              ctx.pendingShots.push({ sourceIdx: i, targetIdx: nearestEnemyIdx, isCrit: false, bp });
            }
          }
        }
        continue;
      }
      s.healTargetIdx = -1;
    } else if (bp.support !== null) {
      s.healTargetIdx = -1;
    }

    // ── COMBAT & CONTROL ROLES ─────────────────────────────────────
    const enemyTeam = otherTeam(s.team);
    const enemyAegisUp = state.aegis[enemyTeam].shield > 0;

    // 💠 2-WAY IMPASSABLE PHYSICAL AEGIS DOME: attackers MUST siege the dome wall until it breaks!
    if (enemyAegisUp) {
      const enemyGeom = getAegisGeometry(enemyTeam, arenaW, arenaH);
      const domePt = closestPointOnAegisDome(s.x, s.y, enemyGeom, arenaW, arenaH);
      const ddx = domePt.x - s.x;
      const ddy = domePt.y - s.y;
      const dDist = fastDist(ddx, ddy) || 0.001;
      const aimAngle = Math.atan2(ddy, ddx);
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
      continue;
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
        ctx.nextAngle[i] = Math.atan2(pdy, pdx);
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
      continue;
    }

    const target = ships[targetIdx]!;
    const dx = target.x - s.x;
    const dy = target.y - s.y;
    const dist = fastDist(dx, dy) || 0.001;
    const targetBp = shipBp(state, target);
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
          nearestVisRadius = shipBp(state, e).radius;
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
    const aimAngle = dist <= effectiveRange ? Math.atan2(dy, dx) : Math.atan2(mdy, mdx);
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
          st.slots[s.type].depth === 'BACK' &&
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

  // ── PHASE 2a: ATOMIC COMMIT OF VELOCITIES, HEALS, ESCAPES, SHOTS ─
  for (let i = 0; i < nShips; i++) {
    const s = ships[i]!;
    if (!s.alive) continue;
    s.vx = ctx.nextVx[i]!;
    s.vy = ctx.nextVy[i]!;
    s.angle = ctx.nextAngle[i]!;
  }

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

  for (const escapeIdx of ctx.pendingEscapes) {
    const s = ships[escapeIdx]!;
    if (!s.alive) continue;
    s.escaped = true;
    s.alive = false;
    s.healTargetIdx = -1;
    emitEvent(state, { tick: state.tick, kind: 'ESCAPE', team: s.team, shipIdx: s.idx, x: s.x, y: s.y });
  }

  for (const shot of ctx.pendingShots) {
    spawnProjectileFromPending(state, shot);
  }

  // ── PHASE 2b: INTEGRATE POSITIONS + SYMMETRIC JACOBI SEPARATION + 2-WAY AEGIS WALL ──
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
    const bp = shipBp(state, s);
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
      const aBp = shipBp(state, a);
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
                const bBp = shipBp(state, b);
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
      const bp = shipBp(state, s);
      if (bp.isGround) continue;
      s.x = Math.max(0.55, Math.min(arenaW - 0.55, s.x + ctx.dispX[i]!));
      s.y = Math.max(0.55, Math.min(arenaH - 0.55, s.y + ctx.dispY[i]!));
      applyAegisWallClamp(s, bp.radius);
    }
  }

  // ── PHASE 2c: ADVANCE & RESOLVE PROJECTILES ATOMICALLY ───────────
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
        const tBp = shipBp(state, target);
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
        const lim = p.empRadius + shipBp(state, e).radius;
        const dx = e.x - p.targetX;
        const dy = e.y - p.targetY;
        if (dx * dx + dy * dy <= lim * lim) empTargets.push(eIdx);
      });
      empTargets.sort((a, b) => ships[a]!.localOrder - ships[b]!.localOrder);

      for (const empIdx of empTargets) {
        const e = ships[empIdx]!;
        const eBp = shipBp(state, e);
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
        const tBp = shipBp(state, target);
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
        const lim = p.splashRadius + shipBp(state, e).radius;
        const dx = e.x - p.targetX;
        const dy = e.y - p.targetY;
        if (dx * dx + dy * dy <= lim * lim) hitIndices.push(eIdx);
      });
      hitIndices.sort((a, b) => ships[a]!.localOrder - ships[b]!.localOrder);
      let hitsCount = 0;
      for (const hitIdx of hitIndices) {
        const e = ships[hitIdx]!;
        const d = fastDist(e.x - p.targetX, e.y - p.targetY);
        const effLim = p.splashRadius + shipBp(state, e).radius;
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
