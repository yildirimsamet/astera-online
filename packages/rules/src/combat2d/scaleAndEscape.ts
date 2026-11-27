import {
  DEFAULT_SHIP_BLUEPRINTS,
  SHIP_ECONOMY,
  SHIP_TYPE_ORDER,
  emptyFleetCounts,
  resolveBlueprintForLevel,
  resourceValue,
} from './constants.js';
import { createCombatSim, runCombatSim } from './engine.js';
import { resolveCombat2DGrade } from './outcome.js';
import { summarizeCombatSim } from './summary.js';
import type { AegisInput, FleetCounts, FleetStackInput, ShipTypeId, TeamId } from './types.js';

/**
 * ESCAPE thresholds. How many ships a world holds is the live Hangar's rule alone (owner,
 * 2026-11-27): room per body is `PHYSICAL_BERTH` in `economy-profile.ts`, so a Swarm's five
 * drones take five berths. `fleetEntityCount` below stays for the per-battle CPU cap.
 */
export const COMBAT2D_SCALE_CAPS = {
  escapeRatio: 3,
  escapeMinCombatShips: 5,
  /** Value equivalent of 1 Aegis HP point for ESCAPE economic ratio comparison. */
  aegisValuePerHp: 1.5,
} as const;

export const RETREAT_RECOVERY_MINUTES = 60;
export const RETREAT_RECOVERY_MS = RETREAT_RECOVERY_MINUTES * 60 * 1000;

export function unitEntityWeight(type: ShipTypeId, level = 1): number {
  const bp = resolveBlueprintForLevel(DEFAULT_SHIP_BLUEPRINTS[type], level);
  if (bp.isGround) return 0;
  return Math.max(1, bp.spawnCount);
}

export function fleetEntityCount(
  counts: FleetCounts,
  levels?: Partial<Record<ShipTypeId, number>>,
): number {
  let total = 0;
  for (const type of SHIP_TYPE_ORDER) {
    const n = Math.max(0, Math.floor(counts[type]));
    if (n <= 0) continue;
    total += n * unitEntityWeight(type, levels?.[type] ?? 1);
  }
  return total;
}

/**
 * 60-minute Retreat Recovery Window (V5 §4.7 / C5): pure clock-free checks.
 */
export function isFleetRecovering(recoveryUntilMs: number | null | undefined, nowMs: number): boolean {
  return typeof recoveryUntilMs === 'number' && Number.isFinite(recoveryUntilMs) && nowMs < recoveryUntilMs;
}

export function nextRecoveryUntilMs(nowMs: number, triggeredRetreat: boolean): number | null {
  return triggeredRetreat ? nowMs + RETREAT_RECOVERY_MS : null;
}

export interface Combat2DEscapeInput {
  attackers: readonly FleetStackInput[];
  defenders: readonly FleetStackInput[];
  aegis?: Partial<Record<TeamId, AegisInput>>;
  escapeAllowed: boolean;
  availableFuel: number;
  requiredFuel: number;
  seed?: number;
}

export type Combat2DEscapeReason =
  | 'ESCAPED'
  | 'POSTURE_HOLD'
  | 'BELOW_MIN_SHIPS'
  | 'NO_FUEL'
  | 'UNDER_RATIO'
  | 'NOT_DECISIVE';

export interface Combat2DEscapeResult {
  escaped: boolean;
  reason: Combat2DEscapeReason;
  fuelSpent: number;
  attackerValue: number;
  defenderLineValue: number;
  escapedMobileFleet: FleetCounts;
}

function stackEconomicValue(stack: FleetStackInput, includeGround: boolean): number {
  let sum = 0;
  for (const type of SHIP_TYPE_ORDER) {
    const n = Math.max(0, Math.floor(stack.counts[type]));
    if (n <= 0) continue;
    if (!includeGround && DEFAULT_SHIP_BLUEPRINTS[type].isGround) continue;
    const eco = SHIP_ECONOMY[type];
    sum += n * resourceValue(eco.alloy, eco.crystal, eco.deuterium);
  }
  return sum;
}

/**
 * Evaluates Astera's 3× Pre-Battle ESCAPE rule using unified `A + 2C + 32D` combat value
 * + a single deterministic `combat2d` dry-run confirming the standing line would grade `DECISIVE`!
 * Ground turrets and Aegis NEVER escape and remain to fight the re-resolved battle alone.
 */
export function evaluateCombat2DEscape(input: Combat2DEscapeInput): Combat2DEscapeResult {
  const escapedMobileFleet = emptyFleetCounts();
  let defMobileShips = 0;
  let atkValue = 0;
  const safeAegisB = Math.max(0, Number.isFinite(input.aegis?.B?.maxShield) ? (input.aegis?.B?.maxShield ?? 0) : 0);
  let defLineValue = safeAegisB * COMBAT2D_SCALE_CAPS.aegisValuePerHp;
  const availFuel = Number.isFinite(input.availableFuel) ? Math.max(0, input.availableFuel) : 0;
  const reqFuel = Number.isFinite(input.requiredFuel) ? Math.max(0, input.requiredFuel) : 0;

  for (const a of input.attackers) atkValue += stackEconomicValue(a, false);
  for (const d of input.defenders) {
    defLineValue += stackEconomicValue(d, true);
    for (const type of SHIP_TYPE_ORDER) {
      if (DEFAULT_SHIP_BLUEPRINTS[type].isGround) continue;
      const n = Math.max(0, Math.floor(d.counts[type]));
      if (n <= 0) continue;
      defMobileShips += n;
      escapedMobileFleet[type] += n;
    }
  }

  const base = (reason: Combat2DEscapeReason): Combat2DEscapeResult => ({
    escaped: false,
    reason,
    fuelSpent: 0,
    attackerValue: Math.round(atkValue),
    defenderLineValue: Math.round(defLineValue),
    escapedMobileFleet: emptyFleetCounts(),
  });

  if (!input.escapeAllowed) return base('POSTURE_HOLD');
  if (defMobileShips < COMBAT2D_SCALE_CAPS.escapeMinCombatShips) return base('BELOW_MIN_SHIPS');
  if (input.availableFuel < 0 || input.requiredFuel < 0 || availFuel < reqFuel) return base('NO_FUEL');
  if (atkValue < defLineValue * COMBAT2D_SCALE_CAPS.escapeRatio * (1 - 1e-9)) return base('UNDER_RATIO');

  // Dry-run standing battle (with defender retreatThreshold forced to 1 so we test standing wipe)
  const dryStacks: FleetStackInput[] = [
    ...input.attackers,
    ...input.defenders.map((d) => ({ ...d, retreatThreshold: 1 as const })),
  ];
  const drySim = runCombatSim(
    createCombatSim({
      stacks: dryStacks,
      aegis: input.aegis,
      seed: input.seed ?? 1337,
      recordEvents: false,
    }),
  );
  const dryGrade = resolveCombat2DGrade(drySim, summarizeCombatSim(drySim));
  if (dryGrade.grade !== 'DECISIVE') return base('NOT_DECISIVE');

  return {
    escaped: true,
    reason: 'ESCAPED',
    fuelSpent: reqFuel,
    attackerValue: Math.round(atkValue),
    defenderLineValue: Math.round(defLineValue),
    escapedMobileFleet,
  };
}
