import { orbitStandoff } from '@astera/rules';
import type { Contact, PendingThread, PirateFleet } from '../api/schemas.js';
import { pirateCrew } from '../lib/pirateFleet.js';
import { formationLayout, type FormationLayout } from './flightVisual.js';
import { contactWorlds } from './planetClearance.js';
import type { Focus } from './FocusPanel.js';
import { CRAFT_SCALE, targetNodeOf, toWorld, type LegStop, type Vec3Tuple } from './scene.js';
import { markersFor, type Marker } from './Squadrons.js';
import { threadKey } from './threadKey.js';

/** WHERE A PIRATE FLEET'S SHIPS STAND, and how much room it takes from whoever comes to it. Pure; `PirateFleets.tsx` draws it. */

/** A hull's size here, as any foreign fleet's, and the mother ship's length in those sizes: larger than any ship of its escort. */
export const PIRATE_HULL = 0.205 * CRAFT_SCALE;
export const MOTHER_HULLS = 4.6;

export interface PirateFormation { markers: Marker[]; layout: FormationLayout; mother: number; radius: number }
type Ships = Pick<PirateFleet, 'ships'>;
const frontOf = (layout: FormationLayout): number => Math.max(0, ...layout.slots.map((slot) => slot[2])) + layout.scale / 2;

/** The escort as the galaxy lines a fleet up, nose along +Z, and the mother ship on its centre line behind the last of it. */
export function pirateFormation(fleet: Ships): PirateFormation {
  const markers = markersFor(Object.fromEntries(pirateCrew(fleet).map((c) => [c.ship, c.count])));
  const layout = formationLayout(markers, PIRATE_HULL);
  const rear = Math.min(0, ...layout.slots.map((slot) => slot[2]));
  const mother = rear - layout.scale * 0.6 - (MOTHER_HULLS * PIRATE_HULL) / 2;
  return { markers, layout, mother, radius: Math.max(frontOf(layout), (MOTHER_HULLS * PIRATE_HULL) / 2 - mother) };
}
/** How far a fleet's group is moved forward along its nose, so its middle stands on its address and the camera frames all of it. */
export const centred = (f: PirateFormation): number => (f.radius - frontOf(f.layout)) / 2;
/** From its address to its first row, at the galaxy's own scale. */
export function pirateReach(fleet: Ships): number {
  const f = pirateFormation(fleet);
  return (f.radius + frontOf(f.layout)) / 2;
}

/** The room it stands in, for the flights that end or begin there (coordinator 2026-12-29: a waiting fleet stood inside the mother ship). */
export const pirateStop = (fleet: Pick<PirateFleet, 'ships' | 'position'>, scale: number): LegStop => ({ position: toWorld(fleet.position), radius: pirateReach(fleet) * scale });

/** Where the fleet comes from that is on its way to these pirates or waits before them; null: nobody comes. They turn their noses to it. */
export function foeOf(fleet: Pick<PirateFleet, 'ships' | 'position'>, pending: readonly PendingThread[], contacts: readonly Contact[]): Vec3Tuple | null {
  const stop = pirateStop(fleet, 1);
  const own = pending.find((thread) => ownComes(thread, stop));
  if (own?.path) return toWorld(own.path.from);
  const seen = contacts.find((contact) => seenComes(contact, stop));
  return seen ? toWorld(seen.from) : null;
}
const ownComes = (thread: PendingThread, stop: LegStop): boolean => thread.kind === 'fleet' && thread.leg === 'outbound' && thread.path !== undefined && targetNodeOf([stop], thread.path.to) !== undefined;
const seenComes = (contact: Contact, stop: LegStop): boolean => contact.kind === 'fleet' && contact.landing === true
  && Math.hypot(...toWorld(contact.to).map((v, i) => v - stop.position[i]!)) <= orbitStandoff(stop.radius) && contactWorlds(contact, [stop]).ahead !== null;

/** Whose fleets stand before these pirates now, mine first, as the camera would focus them (coordinator 2026-12-29). */
export function waitingAt(fleet: Pick<PirateFleet, 'ships' | 'position'>, pending: readonly PendingThread[], contacts: readonly Contact[], now: number): Focus[] {
  const stop = pirateStop(fleet, 1);
  return [
    ...pending.flatMap((thread, i): Focus[] => (ownComes(thread, stop) && thread.path!.arriveAt.getTime() <= now ? [{ kind: 'thread', key: threadKey(thread, i) }] : [])),
    ...contacts.flatMap((contact): Focus[] => (seenComes(contact, stop) && contact.endAt.getTime() <= now ? [{ kind: 'contact', id: contact.id }] : [])),
  ];
}

interface Group { at: Readonly<Vec3Tuple>; radius: number }
/** Two fleets as one subject: the middle of all they take up, half its length, and the line from the first to the second. */
export function meetingOf(a: Group, b: Group): { middle: Vec3Tuple; radius: number; line: Vec3Tuple } {
  const way: Vec3Tuple = [b.at[0] - a.at[0], b.at[1] - a.at[1], b.at[2] - a.at[2]];
  const gap = Math.max(1e-6, Math.hypot(...way)), radius = (gap + a.radius + b.radius) / 2;
  const line: Vec3Tuple = [way[0] / gap, way[1] / gap, way[2] / gap], far = radius - a.radius;
  return { middle: [a.at[0] + line[0] * far, a.at[1] + line[1] * far, a.at[2] + line[2] * far], radius, line };
}
const SIDE_LIFT = 0.3;
/** Where to look at that line from: level with it and a little above, on the side the camera (`from`, off the subject) is nearer to. */
export function sideView(line: Readonly<Vec3Tuple>, from: Readonly<Vec3Tuple>): Vec3Tuple {
  const across = Math.hypot(line[0], line[2]);
  const [x, z] = across < 1e-3 ? [1, 0] : [-line[2] / across, line[0] / across];
  const side = x * from[0] + z * from[2] < 0 ? -1 : 1, long = Math.hypot(1, SIDE_LIFT);
  return [(x * side) / long, SIDE_LIFT / long, (z * side) / long];
}

/** Each fleet looks its own way, the same for everybody, while nobody comes. */
export const pirateYaw = (id: string): number => (Array.from(id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7) * Math.PI) / 180;

/** They stand and wait, aimed at nothing near: every nose looks the same way (owner 2026-12-31). */
export const PIRATE_AIM = PIRATE_HULL * 10_000;

/** Their tag's height in the scene, and on the screen (px) where it stops growing, where it still reads and where it is gone. */
export const TAG_HEIGHT = PIRATE_HULL * 1.5;
const TAG_PX = { most: 52, reads: 26, gone: 14 } as const;
/**
 * The tag belongs to the fleet and goes with it as the numbers on ships do (owner 2026-12-31): it shrinks with the ships as
 * the camera goes away, and is gone before it is a speck. `projected`: its height on the screen at its size in the scene.
 */
export function tagLook(projected: number): { px: number; alpha: number } {
  const k = Math.min(1, Math.max(0, (projected - TAG_PX.gone) / (TAG_PX.reads - TAG_PX.gone)));
  return { px: Math.min(TAG_PX.most, projected), alpha: k * k * (3 - 2 * k) };
}

/** How far below `centre` (px, down the screen) the lowest of the drawn parts reaches. */
export const extentBelow = (parts: readonly { y: number; r: number }[], centre: number): number => Math.max(0, ...parts.map((part) => part.y + part.r - centre));
