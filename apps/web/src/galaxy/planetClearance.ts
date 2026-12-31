import { surfaceStandoff } from '@astera/rules';
import type { Contact, PendingThread } from '../api/schemas.js';
import { CARGO_ROCKET_LENGTH } from './cargoRocket.js';
import { planetSkinVisual } from '../ui/planetSkins.js';
import { LEGEND_LOOKS } from './legend/legendLooks.js';
import { legendRingOf } from './legendRings/legendRingLooks.js';
import { ESCORT_LENGTH, escortSlot, hullVisualScale, type FormationLayout } from './flightVisual.js';
import { targetNodeOf, toWorld, type LegStop, type Vec3Tuple } from './scene.js';
import type { Marker } from './Squadrons.js';
import type { TowedHull } from './towing.js';

/**
 * SHIPS NEVER STAND INSIDE A WORLD (owner 2026-12-24). A leg's point is the MIDDLE of what flies, so with the point held in
 * orbit the lead ships still stood inside a small world, and on the way home the cargo rocket at the tail did. This holds the
 * whole craft clear of the worlds its leg joins. Only the drawing moves, by the size of the formation; the shared leg
 * (`visualLeg`, D106) is untouched, and the owner's flight, a stranger's contact and the camera all pass through here, so
 * they agree.
 *
 * NO PAUSE AND NO JUMP (D120): the shift grows evenly on the way in and fades evenly on the way out, always by less than the
 * craft flies, so every moment still moves it forward.
 */

/** One part of the craft in its own frame (+Z is the way it flies), as the ball that holds it. */
export interface CraftBall { at: Vec3Tuple; radius: number }
/** `reach` is how far the world's look stands out from its middle, in its own radii: a black hole's disc, a crown, a cage, a legendary ring. */
interface World { at: Vec3Tuple; radius: number; reach: number }
/** The worlds a leg runs between, the way it runs, and how far apart they are. */
export interface LegWorlds { ahead: World | null; behind: World | null; along: Vec3Tuple; length: number }

/** The empty space kept between all a world draws and the nearest ship, in the world's own radii. */
const GAP = 0.35;
/** The shift may never cost more than this share of the craft's own way. */
const EASE = 3;
const EASE_FLOOR = 1.4;
/** How far off a bearing a world's centre may lie and still be the end of that leg. */
const ON_LINE = 0.02;

const NONE: LegWorlds = { ahead: null, behind: null, along: [0, 0, 1], length: 0 };
const minus = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3Tuple, b: Vec3Tuple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const worldOf = (node: LegStop | undefined): World | null => {
  if (!node) return null;
  const finish = node.skin && planetSkinVisual(node.skin.id, node.skin.status)?.finish;
  const look = finish?.kind === 'LIVING' ? LEGEND_LOOKS[finish.world].reach : 1;
  return { at: node.position, radius: node.radius, reach: Math.max(look, legendRingOf(node.ringId)?.reach ?? 1) };
};

export function craftBalls({ formation, base, escort, rocketAt }: {
  formation: FormationLayout & { markers: readonly Marker[]; tows: readonly TowedHull[] };
  base: number;
  escort: boolean;
  rocketAt: Vec3Tuple | null;
}): CraftBall[] {
  const balls: CraftBall[] = formation.markers.map((marker, i) => ({ at: formation.slots[i] ?? [0, 0, 0], radius: hullVisualScale(marker.hull, base) / 2 }));
  for (const tow of formation.tows) balls.push({ at: tow.position, radius: hullVisualScale(tow.hull, base) / 2 });
  if (escort) balls.push({ at: escortSlot(formation, base), radius: (ESCORT_LENGTH * base) / 2 });
  if (rocketAt) balls.push({ at: rocketAt, radius: (CARGO_ROCKET_LENGTH * base) / 2 });
  return balls;
}

/** Your own leg names its two ends. */
export function pathWorlds(path: NonNullable<PendingThread['path']>, nodes: readonly LegStop[]): LegWorlds {
  const from = toWorld(path.from);
  const way = minus(toWorld(path.to), from);
  const length = Math.hypot(...way);
  if (!(length > 0)) return NONE;
  return { ahead: worldOf(targetNodeOf(nodes, path.to)), behind: worldOf(targetNodeOf(nodes, path.from)), along: [way[0] / length, way[1] / length, way[2] / length], length };
}

/** A contact is only a bearing (D24), so its worlds are the ones already drawn on that line. */
export function contactWorlds(contact: Contact, nodes: readonly LegStop[]): LegWorlds {
  const from = toWorld(contact.from);
  const way = minus(toWorld(contact.to), from);
  const span = Math.hypot(...way);
  if (!(span > 1e-6)) return NONE;
  const along: Vec3Tuple = [way[0] / span, way[1] / span, way[2] / span];
  let ahead: { node: LegStop; far: number } | null = null;
  let behind: { node: LegStop; far: number } | null = null;
  for (const node of nodes) {
    const to = minus(node.position, from);
    const far = dot(to, along);
    if (Math.hypot(to[0] - along[0] * far, to[1] - along[1] * far, to[2] - along[2] * far) > ON_LINE) continue;
    if (far > 0 ? !ahead || far < ahead.far : false) ahead = { node, far };
    if (far <= 0 && (!behind || far > behind.far)) behind = { node, far };
  }
  return { ahead: worldOf(ahead?.node), behind: worldOf(behind?.node), along, length: ahead && behind ? ahead.far - behind.far : Infinity };
}

/** How far from a world's centre the craft's middle must be for all of it to be clear; `nose` is 1 flying at the world, -1 away from it. */
function clearDistance(balls: readonly CraftBall[], { radius, reach: standsOut }: World, nose: 1 | -1): number {
  let clear = 0;
  for (const { at, radius: size } of balls) {
    const reach = radius * (standsOut + GAP) + size;
    const aside = Math.hypot(at[0], at[1]);
    if (aside < reach) clear = Math.max(clear, nose * at[2] + Math.sqrt(reach * reach - aside * aside));
  }
  return clear;
}

/** Where the craft is drawn, given the point its leg puts it at. */
export function clearanceOf({ ahead, behind, along, length }: LegWorlds, balls: readonly CraftBall[]): (at: Vec3Tuple) => Vec3Tuple {
  const push = (world: World | null, nose: 1 | -1) => {
    if (!world) return null;
    const hold = surfaceStandoff(world.radius);
    // Each world works on its own half of the leg, so the two never pull on one point.
    const room = Math.max(0, length / 2 - hold);
    const need = Math.min(clearDistance(balls, world, nose) - hold, room / EASE_FLOOR);
    if (!(need > 0)) return null;
    const span = Math.min(need * EASE, room);
    return (at: Vec3Tuple): number => {
      const far = nose * dot(minus(world.at, at), along);
      // The server holds a fleet at a point of its own; one inside the hold is brought out the rest of the way too.
      return need * Math.max(0, Math.min(1, 1 - (far - hold) / span)) + Math.max(0, hold - far);
    };
  };
  const back = push(ahead, 1);
  const forth = push(behind, -1);
  if (!back && !forth) return (at) => at;
  return (at) => {
    const shift = (forth?.(at) ?? 0) - (back?.(at) ?? 0);
    return [at[0] + along[0] * shift, at[1] + along[1] * shift, at[2] + along[2] * shift];
  };
}
