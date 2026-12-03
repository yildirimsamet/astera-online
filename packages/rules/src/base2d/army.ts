import { COC_TROOPS } from './cocData.generated.js';
import { SHIPS, armyCapacity, housingOf, garrisonCapacity, researchStep, type ShipType } from './ships.js';
import type { BaseBuildingType } from './grid.js';
import type { BaseState, StoredResource } from './settle.js';
import type { ArmyShip, BaseDoc } from './doc.js';

/**
 * THE ARMY (plan §3.5, §4.3-7; owner 2026-12-02: wounds persist, the repair dock stays). The
 * Shipyard trains one ship after another into the Fleet Hangars' room, paid up front; the Lab
 * raises a type's level (ships already trained rise with it, CoC); raid survivors land with
 * their wounds — up to 20 % mends on landing, more waits for the repair dock, which charges that
 * share of the ship's price and time (v1's rule). These functions expect a document already
 * settled to `now` (`settleDoc`; the server's `mutateBase` does it).
 */
export interface TrainingItem { ship: ShipType; paid: number; seconds: number; readyAt: number }
export interface Researching { ship: ShipType; toLevel: number; endsAt: number }
export interface Repairing { endsAt: number; ships: ArmyShip[] }
export type Posture = 'DEFEND' | 'HOLD';
interface Done { ok: true; doc: BaseDoc }

/** v1's thresholds: a wound of 20 % or less mends on landing; at 95 % lost a ship cannot fight. */
const AUTO_MEND = 0.2;
const CANNOT_FIGHT = 0.95;

/** Hit points of one ship (one drone for SWARM) at `level`: the CoC archetype's. */
export const shipMaxHp = (ship: ShipType, level: number): number => COC_TROOPS[SHIPS[ship].archetype]![level - 1]!.hp;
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

export function trainShips(doc: BaseDoc, ship: ShipType, count: number, now: number): Done | { ok: false; code: 'BAD_COUNT' | 'LOCKED' | 'NO_ROOM' | 'NOT_ENOUGH' } {
  if (!Number.isInteger(count) || count < 1) return { ok: false, code: 'BAD_COUNT' };
  const spec = SHIPS[ship];
  if (builtLevel(doc.econ, 'SHIPYARD') < spec.shipyardLevel) return { ok: false, code: 'LOCKED' };
  if (count * spec.housing > armyRoom(doc)) return { ok: false, code: 'NO_ROOM' };
  const each = spec.trainCost[researchLevel(doc, ship) - 1]!;
  if (doc.econ.resources[spec.trainResource] < each * count) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ: pay(doc.econ, spec.trainResource, each * count), training: lineUp(doc.training, { ship, paid: each, seconds: spec.trainSeconds }, count, now) } };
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

/** The dock rebuilds ships shot down defending the base, on a line of its own. */
export function rebuildShips(doc: BaseDoc, ship: ShipType, count: number, now: number): Done | { ok: false; code: 'BAD_COUNT' | 'NO_WRECK' | 'NO_ROOM' | 'NOT_ENOUGH' } {
  if (!Number.isInteger(count) || count < 1) return { ok: false, code: 'BAD_COUNT' };
  const left = (doc.wrecks?.[ship] ?? 0) - count;
  if (left < 0) return { ok: false, code: 'NO_WRECK' };
  const spec = SHIPS[ship];
  if (count * spec.housing > armyRoom(doc)) return { ok: false, code: 'NO_ROOM' };
  const each = rebuildCost(doc, ship);
  if (doc.econ.resources[spec.trainResource] < each * count) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ: pay(doc.econ, spec.trainResource, each * count), wrecks: { ...doc.wrecks, [ship]: left },
    rebuild: lineUp(doc.rebuild ?? [], { ship, paid: each, seconds: spec.trainSeconds * REBUILD_SHARE }, count, now) } };
}

/** Take a ship out of the queue: its price back, the ones after it start sooner (CoC). */
export function cancelTraining(doc: BaseDoc, index: number, now: number): Done | { ok: false; code: 'NO_SUCH_ITEM' } {
  const item = doc.training[index];
  if (!item) return { ok: false, code: 'NO_SUCH_ITEM' };
  const shift = item.readyAt - Math.max(now, doc.training[index - 1]?.readyAt ?? now);
  const training = doc.training.flatMap((q, i) => i === index ? [] : [i > index ? { ...q, readyAt: q.readyAt - shift } : q]);
  return { ok: true, doc: { ...doc, econ: pay(doc.econ, SHIPS[item.ship].trainResource, -item.paid), training } };
}

