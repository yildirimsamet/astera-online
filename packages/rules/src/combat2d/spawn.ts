import { SHIP_DAMAGE } from '../constants.js';
import type { HullId } from '../types.js';
import { shipCanFight } from '../shipMaintenance.js';
import { COMBAT2D_CONSTANTS, DEFAULT_SHIP_BLUEPRINTS, SHIP_TYPE_ORDER } from './constants.js';
import type { FleetStackInput, FormationDepth, FormationLane, ShipTypeId, SimShip, StackRuntime, TeamId } from './types.js';

// Deterministic symmetric spawning.

const isShipType = (hull: HullId): hull is ShipTypeId => Object.hasOwn(DEFAULT_SHIP_BLUEPRINTS, hull);

/**
 * Each type's starting HP fractions, most wounded first; ships past the list spawn whole. The
 * spawner hands them out in its own deterministic order, the same rule for both sides.
 */
function woundQueues(stack: FleetStackInput): Map<ShipTypeId, number[]> {
  const queues = new Map<ShipTypeId, number[]>();
  for (const lot of stack.wounds) {
    if (!isShipType(lot.hull)) throw new RangeError(`wound for ${lot.hull}, which no 2D battle fields`);
    if (!Number.isSafeInteger(lot.count) || lot.count < 0) throw new RangeError('bad wound count');
    if (!shipCanFight(lot)) throw new RangeError(`a ${lot.hull} at ${String(lot.damageBp)} bp cannot fight`);
    const frac = 1 - (lot.damageBp + (lot.remainderBp ?? 0)) / SHIP_DAMAGE.destroyedBp;
    const queue = queues.get(lot.hull) ?? [];
    for (let k = 0; k < lot.count; k++) queue.push(frac);
    queues.set(lot.hull, queue);
  }
  for (const [type, queue] of queues) {
    if (queue.length > Math.max(0, Math.floor(stack.counts[type]))) {
      throw new RangeError(`${String(queue.length)} wounded ${type} but only ${String(stack.counts[type])} in the stack`);
    }
    queue.sort((a, b) => a - b);
  }
  return queues;
}

/**
 * Deterministic symmetric spawner: Team B coordinates are exact mirror reflections
 * (`arenaWidth - localX`) of Team A coordinates with ZERO random jitter (fixes B2!).
 */
export function spawnStackShips(
  stack: FleetStackInput,
  stackRt: StackRuntime,
  arenaWidth: number,
  arenaHeight: number,
  arenaScale: number,
  teamLocalOrderRef: Record<TeamId, number>,
  ships: SimShip[],
): void {
  const team = stack.team;
  const bps = DEFAULT_SHIP_BLUEPRINTS;
  const wounds = woundQueues(stack);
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
    const hpFrac = wounds.get(type)?.shift() ?? 1;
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
      const isSwarm = bp.drone;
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
      const totalUnits = Math.max(0, Math.floor(stack.counts[type]));
      if (totalUnits <= 0) continue;
      const slot = stackRt.slots[type];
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

  spawnGrid('SHIELD', Math.max(0, Math.floor(stack.counts.SHIELD)), canonicalFrontX, 1.2, 1.35, 3.0);

  const swarmUnits = Math.max(0, Math.floor(stack.counts.SWARM));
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

  spawnGrid('REPAIR', Math.max(0, Math.floor(stack.counts.REPAIR)), canonicalFrontX - 1.7, 0.9, 1.15, 3.2);
  spawnGrid('EMP', Math.max(0, Math.floor(stack.counts.EMP)), canonicalFrontX - 1.2, 0.95, 1.2, 2.8);
  spawnGrid('VORTEX', Math.max(0, Math.floor(stack.counts.VORTEX)), canonicalFrontX - 2.0, 0.95, 1.18, 2.8);
  spawnGrid('BOMBER', Math.max(0, Math.floor(stack.counts.BOMBER)), canonicalFrontX - 2.55, 0.95, 1.12, 2.8);
  spawnGrid('SNIPER', Math.max(0, Math.floor(stack.counts.SNIPER)), canonicalFrontX - 3.25, 0.9, 1.05, 2.6);

  // 3 Fixed Ground Defense Turrets (positioned cleanly inside home Aegis dome!)
  spawnGrid('BASTION', Math.max(0, Math.floor(stack.counts.BASTION)), canonicalFrontX - 0.55, 1.4, 1.75, 3.0);
  spawnGrid('THORN', Math.max(0, Math.floor(stack.counts.THORN)), canonicalFrontX - 1.7, 1.1, 1.35, 2.6);
  spawnGrid('HARPOON', Math.max(0, Math.floor(stack.counts.HARPOON)), canonicalFrontX - 3.35, 1.15, 1.45, 2.6);

  const assassinUnits = Math.max(0, Math.floor(stack.counts.ASSASSIN));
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
