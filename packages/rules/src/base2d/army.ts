import { SHIPS, armyCapacity, housingOf, researchStep, shipLevelStats, type ShipType } from './ships.js';
import { repairSpeed } from './asteraBuildings.js';
import { speedUpGems } from './gems.js';
import type { BaseBuildingType } from './grid.js';
import { commandCenterLevel, type BaseState, type StoredResource } from './settle.js';
import { BRANCH_OPENS_AT, TIP_NEEDS, V2_HIDDEN_TREE_NODES, branchLevels, levelIn, nodeCost, treeNodeMaxLevel, treeNodeSpec, type TreeNodeId } from './tech.js';
import { queueRefund, settleCapsules } from './capsules.js';
import type { ArmyShip, BaseDoc } from './doc.js';

/**
 * THE ARMY (plan §3.5, §4.3-7; owner 2026-12-02: wounds persist; 2026-12-04: the Repair Yard mends them). The
 * Shipyard trains one ship after another into the Fleet Hangars' room, paid up front; the Lab
 * raises a type's level (ships already trained rise with it, CoC); raid survivors land with
 * their wounds — up to 20 % mends on landing, more waits for the Repair Yard, which charges that
 * share of the ship's price and time (v1's rule). These functions expect a document already
 * settled to `now` (`settleDoc`; the server's `mutateBase` does it).
 */
/** `paidDeuterium`: the deuterium half of a KM 4+ crystal ship's price (owner 2026-12-09); absent when none was paid. */
export interface TrainingItem { ship: ShipType; paid: number; paidDeuterium?: number; seconds: number; readyAt: number }
export type Researching = { ship: ShipType; toLevel: number; endsAt: number } | { node: TreeNodeId; toLevel: number; endsAt: number };
export interface Repairing { endsAt: number; ships: ArmyShip[] }
interface Done { ok: true; doc: BaseDoc }

/** v1's thresholds: a wound of 20 % or less mends on landing; at 95 % lost a ship cannot fight. */
const AUTO_MEND = 0.2;
export const CANNOT_FIGHT = 0.95;

/** Hit points of one ship (one drone for SWARM) at `level`. */
export const shipMaxHp = (ship: ShipType, level: number): number => shipLevelStats(ship, level).hp;
export const shipCanFight = (s: ArmyShip): boolean => s.hpLost < shipMaxHp(s.ship, s.level) * CANNOT_FIGHT;
export const researchLevel = (doc: BaseDoc, ship: ShipType): number => doc.research[ship] ?? 1;

const builtLevel = (econ: BaseState, type: BaseBuildingType): number =>
  Math.max(0, ...econ.buildings.filter((b) => b.type === type).map((b) => b.level));
const housing = (ships: readonly { ship: ShipType }[]): number => ships.reduce((n, s) => n + SHIPS[s.ship].housing, 0);
/** Room the Fleet Hangars still have: trained, flying, queued and docked ships all live there. */
const armyRoom = (doc: BaseDoc): number =>
  armyCapacity(doc.econ.buildings) - housing(doc.army) - housingOf(doc.away ?? {}) - housing(doc.training) - housing(doc.rebuild ?? []) - housing(doc.repair?.ships ?? []);
const pay = (econ: BaseState, resource: StoredResource, amount: number): BaseState =>
  ({ ...econ, resources: { ...econ.resources, [resource]: econ.resources[resource] - amount } });
/** A ship's price for `count`: its own resource, plus deuterium for a KM 4+ crystal ship; null when the base can't pay. */
function payShips(econ: BaseState, ship: ShipType, each: number, deuterium: number, count: number): BaseState | null {
  const resource = SHIPS[ship].trainResource;
  if (econ.resources[resource] < each * count || econ.resources.DEUTERIUM < deuterium * count) return null;
  return pay(pay(econ, resource, each * count), 'DEUTERIUM', deuterium * count);
}
const deuteriumPaid = (deuterium: number): { paidDeuterium?: number } => deuterium > 0 ? { paidDeuterium: deuterium } : {};

/** Training time in seconds for one `ship` (fast onboarding pace at KM 1: 2s Swarm, 2s Bulwark, 2s Sniper -> ~10s total). */
export const trainSeconds = (ship: ShipType, doc?: Pick<BaseDoc, 'econ'>): number => {
  if (doc && commandCenterLevel(doc.econ) === 1) {
    if (ship === 'SWARM' || ship === 'BULWARK' || ship === 'SNIPER') return 2;
  }
  return SHIPS[ship].trainSeconds;
};

