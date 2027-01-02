import { capsuleSlots } from './asteraBuildings.js';
import { V2_WALLS_ENABLED } from './flags.js';
import { extraCapsuleSlots, type SiegeBoosts, type TreeLevels } from './tech.js';
import type { BaseDoc } from './doc.js';
import type { BaseBuilding, BaseState, StoredResource } from './settle.js';

/**
 * BATTLE CAPSULES (owner 2026-12-04, G7): made one after another in the Capsule Lab, carried with a raid fleet,
 * dropped during battle; unused ones return home. All radii in tiles, times in seconds (converted at 30 ticks/s).
 */
export const LAB_CAPSULES = ['RAGE', 'MEND', 'PLASMA', 'BLIGHT', 'BREAKER', 'SMOKE'] as const;
export type LabCapsuleType = (typeof LAB_CAPSULES)[number];
/** Capsules not offered or built while what they target is hidden: Breaker is anti-wall (`flags.ts`). */
export const V2_HIDDEN_CAPSULES: ReadonlySet<LabCapsuleType> = new Set<LabCapsuleType>(V2_WALLS_ENABLED ? [] : ['BREAKER']);
export const VISIBLE_LAB_CAPSULES: readonly LabCapsuleType[] = LAB_CAPSULES.filter((c) => !V2_HIDDEN_CAPSULES.has(c));
/**
 * The free capsule (Faz 5, owner 2026-12-16: "default hep olan ve paralı kapsüllere göre biraz daha zayıf ücretsiz bir
 * kapsül"): every raid carries one; it is never made, kept, counted against the lab's room or brought home.
 */
export const FREE_CAPSULE = 'FIELD_MEND';
export const CAPSULE_TYPES = [...LAB_CAPSULES, FREE_CAPSULE] as const;
export type CapsuleType = (typeof CAPSULE_TYPES)[number];
export type CapsuleCounts = Partial<Record<CapsuleType, number>>;
/** How many different capsules one raid takes (owner 2026-12-22), any number of each; the free one is over and above. */
export const RAID_CAPSULE_KINDS = 3;

export interface CapsuleSpec {
  labLevel: number;
  cost: number;
  resource: StoredResource;
  seconds: number;
  /** Zone duration in seconds (0 for instant effects). */
  durationSeconds: number;
  radius: number;
  damagePct?: number;
  speedPct?: number;
  healPctPerSecond?: number;
  bolts?: number;
  boltIntervalSeconds?: number;
  /** PLASMA: each bolt takes this share of the max hp of what it hits (Faz 5: one scale from KM 3 to KM 8). */
  boltMaxHpPct?: number;
  damagePctPerSecond?: number;
  slowPct?: number;
  fireSlowPct?: number;
  wallMaxHpPct?: number;
  buildingMaxHpPct?: number;
}

/**
 * Faz 5 (owner 2026-12-16: "fiyatlar yarıya insin", "var olan kapsüllerin özelliklerine biraz buff"): half the old price,
 * 3 min to make, the old five a little stronger. SMOKE cuts the defender's sight at its edge (field and siege alike).
 * FIELD_MEND reaches 3.5 tiles, not 2.5 (owner 2026-12-24): a fleet spreads out, and the throw missed most of it.
 */
