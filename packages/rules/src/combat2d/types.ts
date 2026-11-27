/**
 * Pure simulation types for Astera Online's real-time 2D physical combat core.
 * Zero DOM, zero React, zero Canvas, zero particle/emoji presentation state (MP-05).
 */

import type { HpDamageLot } from '../radiationHp.js';
import type { GroundHullId, PhysicalHullId } from '../types.js';

export type TeamId = 'A' | 'B';

/** The catalogue's ids, not a second list (step 2.1b-3): the eight physical warships… */
export type MobileShipTypeId = PhysicalHullId;
/** …and the three ground guns. */
export type GroundTurretTypeId = GroundHullId;

export type ShipTypeId = MobileShipTypeId | GroundTurretTypeId;

export type TargetingRule =
  | 'NEAREST'
  | 'HEAVIEST'
  | 'BACKLINE'
  | 'DENSEST'
  | 'INJURED_ALLY'
  | 'SHIELD_ARMOR';

export type MobilityBehavior = 'CHARGE' | 'HOLD_RANGE' | 'FLANK' | 'SUPPORT';

export type ProjectileStyle = 'PLASMA' | 'RAIL' | 'DAGGER' | 'PULSE' | 'MORTAR' | 'VORTEX' | 'EMP';

export type FormationDepth = 'FRONT' | 'MID' | 'BACK';
export type FormationLane = 'TOP' | 'CENTER' | 'BOTTOM' | 'SPLIT';
export type FormationPresetId =
  | 'STANDARD'
  | 'CENTER_FORTRESS'
  | 'WING_PINCER'
  | 'TOP_HOOK'
  | 'BACK_GUARD';

export type RetreatThreshold = 0.25 | 0.5 | 1;

export interface TacticalSlot {
  depth: FormationDepth;
  lane: FormationLane;
}

export type FleetCounts = Record<ShipTypeId, number>;

export interface ResourceCost {
  alloy: number;
  crystal: number;
  deuterium: number;
  /** Unified Astera economic value: A + 2C + 32D (100p = 1,000 value). */
  value: number;
}

export interface ShipEconomyMeta {
  alloy: number;
  crystal: number;
  deuterium: number;
  shipyardLevel: number;
}

export interface ShipBlueprint {
  id: ShipTypeId;
  /** A Swarm drone: one small body of a crowd (targeting and spawn spacing treat it so). */
  drone: boolean;
  radius: number;
  /** Stationary planetary defense turret (speed=0, Vortex-immune, never retreats, 70% free salvage). */
  isGround?: boolean;
  defense: {
    maxHp: number;
    maxShield: number;
    shieldArcDeg: number;
    armor: number;
    tauntRadius: number;
    /** Optional anti-stealth detection radius without forcing Taunt (used by THORN flak turret). */
    stealthRadarRadius?: number;
  };
  weapon: {
    damage: number;
    cooldown: number;
    burst: number;
    burstSpacing: number;
    range: number;
    minOptimalRange: number;
    firstStrikeMult: number;
    splashRadius: number;
    splashFalloff: number;
    vortexRadius: number;
    vortexDuration: number;
    vortexPull: number;
    vortexSlow: number;
    empRadius: number;
    empShieldBurn: number;
    empArmorBreakFrac: number;
    empDuration: number;
    empJamDuration: number;
    projectileSpeed: number;
    projectileStyle: ProjectileStyle;
  };
  mobility: {
    speed: number;
    turnRate: number;
    behavior: MobilityBehavior;
    stealthFlank: boolean;
  };
  support: {
    healAmount: number;
    shieldRestore: number;
    maxEnergy: number;
    range: number;
    cooldown: number;
  } | null;
  targeting: TargetingRule;
}

export interface FleetStackInput {
  team: TeamId;
  ownerId: string;
  stackId: string;
  counts: FleetCounts;
  retreatThreshold: RetreatThreshold;
  /**
   * The stack's wounded ships, ship by ship, as the live season stores them. Every lot must be
   * able to fight (`shipCanFight`): the caller leaves the rest home with `partitionCombatFleet`.
   */
  wounds: readonly HpDamageLot[];
}

export interface AegisInput {
  maxShield: number;
}