export function trainShips(doc: BaseDoc, ship: ShipType, count: number, now: number): Done | { ok: false; code: 'BAD_COUNT' | 'LOCKED' | 'NO_ROOM' | 'NOT_ENOUGH' } {
  if (!Number.isInteger(count) || count < 1) return { ok: false, code: 'BAD_COUNT' };
  const spec = SHIPS[ship];
  if (builtLevel(doc.econ, 'SHIPYARD') < spec.shipyardLevel) return { ok: false, code: 'LOCKED' };
  if (count * spec.housing > armyRoom(doc)) return { ok: false, code: 'NO_ROOM' };
  const each = spec.trainCost[researchLevel(doc, ship) - 1]!;
  const econ = payShips(doc.econ, ship, each, spec.trainDeuterium, count);
  if (!econ) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ, training: lineUp(doc.training, { ship, paid: each, ...deuteriumPaid(spec.trainDeuterium), seconds: trainSeconds(ship, doc) }, count, now) } };
}

/** `count` of one ship behind whatever the line already builds. */
function lineUp(line: readonly TrainingItem[], item: Omit<TrainingItem, 'readyAt'>, count: number, now: number): TrainingItem[] {
  const out = [...line];
  for (let i = 0; i < count; i++) {
    const start = Math.max(now, out[out.length - 1]?.readyAt ?? now);
    out.push({ ...item, readyAt: start + item.seconds * 1000 });
  }
  return out;
}

/** What a wreck costs to rebuild against a new ship, in price and time (owner 2026-12-03). */
export const REBUILD_SHARE = 0.5;
export const rebuildCost = (doc: BaseDoc, ship: ShipType): number => Math.ceil(SHIPS[ship].trainCost[researchLevel(doc, ship) - 1]! * REBUILD_SHARE);
export const rebuildDeuterium = (ship: ShipType): number => Math.ceil(SHIPS[ship].trainDeuterium * REBUILD_SHARE);
/** Seconds the Repair Yard at `yard` takes to rebuild one wreck. */
const rebuildSeconds = (ship: ShipType, yard: number): number => (SHIPS[ship].trainSeconds * REBUILD_SHARE) / repairSpeed(yard);

/**
 * What rebuilding `wrecks` costs and how long the Repair Yard's line takes at its level (Faz 5 G8: the defence report
 * shows it). The same price and time `rebuildShips` charges.
 */
export function rebuildBill(doc: BaseDoc, wrecks: Partial<Record<ShipType, number>>): { cost: Record<StoredResource, number>; seconds: number } {
  const yard = builtLevel(doc.econ, 'REPAIR_YARD');
  const cost = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  let seconds = 0;
  for (const [ship, n] of Object.entries(wrecks) as [ShipType, number][]) {
    cost[SHIPS[ship].trainResource] += rebuildCost(doc, ship) * n;
    cost.DEUTERIUM += rebuildDeuterium(ship) * n;
    seconds += rebuildSeconds(ship, yard) * n;
  }
  return { cost, seconds };
}

/** The Repair Yard rebuilds ships shot down defending the base, on a line of its own. */
export function rebuildShips(doc: BaseDoc, ship: ShipType, count: number, now: number): Done | { ok: false; code: 'BAD_COUNT' | 'NO_YARD' | 'NO_WRECK' | 'NO_ROOM' | 'NOT_ENOUGH' } {
  if (!Number.isInteger(count) || count < 1) return { ok: false, code: 'BAD_COUNT' };
  const yard = builtLevel(doc.econ, 'REPAIR_YARD');
  if (yard === 0) return { ok: false, code: 'NO_YARD' };
  const left = (doc.wrecks?.[ship] ?? 0) - count;
  if (left < 0) return { ok: false, code: 'NO_WRECK' };
  const spec = SHIPS[ship];
  if (count * spec.housing > armyRoom(doc)) return { ok: false, code: 'NO_ROOM' };
  const each = rebuildCost(doc, ship);
  const deuterium = rebuildDeuterium(ship);
  const econ = payShips(doc.econ, ship, each, deuterium, count);
  if (!econ) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ, wrecks: { ...doc.wrecks, [ship]: left },
    rebuild: lineUp(doc.rebuild ?? [], { ship, paid: each, ...deuteriumPaid(deuterium), seconds: rebuildSeconds(ship, yard) }, count, now) } };
}

