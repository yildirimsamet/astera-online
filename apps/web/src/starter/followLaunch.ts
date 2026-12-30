import { useEffect, useRef } from 'react';
import type { Focus } from '../galaxy/FocusPanel.js';

/**
 * WHATEVER LEAVES THE SHIP TAKES THE CAMERA WITH IT (owner playtest 2026-11-06, starter galaxy; owner 2026-12-31, base servers).
 * A probe, a fleet or a Prospector is followed the moment it is out, so the first flights are watched,
 * not imagined. Only the commander's own outbound craft count: an inbound raid or a craft coming
 * home never pulls the view away.
 */
export interface Craft { key: string; focus: Focus }

interface ThreadLike { id?: string | undefined; kind: string; leg?: 'outbound' | 'return' | undefined }
interface RunLike { id: string; status: string }

export function ownCraft(threads: readonly ThreadLike[], runs: readonly RunLike[]): Craft[] {
  return [
    ...runs.filter(run => run.status !== 'done').map(run => ({ key: `run:${run.id}`, focus: { kind: 'run' as const, id: run.id } })),
    ...threads.flatMap(thread => thread.id !== undefined && thread.kind !== 'incoming' && thread.leg !== 'return'
      ? [{ key: `thread:${thread.id}`, focus: { kind: 'thread' as const, key: thread.id } }]
      : []),
  ];
}

/** The first look (`seen` null) only learns what is already out; later, the first new craft is followed. */
export function followLaunch(seen: ReadonlySet<string> | null, craft: readonly Craft[]): { seen: Set<string>; focus: Focus | null } {
  const now = new Set(craft.map(one => one.key));
  if (seen === null) return { seen: now, focus: null };
  return { seen: now, focus: craft.find(one => !seen.has(one.key))?.focus ?? null };
}

/** Both lists must have answered first, or what was already out would look new. */
export function useFollowLaunch(active: boolean, threads: readonly ThreadLike[] | undefined, runs: readonly RunLike[] | undefined, onFocus: (focus: Focus) => void): void {
  const seen = useRef<Set<string> | null>(null);
  const go = useRef(onFocus);
  go.current = onFocus;
  useEffect(() => {
    if (!active || threads === undefined || runs === undefined) return;
    const next = followLaunch(seen.current, ownCraft(threads, runs));
    seen.current = next.seen;
    if (next.focus) go.current(next.focus);
  }, [active, threads, runs]);
}