export const CAPSULES: Readonly<Record<CapsuleType, CapsuleSpec>> = {
  RAGE: { labLevel: 1, cost: 2_000, resource: 'CRYSTAL', seconds: 180, durationSeconds: 8, radius: 3, damagePct: 35, speedPct: 25 },
  MEND: { labLevel: 1, cost: 2_000, resource: 'CRYSTAL', seconds: 180, durationSeconds: 8, radius: 3, healPctPerSecond: 5 },
  PLASMA: { labLevel: 2, cost: 2_500, resource: 'CRYSTAL', seconds: 180, durationSeconds: 0.8, radius: 1.5, bolts: 3, boltIntervalSeconds: 0.4, boltMaxHpPct: 12 },
  BLIGHT: { labLevel: 3, cost: 30, resource: 'DEUTERIUM', seconds: 180, durationSeconds: 10, radius: 3, damagePctPerSecond: 6, slowPct: 30, fireSlowPct: 20 },
  BREAKER: { labLevel: 4, cost: 40, resource: 'DEUTERIUM', seconds: 180, durationSeconds: 0, radius: 3.5, wallMaxHpPct: 40, buildingMaxHpPct: 10 },
  SMOKE: { labLevel: 2, cost: 2_500, resource: 'CRYSTAL', seconds: 180, durationSeconds: 8, radius: 3.5 },
  FIELD_MEND: { labLevel: 0, cost: 0, resource: 'CRYSTAL', seconds: 0, durationSeconds: 6, radius: 3.5, healPctPerSecond: 2 },
};

/** What a raid takes into battle: the capsules taken from the base, and the free one. */
export const withFreeCapsules = (taken: CapsuleCounts): CapsuleCounts => ({ ...taken, [FREE_CAPSULE]: 1 });

/** Percent of a ship's hull this capsule heals a second: the free one by its thrower's research (owner 2026-12-24), a paid one always the same. */
export const capsuleHeal = (capsule: CapsuleType, boosts?: Pick<SiegeBoosts, 'fieldMend'>): number =>
  (capsule === FREE_CAPSULE ? boosts?.fieldMend : undefined) ?? CAPSULES[capsule].healPctPerSecond ?? 0;

export const isCapsuleType = (v: string): v is CapsuleType => Object.hasOwn(CAPSULES, v);

export interface CapsuleQueueItem { capsule: CapsuleType; paid: number; seconds: number; readyAt: number }

const labLevelOf = (buildings: readonly Pick<BaseBuilding, 'type' | 'level'>[]): number =>
  Math.max(0, ...buildings.filter((b) => b.type === 'CAPSULE_LAB').map((b) => b.level));

/** Slots of the Capsule Lab, plus SIEGE_MASTER's one (none without a lab). */
export const capsuleCapacity = (buildings: readonly Pick<BaseBuilding, 'type' | 'level'>[], tree?: TreeLevels): number => {
  const lab = labLevelOf(buildings);
  return lab === 0 ? capsuleSlots(0) : capsuleSlots(lab) + extraCapsuleSlots(tree);
};

export function capsulesCount(counts?: CapsuleCounts): number {
  if (!counts) return 0;
  let total = 0;
  for (const type of LAB_CAPSULES) total += Math.max(0, counts[type] ?? 0);
  return total;
}

/** The lab's places in use: ready, being made, and out with the fleet (owner 2026-12-22). */
export const capsulesHeld = (doc: BaseDoc): number => capsulesCount(doc.capsules) + (doc.capsuleQueue ?? []).length + capsulesCount(doc.capsulesAway);

const pay = (econ: BaseState, resource: StoredResource, amount: number): BaseState =>
  ({ ...econ, resources: { ...econ.resources, [resource]: econ.resources[resource] - amount } });

export function makeCapsule(doc: BaseDoc, capsule: LabCapsuleType, now: number):
  | { ok: true; doc: BaseDoc }
  | { ok: false; code: 'NO_LAB' | 'NO_ROOM' | 'NOT_ENOUGH' }
  | { ok: false; code: 'LOCKED'; level: number } {
  const lab = labLevelOf(doc.econ.buildings);
  if (lab === 0) return { ok: false, code: 'NO_LAB' };
  const spec = CAPSULES[capsule];
  if (V2_HIDDEN_CAPSULES.has(capsule) || lab < spec.labLevel) return { ok: false, code: 'LOCKED', level: spec.labLevel };
  const queue = doc.capsuleQueue ?? [];
  if (capsulesHeld(doc) >= capsuleCapacity(doc.econ.buildings, doc.tree)) return { ok: false, code: 'NO_ROOM' };
  if (doc.econ.resources[spec.resource] < spec.cost) return { ok: false, code: 'NOT_ENOUGH' };
  const start = Math.max(now, queue[queue.length - 1]?.readyAt ?? now);
  const next: CapsuleQueueItem = { capsule, paid: spec.cost, seconds: spec.seconds, readyAt: start + spec.seconds * 1000 };
  return { ok: true, doc: { ...doc, econ: pay(doc.econ, spec.resource, spec.cost), capsuleQueue: [...queue, next] } };
}

