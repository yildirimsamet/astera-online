import type { BaseDoc } from './doc.js';
import type { StoredResource } from './settle.js';
import { V2_WALLS_ENABLED } from './flags.js';

/**
 * THE RESEARCH TREE (docs/arastirma-agaci-plani-2026-12-06.md). A common trunk, then two branches (Attack, Defence)
 * that open once the trunk holds 4 levels. Every node has levels; inside a chain the next node opens when the one
 * before it is at level 2; a branch tip needs 15 of the branch's levels (Attack 25, Defence 22 since SCRAMBLE went,
 * owner 2026-12-16). The Research Lab runs one job at a time,
 * ships and nodes alike. Effects are read from here only: `nodeLevel` and `nodeEffect`.
 */
export type TreeBranch = 'TRUNK' | 'ATTACK' | 'DEFENCE';

export const TREE_NODE_IDS = [
  'ORE_YIELD', 'WIDE_STORES', 'BUILD_DRONES',
  'THRUSTERS', 'FUEL_CYCLE', 'FAST_PROBE', 'SHIP_GUNS', 'HULL_PLATE', 'WIDE_HOLD', 'FIELD_REPAIR', 'SIEGE_MASTER',
  'HARD_BUILDINGS', 'BARRIER_POWER', 'TURRET_FIRE', 'TRAP_CHARGE', 'EARLY_WARNING', 'BURIED_VAULTS', 'FORTRESS_SHIELD',
] as const;

export type TreeNodeId = (typeof TREE_NODE_IDS)[number];

/** Research not offered nor started while what it raises is hidden: Barrier Power hardens only walls (`flags.ts`). */
export const V2_HIDDEN_TREE_NODES: ReadonlySet<TreeNodeId> = new Set<TreeNodeId>(V2_WALLS_ENABLED ? [] : ['BARRIER_POWER']);

/** Node levels by id: the document's whole research state. A missing node is level 0. */
export type TreeLevels = Partial<Record<TreeNodeId, number>>;

export interface TreeNodeSpec {
  readonly id: TreeNodeId;
  readonly branch: TreeBranch;
  /** 0 for the trunk, else the place in the chain (1, 2, 3); decides price, time and lab gate. */
  readonly row: 0 | 1 | 2 | 3;
  /** The node before this one in its chain (needs level 2); null for a chain's first node, the trunk and tips. */
  readonly prereq: TreeNodeId | null;
  readonly tip: boolean;
  /** The effect at level 1, 2, ...; its length is the node's last level. */
  readonly effect: readonly number[];
}

const node = (id: TreeNodeId, branch: TreeBranch, row: 0 | 1 | 2 | 3, prereq: TreeNodeId | null, effect: readonly number[]): TreeNodeSpec =>
  ({ id, branch, row, prereq, tip: false, effect });
const tip = (id: TreeNodeId, branch: TreeBranch): TreeNodeSpec => ({ id, branch, row: 0, prereq: null, tip: true, effect: id === 'FORTRESS_SHIELD' ? [20] : [1] });

const PCT_A = [4, 7, 9, 10] as const;
const PCT_B = [8, 14, 18, 20] as const;

