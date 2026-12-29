import { commandCenterLevel, idleBuilders, madePerHour, settleDoc, storageCapacity, type BaseDoc, type StoredResource } from '@astera/rules/base2d';
import type { BaseViewWire } from '../api/v2Schemas.js';

/**
 * THE BASE HUD'S NUMBERS (notebook §10.7, step 4.3; EN-21). The phone settles the base the
 * server sent to the server's "now" with the same rules, so collectors fill and builders free up
 * between answers; the next answer replaces the guess.
 */
export interface V2Hud {
  /** `perHour`: what the collectors that are working make an hour (one being upgraded makes nothing), with the comeback boost while it lasts. */
  resources: { id: StoredResource; amount: number; cap: number; perHour: number }[];
  gems: number;
  builders: { idle: number; total: number };
  shieldLeftMs: number;
  /** Production runs faster that long yet, after a heavy raid (`RAID_BOOST_PERCENT`). */
  boostLeftMs: number;
  /** A Death Star's EMP holds the base that long yet. */
  empLeftMs: number;
  trophies: number;
  km: number;
}

const STORED: readonly StoredResource[] = ['ALLOY', 'CRYSTAL', 'DEUTERIUM'];

export function hudOf(view: BaseViewWire, now: number): V2Hud {
  const doc = settleDoc(view.doc, Math.max(now, view.doc.econ.settledAt));
  const cap = storageCapacity(doc.econ);
  const shieldUntil = view.shieldUntil === null ? 0 : Date.parse(view.shieldUntil);
  return {
    // Deuterium has no place in the bar before its storage stands.
    resources: STORED.map((id) => ({ id, amount: doc.econ.resources[id], cap: cap[id], perHour: madePerHour(doc.econ, id) })).filter((r) => r.cap > 0 || r.amount > 0),
    gems: doc.econ.gems,
    builders: { idle: idleBuilders(doc.econ, now), total: doc.econ.buildings.filter((b) => b.type === 'BUILDER_DOCK' && b.level > 0).length },
    shieldLeftMs: Math.max(0, shieldUntil - now),
    boostLeftMs: Math.max(0, doc.econ.boostUntil - now),
    empLeftMs: Math.max(0, (view.empUntil === null ? 0 : Date.parse(view.empUntil)) - now),
    trophies: view.trophies,
    km: commandCenterLevel(doc.econ),
  };
}

/** The top bar's stores, by the name the bar gives them (v1's `WorksResource`). */
export const STORE = { alloy: 'ALLOY', crystal: 'CRYSTAL', deuterium: 'DEUTERIUM' } as const satisfies Record<string, StoredResource>;

/** The base's stores as the shell's top bar reads them. */
export function baseStock(hud: Pick<V2Hud, 'resources'>): Record<keyof typeof STORE, { value: number; cap: number; perHour?: number }> {
  const of = (id: StoredResource) => {
    const held = hud.resources.find((r) => r.id === id);
    return held ? { value: held.amount, cap: held.cap, perHour: held.perHour } : { value: 0, cap: 0 };
  };
  return { alloy: of('ALLOY'), crystal: of('CRYSTAL'), deuterium: of('DEUTERIUM') };
}

/** What each store has room for now. */
export function roomOf(view: BaseViewWire, now: number): Record<StoredResource, number> {
  const doc = settleDoc(view.doc, Math.max(now, view.doc.econ.settledAt));
  const cap = storageCapacity(doc.econ);
  const left = (r: StoredResource) => cap[r] - doc.econ.resources[r];
  return { ALLOY: left('ALLOY'), CRYSTAL: left('CRYSTAL'), DEUTERIUM: left('DEUTERIUM') };
}

/** The research done by now: one that ended since the last answer counts, as the server counts it when it pays. */
export const treeNow = (view: BaseViewWire, now: number): BaseDoc['tree'] => settleDoc(view.doc, Math.max(now, view.doc.econ.settledAt)).tree;

/** The server's time for a phone time, anchored when an answer stamped `serverNow` arrived at `localAt`. */
export function serverClock(serverNow: number, localAt: number): (local: number) => number {
  return (local) => serverNow + (local - localAt);
}

/**
 * The time to draw the base at: the last moment by `now` when something on it changed shape (an
 * upgrade or a clearing finished), so the scene rebuilds then and not on every clock tick.
 */
export function layoutMoment(doc: BaseDoc, now: number): number {
  const ends = [...doc.econ.buildings.flatMap((b) => (b.upgradeEndsAt === undefined ? [] : [b.upgradeEndsAt])), ...(doc.econ.otherJobs ?? []).map((j) => j.endsAt)];
  return ends.reduce((at, end) => (end <= now && end > at ? end : at), doc.econ.settledAt);
}

/** A running timer's time to show: the last part-second still counts as one, so it never reads zero. */
export function timeLeft(ms: number): number {
  return ms <= 0 ? 0 : Math.ceil(ms / 1000) * 1000;
}

/** The next moment after `now` a job ends (an upgrade, another job, a clearing): the clock wakes then. */
export function nextChange(doc: BaseDoc, now: number): number | null {
  const ends = [...doc.econ.buildings.flatMap((b) => (b.upgradeEndsAt === undefined ? [] : [b.upgradeEndsAt])),
    ...(doc.econ.otherJobs ?? []).map((j) => j.endsAt), ...doc.obstacles.flatMap((o) => (o.clearEndsAt === undefined ? [] : [o.clearEndsAt]))];
  return ends.reduce<number | null>((at, end) => (end > now && (at === null || end < at) ? end : at), null);
}

/** Sites a builder drone is working at `now`: buildings being raised and debris being cleared. */
export function busyIds(doc: BaseDoc, now: number): Set<string> {
  const out = new Set<string>();
  for (const b of doc.econ.buildings) if (b.upgradeEndsAt !== undefined && b.upgradeEndsAt > now) out.add(b.id);
  for (const o of doc.obstacles) if (o.clearEndsAt !== undefined && o.clearEndsAt > now) out.add(o.id);
  return out;
}
