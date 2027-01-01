import { SHIPS, armyCapacity, housingOf, researchStep, shipLevelStats, type ShipPrice, type ShipType } from './ships.js';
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
/** What a queued ship was paid for: `paid` is its crystal; alloy and deuterium are absent when none was asked (owner 2026-12-27). */
export interface TrainingItem { ship: ShipType; paid: number; paidAlloy?: number; paidDeuterium?: number; seconds: number; readyAt: number }
export type Researching = { ship: ShipType; toLevel: number; endsAt: number } | { node: TreeNodeId; toLevel: number; endsAt: number };
export interface Repairing { endsAt: number; ships: ArmyShip[] }
interface Done { ok: true; doc: BaseDoc }

/** v1's thresholds: a wound of 20 % or less mends on landing; at 95 % lost a ship cannot fight. */
export const AUTO_MEND = 0.2;
export const CANNOT_FIGHT = 0.95;

/** Hit points of one ship (one drone for SWARM) at `level`. */
export const shipMaxHp = (ship: ShipType, level: number): number => shipLevelStats(ship, level).hp;
export const shipCanFight = (s: ArmyShip): boolean => s.hpLost < shipMaxHp(s.ship, s.level) * CANNOT_FIGHT;
export const researchLevel = (doc: BaseDoc, ship: ShipType): number => doc.research[ship] ?? 1;

const builtLevel = (econ: BaseState, type: BaseBuildingType): number =>
  Math.max(0, ...econ.buildings.filter((b) => b.type === type).map((b) => b.level));
const housing = (ships: readonly { ship: ShipType }[]): number => ships.reduce((n, s) => n + SHIPS[s.ship].housing, 0);
/** Room the Fleet Hangars still have: trained, flying, queued and docked ships all live there. */
export const armyRoom = (doc: BaseDoc): number =>
  armyCapacity(doc.econ.buildings) - housing(doc.army) - housingOf(doc.away ?? {}) - housing(doc.training) - housing(doc.rebuild ?? []) - housing(doc.repair?.ships ?? []);
const pay = (econ: BaseState, resource: StoredResource, amount: number): BaseState =>
  ({ ...econ, resources: { ...econ.resources, [resource]: econ.resources[resource] - amount } });
const STORED: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];
const everyResource = (of: (r: StoredResource) => number): Record<StoredResource, number> => ({ ALLOY: of('ALLOY'), CRYSTAL: of('CRYSTAL'), DEUTERIUM: of('DEUTERIUM') });
/** The base after paying all of `cost`, or null when any one resource is short. */
const payAll = (econ: BaseState, cost: ShipPrice): BaseState | null =>
  STORED.some((r) => econ.resources[r] < cost[r]) ? null : STORED.reduce((e, r) => pay(e, r, cost[r]), econ);
const paidFor = (price: ShipPrice): Pick<TrainingItem, 'paid' | 'paidAlloy' | 'paidDeuterium'> => ({
  paid: price.CRYSTAL, ...(price.ALLOY > 0 ? { paidAlloy: price.ALLOY } : {}), ...(price.DEUTERIUM > 0 ? { paidDeuterium: price.DEUTERIUM } : {}),
});
/** Ships that were paid in deuterium alone until 2026-12-27: one queued before then holds that in `paid`, and no alloy. */
const ONCE_DEUTERIUM: ReadonlySet<ShipType> = new Set(['ASSASSIN', 'LANCER', 'VORTEX', 'EMP']);
/** What a queued ship was paid for, in all three resources. */
export const paidPrice = (q: Pick<TrainingItem, 'ship' | 'paid' | 'paidAlloy' | 'paidDeuterium'>): ShipPrice => (ONCE_DEUTERIUM.has(q.ship) && q.paidAlloy === undefined
  ? { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: q.paid }
  : { ALLOY: q.paidAlloy ?? 0, CRYSTAL: q.paid, DEUTERIUM: q.paidDeuterium ?? 0 });

/**
 * THE ONBOARDING'S ARMY (owner 2026-12-21): at KM 1 the first 3 Swarm, 1 Bulwark and 1 Sniper train in 2 s each, and the
 * Sniper opens a KM early for its one ship. They ask no alloy: a new commander saves it for the Command Center (owner
 * 2026-12-27). Every ship of the type the commander holds counts, wherever it is.
 */
const ONBOARDING_ARMY: Partial<Record<ShipType, number>> = { SWARM: 3, BULWARK: 1, SNIPER: 1 };
const ONBOARDING_SECONDS = 2;
const countOf = (ships: readonly { ship: ShipType }[], ship: ShipType): number => ships.filter((s) => s.ship === ship).length;
const heldShips = (doc: BaseDoc, ship: ShipType): number => countOf(doc.army, ship) + countOf(doc.training, ship) + countOf(doc.rebuild ?? [], ship)
  + countOf(doc.repair?.ships ?? [], ship) + (doc.away?.[ship] ?? 0) + (doc.wrecks?.[ship] ?? 0);