export const TREE_NODES: readonly TreeNodeSpec[] = [
  node('ORE_YIELD', 'TRUNK', 0, null, [6, 10, 13, 15]),
  node('WIDE_STORES', 'TRUNK', 0, null, [8, 14, 18, 20]),
  node('BUILD_DRONES', 'TRUNK', 0, null, [6, 10, 13, 15]),
  node('THRUSTERS', 'ATTACK', 1, null, PCT_B),
  node('FUEL_CYCLE', 'ATTACK', 2, 'THRUSTERS', PCT_B),
  node('FAST_PROBE', 'ATTACK', 3, 'FUEL_CYCLE', [15, 25, 35]),
  node('SHIP_GUNS', 'ATTACK', 1, null, PCT_A),
  node('HULL_PLATE', 'ATTACK', 2, 'SHIP_GUNS', PCT_A),
  node('WIDE_HOLD', 'ATTACK', 1, null, [5, 8, 10]),
  // What the raid's free capsule heals a second, whole (2 % without it, `capsuleHeal`), owner 2026-12-24.
  node('FIELD_REPAIR', 'ATTACK', 2, 'WIDE_HOLD', [3, 4, 5]),
  tip('SIEGE_MASTER', 'ATTACK'),
  node('HARD_BUILDINGS', 'DEFENCE', 1, null, PCT_A),
  node('BARRIER_POWER', 'DEFENCE', 2, 'HARD_BUILDINGS', PCT_B),
  node('TURRET_FIRE', 'DEFENCE', 1, null, PCT_A),
  node('TRAP_CHARGE', 'DEFENCE', 2, 'TURRET_FIRE', PCT_B),
  node('EARLY_WARNING', 'DEFENCE', 1, null, [1, 2, 3]),
  node('BURIED_VAULTS', 'DEFENCE', 2, 'EARLY_WARNING', [5, 10, 15]),
  tip('FORTRESS_SHIELD', 'DEFENCE'),
];

const BY_ID: Readonly<Record<TreeNodeId, TreeNodeSpec>> = Object.fromEntries(TREE_NODES.map((n) => [n.id, n])) as Record<TreeNodeId, TreeNodeSpec>;

export const treeNodeSpec = (id: TreeNodeId): TreeNodeSpec => BY_ID[id];
export const isTreeNodeId = (v: string): v is TreeNodeId => Object.hasOwn(BY_ID, v);
export const treeNodeMaxLevel = (id: TreeNodeId): number => BY_ID[id].effect.length;

/** Trunk levels that open the branches, and a tip's cost in branch levels. */
export const BRANCH_OPENS_AT = 4;
export const TIP_NEEDS = 15;
/** A level of node `id` in `tree` (0 when absent). */
export const levelIn = (tree: TreeLevels | undefined, id: TreeNodeId): number => tree?.[id] ?? 0;
export const nodeLevel = (doc: Pick<BaseDoc, 'tree'>, id: TreeNodeId): number => levelIn(doc.tree, id);
/** The effect of `id` at `level`: 0 at level 0, the last level's beyond the cap. */
export function nodeEffect(id: TreeNodeId, level: number): number {
  const table = BY_ID[id].effect;
  return level <= 0 ? 0 : table[Math.min(level, table.length) - 1]!;
}
const effectIn = (tree: TreeLevels | undefined, id: TreeNodeId): number => nodeEffect(id, levelIn(tree, id));

/** Levels held in a branch (tips excluded: they are what the levels buy). */
export const branchLevels = (tree: TreeLevels | undefined, branch: TreeBranch): number =>
  TREE_NODES.reduce((n, s) => (s.branch === branch && !s.tip ? n + levelIn(tree, s.id) : n), 0);

const LEVEL_COST = [25_000, 90_000, 260_000, 650_000] as const;
const LEVEL_HOURS = [2, 6, 14, 30] as const;
/** Row multipliers in tenths: 1 / 1 / 1.4 / 1.8, kept whole so every price and time is an exact integer. */
const ROW_TENTHS = [10, 10, 14, 18] as const;
const ROW_GATE = [1, 3, 5, 7] as const;
const TIP_COST = { cost: 1_500_000, seconds: 72 * 3600, lab: 8 } as const;

export const treeResource = (branch: TreeBranch): StoredResource => branch === 'ATTACK' ? 'CRYSTAL' : 'ALLOY';

/** What researching `level` of `id` costs, takes and asks of the Research Lab. */
export function nodeCost(id: TreeNodeId, level: number): { cost: number; resource: StoredResource; seconds: number; lab: number } {
  const spec = BY_ID[id];
  const resource = treeResource(spec.branch);
  if (spec.tip) return { ...TIP_COST, resource };
  const i = Math.min(Math.max(level, 1), 4) - 1;
  const tenths = ROW_TENTHS[spec.row];
  return { cost: LEVEL_COST[i]! * tenths / 10, resource, seconds: LEVEL_HOURS[i]! * 360 * tenths, lab: ROW_GATE[spec.row] + level - 1 };
}