/** What cancelling one queued ship or capsule gives back: half of what was paid, rounded down (owner 2026-12-05). */
export const queueRefund = (paid: number): number => Math.floor(paid / 2);

/** Take a capsule out of the queue: half its price back (owner 2026-12-05), the ones after it start sooner. */
export function cancelCapsule(doc: BaseDoc, index: number, now: number):
  { ok: true; doc: BaseDoc } | { ok: false; code: 'NO_SUCH_ITEM' } {
  const queue = doc.capsuleQueue ?? [];
  const item = queue[index];
  if (!item) return { ok: false, code: 'NO_SUCH_ITEM' };
  const shift = item.readyAt - Math.max(now, queue[index - 1]?.readyAt ?? now);
  const capsuleQueue = queue.flatMap((q, i) => (i === index ? [] : [i > index ? { ...q, readyAt: q.readyAt - shift } : q]));
  return { ok: true, doc: { ...doc, econ: pay(doc.econ, CAPSULES[item.capsule].resource, -queueRefund(item.paid)), capsuleQueue } };
}

/** Finished capsules move from the queue into `doc.capsules` (called by `settleArmy`). */
export function settleCapsules(doc: BaseDoc, now: number): BaseDoc {
  const queue = doc.capsuleQueue;
  if (!queue || queue.length === 0) return doc;
  const ready = queue.filter((q) => q.readyAt <= now);
  if (ready.length === 0) return doc;
  const capsules: CapsuleCounts = { ...doc.capsules };
  for (const q of ready) capsules[q.capsule] = (capsules[q.capsule] ?? 0) + 1;
  return { ...doc, capsules, capsuleQueue: queue.filter((q) => q.readyAt > now) };
}

/** Remove requested battle capsules from the base doc at raid launch. */
export function takeCapsules(doc: BaseDoc, requested: CapsuleCounts):
  { ok: true; doc: BaseDoc; taken: CapsuleCounts } | { ok: false; code: 'BAD_CAPSULES' | 'NOT_ENOUGH_CAPSULES' } {
  if ((requested[FREE_CAPSULE] ?? 0) !== 0) return { ok: false, code: 'BAD_CAPSULES' };
  const taken: CapsuleCounts = {};
  const next: CapsuleCounts = {};
  for (const type of LAB_CAPSULES) {
    const have = doc.capsules?.[type] ?? 0;
    const n = requested[type] ?? 0;
    if (!Number.isInteger(n) || n < 0) return { ok: false, code: 'BAD_CAPSULES' };
    if (n > have) return { ok: false, code: 'NOT_ENOUGH_CAPSULES' };
    if (n > 0) taken[type] = n;
    const left = have - n;
    if (left > 0) next[type] = left;
  }
  if (Object.keys(taken).length > RAID_CAPSULE_KINDS) return { ok: false, code: 'BAD_CAPSULES' };
  return { ok: true, doc: { ...doc, capsules: next }, taken };
}

/** Return unused battle capsules to the base doc on homecoming or turn-back. */
export function returnCapsules(doc: BaseDoc, returning?: CapsuleCounts | null): BaseDoc {
  if (!returning || capsulesCount(returning) === 0) return doc;
  const capsules: CapsuleCounts = { ...doc.capsules };
  for (const type of LAB_CAPSULES) {
    const n = returning[type] ?? 0;
    if (n > 0) capsules[type] = (capsules[type] ?? 0) + n;
  }
  return { ...doc, capsules };
}
