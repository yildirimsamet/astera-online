import type { Contact, PendingThread } from '../api/schemas.js';

/**
 * WHAT A FLEET OVER A WORLD IS DOING (owner 2026-12-24): waiting in orbit for its commander, or fighting. On the way there
 * and on the way home it wears nothing. `FlightStatusBadge.tsx` draws it above the ships.
 */
export type FlightStatus = 'orbit' | 'attack';

/** Your own fleet: `fighting` is its raid's battle being on, `engaging` the ten seconds of an old-season arrival. */
export function flightStatus(thread: PendingThread, fighting: boolean, engaging: boolean, now: number): FlightStatus | null {
  if (engaging) return 'attack';
  if (thread.overBase !== true || !thread.path || now < thread.path.arriveAt.getTime()) return null;
  return fighting ? 'attack' : 'orbit';
}

/** Another commander's: only what the server says of a fleet you have identified. */
export function contactStatus(contact: Contact, now: number): FlightStatus | null {
  if (contact.kind !== 'fleet' && contact.kind !== 'pirate') return null;
  const fight = contact.engagement;
  if (fight && now >= fight.arriveAt.getTime() && now < fight.endsAt.getTime()) return 'attack';
  return contact.orbiting === true ? 'orbit' : null;
}

/** How far above the formation's middle its highest ship reaches on the screen; `up` is the camera's up in the formation's frame. */
export function badgeLift(ships: readonly { at: readonly [number, number, number]; size: number }[], up: readonly [number, number, number]): number {
  let lift = 0;
  // A ship ends half its size away, and its own number plate stands a little above that.
  for (const { at, size } of ships) lift = Math.max(lift, at[0] * up[0] + at[1] * up[1] + at[2] * up[2] + size * 0.5 + size * 0.3 * Math.max(0, up[1]));
  return lift;
}
