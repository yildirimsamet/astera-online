import { SHIP_DAMAGE } from '../constants.js';
import type { HullId } from '../types.js';
import { shipCanFight } from '../shipMaintenance.js';
import { COMBAT2D_CONSTANTS, DEFAULT_SHIP_BLUEPRINTS, FORMATION_PRESETS } from './constants.js';
import type { FleetStackInput, FormationDepth, FormationLane, FormationPresetId, ShipTypeId, SimShip, StackRuntime, TeamId } from './types.js';

/*
 * DETERMINISTIC SYMMETRIC SPAWNING, ONE PATH (step 2.1b-6).
 *
 * A side spawns as one fleet: every stack of the side (host, clan supporters, joint attackers)
 * is seated in the side leader's formation as if their ships were one fleet (plan §4:
 * "destekçiler ev sahibinin hazır düzenine yerleşir"). Each ship keeps its own commander and
 * stack. Team B is the exact mirror (`arenaWidth - x`) of Team A, with no jitter.
 *
 * A formation is data: for each type, one or two bands (`Band`). STANDARD's bands are the
 * hand-tuned role layout; the other presets read depth and lane from `FORMATION_PRESETS`.
 */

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

/** A stack's seat in its side's spawn: its input, runtime and the wounds still to hand out. */
export interface StackSeat {
  input: FleetStackInput;
  rt: StackRuntime;
  wounds: Map<ShipTypeId, number[]>;
}

export const seatStack = (input: FleetStackInput, rt: StackRuntime): StackSeat => ({ input, rt, wounds: woundQueues(input) });

/** One order for every formation: the front line first, the assassins' flanks last. */
const SPAWN_ORDER: readonly ShipTypeId[] = [
  'SHIELD', 'SWARM', 'REPAIR', 'EMP', 'VORTEX', 'BOMBER', 'SNIPER', 'BASTION', 'THORN', 'HARPOON', 'ASSASSIN',
];

type Wing = -1 | 0 | 1;

/** Ships stacked in columns that step back from `x`, each column centred on `ySum / 2`. */
interface ColumnBand {
  kind: 'COLUMNS';
  x: number;
  colStep: number;
  maxYStep: number;
  span: number;
  ySum: number;
  perCol: (n: number) => number;
  wing: Wing;
}

/** Ships laid in rows from `y0` toward the middle (`dirY`), each row stepping back from `x`. */
interface RowBand {
  kind: 'ROWS';
  x: number;
  slotStep: number;
  rowStep: number;
  y0: number;
  dirY: 1 | -1;
  perRow: number;
  wing: Wing;
}

type Band = ColumnBand | RowBand;

interface Arena {
  width: number;
  height: number;
  scale: number;
  frontX: number;
  midX: number;
}

/** STANDARD: the hand-tuned role layout (Shield wall, Swarm cloud ahead, Assassins on both flanks). */
function standardBands(type: ShipTypeId, a: Arena): Band[] {
  const small = a.scale <= 1.001;
  if (type === 'SWARM') {
    const span = Math.max(2.5, a.height - 1.5);
    return [{
      kind: 'COLUMNS', x: a.frontX + 1.2, colStep: 0.55, maxYStep: 0.85, span, ySum: a.height, wing: 0,
      perCol: (n) => small
        ? Math.min(18, Math.max(8, Math.ceil(Math.sqrt(n * 3.2))))
        : Math.min(Math.floor(span / 0.58), Math.max(12, Math.ceil(Math.sqrt(n * 3.8)))),
    }];
  }
  if (type === 'ASSASSIN') {
    const x = a.frontX - 0.9;
    const perRow = small ? 4 : Math.max(5, Math.floor((a.frontX - 1.2) / 0.92));
    return [
      { kind: 'ROWS', x, slotStep: 0.9, rowStep: 0.85, y0: 1.35, dirY: 1, perRow, wing: -1 },
      { kind: 'ROWS', x, slotStep: 0.9, rowStep: 0.85, y0: a.height - 1.35, dirY: -1, perRow, wing: 1 },
    ];
  }
  const [dx, colStep, maxYStep, pad] = STANDARD_GRID[type];
  const span = Math.max(2.0, a.height - pad);
  const maxFit = Math.max(4, Math.floor(span / Math.max(0.55, maxYStep * 0.82)) + 1);
  return [{
    kind: 'COLUMNS', x: a.frontX - dx, colStep, maxYStep, span, ySum: a.height, wing: 0,
    perCol: (n) => small
      ? Math.min(12, Math.max(4, Math.ceil(Math.sqrt(n * 2.1))))
      : Math.min(maxFit, Math.max(6, Math.ceil(Math.sqrt(n * 2.4)))),
  }];
}

/** STANDARD column grid per type: [distance behind the front, column step, max row step, vertical padding]. */
const STANDARD_GRID: Record<Exclude<ShipTypeId, 'SWARM' | 'ASSASSIN'>, readonly [number, number, number, number]> = {
  SHIELD: [0, 1.2, 1.35, 3.0],
  REPAIR: [1.7, 0.9, 1.15, 3.2],
  EMP: [1.2, 0.95, 1.2, 2.8],
  VORTEX: [2.0, 0.95, 1.18, 2.8],
  BOMBER: [2.55, 0.95, 1.12, 2.8],
  SNIPER: [3.25, 0.9, 1.05, 2.6],
  BASTION: [0.55, 1.4, 1.75, 3.0],
  THORN: [1.7, 1.1, 1.35, 2.6],
  HARPOON: [3.35, 1.15, 1.45, 2.6],
};

