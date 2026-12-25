import type { Contact, PendingThread } from '../api/schemas.js';
import { ESCORT_LENGTH, escortSlot, type FormationLayout } from './flightVisual.js';
import type { Vec3Tuple } from './scene.js';

/**
 * THE CARGO ROCKET IN THE GALAXY (owner 2026-12-05 night, #5: "the capsule rocket must show in the galaxy: out with the
 * fleet, home alone when the fleet died"). The server already sends it: every v2 raid's outbound `attack` carries it and
 * the `return` leg carries it home whenever anything comes back, so a return with no ships is the rocket alone. This
 * decides which of your flights carries one and where it flies in the formation; `CargoRocket.tsx` draws it.
 * Nothing here reads who owns the craft: a bot's raid is drawn exactly like a player's.
 */

/** Its length in the flight's own units (a hull is 1): a little longer than a medium hull, shorter than the commander ship. */
export const CARGO_ROCKET_LENGTH = 1.9;

export type RocketPlace = 'rear' | 'centre';

/** Where `thread` carries the rocket: behind its ships, alone at the centre when it has none, nowhere when it is not a raid of a base season. */
export function rocketPlace(thread: PendingThread, baseSeason: boolean): RocketPlace | null {
  if (!baseSeason || thread.kind !== 'fleet' || thread.clanSupport === true) return null;
  return placeBehind(thread.fleet);
}

/** Another commander's: the server says which of the fleets you have identified carry one (owner 2026-12-24). */
export function contactRocketPlace(contact: Pick<Contact, 'kind' | 'capsule' | 'fleet'>): RocketPlace | null {
  return contact.kind === 'fleet' && contact.capsule === true ? placeBehind(contact.fleet) : null;
}

const placeBehind = (fleet: PendingThread['fleet']): RocketPlace =>
  Object.values(fleet ?? {}).reduce((sum, n) => sum + n, 0) > 0 ? 'rear' : 'centre';

/**
 * Its place in the formation's frame (+Z is the way it flies, the ships' nose too): the centre, or on the centre line behind
 * the rearmost ship, and behind the commander ship when that flies at the rear.
 */
export function rocketSlot(place: RocketPlace, layout: FormationLayout, base: number, hasEscort: boolean): Vec3Tuple {
  if (place === 'centre') return [0, 0, 0];
  const length = CARGO_ROCKET_LENGTH * base;
  if (hasEscort) {
    const escort = escortSlot(layout, base);
    return [0, 0, escort[2] - (ESCORT_LENGTH * base + length) / 2 - layout.scale * 0.3];
  }
  const rear = layout.slots.reduce((last, slot) => Math.min(last, slot[2]), 0);
  return [0, 0, rear - (layout.scale + length) / 2 - layout.scale * 0.3];
}