/** Take a ship out of the queue: half its price back (owner 2026-12-05), the ones after it start sooner (CoC). */
export function cancelTraining(doc: BaseDoc, index: number, now: number): Done | { ok: false; code: 'NO_SUCH_ITEM' } {
  const item = doc.training[index];
  if (!item) return { ok: false, code: 'NO_SUCH_ITEM' };
  const shift = item.readyAt - Math.max(now, doc.training[index - 1]?.readyAt ?? now);
  const training = doc.training.flatMap((q, i) => i === index ? [] : [i > index ? { ...q, readyAt: q.readyAt - shift } : q]);
  const refunded = pay(pay(doc.econ, SHIPS[item.ship].trainResource, -queueRefund(item.paid)), 'DEUTERIUM', -queueRefund(item.paidDeuterium ?? 0));
  return { ok: true, doc: { ...doc, econ: refunded, training } };
}

export function startResearch(doc: BaseDoc, ship: ShipType, now: number): Done | { ok: false; code: 'NO_LAB' | 'BUSY' | 'MAX_LEVEL' | 'LAB_TOO_LOW' | 'NOT_ENOUGH' } {
  const lab = builtLevel(doc.econ, 'RESEARCH_LAB');
  if (lab === 0) return { ok: false, code: 'NO_LAB' };
  if (doc.researching) return { ok: false, code: 'BUSY' };
  const step = researchStep(ship, researchLevel(doc, ship));
  if (!step) return { ok: false, code: 'MAX_LEVEL' };
  if (lab < step.lab) return { ok: false, code: 'LAB_TOO_LOW' };
  const resource = step.resource;
  if (resource === 'GEMS' || doc.econ.resources[resource] < step.cost || doc.econ.resources.DEUTERIUM < step.deuterium) return { ok: false, code: 'NOT_ENOUGH' };
  const econ = pay(pay(doc.econ, resource, step.cost), 'DEUTERIUM', step.deuterium);
  return { ok: true, doc: { ...doc, econ, researching: { ship, toLevel: step.toLevel, endsAt: now + step.seconds * 1000 } } };
}

/** The next level of a tree node, in the one Research Lab (a ship or a node, one job at a time). */
export function startNodeResearch(doc: BaseDoc, node: TreeNodeId, now: number):
  | Done
  | { ok: false; code: 'LOCKED' | 'NO_LAB' | 'BUSY' | 'MAX_LEVEL' | 'BRANCH_LOCKED' | 'CHAIN_LOCKED' | 'TIP_LOCKED' | 'NOT_ENOUGH' }
  | { ok: false; code: 'LAB_TOO_LOW'; level: number } {
  if (V2_HIDDEN_TREE_NODES.has(node)) return { ok: false, code: 'LOCKED' };
  const lab = builtLevel(doc.econ, 'RESEARCH_LAB');
  if (lab === 0) return { ok: false, code: 'NO_LAB' };
  if (doc.researching) return { ok: false, code: 'BUSY' };
  const spec = treeNodeSpec(node);
  const toLevel = levelIn(doc.tree, node) + 1;
  if (toLevel > treeNodeMaxLevel(node)) return { ok: false, code: 'MAX_LEVEL' };
  if (spec.branch !== 'TRUNK' && branchLevels(doc.tree, 'TRUNK') < BRANCH_OPENS_AT) return { ok: false, code: 'BRANCH_LOCKED' };
  if (spec.prereq !== null && levelIn(doc.tree, spec.prereq) < 2) return { ok: false, code: 'CHAIN_LOCKED' };
  if (spec.tip && branchLevels(doc.tree, spec.branch) < TIP_NEEDS) return { ok: false, code: 'TIP_LOCKED' };
  const price = nodeCost(node, toLevel);
  if (lab < price.lab) return { ok: false, code: 'LAB_TOO_LOW', level: price.lab };
  if (doc.econ.resources[price.resource] < price.cost) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ: pay(doc.econ, price.resource, price.cost), researching: { node, toLevel, endsAt: now + price.seconds * 1000 } } };
}