/** How many more `ship` the onboarding's army has room for: none past KM 1. */
export const onboardingShipsLeft = (doc: BaseDoc, ship: ShipType): number =>
  commandCenterLevel(doc.econ) === 1 ? Math.max(0, (ONBOARDING_ARMY[ship] ?? 0) - heldShips(doc, ship)) : 0;
/** Ships of `ship` this base may train now past its Shipyard's level: the onboarding's, and only beside a built Shipyard. */
const earlyShips = (doc: BaseDoc, ship: ShipType): number => builtLevel(doc.econ, 'SHIPYARD') >= 1 ? onboardingShipsLeft(doc, ship) : 0;
/** The Shipyard level `ship` waits for at this base, or null when one can be trained now. */
export const trainLockedAt = (doc: BaseDoc, ship: ShipType): number | null =>
  builtLevel(doc.econ, 'SHIPYARD') >= SHIPS[ship].shipyardLevel || earlyShips(doc, ship) > 0 ? null : SHIPS[ship].shipyardLevel;
/** Training time in seconds for the next `ship` (not rebuild/repair): the onboarding's pace while its army is unfinished. */
export const trainSeconds = (ship: ShipType, doc?: BaseDoc): number =>
  doc && onboardingShipsLeft(doc, ship) > 0 ? ONBOARDING_SECONDS : SHIPS[ship].trainSeconds;

/** What the next `ship` costs this base at its research level: the onboarding's ships leave the alloy out. */
export function shipPrice(doc: BaseDoc, ship: ShipType): ShipPrice {
  const price = SHIPS[ship].trainCost[researchLevel(doc, ship) - 1]!;
  return onboardingShipsLeft(doc, ship) > 0 ? { ...price, ALLOY: 0 } : price;
}

export function trainShips(doc: BaseDoc, ship: ShipType, count: number, now: number): Done | { ok: false; code: 'BAD_COUNT' | 'LOCKED' | 'NO_ROOM' | 'NOT_ENOUGH' } {
  if (!Number.isInteger(count) || count < 1) return { ok: false, code: 'BAD_COUNT' };
  const spec = SHIPS[ship];
  const fast = onboardingShipsLeft(doc, ship);
  if (builtLevel(doc.econ, 'SHIPYARD') < spec.shipyardLevel && count > earlyShips(doc, ship)) return { ok: false, code: 'LOCKED' };
  if (count * spec.housing > armyRoom(doc)) return { ok: false, code: 'NO_ROOM' };
  const first = shipPrice(doc, ship), later = spec.trainCost[researchLevel(doc, ship) - 1]!;
  const early = Math.min(fast, count);
  const econ = payAll(doc.econ, everyResource((r) => first[r] * early + later[r] * (count - early)));
  if (!econ) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ, training: lineUp(doc.training, ship, count, now,
    (i) => i < fast ? { ...paidFor(first), seconds: ONBOARDING_SECONDS } : { ...paidFor(later), seconds: spec.trainSeconds }) } };
}

/** `count` of one ship behind whatever the line already builds; the `i`th at the price and time `each(i)`. */
function lineUp(line: readonly TrainingItem[], ship: ShipType, count: number, now: number, each: (i: number) => Omit<TrainingItem, 'ship' | 'readyAt'>): TrainingItem[] {
  const out = [...line];
  for (let i = 0; i < count; i++) {
    const start = Math.max(now, out[out.length - 1]?.readyAt ?? now);
    const item = each(i);
    out.push({ ship, ...item, readyAt: start + item.seconds * 1000 });
  }
  return out;
}

/**
 * What the Repair Yard asks against a new ship, in price and time: for a wreck the whole of it (owner 2026-12-03), for a
 * wound its share (owner 2026-12-22), so a ship that came home never costs more than one shot down.
 */
export const REBUILD_SHARE = 0.5;
/** That share of a ship's price, each resource rounded up. */
const shareOf = (price: ShipPrice, share: number): ShipPrice => everyResource((r) => Math.ceil(price[r] * share));
export const rebuildCost = (doc: BaseDoc, ship: ShipType): ShipPrice => shareOf(SHIPS[ship].trainCost[researchLevel(doc, ship) - 1]!, REBUILD_SHARE);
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
    const each = rebuildCost(doc, ship);
    for (const res of STORED) cost[res] += each[res] * n;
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
  const econ = payAll(doc.econ, everyResource((res) => each[res] * count));
  if (!econ) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ, wrecks: { ...doc.wrecks, [ship]: left },
    rebuild: lineUp(doc.rebuild ?? [], ship, count, now, () => ({ ...paidFor(each), seconds: rebuildSeconds(ship, yard) })) } };
}

