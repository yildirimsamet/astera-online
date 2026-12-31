import type { ShipSkinId } from '@astera/rules';
import type { CommanderHull, ShipType } from '@astera/rules/base2d';
import { FLEET_V2_ASSET_MANIFEST } from '../ui/fleet-v2-assets.js';
import { KIT_SHIPS } from './kitModels.js';
import { TEAM_MARK, unitLook } from './shipLook.js';
import { moveNumbers, type Renumbering } from './renumber.js';
import { SHIP_H } from './siegeFx.js';

/**
 * THE SHIPS' ENGINES (owner 2026-12-03, H6; 2026-12-06: the battle must read by eye, no flame may hide it). VFX brief:
 * - What happens: the drives that push a ship burn out behind it, a short lick idling, a little longer flat out, never
 *   longer than the hull; in battle it burns in its side's colour (`TEAM_MARK`), so a glance tells the sides apart.
 * - Library: `assets/vfx/engine-flames/flow-noise.png` (Astera's engine flames, as a Commander Ship burns) scrolled through a
 *   drawn tongue: white-hot at the bell, its side's colour, torn at the tip (owner 2026-12-31; `trail01` read as a pale stick).
 * - Why: it says this thing flies, which way and whose it is, without streaks crossing the fight.
 *
 * WHAT THE DRIVES DO (owner 2026-12-31: "egzoz alevleri, uçuş kalitesi"; GF-07, AN-04): they spool up faster than they die
 * down; in a turn the outer one burns longer and the fire swings to push the tail round; at the order to attack they light
 * in a wave from the front rank to the back.
 */
interface Nozzles { side: readonly number[]; back: number; wide: number }
/** Where a hull's nozzles are, as parts of its length: to each side of its middle, and back from it. */
const NOZZLES: Readonly<Record<ShipType, Nozzles>> = {
  // 2026-12-15 hulls (owner pick): read off each stern's rear view, in the baked hull's units (0.5 = its widest reach).
  SWARM: { side: [-0.123, 0.123], back: 0.4, wide: 0.13 },
  SNIPER: { side: [-0.158, -0.066, 0.066, 0.158], back: 0.44, wide: 0.08 },
  SHIELD: { side: [-0.248, -0.153, 0.153, 0.248], back: 0.41, wide: 0.065 },
  BOMBER: { side: [-0.136, 0, 0.136], back: 0.42, wide: 0.09 },
  BULWARK: { side: [-0.175, -0.097, 0.097, 0.175], back: 0.46, wide: 0.08 },
  SHREDDER: { side: [-0.174, 0.174], back: 0.43, wide: 0.14 },
  HUNTER: { side: [-0.08, 0.08], back: 0.4, wide: 0.09 },
  REPAIR: { side: [-0.071, 0.071], back: 0.44, wide: 0.11 },
  GUARDIAN: { side: [-0.11, 0, 0.11], back: 0.48, wide: 0.1 },
  ASSASSIN: { side: [0], back: 0.41, wide: 0.17 },
  LANCER: { side: [-0.101, 0.101], back: 0.455, wide: 0.14 },
  // 2026-12-16 (owner): Girdap's and EMP's own new hulls.
  VORTEX: { side: [-0.15, 0.15], back: 0.44, wide: 0.12 },
  EMP: { side: [-0.055, 0.055], back: 0.44, wide: 0.1 },
  // 2026-12-24 (owner's hulls): the Hook's two pairs, one over the other and one flame from above; the Mirror's two; the
  // Colossus's row of four.
  HOOK: { side: [-0.091, 0.091], back: 0.465, wide: 0.12 },
  MIRROR: { side: [-0.085, 0.085], back: 0.297, wide: 0.1 },
  COLOSSUS: { side: [-0.155, -0.052, 0.052, 0.155], back: 0.44, wide: 0.09 },
};
/** A look worn on a type burns at its own engines (owner 2026-12-24); `SHIP_SKIN_DRIVES` has them for the galaxy. */
const SKIN_NOZZLES: Readonly<Partial<Record<ShipSkinId, Nozzles>>> = {
  'ship-red-dragon': { side: [0], back: 0.42, wide: 0.17 },
  'ship-skull': { side: [-0.059, 0.059], back: 0.48, wide: 0.09 },
};
/** The most nozzles a hull has. */
export const MOST_NOZZLES = 4;
/** At the base each hull burns in its own drive colour, the galaxy's trail for it (owner 2026-12-15); in battle in its side's (owner 2026-12-22, G-02). */
const driveOf = (ship: ShipType): string => FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]].trail.color;
/** Flame flicker angular rate (rad/s): half the old 31 rad/s so jets breathe cleanly instead of jittering (owner 2026-12-14). */
export const JET_FLICKER_RATE = 4;

