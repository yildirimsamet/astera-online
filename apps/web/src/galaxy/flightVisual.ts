import type { HullId } from '@astera/rules';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';
import { slotAt, type Marker } from './Squadrons.js';

type Vec3Tuple = [number, number, number];

/** Hull identity is visible in its rim, wake and drive—not inferred from mission kind. */
export const HULL_LIGHT: Record<HullId, { glow: string; flame: string }> = {
  ...Object.fromEntries(Object.entries(FLEET_V2_ASSET_MANIFEST).map(([id, asset]) => [
    id,
    { glow: asset.light.color, flame: asset.trail.color },
  ])) as Record<keyof typeof FLEET_V2_ASSET_MANIFEST, { glow: string; flame: string }>,
  BASTION: { glow: '#ff6548', flame: '#ffad78' },
  HARPOON: { glow: '#b968ff', flame: '#dda8ff' },
  THORN: { glow: '#ff7845', flame: '#ffc07c' },
  PROSPECTOR: { glow: '#ffb057', flame: '#ffd9a8' },
};

/**
 * The authored sizes drawn closer together round their middle (owner 2026-12-08: "birisi pire gibi birisi dev gibi"):
 * the square root of each one's ratio to the middle, so the order stays and 0.7 … 3 becomes about 1 … 2.
 */
const MIDDLE_SCALE = 1.4;
const closer = (scale: number): number => MIDDLE_SCALE * Math.sqrt(scale / MIDDLE_SCALE);

/**
 * Relative visual presence after `orientedCraft` has centred and normalised a model.
 *
 * Normalisation deliberately removes arbitrary exporter dimensions. This authored
 * multiplier puts the intended distinction back: a Dart stays compact beside a
 * Citadel, while the preserved ground/mining catalog keeps its established size.
 * It belongs beside the model metadata and is consumed by every hull-dependent
 * flight effect so the body, wake, exhaust and count pips cannot drift apart.
 */
export const HULL_VISUAL_SCALE: Record<HullId, number> = {
  ...Object.fromEntries(Object.entries(FLEET_V2_ASSET_MANIFEST).map(([id, asset]) => [
    id,
    closer(asset.scale),
  ])) as Record<keyof typeof FLEET_V2_ASSET_MANIFEST, number>,
  BASTION: 1,
  HARPOON: 1,
  THORN: 1,
  PROSPECTOR: 1,
};

/** The world-space size for one authored hull at the caller's formation baseline. */
export const hullVisualScale = (hull: HullId, base: number): number =>
  base * HULL_VISUAL_SCALE[hull];

/**
 * Empty space around the largest hull in a formation.
 *
 * `slotOffset`'s closest two unit slots are about 0.59 apart. Multiplying the
 * largest authored hull size by 1.8 keeps even that closest pair just over one
 * full model-width apart. A mixed formation therefore makes room for a Citadel
 * instead of placing it on the same Dart-sized grid as everything else.
 */
export const FORMATION_SPACING = 1.8;

/**
 * HOW MUCH OF THE WING'S ROOM ONE CRAFT TAKES, as a power of its own size.
 *
 * Two would be the strict answer — room is area, and area goes as the square — and
 * two is very slightly wrong in the one direction that shows. A wing is laid out
 * heaviest-first, so a capital's nearest neighbours out along the spiral are the
 * SMALL craft behind it, and at a strict area share those advance the radius so
 * slowly that they close inside the capital's own length. Below two, a small craft
 * is given a little more room than its area strictly needs, which is what buys the
 * capital its clearance back.
 *
 * 1.6 is where a mixed wing's tightest pair returns to exactly the clearance a
 * single-hull wing already has (`flight-visual.test.ts` measures both and compares
 * them, rather than trusting this number). It costs about eight per cent of extent
 * against a strict share, on a formation that is still a third the size of the one
 * grid it replaced. A wing of one hull is unaffected at any exponent: every ratio
 * is one, and one to any power is one.
 */
export const FOOTPRINT_EXPONENT = 1.6;

export interface FormationLayout {
  readonly slots: Vec3Tuple[];
  /** Largest world-space hull size, shared by formation decorations. */
  readonly scale: number;
}

/**
 * ONE SIZE-AWARE LAYOUT, shared by owned fleets and resolved foreign contacts.
 *
 * PACKED BY FOOTPRINT, ORDERED BY WEIGHT. Owner report, against the wing in their
 * screenshot: a Cataclysm leading nineteen Darts, every Dart alone in a hole three
 * of its own lengths across.
 *
 * The cause was one grid for the whole squadron, sized by the largest hull in it.
 * That was very nearly free while the authored sizes ran 0.84 to 1.38 and became
 * the picture the moment a capital was authored at four times a Dart: the biggest
 * ship set a spacing that every other ship was then spread on, so the more mixed a
 * fleet the emptier it looked — and a fleet is at its most mixed exactly when it is
 * the interesting one.
 *
 * So the radius advances with the ROOM ALREADY SPENT rather than with the number of
 * craft placed, which is the same `sqrt` growth generalised: at one unit per craft
 * it reproduces the old spiral exactly, and at a Dart's share of a Cataclysm it
 * advances by a twelfth as much. Small craft close up behind the capital instead of
 * inheriting its lattice.
 *
 * AND THE HEAVIEST HULL LEADS. That falls out of needing an order to spend the room
 * in — but it is also the half the owner asked for by name, and it is the game's own
 * reading of a squadron: a wing reads as its biggest ship (`leadHull`), so the
 * biggest ship is the one at the point of it.
 *
 * THE SLOT LIST STAYS IN THE CALLER'S ORDER. Pips, drive lights, rank badges and a
 * volley all index this against the marker list they were built from; a layout that
 * reordered its own output would hang every one of those on the wrong ship.
 */