/** Role nudge inside a depth row for the sector presets. */
const ROLE_MICRO: Record<ShipTypeId, number> = {
  SWARM: -0.75, SHIELD: -0.45, BASTION: 0.6, EMP: -0.15, REPAIR: 0.05, VORTEX: 0.25,
  BOMBER: 0.45, THORN: 0.0, HARPOON: 0.15, SNIPER: 0.65, ASSASSIN: 0.1,
};

/** The other presets: a depth row and a lane (top, centre, bottom, or split over both edges). */
function sectorBands(formation: FormationPresetId, type: ShipTypeId, a: Arena): Band[] {
  const slot = FORMATION_PRESETS[formation][type];
  const bp = DEFAULT_SHIP_BLUEPRINTS[type];
  const depthOffset = (depth: FormationDepth): number => (depth === 'FRONT' ? 0 : depth === 'MID' ? 1.85 : 3.25);
  const x = Math.max(1.1, Math.min(a.midX - 1.2, a.frontX - (depthOffset(slot.depth) + ROLE_MICRO[type])));
  const colStep = bp.drone ? 0.55 : bp.radius * 2.4;
  const maxYStep = bp.drone ? 0.72 : Math.max(0.85, bp.radius * 2.75);
  const flanker = bp.mobility.behavior === 'FLANK';
  const band = (lane: Exclude<FormationLane, 'SPLIT'>, wing: Wing): Band => {
    const [yMin, yMax] = lane === 'TOP'
      ? [1.1, a.height * 0.31]
      : lane === 'BOTTOM'
        ? [a.height * 0.69, a.height - 1.1]
        : [a.height * 0.33, a.height * 0.67];
    const span = Math.max(1.2, yMax - yMin);
    const fit = Math.max(3, Math.floor(span / Math.max(0.45, maxYStep * 0.78)) + 1);
    return {
      kind: 'COLUMNS', x, colStep, maxYStep, span, ySum: yMin + yMax, wing,
      perCol: (n) => Math.min(fit, Math.max(3, Math.ceil(Math.sqrt(n * 2.2)))),
    };
  };
  if (slot.lane === 'SPLIT') return [band('TOP', flanker ? -1 : 0), band('BOTTOM', flanker ? 1 : 0)];
  const wing: Wing = flanker ? (slot.lane === 'TOP' ? -1 : slot.lane === 'BOTTOM' ? 1 : 0) : 0;
  return [band(slot.lane, wing)];
}

/** Canonical (team-A) positions for `n` ships in a band. */
function bandSeats(band: Band, n: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  if (band.kind === 'ROWS') {
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / band.perRow);
      const x = band.x - (i % band.perRow) * band.slotStep;
      out.push({ x, y: band.dirY === 1 ? band.y0 + row * band.rowStep : band.y0 - row * band.rowStep });
    }
    return out;
  }
  const perCol = band.perCol(n);
  for (let i = 0; i < n; i++) {
    const col = Math.floor(i / perCol);
    const inCol = i % perCol;
    const nInCol = Math.min(perCol, n - col * perCol);
    const yStep = nInCol > 1 ? Math.min(band.maxYStep, band.span / (nInCol - 1)) : 0;
    const yStart = (band.ySum - yStep * (nInCol - 1)) * 0.5;
    out.push({ x: band.x - col * band.colStep, y: yStart + inCol * yStep });
  }
  return out;
}

/**
 * Spawns one side. `seats` are the side's stacks in input order; the first is its leader, whose
 * ships take the first places of every band, then each supporter's in turn.
 */
export function spawnTeam(
  team: TeamId,
  formation: FormationPresetId,
  seats: readonly StackSeat[],
  arenaWidth: number,
  arenaHeight: number,
  arenaScale: number,
  teamLocalOrderRef: Record<TeamId, number>,
  ships: SimShip[],
): void {
  const bps = DEFAULT_SHIP_BLUEPRINTS;
  const midX = arenaWidth * 0.5;
  const halfGap = arenaScale <= 1.001 ? 5.8 : Math.min(9.6, 5.8 * Math.sqrt(arenaScale));
  const arena: Arena = { width: arenaWidth, height: arenaHeight, scale: arenaScale, frontX: midX - halfGap, midX };

  const mirrorX = (canonicalX: number): number => {
    const clamped = Math.max(0.65, Math.min(midX - 0.65, canonicalX));
    return team === 'A' ? clamped : arenaWidth - clamped;
  };

  const makeShip = (seat: StackSeat, type: ShipTypeId, canonicalX: number, y: number, flankWing: Wing): SimShip => {
    const bp = bps[type];
    const localOrder = teamLocalOrderRef[team]++;
    const idx = ships.length;
    const hpFrac = seat.wounds.get(type)?.shift() ?? 1;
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
      id: `${team}_${seat.rt.stackIdx}_${type}_${localOrder}`,
      team,
      ownerId: seat.input.ownerId,
      stackId: seat.input.stackId,
      stackIdx: seat.rt.stackIdx,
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
      hullDamageDealt: 0,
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

  for (const type of SPAWN_ORDER) {
    // The side's ships of this type, leader first: one entry per ship, naming its stack.
    const owners: StackSeat[] = [];
    for (const seat of seats) {
      const n = Math.max(0, Math.floor(seat.input.counts[type]));
      for (let k = 0; k < n; k++) owners.push(seat);
    }
    if (owners.length === 0) continue;
    const bands = formation === 'STANDARD' ? standardBands(type, arena) : sectorBands(formation, type, arena);
    // Two bands split the ships: the first takes the larger half.
    const shares = bands.length === 1 ? [owners.length] : [Math.ceil(owners.length / 2), Math.floor(owners.length / 2)];
    let next = 0;
    bands.forEach((band, b) => {
      const n = shares[b]!;
      for (const seat of bandSeats(band, n)) {
        ships.push(makeShip(owners[next++]!, type, seat.x, seat.y, band.wing));
      }
    });
  }
}