/** Raid fleet speed multiplier from THRUSTERS: flight time shrinks by the level's percent (1 when absent). */
export const raidSpeedMult = (tree?: TreeLevels): number => 100 / (100 - effectIn(tree, 'THRUSTERS'));

/** Raid fuel cost after FUEL_CYCLE (rounded up to keep non-zero hops positive). */
export const raidFuelCost = (plainFuel: number, tree?: TreeLevels): number => {
  const pct = effectIn(tree, 'FUEL_CYCLE');
  return pct === 0 ? plainFuel : Math.ceil((plainFuel * (100 - pct)) / 100);
};

/** WIDE_HOLD: raid loot paid on top by the house, floored. */
export function applyWideHold(loot: Record<StoredResource, number>, tree?: TreeLevels): Record<StoredResource, number> {
  const pct = effectIn(tree, 'WIDE_HOLD');
  if (pct === 0) return loot;
  return {
    ALLOY: Math.floor((loot.ALLOY * (100 + pct)) / 100),
    CRYSTAL: Math.floor((loot.CRYSTAL * (100 + pct)) / 100),
    DEUTERIUM: Math.floor((loot.DEUTERIUM * (100 + pct)) / 100),
  };
}

/** Probe speed multiplier from FAST_PROBE (1 when absent). */
export const probeSpeedMult = (tree?: TreeLevels): number => 1 + effectIn(tree, 'FAST_PROBE') / 100;

/** Extra radar warning lead in minutes from EARLY_WARNING (0 when absent). */
export const earlyWarningMinutes = (tree?: TreeLevels): number => effectIn(tree, 'EARLY_WARNING');
/** The most lead EARLY_WARNING can ever give (its last level). */
export const EARLY_WARNING_MAX_MINUTES = nodeEffect('EARLY_WARNING', treeNodeMaxLevel('EARLY_WARNING'));

/** Collector output after ORE_YIELD. */
export const oreYield = (perHour: number, tree?: TreeLevels): number => {
  const pct = effectIn(tree, 'ORE_YIELD');
  return perHour > 0 && pct > 0 ? Math.round((perHour * (100 + pct)) / 100) : perHour;
};
/** Storage after WIDE_STORES. */
export const wideStores = (capacity: number, tree?: TreeLevels): number => {
  const pct = effectIn(tree, 'WIDE_STORES');
  return capacity > 0 && pct > 0 ? Math.floor((capacity * (100 + pct)) / 100) : capacity;
};
/** Build/upgrade seconds after BUILD_DRONES. */
export const droneSeconds = (seconds: number, tree?: TreeLevels): number => {
  const pct = effectIn(tree, 'BUILD_DRONES');
  return seconds > 0 && pct > 0 ? Math.max(1, Math.floor((seconds * (100 - pct)) / 100)) : seconds;
};
/** The share of a raidable pool BURIED_VAULTS keeps hidden, in percent (0 when absent). */
export const buriedShare = (tree?: TreeLevels): number => effectIn(tree, 'BURIED_VAULTS');
/** Extra Capsule Lab slots from SIEGE_MASTER. */
export const extraCapsuleSlots = (tree?: TreeLevels): number => effectIn(tree, 'SIEGE_MASTER');

/**
 * Battle boosts, whole percents. The base's own (defender) boosts: buildingHp (HARD_BUILDINGS, every building but
 * walls), wallHp (BARRIER_POWER, walls and gates), turretDmg (TURRET_FIRE), trapDmg (TRAP_CHARGE), shieldPct
 * (FORTRESS_SHIELD: buildings take that much less damage for 30 s from the first hit on one).
 * The raider's own: shipDmg (SHIP_GUNS) and shipHp (HULL_PLATE) on the fleet it sends. The defender's same two nodes
 * raise its home fleet, on the field: homeDmg and homeHp (owner 2026-12-24; before v4.4 only the raider's counted).
 * fieldMend (FIELD_REPAIR) is no raise but the percent a second the raider's free capsule heals (`capsuleHeal`).
 */