export function startResearch(doc: BaseDoc, ship: ShipType, now: number): Done | { ok: false; code: 'NO_LAB' | 'BUSY' | 'MAX_LEVEL' | 'LAB_TOO_LOW' | 'NOT_ENOUGH' } {
  const lab = builtLevel(doc.econ, 'RESEARCH_LAB');
  if (lab === 0) return { ok: false, code: 'NO_LAB' };
  if (doc.researching) return { ok: false, code: 'BUSY' };
  const step = researchStep(ship, researchLevel(doc, ship));
  if (!step) return { ok: false, code: 'MAX_LEVEL' };
  if (lab < step.lab) return { ok: false, code: 'LAB_TOO_LOW' };
  const resource = step.resource;
  if (resource === 'GEMS' || doc.econ.resources[resource] < step.cost) return { ok: false, code: 'NOT_ENOUGH' };
  return { ok: true, doc: { ...doc, econ: pay(doc.econ, resource, step.cost), researching: { ship, toLevel: step.toLevel, endsAt: now + step.seconds * 1000 } } };
}

/** Raid survivors come home: wounds of 20 % or less mend, heavier ones stay for the dock. */
export function landFleet(doc: BaseDoc, ships: readonly ArmyShip[]): BaseDoc {
  const landed = ships.map((s) => s.hpLost <= shipMaxHp(s.ship, s.level) * AUTO_MEND ? { ...s, hpLost: 0 } : { ...s });
  return { ...doc, army: [...doc.army, ...landed] };
}

/** Dock every wounded ship: its share of the training price and time; out of the army until done. */
export function startRepair(doc: BaseDoc, now: number): Done | { ok: false; code: 'BUSY' | 'NOTHING_TO_REPAIR' | 'NOT_ENOUGH' } {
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
  return { ok: true, doc: { ...doc, econ, army: doc.army.filter((s) => s.hpLost === 0), repair: { endsAt: now + Math.ceil(seconds) * 1000, ships: wounded } } };
}

function take(from: readonly ArmyShip[], ship: ShipType, count: number): { moved: ArmyShip[]; left: ArmyShip[] } | null {
  const moved: ArmyShip[] = [];
  const left: ArmyShip[] = [];
  for (const s of from) {
    if (s.ship === ship && moved.length < count) moved.push(s);
    else left.push(s);
  }
  return moved.length === count ? { moved, left } : null;
}

export function moveToGarrison(doc: BaseDoc, ship: ShipType, count: number): Done | { ok: false; code: 'NOT_ENOUGH_SHIPS' | 'NO_ROOM' } {
  const t = take(doc.army, ship, count);
  if (!t) return { ok: false, code: 'NOT_ENOUGH_SHIPS' };
  if (housing(doc.garrison) + housing(t.moved) > garrisonCapacity(doc.econ.buildings)) return { ok: false, code: 'NO_ROOM' };
  return { ok: true, doc: { ...doc, army: t.left, garrison: [...doc.garrison, ...t.moved] } };
}

export function moveToArmy(doc: BaseDoc, ship: ShipType, count: number): Done | { ok: false; code: 'NOT_ENOUGH_SHIPS' | 'NO_ROOM' } {
  const t = take(doc.garrison, ship, count);
  if (!t) return { ok: false, code: 'NOT_ENOUGH_SHIPS' };
  if (housing(t.moved) > armyRoom(doc)) return { ok: false, code: 'NO_ROOM' };
  return { ok: true, doc: { ...doc, garrison: t.left, army: [...doc.army, ...t.moved] } };
}

/** Finished research, training and repairs at `now` (called by `settleDoc`). */
export function settleArmy(doc: BaseDoc, now: number): BaseDoc {
  let d = doc;
  const r = d.researching;
  if (r && r.endsAt <= now) {
    const lift = (s: ArmyShip): ArmyShip => s.ship === r.ship ? { ...s, level: r.toLevel } : s;
    d = { ...d, research: { ...d.research, [r.ship]: r.toLevel }, researching: null, army: d.army.map(lift), garrison: d.garrison.map(lift),
      repair: d.repair ? { ...d.repair, ships: d.repair.ships.map(lift) } : null };
  }
  for (const line of ['training', 'rebuild'] as const) {
    const ready = (d[line] ?? []).filter((q) => q.readyAt <= now);
    if (ready.length === 0) continue;
    const dd = d;
    d = { ...d, [line]: (d[line] ?? []).filter((q) => q.readyAt > now), army: [...d.army, ...ready.map((q) => ({ ship: q.ship, level: researchLevel(dd, q.ship), hpLost: 0 }))] };
  }
  if (d.repair && d.repair.endsAt <= now) d = { ...d, army: [...d.army, ...d.repair.ships.map((s) => ({ ...s, hpLost: 0 }))], repair: null };
  return d;
}
