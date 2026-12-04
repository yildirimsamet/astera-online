import type { BaseDoc } from './doc.js';
import type { StoredResource } from './settle.js';

/**
 * SPECIALISATION TREE (G2): 4 branches × 4 steps in the Research Lab. Open to everyone — the
 * single research slot and step prices make the commander choose. No lock-outs, no reset.
 */
export type TechBranch = 'PRODUCER' | 'RAIDER' | 'DEFENDER' | 'SCOUT';

export const TECH_BRANCHES: readonly TechBranch[] = ['PRODUCER', 'RAIDER', 'DEFENDER', 'SCOUT'];

export const TECH_IDS = [
  'RICH_HEARTHS', 'DEEP_VAULTS', 'MASTER_DRONES', 'SERIAL_YARD',
  'TUNED_ENGINES', 'FUEL_RECOVERY', 'WIDE_HOLD', 'FIELD_REPAIR',
  'ARMOURED_GUNS', 'HARD_WALLS', 'SWIFT_TAKEOFF', 'BURIED_VAULTS',
  'FAST_PROBE', 'EARLY_WARNING', 'FOG', 'KEEN_EYE',
] as const;

export type TechId = (typeof TECH_IDS)[number];

export interface TechSpec {
  readonly id: TechId;
  readonly branch: TechBranch;
  readonly step: 1 | 2 | 3 | 4;
  readonly cost: number;
  readonly resource: StoredResource;
  readonly seconds: number;
  readonly lab: number;
  readonly requires: TechId | null;
}

/** Effect constants for the 16 specialisation techs, shared by rules, server and web copy. */
export const TECH_EFFECT = {
  RICH_HEARTHS_PCT: 10,
  DEEP_VAULTS_PCT: 15,
  MASTER_DRONES_PCT: 10,
  SERIAL_YARD_PCT: 15,
  TUNED_ENGINES_PCT: 10,
  FUEL_RECOVERY_PCT: 20,
  WIDE_HOLD_PCT: 10,
  FIELD_REPAIR_MEND: 0.35,
  ARMOURED_GUNS_PCT: 10,
  HARD_WALLS_PCT: 15,
  SWIFT_TAKEOFF_TICKS: 21,
  BURIED_VAULTS_PCT: 15,
  FAST_PROBE_PCT: 50,
  EARLY_WARNING_MINUTES: 2,
  FOG_SHIP_STEP: 5,
} as const;

const STEP_COST = {
  1: { cost: 20_000, seconds: 2 * 3600, lab: 1 },
  2: { cost: 100_000, seconds: 8 * 3600, lab: 2 },
  3: { cost: 350_000, seconds: 20 * 3600, lab: 4 },
  4: { cost: 1_200_000, seconds: 48 * 3600, lab: 6 },
} as const;

const branchResource = (branch: TechBranch): StoredResource =>
  branch === 'PRODUCER' || branch === 'DEFENDER' ? 'ALLOY' : 'CRYSTAL';

const row = (id: TechId, branch: TechBranch, step: 1 | 2 | 3 | 4, requires: TechId | null): TechSpec => ({
  id, branch, step, ...STEP_COST[step], resource: branchResource(branch), requires,
});

export const TECHS: readonly TechSpec[] = [
  row('RICH_HEARTHS', 'PRODUCER', 1, null),
  row('DEEP_VAULTS', 'PRODUCER', 2, 'RICH_HEARTHS'),
  row('MASTER_DRONES', 'PRODUCER', 3, 'DEEP_VAULTS'),
  row('SERIAL_YARD', 'PRODUCER', 4, 'MASTER_DRONES'),
  row('TUNED_ENGINES', 'RAIDER', 1, null),
  row('FUEL_RECOVERY', 'RAIDER', 2, 'TUNED_ENGINES'),
  row('WIDE_HOLD', 'RAIDER', 3, 'FUEL_RECOVERY'),
  row('FIELD_REPAIR', 'RAIDER', 4, 'WIDE_HOLD'),
  row('ARMOURED_GUNS', 'DEFENDER', 1, null),
  row('HARD_WALLS', 'DEFENDER', 2, 'ARMOURED_GUNS'),
  row('SWIFT_TAKEOFF', 'DEFENDER', 3, 'HARD_WALLS'),
  row('BURIED_VAULTS', 'DEFENDER', 4, 'SWIFT_TAKEOFF'),
  row('FAST_PROBE', 'SCOUT', 1, null),
  row('EARLY_WARNING', 'SCOUT', 2, 'FAST_PROBE'),
  row('FOG', 'SCOUT', 3, 'EARLY_WARNING'),
  row('KEEN_EYE', 'SCOUT', 4, 'FOG'),
];

