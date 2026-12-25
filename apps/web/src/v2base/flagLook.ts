import { GRID } from '@astera/rules/base2d';
import type { ClanTagTier } from '../api/schemas.js';

/**
 * THE CLAN FLAG BESIDE THE LOOT CAPSULE (owner 2026-12-07). VFX brief:
 *  - What happens: the raider plants its clan's flag on the strip next to the cargo rocket the moment it has landed: a thin
 *    dark pole shoots up, the cloth waves in the wind of the burn, tag on the clan's metal (navy with a cold edge: no metal yet).
 *  - Library: none fits (the packs hold banner icons, not a 3D flag). The pole is a metal box lit by the hulls' sky, the cloth
 *    one plane with a vertex wave (`waveAt`, same sum in the shader), the tag painted on a canvas in the game font.
 *  - Why: "this is whose plunder it is": the flag stands where the loot goes, so the raid reads as a clan's, not a stranger's.
 * Pure numbers here; `ClanFlag.tsx` draws them. Only with a clan: `flagFor` says null for none.
 */
export const FLAG = { poleH: 4.5, clothW: 2.6, clothH: 1.6, beside: 2, hz: 1.3, amp: 0.34 } as const;
/** How far along the cloth (0 pole, 1 free edge) the wave has travelled by one tile of its length: about 1.4 radians. */
const LAG = 1.4;
const HOIST_S = 0.5;

export interface FlagClan { tag: string; tier: ClanTagTier | null }

/** The clan a flag is for, or null for none (no clan, or a tag with nothing to write). */
export function flagFor(clan: { tag: string; tier?: ClanTagTier | null | undefined } | null | undefined): FlagClan | null {
  if (!clan || clan.tag.trim() === '') return null;
  return { tag: clan.tag.trim(), tier: clan.tier ?? null };
}

/**
 * Where the pole stands (grid tiles): `FLAG.beside` tiles along the rocket's edge strip, toward the middle of that edge so
 * the whole cloth stays in the grid, and the direction the cloth runs, away from the rocket. The chunks fly in from the
 * base's side of the grid, over the strip's inner edge, so a flag on the strip is out of their way.
 */
export function flagSpot(rocket: { x: number; y: number }): { pole: { x: number; y: number }; along: { x: number; y: number } } {
  const onX = Math.min(rocket.x, GRID.size - rocket.x) < Math.min(rocket.y, GRID.size - rocket.y);
  const other = onX ? rocket.y : rocket.x;
  const sign = other < GRID.size / 2 ? 1 : -1;
  const along = onX ? { x: 0, y: sign } : { x: sign, y: 0 };
  return { pole: { x: rocket.x + along.x * FLAG.beside, y: rocket.y + along.y * FLAG.beside }, along };
}

/** How far the cloth sways sideways at `u` (0 pole, 1 free edge), `seconds` on: nothing at the pole, `FLAG.amp` at the edge. */
export const waveAt = (u: number, seconds: number): number => FLAG.amp * u * Math.sin(2 * Math.PI * FLAG.hz * seconds - LAG * u * FLAG.clothW);

/** Wave constants for the shader, so it and `waveAt` are the same sum. */
export const WAVE_SHADER = { amp: FLAG.amp, omega: 2 * Math.PI * FLAG.hz, lag: LAG * FLAG.clothW } as const;

/**
 * The cloth is a plane running out from the pole along `along` (ground x, y = world x, z): `yaw` turns its +x there. The camera
 * looks from +x +z, so the plane's front shows when the cloth runs to the right of the screen, i.e. along (1, -1); on the
 * other runs we see its back and the picture is `mirrored` to read true.
 */
export function clothFacing(along: { x: number; y: number }): { yaw: number; mirrored: boolean } {
  return { yaw: Math.atan2(-along.y, along.x), mirrored: along.x - along.y < 0 };
}

/** The cloth's colours: the clan's metal, or dark navy with a cold edge before the clan has one. */
export function clothLook(tier: ClanTagTier | null): { cloth: string; ink: string; stripe: string } {
  switch (tier) {
    case 'GOLD': return { cloth: '#c9962b', ink: '#1a1405', stripe: '#f2d27a' };
    case 'SILVER': return { cloth: '#8e9aa8', ink: '#10161d', stripe: '#d5dde6' };
    case 'BRONZE': return { cloth: '#9a5f33', ink: '#1a0e06', stripe: '#d99a68' };
    default: return { cloth: '#0f1b30', ink: '#e9f6ff', stripe: '#4fb4ff' };
  }
}

/** 0 at the touchdown, 1 half a second later (smooth), then stays: the pole shoots up and the cloth unfurls with it. */
export function hoistAt(sinceLanded: number): number {
  const k = Math.min(1, Math.max(0, sinceLanded / HOIST_S));
  return k * k * (3 - 2 * k);
}