export interface SiegeBoosts {
  buildingHp?: number;
  wallHp?: number;
  turretDmg?: number;
  trapDmg?: number;
  shieldPct?: number;
  shipDmg?: number;
  shipHp?: number;
  homeDmg?: number;
  homeHp?: number;
  fieldMend?: number;
}

/** Hit points raised by a whole percent, rounded half up in integers (unchanged when there is no boost). */
export const raisedHp = (hp: number, pct: number | undefined): number =>
  pct === undefined ? hp : Math.floor((hp * (100 + pct) + 50) / 100);
/** A damage figure raised by a whole percent (unchanged when there is no boost). */
export const raisedBy = (value: number, pct: number | undefined): number => (pct === undefined ? value : (value * (100 + pct)) / 100);
/**
 * Battle ticks FORTRESS_SHIELD lasts: 30 s from the first hit on a building (`SiegeState.shieldFrom`). Counted from the
 * battle's start, the field used most or all of it up before the fleet reached the base (audit 2026-12-24).
 */
export const FORTRESS_SHIELD_TICKS = 30 * 30;

type DefenderBoost = 'buildingHp' | 'wallHp' | 'turretDmg' | 'trapDmg' | 'shieldPct';
type FleetBoost = 'shipDmg' | 'shipHp' | 'fieldMend';
const DEFENDER_BOOSTS: readonly (readonly [DefenderBoost, TreeNodeId])[] = [
  ['buildingHp', 'HARD_BUILDINGS'], ['wallHp', 'BARRIER_POWER'], ['turretDmg', 'TURRET_FIRE'], ['trapDmg', 'TRAP_CHARGE'], ['shieldPct', 'FORTRESS_SHIELD'],
];
const FLEET_BOOSTS: readonly (readonly [FleetBoost, TreeNodeId])[] = [['shipDmg', 'SHIP_GUNS'], ['shipHp', 'HULL_PLATE'], ['fieldMend', 'FIELD_REPAIR']];
const HOME_BOOSTS: readonly (readonly ['homeDmg' | 'homeHp', TreeNodeId])[] = [['homeDmg', 'SHIP_GUNS'], ['homeHp', 'HULL_PLATE']];

function collect(tree: TreeLevels | undefined, table: readonly (readonly [keyof SiegeBoosts, TreeNodeId])[]): SiegeBoosts {
  const out: SiegeBoosts = {};
  for (const [key, id] of table) {
    const pct = effectIn(tree, id);
    if (pct > 0) out[key] = pct;
  }
  return out;
}

/** Every boost this base's tree gives; `shipDmg` and `shipHp` are its own ships', wherever they fight. */
export function siegeBoosts(doc: Pick<BaseDoc, 'tree'>): SiegeBoosts | undefined {
  const out: SiegeBoosts = { ...collect(doc.tree, DEFENDER_BOOSTS), ...collect(doc.tree, FLEET_BOOSTS) };
  return Object.keys(out).length > 0 ? out : undefined;
}

/** A fight's boosts: the base's and the home fleet's from the defender's tree, the raiding fleet's from the attacker's. */
export function battleBoosts(attacker: Pick<BaseDoc, 'tree'>, defender: Pick<BaseDoc, 'tree'>): SiegeBoosts | undefined {
  const out: SiegeBoosts = { ...collect(defender.tree, DEFENDER_BOOSTS), ...collect(defender.tree, HOME_BOOSTS), ...collect(attacker.tree, FLEET_BOOSTS) };
  return Object.keys(out).length > 0 ? out : undefined;
}