/** Take a ship out of the queue: half its price back (owner 2026-12-05), the ones after it start sooner (CoC). */
export function cancelTraining(doc: BaseDoc, index: number, now: number): Done | { ok: false; code: 'NO_SUCH_ITEM' } {
  const item = doc.training[index];
  if (!item) return { ok: false, code: 'NO_SUCH_ITEM' };
  const shift = item.readyAt - Math.max(now, doc.training[index - 1]?.readyAt ?? now);
  const training = doc.training.flatMap((q, i) => i === index ? [] : [i > index ? { ...q, readyAt: q.readyAt - shift } : q]);
  const paid = paidPrice(item);
  const refunded = STORED.reduce((e, res) => pay(e, res, -queueRefund(paid[res])), doc.econ);
  return { ok: true, doc: { ...doc, econ: refunded, training } };
}

export function startResearch(doc: BaseDoc, ship: ShipType, now: number): Done | { ok: false; code: 'NO_LAB' | 'BUSY' | 'MAX_LEVEL' | 'LAB_TOO_LOW' | 'NOT_ENOUGH' } {
  const lab = builtLevel(doc.econ, 'RESEARCH_LAB');
  if (lab === 0) return { ok: false, code: 'NO_LAB' };
  // What holds the ship shut is answered before the busy Lab, so a card keeps its lock while another research runs (owner 2027-01-01).
  const step = researchStep(ship, researchLevel(doc, ship));
  if (!step) return { ok: false, code: 'MAX_LEVEL' };
  if (lab < step.lab) return { ok: false, code: 'LAB_TOO_LOW' };
  if (doc.researching) return { ok: false, code: 'BUSY' };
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
  const spec = treeNodeSpec(node);
  const toLevel = levelIn(doc.tree, node) + 1;
  if (toLevel > treeNodeMaxLevel(node)) return { ok: false, code: 'MAX_LEVEL' };
  if (spec.branch !== 'TRUNK' && branchLevels(doc.tree, 'TRUNK') < BRANCH_OPENS_AT) return { ok: false, code: 'BRANCH_LOCKED' };
  if (spec.prereq !== null && levelIn(doc.tree, spec.prereq) < 2) return { ok: false, code: 'CHAIN_LOCKED' };
  if (spec.tip && branchLevels(doc.tree, spec.branch) < TIP_NEEDS) return { ok: false, code: 'TIP_LOCKED' };
  const price = nodeCost(node, toLevel);
  if (lab < price.lab) return { ok: false, code: 'LAB_TOO_LOW', level: price.lab };
  if (doc.researching) return { ok: false, code: 'BUSY' };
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

/** What mending every wounded ship costs and takes: each its share of a rebuild's price and time. Zero without a wound. */
export function repairQuote(doc: BaseDoc): { cost: Record<StoredResource, number>; seconds: number } {
  const cost: Record<StoredResource, number> = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };
  let seconds = 0;
  for (const s of doc.army) {
    if (s.hpLost <= 0) continue;
    const share = Math.min(1, s.hpLost / shipMaxHp(s.ship, s.level)) * REBUILD_SHARE;
    const spec = SHIPS[s.ship];
    const mend = shareOf(spec.trainCost[s.level - 1]!, share);
    for (const res of STORED) cost[res] += mend[res];
    seconds += spec.trainSeconds * share;
  }
  return { cost, seconds: Math.ceil(seconds / repairSpeed(Math.max(1, builtLevel(doc.econ, 'REPAIR_YARD')))) };
}

/** The Repair Yard takes every wounded ship at `repairQuote`'s price and time; out of the army until done. */
export function startRepair(doc: BaseDoc, now: number): Done | { ok: false; code: 'NO_YARD' | 'BUSY' | 'NOTHING_TO_REPAIR' | 'NOT_ENOUGH' } {
  if (builtLevel(doc.econ, 'REPAIR_YARD') === 0) return { ok: false, code: 'NO_YARD' };
  if (doc.repair) return { ok: false, code: 'BUSY' };
  const wounded = doc.army.filter((s) => s.hpLost > 0);
  if (wounded.length === 0) return { ok: false, code: 'NOTHING_TO_REPAIR' };
  const { cost, seconds } = repairQuote(doc);
  const econ = payAll(doc.econ, cost);
  if (!econ) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ, army: doc.army.filter((s) => s.hpLost === 0), repair: { endsAt: now + seconds * 1000, ships: wounded } } };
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