export interface CombatSimConfig {
  stacks: readonly FleetStackInput[];
  /** Each side's formation, chosen by its leader (its first stack); supporters take their seats in it. Default STANDARD. */
  formations?: Partial<Record<TeamId, FormationPresetId>>;
  aegis?: Partial<Record<TeamId, AegisInput>>;
  /** Set true when capturing replay/presentation events; false skips allocation for headless speed. */
  recordEvents?: boolean;
  /** Optional custom tick limit (defaults to 2700 normal / 3600 large battle). */
  maxTicks?: number;
}

export interface StackRuntime {
  stackIdx: number;
  team: TeamId;
  ownerId: string;
  stackId: string;
  retreatThreshold: RetreatThreshold;
  initialValue: number;
  retreating: boolean;
  retreatTriggeredSec: number | null;
}

export interface SimShip {
  idx: number;
  id: string;
  team: TeamId;
  ownerId: string;
  stackId: string;
  stackIdx: number;
  /** Canonical team-local deterministic spawn index (0..N-1 within team) for zero-bias tie-breaking. */
  localOrder: number;
  type: ShipTypeId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  initialHp: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  supportEnergy: number;
  maxSupportEnergy: number;
  alive: boolean;
  escaped: boolean;
  isRetreating: boolean;
  retreatSpool: number;
  stealthed: boolean;
  armorBreakTimer: number;
  armorBreakFrac: number;
  jamTimer: number;
  vortexSlowActive: number;
  fireCooldown: number;
  supportCooldown: number;
  burstRemaining: number;
  burstTimer: number;
  firstStrikeReady: boolean;
  burstIsCrit: boolean;
  flankWing: -1 | 0 | 1;
  flankCommitted: boolean;
  targetIdx: number;
  healTargetIdx: number;
  damageDealt: number;
  damageTaken: number;
  shieldAbsorbed: number;
  shieldBypassed: number;
  armorBlocked: number;
  overkillWasted: number;
  critCount: number;
  splashHits: number;
  healingDone: number;
  empShieldBurned: number;
  empDebuffsApplied: number;
  vortexControlSec: number;
  kills: number;
}

export interface SimProjectile {
  id: string;
  team: TeamId;
  ownerId: string;
  stackId: string;
  sourceIdx: number;
  sourceType: ShipTypeId;
  targetIdx: number;
  /** When set, projectile is fired directly at an intact enemy Aegis dome surface. */
  targetAegisTeam?: TeamId | null;
  style: ProjectileStyle;
  isCrit: boolean;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
  damage: number;
  splashRadius: number;
  splashFalloff: number;
  vortexRadius: number;
  vortexDuration: number;
  vortexPull: number;
  vortexSlow: number;
  empRadius: number;
  empShieldBurn: number;
  empArmorBreakFrac: number;
  empDuration: number;
  empJamDuration: number;
}

export interface SimVortexZone {
  id: string;
  team: TeamId;
  sourceIdx: number;
  x: number;
  y: number;
  radius: number;
  pullStrength: number;
  slowFactor: number;
  life: number;
  maxLife: number;
}

export interface SimAegisState {
  maxShield: number;
  shield: number;
  absorbed: number;
  empBurned: number;
}

export type SimEvent =
  | { tick: number; kind: 'FIRE'; team: TeamId; sourceIdx: number; targetIdx: number; style: ProjectileStyle; isCrit: boolean; flightTicks: number; x: number; y: number; tx: number; ty: number }
  | { tick: number; kind: 'HIT'; team: TeamId; sourceIdx: number; targetIdx: number; shieldHit: number; hullHit: number; armorBlocked: number; bypassedShield: boolean; isCrit: boolean }
  | { tick: number; kind: 'SHIELD_BREAK'; team: TeamId; targetIdx: number; x: number; y: number }
  | { tick: number; kind: 'AEGIS_HIT'; team: TeamId; absorbed: number; isEmp: boolean; remaining: number }
  | { tick: number; kind: 'AEGIS_BREAK'; team: TeamId }
  | { tick: number; kind: 'HEAL'; team: TeamId; healerIdx: number; targetIdx: number; hpAdded: number; shieldAdded: number }
  | { tick: number; kind: 'EMP'; team: TeamId; sourceIdx: number; x: number; y: number; radius: number }
  | { tick: number; kind: 'VORTEX'; team: TeamId; sourceIdx: number; x: number; y: number; radius: number }
  | { tick: number; kind: 'REVEAL'; team: TeamId; shipIdx: number }
  | { tick: number; kind: 'RETREAT_TRIGGER'; team: TeamId; stackId: string; threshold: RetreatThreshold }
  | { tick: number; kind: 'ESCAPE'; team: TeamId; shipIdx: number; x: number; y: number }
  | { tick: number; kind: 'DEATH'; team: TeamId; shipIdx: number; killerIdx: number; x: number; y: number }
  | { tick: number; kind: 'OVERHEAT_START'; tickStarted: number };

