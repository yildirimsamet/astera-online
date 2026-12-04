import {
  CAPSULES, CAPSULE_TYPES, SHIPS, SHIP_TYPES, applyCommand, armyCapacity, capsuleCapacity, capsulesCount, rebuildCost,
  researchLevel, researchStep, speedUpGems, trainSeconds,
  type BaseCommand, type BaseDoc, type CapsuleType, type Researching, type ShipType, type StoredResource,
} from '@astera/rules/base2d';

/**
 * THE ARMY SCREEN'S NUMBERS (notebook §10.7, step 4.5). Shipyard, Lab and the Repair Yard
 * read from one settled base; every refusal is the answer the same command gets from the rules.
 */
export interface ShipRow {
  ship: ShipType;
  level: number;
  housing: number;
  cost: number;
  resource: string;
  seconds: number;
  /** The Shipyard level that trains it, while the Shipyard is below it. */
  locked: number | null;
  /** Why one more cannot be trained now. */
  refusal: string | null;
  inArmy: number;
  wounded: number;
}
export interface LabRow { ship: ShipType; level: number; next: { cost: number; resource: string; seconds: number; lab: number } | null; refusal: string | null }
export type RunningResearch = Researching & { finishGems: number };
export interface CapsuleRow {
  capsule: CapsuleType;
  cost: number;
  resource: StoredResource;
  seconds: number;
  /** The Capsule Lab level that unlocks it, while the lab is below it (and built). */
  locked: number | null;
  refusal: string | null;
  ready: number;
}
export interface ArmyView {
  room: { used: number; cap: number };
  queue: { ship: ShipType; readyAt: number }[];
  ships: ShipRow[];
  lab: { researching: RunningResearch | null; rows: LabRow[] };
  repair: { wounded: number; endsAt: number | null; refusal: string | null };
  /** Ships shot down defending the base (owner 2026-12-03): rebuilt in the dock at half price, twice as fast. */
  rebuild: { wrecks: WreckRow[]; queue: { ship: ShipType; readyAt: number }[] };
  /** Battle capsules made in the Capsule Lab (G7). */
  capsules: { labLevel: number; slots: { used: number; cap: number }; queue: { capsule: CapsuleType; readyAt: number }[]; rows: CapsuleRow[] };
}
export interface WreckRow { ship: ShipType; count: number; cost: number; resource: string; refusal: string | null }

const refusalOf = (doc: BaseDoc, cmd: BaseCommand, now: number): string | null => {
  const r = applyCommand(doc, cmd, now);
  return r.ok ? null : r.code;
};
const housingOf = (ships: readonly { ship: ShipType }[]): number => ships.reduce((n, s) => n + SHIPS[s.ship].housing, 0);

/** The army that can fly now, against the hangar room: trained ships only (not queued, not in the dock). */
export function readyArmy(doc: BaseDoc): { used: number; cap: number } {
  return { used: housingOf(doc.army), cap: armyCapacity(doc.econ.buildings) };
}
const shipyardLevel = (doc: BaseDoc): number => Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'SHIPYARD').map((b) => b.level));
const capsuleLabLevel = (doc: BaseDoc): number => Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'CAPSULE_LAB').map((b) => b.level));

/** `doc` must be settled to `now`. */
export function armyView(doc: BaseDoc, now: number): ArmyView {
  const yard = shipyardLevel(doc);
  const capLab = capsuleLabLevel(doc);
  const ships = SHIP_TYPES.map((ship): ShipRow => {
    const spec = SHIPS[ship];
    const level = researchLevel(doc, ship);
    return {
      ship, level, housing: spec.housing, cost: spec.trainCost[level - 1] ?? 0, resource: spec.trainResource, seconds: trainSeconds(ship, doc.techs),
      locked: yard < spec.shipyardLevel ? spec.shipyardLevel : null,
      refusal: refusalOf(doc, { kind: 'TRAIN', ship, count: 1 }, now),
      inArmy: doc.army.filter((s) => s.ship === ship).length,
      wounded: doc.army.filter((s) => s.ship === ship && s.hpLost > 0).length,
    };
  });
  const lab = SHIP_TYPES.map((ship): LabRow => {
    const level = researchLevel(doc, ship);
    const step = researchStep(ship, level);
    return { ship, level, next: step && { cost: step.cost, resource: step.resource, seconds: step.seconds, lab: step.lab }, refusal: refusalOf(doc, { kind: 'RESEARCH', ship }, now) };
  });
  return {
    room: {
      used: housingOf(doc.army) + housingOf(doc.training) + housingOf(doc.repair?.ships ?? []) + housingOf(doc.rebuild ?? [])
        + SHIP_TYPES.reduce((n, ship) => n + (doc.away?.[ship] ?? 0) * SHIPS[ship].housing, 0),
      cap: armyCapacity(doc.econ.buildings),
    },
    queue: doc.training.map((q) => ({ ship: q.ship, readyAt: q.readyAt })),
    ships,
    lab: {
      researching: doc.researching ? { ...doc.researching, finishGems: speedUpGems(Math.ceil((doc.researching.endsAt - now) / 1000)) } : null,
      rows: lab,
    },
    repair: { wounded: doc.army.filter((s) => s.hpLost > 0).length, endsAt: doc.repair?.endsAt ?? null, refusal: refusalOf(doc, { kind: 'REPAIR' }, now) },
    rebuild: {
      wrecks: SHIP_TYPES.flatMap((ship) => {
        const count = doc.wrecks?.[ship] ?? 0;
        return count > 0 ? [{ ship, count, cost: rebuildCost(doc, ship), resource: SHIPS[ship].trainResource, refusal: refusalOf(doc, { kind: 'REBUILD', ship, count: 1 }, now) }] : [];
      }),
      queue: (doc.rebuild ?? []).map((q) => ({ ship: q.ship, readyAt: q.readyAt })),
    },
    capsules: {
      labLevel: capLab,
      slots: { used: capsulesCount(doc.capsules) + (doc.capsuleQueue ?? []).length, cap: capsuleCapacity(doc.econ.buildings) },
      queue: (doc.capsuleQueue ?? []).map((q) => ({ capsule: q.capsule, readyAt: q.readyAt })),
      rows: CAPSULE_TYPES.map((capsule): CapsuleRow => {
        const spec = CAPSULES[capsule];
        return {
          capsule, cost: spec.cost, resource: spec.resource, seconds: spec.seconds,
          locked: capLab > 0 && capLab < spec.labLevel ? spec.labLevel : null,
          refusal: refusalOf(doc, { kind: 'MAKE_CAPSULE', capsule }, now),
          ready: doc.capsules?.[capsule] ?? 0,
        };
      }),
    },
  };
}