/** Finish the running ship or node research now for `speedUpGems(ceil(seconds left))`. */
export function finishResearchNow(doc: BaseDoc, now: number):
  | Done
  | { ok: false; code: 'NOT_RESEARCHING' }
  | { ok: false; code: 'NOT_ENOUGH_GEMS'; price: number } {
  const r = doc.researching;
  if (!r || r.endsAt <= now) return { ok: false, code: 'NOT_RESEARCHING' };
  const price = speedUpGems(Math.ceil((r.endsAt - now) / 1000));
  if (doc.econ.gems < price) return { ok: false, code: 'NOT_ENOUGH_GEMS', price };
  const done = settleArmy({ ...doc, econ: { ...doc.econ, gems: doc.econ.gems - price }, researching: { ...r, endsAt: now } }, now);
  return { ok: true, doc: done.tree && Object.keys(done.tree).length > 0 ? { ...done, econ: { ...done.econ, tech: done.tree } } : done };
}

/** Raid survivors come home: wounds up to 20 % mend, heavier ones stay for the Repair Yard. Parts worn out stay off the army. */
export function landFleet(doc: BaseDoc, ships: readonly ArmyShip[]): BaseDoc {
  const landed = ships.map((s): ArmyShip => ({ ship: s.ship, level: s.level, hpLost: s.hpLost <= shipMaxHp(s.ship, s.level) * AUTO_MEND ? 0 : s.hpLost }));
  return { ...doc, army: [...doc.army, ...landed] };
}

/** The Repair Yard takes every wounded ship: its share of the training price and time; out of the army until done. */
export function startRepair(doc: BaseDoc, now: number): Done | { ok: false; code: 'NO_YARD' | 'BUSY' | 'NOTHING_TO_REPAIR' | 'NOT_ENOUGH' } {
  const yard = builtLevel(doc.econ, 'REPAIR_YARD');
  if (yard === 0) return { ok: false, code: 'NO_YARD' };
  if (doc.repair) return { ok: false, code: 'BUSY' };
  const wounded = doc.army.filter((s) => s.hpLost > 0);
  if (wounded.length === 0) return { ok: false, code: 'NOTHING_TO_REPAIR' };
  let econ = doc.econ;
  let seconds = 0;
  for (const s of wounded) {
    const share = Math.min(1, s.hpLost / shipMaxHp(s.ship, s.level));
    const spec = SHIPS[s.ship];
    econ = pay(econ, spec.trainResource, Math.ceil(spec.trainCost[s.level - 1]! * share));
    seconds += spec.trainSeconds * share;
  }
  if (Object.values(econ.resources).some((v) => v < 0)) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ, army: doc.army.filter((s) => s.hpLost === 0), repair: { endsAt: now + Math.ceil(seconds / repairSpeed(yard)) * 1000, ships: wounded } } };
}

/** Finished research, training and repairs at `now` (called by `settleDoc`). */
export function settleArmy(doc: BaseDoc, now: number): BaseDoc {
  let d = doc;
  const r = d.researching;
  if (r && r.endsAt <= now) {
    if ('node' in r) {
      d = { ...d, tree: { ...d.tree, [r.node]: r.toLevel }, researching: null };
    } else {
      const lift = (s: ArmyShip): ArmyShip => s.ship === r.ship ? { ...s, level: r.toLevel } : s;
      d = { ...d, research: { ...d.research, [r.ship]: r.toLevel }, researching: null, army: d.army.map(lift),
        repair: d.repair ? { ...d.repair, ships: d.repair.ships.map(lift) } : null };
    }
  }
  for (const line of ['training', 'rebuild'] as const) {
    const ready = (d[line] ?? []).filter((q) => q.readyAt <= now);
    if (ready.length === 0) continue;
    const dd = d;
    d = { ...d, [line]: (d[line] ?? []).filter((q) => q.readyAt > now), army: [...d.army, ...ready.map((q) => ({ ship: q.ship, level: researchLevel(dd, q.ship), hpLost: 0 }))] };
  }
  if (d.repair && d.repair.endsAt <= now) d = { ...d, army: [...d.army, ...d.repair.ships.map((s) => ({ ...s, hpLost: 0 }))], repair: null };
  return settleCapsules(d, now);
}