export interface Jet { x: number; y: number; /** The hull's height. */ h: number; /** The way it burns. */ dx: number; dy: number; length: number; width: number; color: string; /** How hard this drive pushes, 0–1. */ push: number }

/** The pace at which a drive gives all it has (tiles a second), and the least it burns, a pilot light. */
const FULL_PACE = 2.4;
const PILOT = 0.12;
/** How fast a drive takes up a push and lets it go (1/s). */
const SPOOL_UP = 9;
const SPOOL_DOWN = 3.5;
/** The pace a drive burns for, `seconds` after `burn`, now that the ship makes `pace`. */
export const spool = (burn: number, pace: number, seconds: number): number =>
  burn + (pace - burn) * (1 - Math.exp(-(pace > burn ? SPOOL_UP : SPOOL_DOWN) * seconds));

/** A turn this fast (rad/s) works the drives all it can: this much more on the outer one, this far aside. */
const FULL_TURN = 3;
const TURN_BIAS = 0.25;
const TURN_SWING = 0.28;
/** The turn is evened out over this long (s): steering round a neighbour this way and back must not wag the flames. */
const TURN_SMOOTH = 0.2;
/** A ship coming down on its jets burns as at this pace. */
const FALL_PACE = 3;

/** What each ship asks of its drives, from where it was drawn last: the pace they burn for, and how fast it turns (rad/s, + towards +x). */
export class Thrust {
  private readonly at = new Map<number, { x: number; y: number; yaw: number; pace: number; turn: number }>();
  step(u: { idx: number; x: number; y: number; fall?: number | undefined }, yaw: number, seconds: number): { pace: number; turn: number } {
    const was = this.at.get(u.idx) ?? { x: u.x, y: u.y, yaw, pace: 0, turn: 0 };
    const pace = (u.fall ?? 0) > 0 ? FALL_PACE : spool(was.pace, forwardPace(u.x - was.x, u.y - was.y, yaw, seconds), seconds);
    const turning = seconds > 0 ? Math.atan2(Math.sin(yaw - was.yaw), Math.cos(yaw - was.yaw)) / seconds : was.turn;
    const turn = was.turn + (turning - was.turn) * (1 - Math.exp(-seconds / TURN_SMOOTH));
    this.at.set(u.idx, { x: u.x, y: u.y, yaw, pace, turn });
    return { pace, turn };
  }
  /** The battle numbered its ships anew (`numbersAtStart`): each keeps its own drive. */
  renumber(moved: Renumbering): void { moveNumbers(this.at, moved); }
  /** Only the ships still flying are remembered. */
  keep(alive: ReadonlySet<number>): void { for (const idx of this.at.keys()) if (!alive.has(idx)) this.at.delete(idx); }
}

/** The order to attack runs from the front rank to the back in this long at most (s), this much a tile. */
export const IGNITE_S = 0.6;
const IGNITE_A_TILE = 0.07;
/** When each ship's drives light after the order (s), by how far it stands behind its side's foremost. */
export function ignitionDelays(units: readonly { idx: number; x: number; y: number; team: 'ATTACK' | 'DEFENSE' }[], yawOf: (idx: number) => number): Map<number, number> {
  const ahead = units.map((u) => ({ idx: u.idx, team: u.team, at: u.x * Math.sin(yawOf(u.idx)) + u.y * Math.cos(yawOf(u.idx)) }));
  const front = { ATTACK: -Infinity, DEFENSE: -Infinity }, back = { ATTACK: Infinity, DEFENSE: Infinity };
  for (const u of ahead) { front[u.team] = Math.max(front[u.team], u.at); back[u.team] = Math.min(back[u.team], u.at); }
  return new Map(ahead.map((u) => [u.idx, (front[u.team] - u.at) * Math.min(IGNITE_A_TILE, IGNITE_S / Math.max(1e-6, front[u.team] - back[u.team]))]));
}
const FLARE_UP = 0.1;
const FLARE_DOWN = 0.7;
/** How far a drive leaps up `since` seconds after it was lit, 0–1. */
export const flareOf = (since: number): number =>
  since <= 0 || since >= FLARE_UP + FLARE_DOWN ? 0 : since < FLARE_UP ? since / FLARE_UP : (1 - (since - FLARE_UP) / FLARE_DOWN) ** 2;

