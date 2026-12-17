import { settleDoc, type BaseDoc } from './doc.js';

export type QueueSpeedupTarget =
  | { kind: 'building'; buildingId: string }
  | { kind: 'research' }
  | { kind: 'module' };

export type QueueSpeedupResult =
  | { ok: true; doc: BaseDoc; reducedMs: number; finished: boolean }
  | { ok: false; code: 'NOT_ACTIVE' };

/** Milliseconds remaining on an active building, research or module job at `now`. */
export function queueRemainingMs(doc: BaseDoc, target: QueueSpeedupTarget, now: number): number {
  const s = settleDoc(doc, now);
  if (target.kind === 'building') {
    const end = s.econ.buildings.find((b) => b.id === target.buildingId)?.upgradeEndsAt;
    return end !== undefined && end > now ? end - now : 0;
  }
  if (target.kind === 'research') {
    return s.researching && s.researching.endsAt > now ? s.researching.endsAt - now : 0;
  }
  return s.moduleQueue && s.moduleQueue.endsAt > now ? s.moduleQueue.endsAt - now : 0;
}

/**
 * Pull an active timer forward by `reduceMs` (used by `v2.queue_speedup` rewarded ads).
 * Finishes the job immediately when `reduceMs >= remaining`, syncing derived tech state.
 */
export function reduceQueueTime(
  doc: BaseDoc,
  target: QueueSpeedupTarget,
  reduceMs: number,
  now: number,
): QueueSpeedupResult {
  const s = settleDoc(doc, now);
  if (reduceMs <= 0) return { ok: false, code: 'NOT_ACTIVE' };

  if (target.kind === 'building') {
    const b = s.econ.buildings.find((item) => item.id === target.buildingId);
    if (!b || b.upgradeEndsAt === undefined || b.upgradeEndsAt <= now) return { ok: false, code: 'NOT_ACTIVE' };
    const remaining = b.upgradeEndsAt - now;
    const nextEnd = Math.max(now, b.upgradeEndsAt - reduceMs);
    const updated: BaseDoc = {
      ...s,
      econ: {
        ...s.econ,
        buildings: s.econ.buildings.map((item) => (item.id === target.buildingId ? { ...item, upgradeEndsAt: nextEnd } : item)),
      },
    };
    const settled = settleDoc(updated, now);
    return { ok: true, doc: settled, reducedMs: Math.min(remaining, reduceMs), finished: nextEnd <= now };
  }

  if (target.kind === 'research') {
    const r = s.researching;
    if (!r || r.endsAt <= now) return { ok: false, code: 'NOT_ACTIVE' };
    const remaining = r.endsAt - now;
    const nextEnd = Math.max(now, r.endsAt - reduceMs);
    const settled = settleDoc({ ...s, researching: { ...r, endsAt: nextEnd } }, now);
    const synced = settled.tree && Object.keys(settled.tree).length > 0
      ? { ...settled, econ: { ...settled.econ, tech: settled.tree } }
      : settled;
    return { ok: true, doc: synced, reducedMs: Math.min(remaining, reduceMs), finished: nextEnd <= now };
  }

  const q = s.moduleQueue;
  if (!q || q.endsAt <= now) return { ok: false, code: 'NOT_ACTIVE' };
  const remaining = q.endsAt - now;
  const nextEnd = Math.max(now, q.endsAt - reduceMs);
  const settled = settleDoc({ ...s, moduleQueue: { ...q, endsAt: nextEnd } }, now);
  return { ok: true, doc: settled, reducedMs: Math.min(remaining, reduceMs), finished: nextEnd <= now };
}