export interface PendingShot {
  sourceIdx: number;
  targetIdx: number;
  targetAegisTeam?: TeamId | null;
  overrideTargetX?: number;
  overrideTargetY?: number;
  isCrit: boolean;
  bp: ShipBlueprint;
}

export interface PendingHeal {
  healerIdx: number;
  targetIdx: number;
  hpCap: number;
  shieldCap: number;
}

export interface SpatialGridData {
  cellSize: number;
  invCell: number;
  cols: number;
  rows: number;
  heads: Int32Array;
  next: Int32Array;
}

/**
 * Per-simulation scratch context: ZERO module-level mutable state (fixes B1!).
 */
export interface SimContext {
  capacity: number;
  grid: SpatialGridData;
  pullX: Float64Array;
  pullY: Float64Array;
  dispX: Float64Array;
  dispY: Float64Array;
  nextVx: Float64Array;
  nextVy: Float64Array;
  nextAngle: Float64Array;
  incomingDmg: Float64Array;
  incomingEmp: Int32Array;
  coveredVortex: Uint8Array;
  allowedBackline: Uint8Array;
  guardedByTaunt: Uint8Array;
  taunterSatDistSq: Float64Array;
  bomberScore: Float64Array;
  vortexScore: Float64Array;
  empScore: Float64Array;
  pendingDeath: Uint8Array;
  pendingKiller: Int32Array;
  pendingHeals: PendingHeal[];
  pendingShots: PendingShot[];
  pendingEscapes: number[];
  pendingReveals: number[];
}

export interface CombatSimState {
  /** Each side's formation (`CombatSimConfig.formations`). */
  formations: Record<TeamId, FormationPresetId>;
  tick: number;
  maxTicks: number;
  firstShotTick: number | null;
  overheatStarted: boolean;
  timedOut: boolean;
  finished: boolean;
  winner: TeamId | 'DRAW' | null;
  arenaWidth: number;
  arenaHeight: number;
  arenaScale: number;
  recordEvents: boolean;
  nextId: number;
  stacks: StackRuntime[];
  ships: SimShip[];
  projectiles: SimProjectile[];
  vortexZones: SimVortexZone[];
  aegis: Record<TeamId, SimAegisState>;
  events: SimEvent[];
  ctx: SimContext;
}

export interface TypeBreakdown {
  type: ShipTypeId;
  initial: number;
  survived: number;
  escaped: number;
  destroyed: number;
  kills: number;
  damageDealt: number;
  damageTaken: number;
  shieldAbsorbed: number;
  shieldBypassed: number;
  armorBlocked: number;
  overkillWasted: number;
  healingDone: number;
  empShieldBurned: number;
  vortexControlSec: number;
}

export interface StackSummary {
  stackId: string;
  ownerId: string;
  team: TeamId;
  unitsInitial: number;
  unitsSurvived: number;
  unitsEscaped: number;
  unitsDestroyed: number;
  valueInitial: number;
  valueSurvived: number;
  valueLost: number;
  retreatTriggeredSec: number | null;
}

export interface TeamSummary {
  team: TeamId;
  unitsInitial: number;
  unitsSurvived: number;
  unitsEscaped: number;
  unitsDestroyed: number;
  valueInitial: number;
  valueSurvived: number;
  valueLost: number;
  resourcesInitial: ResourceCost;
  resourcesLost: ResourceCost;
  aegisMaxShield: number;
  aegisRemaining: number;
  aegisAbsorbed: number;
  aegisEmpBurned: number;
  /** Free 70% post-battle rebuild salvage for destroyed ground turrets (Astera `defenceSalvage`). */
  defenceSalvage: Record<GroundTurretTypeId, number>;
  byType: Record<ShipTypeId, TypeBreakdown>;
}

export interface CombatSimSummary {
  winner: TeamId | 'DRAW';
  ticks: number;
  durationSec: number;
  firstShotSec: number | null;
  timedOut: boolean;
  overheatTriggered: boolean;
  teams: Record<TeamId, TeamSummary>;
  byStack: Record<string, StackSummary>;
}
