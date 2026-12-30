import { collectorResource, type BaseDoc, type ShipType, type StoredResource } from '@astera/rules/base2d';
import { armyView } from './armyModel.js';
import type { Machine } from './machines.js';

/**
 * THE ONE MARK A BUILDING WEARS (docs/v2-ux-karsilastirma-2026-12-03.md, rows 2–9): what matters most
 * there now. What can be collected; stock the stores have no room for; a full storage; a job and its
 * clock; a yard or a lab with nothing to do. No mark: nothing there needs the commander.
 * `doc` must be settled to `now`.
 */
export type SiteMark =
  | { kind: 'collect'; resource: StoredResource; amount: number; fill: number; full: boolean }
  | { kind: 'blocked'; resource: StoredResource }
  | { kind: 'full'; resource: StoredResource }
  | { kind: 'job'; what: 'UPGRADE' | 'TRAIN' | 'RESEARCH' | 'CLEAR'; ship?: ShipType; endsAt: number; totalMs: number }
  | { kind: 'idle'; what: 'SHIPYARD' | 'RESEARCH_LAB' }
  /** The runway stands and no Commander Ship is chosen for it (owner 2026-12-30). */
  | { kind: 'choose' };
export interface Marked { id: string; mark: SiteMark }

/** Less than this much of a collector's room is not worth a mark. */
const WORTH = 0.1;
const STORES: Readonly<Record<string, StoredResource>> = { ALLOY_STORAGE: 'ALLOY', CRYSTAL_STORAGE: 'CRYSTAL', DEUTERIUM_STORAGE: 'DEUTERIUM' };
/** What clearing debris takes; only its end is kept. */
const CLEAR_MS = 15_000;

export function marksOf(doc: BaseDoc, machines: readonly Machine[], now: number): Marked[] {
  const army = armyView(doc, now);
  const markOf = (m: Machine): SiteMark | null => {
    if (m.state === 'BUILDING') return { kind: 'job', what: 'UPGRADE', endsAt: m.endsAt, totalMs: m.totalMs };
    const made = collectorResource(m.type);
    if (made) {
      if (m.collect) return { kind: 'collect', resource: made, amount: m.collect.amount, fill: m.fill, full: m.state === 'FULL' };
      return m.storageFull && m.fill >= WORTH ? { kind: 'blocked', resource: made } : null;
    }
    const keeps = STORES[m.type];
    if (keeps) return m.storageFull ? { kind: 'full', resource: keeps } : null;
    if (m.type === 'SHIPYARD') {
      const head = doc.training[0];
      if (head) return { kind: 'job', what: 'TRAIN', ship: head.ship, endsAt: m.endsAt, totalMs: m.totalMs };
      return army.room.used < army.room.cap ? { kind: 'idle', what: 'SHIPYARD' } : null;
    }
    if (m.type === 'RESEARCH_LAB') {
      if (doc.researching && m.state === 'WORKING') return { kind: 'job', what: 'RESEARCH', ...('ship' in doc.researching ? { ship: doc.researching.ship } : {}), endsAt: m.endsAt, totalMs: m.totalMs };
      return army.lab.rows.some((r) => r.next && r.refusal === null) ? { kind: 'idle', what: 'RESEARCH_LAB' } : null;
    }
    return null;
  };
  const out: Marked[] = [];
  for (const m of machines) {
    const mark = markOf(m);
    if (mark) out.push({ id: m.id, mark });
  }
  if (!doc.commander) for (const b of doc.econ.buildings) if (b.type === 'COMMAND_PAD' && b.level > 0) out.push({ id: b.id, mark: { kind: 'choose' } });
  for (const o of doc.obstacles) {
    if (o.clearEndsAt !== undefined && o.clearEndsAt > now) out.push({ id: o.id, mark: { kind: 'job', what: 'CLEAR', endsAt: o.clearEndsAt, totalMs: CLEAR_MS } });
  }
  return out;
}

/** The collectors that run faster now, after a heavy raid (owner 2026-12-29): only those that make something, so the gears never turn over a stopped one. */
export const boostedIds = (doc: BaseDoc, machines: readonly Machine[], now: number): ReadonlySet<string> =>
  new Set(doc.econ.boostUntil > now ? machines.filter((m) => m.state === 'RUNNING' && collectorResource(m.type)).map((m) => m.id) : []);

/** T-06 (review 2026-12-11, UI-13/UI-15): hide a roof job tag while its building is selected (NameTagMark + bottom card show it), and the empty runway's sign, which its card's own key repeats. */
export const roofMarkVisible = (mark: SiteMark | undefined, chosen: boolean): boolean =>
  mark !== undefined && !(chosen && (mark.kind === 'job' || mark.kind === 'choose'));