export function formationLayout(
  markers: readonly Marker[] | null,
  base: number,
): FormationLayout {
  if (markers === null) return { slots: [[0, 0, 0]], scale: base };

  const sizes = markers.map((marker) => hullVisualScale(marker.hull, base));
  const scale = sizes.reduce((largest, size) => Math.max(largest, size), base);
  const spacing = scale * FORMATION_SPACING;

  // Heaviest first, and stable: two hulls of one size keep the order they arrived
  // in, so a squadron's own groups stay together instead of interleaving.
  const byWeight = sizes
    .map((_, index) => index)
    .sort((a, b) => sizes[b]! - sizes[a]! || a - b);

  const slots: Vec3Tuple[] = new Array<Vec3Tuple>(markers.length);
  let spent = 0;
  for (const [place, index] of byWeight.entries()) {
    slots[index] = slotAt(place, Math.sqrt(spent), spacing);
    spent += (sizes[index]! / scale) ** FOOTPRINT_EXPONENT;
  }

  return { slots, scale };
}

/**
 * THE COMMANDER SHIP AT THE REAR OF ITS FLEET (Y9, doc 23). Its length in `base` units: larger
 * than a Dart, close to a Citadel. Owner 2026-11-09: twice its previous galaxy size.
 */
export const ESCORT_LENGTH = 2.3;

/** A warship craft's length on the disc, in `CRAFT_SCALE`s (the fleet route's model). */
export const FLEET_CRAFT = 0.225;

/** Behind the rearmost slot (the wing flies nose +Z), on the formation's centre line; with no wing left, on the centre. */
export function escortSlot(layout: FormationLayout, base: number): Vec3Tuple {
  if (layout.slots.length === 0) return [0, 0, 0];
  const rear = layout.slots.reduce((last, slot) => Math.min(last, slot[2]), 0);
  return [0, 0, rear - (layout.scale + ESCORT_LENGTH * base) / 2 - layout.scale * 0.3];
}

export const DEATH_STAR_LIGHT = { glow: '#ff274d', flame: '#ff6b3d' } as const;

/** Ordinary focus geometry stays inside the hull's visual footprint. */
export const TRACKING_MARK = {
  standardRadius: 1.35,
  ringOuter: 1.035,
  fleetTickWidth: 0.045,
  fleetTickLength: 0.42,
} as const;

/**
 * Radar's unresolved return is gameplay, not tracking furniture.
 *
 * It stays hue-neutral until an inbound leg earns the threat red, but its larger,
 * thicker additive mark must survive a star field on a portrait phone. Keeping
 * these values separate preserves the deliberately restrained probe/fleet rings.
 */
export const UNKNOWN_CONTACT_MARK = {
  radius: 1.65,
  ringOuter: 1.14,
  opacity: 0.88,
  focusedOpacity: 1,
  glyphScale: 2.5,
  glyphOpacity: 0.92,
  focusedGlyphOpacity: 1,
} as const;

/**
 * HOW FAR AWAY THE THING A FORMATION IS AIMING AT MAY BE TREATED AS BEING.
 *
 * Every member aims from its OWN slot at one shared point, which is what stops a
 * squadron reading as a rigid lattice (`visual-design.md`). That is right while
 * the point is far off — the slots come out very nearly parallel — and it falls
 * apart when the point is as close as the formation is wide: the outer ships turn
 * hard inward, and each one turns the opposite way from the ship on the other
 * side of the axis.
 *
 * WHICH IS EXACTLY WHAT A HEADING SAMPLE IS. A published bearing window ends
 * wherever the craft will be a few seconds later, and a pirate's window is ten
 * seconds long — under one and a half world units at these speeds, against a slot
 * spread of nearly one. Aimed literally at that, the noses swung wider and wider
 * as the craft ate the chord and then snapped back the moment the next window
 * arrived. A heading is a DIRECTION; the distance to the sample that expressed it
 * is not information the picture should be using.
 *
 * The floor is a multiple of the formation's own size, so it scales with the
 * squadron rather than being a magic number tuned against one hull. Convergence is
 * still available where it is meant: an engagement aims at the world being fired
 * on, which is a real place and comfortably outside this.
 */
export const FORMATION_AIM_FLOOR = 12;

export const formationAimDistance = (raw: number, formationScale: number): number =>
  Math.max(raw, formationScale * FORMATION_AIM_FLOOR);

/** Unit direction from one formation slot to the parent-local common target. */
export function formationAimDirection(
  offset: readonly [number, number, number],
  targetDistance: number,
  out: Vec3Tuple = [0, 0, 0],
): Vec3Tuple {
  const dx = -offset[0];
  const dy = -offset[1];
  const dz = targetDistance - offset[2];
  const length = Math.hypot(dx, dy, dz);
  if (length < 1e-9) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 1;
    return out;
  }
  out[0] = dx / length;
  out[1] = dy / length;
  out[2] = dz / length;
  return out;
}