/** How fast a ship goes the way its nose points (tiles a second): shoved aside or back in a crowd, it only idles. */
export function forwardPace(dx: number, dy: number, yaw: number, seconds: number): number {
  if (seconds <= 0) return 0;
  return Math.max(0, (dx * Math.sin(yaw) + dy * Math.cos(yaw)) / seconds);
}

/** A Rage capsule's drive (R5): its own red-violet (the capsule's `#e0367a`), hotter to read over the engines' own. */
export const RAGE_JET = '#ff4a9a';
/**
 * A loaded blow (Run-up full, Avenger's three fallen; 2026-12-24). What happens: the drives take the charge and burn
 * half as long again until the blow is struck. Asset: the same tongue (`flow-noise.png`). Why: the player sees which ship is
 * about to hit hard, on the ship itself, with no new mark over the fight.
 */
const CHARGED = 1.55;

/** A Commander Ship's own flames (`CommanderHulls`) at what its drives give: `throttle` 0–1, `length` times its engines' own. */
export function commanderBurn(pace: number, flare: number, charged: boolean): { throttle: number; length: number } {
  const push = Math.max(PILOT, Math.min(1, pace / FULL_PACE), flare);
  return { throttle: charged ? 0.94 : 0.55 + 0.35 * push, length: (0.72 + 0.4 * push + 0.2 * flare) * (charged ? 1.35 : 1) };
}

/** Commander flagship engine nozzles (read off each polished stern, in normalized hull units). */
const COMMANDER_NOZZLES: Readonly<Record<CommanderHull, Nozzles>> = {
  AKINCI: { side: [-0.14, 0.14], back: 0.44, wide: 0.14 },
  HISAR: { side: [-0.22, -0.08, 0.08, 0.22], back: 0.46, wide: 0.10 },
  KILAVUZ: { side: [-0.15, 0, 0.15], back: 0.45, wide: 0.11 },
};
const COMMANDER_JET_COLOR: Readonly<Record<CommanderHull, string>> = {
  AKINCI: '#ffae42',
  HISAR: '#52c8ff',
  KILAVUZ: '#b48cff',
};

/** A ship's flames: `yaw` as `Headings` gives it, `pace` in tiles a second and `turn` as `Thrust` gives them; none in stealth (owner 2026-12-09 M2). */
export function jetsOf(u: { idx: number; ship: ShipType; commander?: CommanderHull | undefined; x: number; y: number; h?: number; team?: 'ATTACK' | 'DEFENSE'; faded?: boolean; raged?: boolean; charged?: boolean; turn?: number; flare?: number }, yaw: number, pace: number, seconds: number, skin?: ShipSkinId | null): Jet[] {
  if (u.faded) return [];
  const n = u.commander ? COMMANDER_NOZZLES[u.commander] : ((skin ? SKIN_NOZZLES[skin] : undefined) ?? NOZZLES[u.ship]);
  const size = unitLook(u);
  const fx = Math.sin(yaw), fy = Math.cos(yaw);
  const flare = u.flare ?? 0;
  const push = Math.max(PILOT, Math.min(1, pace / FULL_PACE), flare);
  const swing = Math.max(-1, Math.min(1, (u.turn ?? 0) / FULL_TURN));
  // The fire leaves towards the side the nose turns to: that pushes the tail the other way.
  const aside = swing * TURN_SWING, along = Math.hypot(1, aside);
  const dx = (-fx + fy * aside) / along, dy = (-fy - fx * aside) / along;
  const color = u.raged === true
    ? RAGE_JET
    : u.commander
      ? (u.team === 'DEFENSE' ? '#ff7a52' : COMMANDER_JET_COLOR[u.commander])
      : u.team ? TEAM_MARK[u.team] : driveOf(u.ship);
  return n.side.map((side, i) => {
    const t = seconds * JET_FLICKER_RATE + u.idx * 2.1 + i * 4.7;
    const flicker = 1 + 0.13 * Math.sin(t) + 0.09 * Math.sin(t * 2.37 + 1);
    return {
      h: u.h ?? SHIP_H, x: u.x - fx * n.back * size + fy * side * size, y: u.y - fy * n.back * size - fx * side * size,
      dx, dy, push,
      length: Math.min(size * 0.98, size * (0.18 + 0.38 * push) * flicker * (1 - Math.sign(side) * swing * TURN_BIAS) * (1 + 0.35 * flare) * (u.charged === true ? CHARGED : 1)),
      width: size * n.wide * (0.92 + 0.08 * Math.sin(t * 1.7)),
      color,
    };
  });
}
