import { GRID } from '@astera/rules/base2d';

/**
 * THE CLAN FLAG BESIDE THE LOOT CAPSULE (owner 2026-12-07; its picture 2026-12-27). VFX brief:
 *  - What happens: the raider plants its clan's flag on the strip next to the cargo rocket the moment it has landed: a thin
 *    dark pole shoots up and the cloth unfurls with it, waving.
 *  - Library: the clan's own standard (`/assets/images/cosmetics/standards/<id>.svg`), the very cloth the galaxy flies over
 *    its fleets (`CosmeticFlag`): the skin its leader wears, or the default one. The pole is metal lit by the hulls' sky.
 *  - Why: "this is whose plunder it is": the flag stands where the loot goes, and it is the flag the players already know.
 * Pure numbers here; `ClanFlag.tsx` draws them.
 */
export const FLAG = { poleH: 4.5, clothW: 2.6, beside: 2 } as const;
const HOIST_S = 0.5;

/**
 * Where the pole stands (grid tiles): on the rocket's strip, on the side away from the bridge, `FLAG.beside` tiles clear of
 * the rocket. The cloth runs to the right of the screen (the base's own view looks from +x +z), so where that is back
 * toward the rocket the pole stands a cloth's width further out. The chunks fly in from the base's side of the grid, over
 * the strip's inner edge, so a flag on the strip is out of their way.
 */
export function flagSpot(rocket: { x: number; y: number }): { x: number; y: number } {
  const onX = Math.min(rocket.x, GRID.size - rocket.x) < Math.min(rocket.y, GRID.size - rocket.y);
  const away = (onX ? rocket.y : rocket.x) < GRID.size / 2 ? -1 : 1;
  const by = away * (away === (onX ? -1 : 1) ? FLAG.beside : FLAG.beside + FLAG.clothW);
  return onX ? { x: rocket.x, y: rocket.y + by } : { x: rocket.x + by, y: rocket.y };
}

/** The turn that lays the cloth along the camera's right (ground x, z): its picture faces the player however the base is turned. */
export const faceYaw = (right: { x: number; z: number }): number => Math.atan2(-right.z, right.x);

/** 0 at the touchdown, 1 half a second later (smooth), then stays: the pole shoots up and the cloth unfurls with it. */
export function hoistAt(sinceLanded: number): number {
  const k = Math.min(1, Math.max(0, sinceLanded / HOIST_S));
  return k * k * (3 - 2 * k);
}