const BY_ID: Readonly<Record<TechId, TechSpec>> = Object.fromEntries(TECHS.map((t) => [t.id, t])) as Record<TechId, TechSpec>;

export const techSpec = (id: TechId): TechSpec => BY_ID[id];
export const isTechId = (v: string): v is TechId => Object.hasOwn(BY_ID, v);
export const hasTechId = (techs: readonly TechId[] | undefined, id: TechId): boolean => techs?.includes(id) ?? false;
export const hasTech = (doc: Pick<BaseDoc, 'techs'>, id: TechId): boolean => hasTechId(doc.techs, id);

/** Raid fleet speed multiplier from TUNED_ENGINES (1 when absent). */
export const raidSpeedMult = (techs?: readonly TechId[]): number =>
  hasTechId(techs, 'TUNED_ENGINES') ? 1 + TECH_EFFECT.TUNED_ENGINES_PCT / 100 : 1;

/** Raid fuel cost after FUEL_RECOVERY (−20 %, rounded up to keep non-zero hops positive). */
export const raidFuelCost = (plainFuel: number, techs?: readonly TechId[]): number =>
  hasTechId(techs, 'FUEL_RECOVERY') ? Math.ceil((plainFuel * (100 - TECH_EFFECT.FUEL_RECOVERY_PCT)) / 100) : plainFuel;

/** WIDE_HOLD: +10 % raid loot paid on top by the house, floored. */
export const applyWideHold = (loot: Record<StoredResource, number>, techs?: readonly TechId[]): Record<StoredResource, number> =>
  hasTechId(techs, 'WIDE_HOLD')
    ? {
      ALLOY: Math.floor((loot.ALLOY * (100 + TECH_EFFECT.WIDE_HOLD_PCT)) / 100),
      CRYSTAL: Math.floor((loot.CRYSTAL * (100 + TECH_EFFECT.WIDE_HOLD_PCT)) / 100),
      DEUTERIUM: Math.floor((loot.DEUTERIUM * (100 + TECH_EFFECT.WIDE_HOLD_PCT)) / 100),
    }
    : loot;

/** Probe speed multiplier from FAST_PROBE (1.5 when researched, else 1). */
export const probeSpeedMult = (techs?: readonly TechId[]): number =>
  hasTechId(techs, 'FAST_PROBE') ? 1 + TECH_EFFECT.FAST_PROBE_PCT / 100 : 1;

/** Extra radar warning lead in minutes from EARLY_WARNING (2 when researched, else 0). */
export const earlyWarningMinutes = (techs?: readonly TechId[]): number =>
  hasTechId(techs, 'EARLY_WARNING') ? TECH_EFFECT.EARLY_WARNING_MINUTES : 0;

/** Defender battle boosts derived from DEFENDER branch techs, for the siege snapshot. */
export interface SiegeBoosts {
  gunHp?: number;
  wallHp?: number;
  takeoffTicks?: number;
}

export function siegeBoosts(doc: Pick<BaseDoc, 'techs'>): SiegeBoosts | undefined {
  const out: SiegeBoosts = {};
  if (hasTech(doc, 'ARMOURED_GUNS')) out.gunHp = 1 + TECH_EFFECT.ARMOURED_GUNS_PCT / 100;
  if (hasTech(doc, 'HARD_WALLS')) out.wallHp = 1 + TECH_EFFECT.HARD_WALLS_PCT / 100;
  if (hasTech(doc, 'SWIFT_TAKEOFF')) out.takeoffTicks = TECH_EFFECT.SWIFT_TAKEOFF_TICKS;
  return Object.keys(out).length > 0 ? out : undefined;
}
