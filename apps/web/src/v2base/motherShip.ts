import { GRID, type StoredResource } from '@astera/rules/base2d';
import { MEYDAN, fieldToWorld, formationPlaces, type BaseSide } from '@astera/rules/siege2d';
import { MOTHER_SHIP_LENGTH } from '../galaxy/pirateArt.js';
import { LAST_KILL } from './battleTime.js';
import { ICON_TILES, chunkCount } from './lootCargo.js';
import type { LiveRaid } from './liveRaid.js';
import type { Mote } from './siegeFx.js';

/**
 * THE PIRATES' MOTHER SHIP OVER A BATTLE (owner 2026-12-26: "Galakside 2–4 saat duran filo ve ana gemisi"). It hangs behind its
 * escort where a base would stand, takes no part in the fight and is never hit. VFX brief for its flight:
 * 1. What happens: the escort is gone, so its crew opens the belly doors to be lighter: the hold falls out, piece after piece,
 *    out to both sides, and bounces on the ground in the moon's low pull; then the four engines light, it swings its nose away and climbs out.
 * 2. Library: the ship is Synty POLYGON Sci-Fi Space's cruiser (`mother-ship.glb`); the pieces are the cargo counter's own
 *    icons (`ICON_ART`), a piece landing kicks up the siege sheet's `DUST`; the engines burn the studio's volume flame (`siege`).
 * 3. Why: the icons the commander counts in the corner fall from its belly, so the loot is what it threw away; a ship that
 *    turns its back and burns has given up. No glow and no halo: metal, dust and four flames.
 * Pure motion; `MotherShip.tsx` draws it and the battle never reads it.
 */
/** Its length on the ground (tiles): four Shields long. */
export const MOTHER_LENGTH = 13;
export const MOTHER_SCALE = MOTHER_LENGTH / MOTHER_SHIP_LENGTH;
/** Its height while it waits, clear over the ships (`SHIP_H`). */
export const MOTHER_H = 4.2;
/** Clear ground between its bow and its escort's rear row (tiles). */
const BOW_CLEAR = 0.5;
/** The battle over a pirate fleet is won: the mother ship drops its hold and goes. */
export const fieldBeaten = ({ battle }: Pick<LiveRaid, 'battle'>): boolean => battle?.fieldOnly === true && battle.finished && battle.field.winner === 'ATTACK';

/** An escort's rear and front rows (field depth) and how far to the sides it stands, kept: the drawing asks every frame. */
interface Escort { rear: number; front: number; aside: number }
const escorts = new WeakMap<object, Escort>();
function escortOf(defence: LiveRaid['defence']): Escort {
  if (!defence || defence.fleet.length === 0) return { rear: 0, front: 0, aside: 0 };
  let escort = escorts.get(defence);
  if (!escort) {
    const at = formationPlaces(defence.fleet, defence.formation, 'DEFENSE');
    escort = { rear: Math.min(...at.map((p) => p.y)), front: Math.max(...at.map((p) => p.y)), aside: Math.max(...at.map((p) => Math.abs(p.x - MEYDAN.width / 2))) };
    escorts.set(defence, escort);
  }
  return escort;
}
/** The depth its middle hangs at. */
const depthOf = (defence: LiveRaid['defence']): number => escortOf(defence).rear - BOW_CLEAR - MOTHER_LENGTH / 2;

/** Its place in base tiles: right behind the rear row its escort lines up in, so both are in one picture however few they are. */
export function motherSpot({ side, defence }: Pick<LiveRaid, 'side' | 'defence'>): { x: number; y: number } {
  return fieldToWorld(side, MEYDAN.width / 2, depthOf(defence));
}
/**
 * No base behind the pirates (faz-10 §2 "üssüz"): the land is moved so the field lies on the ground of the other side of its
 * deck, and what rises behind the mother ship is the open moon. The deck comes to lie behind the player's own strip.
 */
export function landOf(live: Pick<LiveRaid, 'side' | 'fieldOnly'> | null): readonly [number, number] | undefined {
  if (!live?.fieldOnly) return undefined;
  const middle = fieldToWorld(live.side, MEYDAN.width / 2, MEYDAN.depth / 2);
  return [2 * (middle.x - HALF), 2 * (middle.y - HALF)];
}
/** The way its nose points: at the attacker. */
export function motherYaw(side: BaseSide): number {
  const from = fieldToWorld(side, MEYDAN.width / 2, 0), foe = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth);
  return Math.atan2(foe.x - from.x, foe.y - from.y);
}

/** How long the battle opens on who waits there before the camera goes to the player's own strip. */
export const ESCORT_LOOK_MS = 2_000;
/** The opening: the whole escort with the mother ship behind it, in the part the HUD leaves clear. */
export function escortFrame({ side, defence }: Pick<LiveRaid, 'side' | 'defence'>, size: { width: number; height: number }, clear: { top: number; bottom: number }): { x: number; y: number; zoom: number } {
  const { front, aside } = escortOf(defence);
  const from = depthOf(defence) - MOTHER_LENGTH / 2 - 1, to = front + 2.5;
  const zoom = Math.min(size.width / Math.max(MOTHER_LENGTH, 2 * aside + 5), (size.height - clear.top - clear.bottom) / (to - from));
  const at = fieldToWorld(side, MEYDAN.width / 2, (from + to) / 2 + (clear.bottom - clear.top) / 2 / zoom);
  return { ...at, zoom };
}

/** The screen's shorter side as it flees (tiles): all of its length, and what fell from it. */
const FLEE_ACROSS = 24;
export const fleeFrame = (live: Pick<LiveRaid, 'side' | 'defence'>, size: { width: number; height: number }): { x: number; y: number; zoom: number } =>
  ({ ...motherSpot(live), zoom: Math.min(size.width, size.height) / FLEE_ACROSS });

/** From the kill that won the field: the last blast plays slowly, then the doors open, the engines light, and it is gone. */
export const DOORS_S = LAST_KILL.seconds;
export const BURN_S = DOORS_S + 1.1;
const TURN_S = 1.3;
const GONE_S = 2.6;
/** How long the picture stays on it after the battle (`useLiftoffHold`). */
export const FLEE_HOLD_MS = Math.round((BURN_S + 1.9) * 1000);

/**
 * When she is drawn while she waits (coordinator 2026-12-29: ships and shots vanished under her): above the ground's own pictures
 * (0 and below) and below the first shadow, ring or mark of a battle (1), so no part of a fight is ever hidden by her. What
 * falls from her comes out from under her hull. After her depth is `cleared`, the marks on the ground do not see her either.
 */
export const MOTHER_ORDER = { shadow: 0.1, hold: 0.2, rim: 0.3, hull: 0.4, flames: 0.9, cleared: 0.95 } as const;

/** `over`: she rises above the battle and is drawn over it, from the moment she turns to go. */
export interface MotherPose { away: number; h: number; turn: number; bank: number; pitch: number; throttle: number; gone: boolean; over: boolean }
const smooth = (u: number): number => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); };
/** `t` seconds since the field was won; null: it only waits. `away`: tiles flown along its new way; `turn`: 0–1 of a half turn. */
export function motherAt(t: number | null, seconds: number): MotherPose {
  const bob = Math.sin(seconds * 0.7) * 0.14;
  if (t === null || t < BURN_S) return { away: 0, h: MOTHER_H + bob, turn: 0, bank: 0, pitch: 0, throttle: t !== null && t > DOORS_S ? 0.35 : 0.16, gone: false, over: false };
  const s = t - BURN_S;
  const turn = smooth(s / TURN_S);
  const run = Math.max(0, s - TURN_S * 0.45);
  return {
    away: 9 * run * run, h: MOTHER_H + bob + 2.6 * run * run, turn, bank: Math.sin(Math.PI * Math.min(1, s / TURN_S)) * 0.42, pitch: -0.22 * smooth(run),
    throttle: 0.35 + 0.65 * smooth(s / 0.4), gone: s > GONE_S, over: true,
  };
}

export interface Piece { kind: StoredResource; start: number; x: number; z: number; vx: number; vz: number; spin: number }
const DROP_G = 9;
const FROM_H = MOTHER_H - 1.3;
const REST_H = ICON_TILES * 0.6;
export const FALL_S = Math.sqrt((2 * (FROM_H - REST_H)) / DROP_G);
const HOP_S = 0.42;
const unit = (n: number): number => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/** The hold's pieces, none when it is not known: as many of each resource as a building's chunks (`chunkCount`), doubled, mixed, one after another from the belly. */
export function holdPieces(hold: Readonly<Record<StoredResource, number>> | null): Piece[] {
  if (!hold) return [];
  const kinds = (['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const).flatMap((kind) => (hold[kind] > 0 ? Array.from({ length: chunkCount(hold[kind]) * 2 }, (_, i) => ({ kind, i })) : []));
  kinds.sort((a, b) => a.i - b.i);
  return kinds.map(({ kind }, n) => {
    // To one side and the other, clear of the hull the camera looks down on.
    const out = (n % 2 === 0 ? 1 : -1) * (3.6 + unit(n + 50) * 3), along = (unit(n + 9) - 0.5) * 5;
    return { kind, start: DOORS_S + (n / Math.max(1, kinds.length)) * 0.9, x: 0, z: (unit(n + 21) - 0.5) * 3.2, vx: out / (FALL_S + HOP_S), vz: along / (FALL_S + HOP_S), spin: unit(n + 33) * 6 };
  });
}
/** Where a piece is `t` seconds after the field was won, about the ship's middle; null before it falls. It hops once and lies still. */
export function pieceAt(p: Piece, t: number): { x: number; h: number; z: number; landed: boolean } | null {
  const s = t - p.start;
  if (s < 0) return null;
  const k = Math.min(s, FALL_S + HOP_S);
  const hop = Math.min(1, Math.max(0, (s - FALL_S) / HOP_S));
  const h = s < FALL_S ? FROM_H - 0.5 * DROP_G * s * s : REST_H + 0.55 * 4 * hop * (1 - hop);
  return { x: p.x + p.vx * k, h, z: p.z + p.vz * k, landed: s >= FALL_S };
}

/** The dust a piece kicks up where it lands (base tiles). */
export const landingDust = (x: number, y: number, seed: number): Mote[] => [{
  art: 'DUST', from: [x, y, 0.2], to: [x, y, 0.5], lob: 0, delay: 0, life: 0.55, size: [0.7, 1.6], wide: 1, reach: 'FACE', turn: seed, spin: 0.4, ground: false,
  color: '#b9b2a6', glow: 0, heat: false, cool: false, play: true, fade: [0.05, 0.5],
}];

/** Half the grid: base tiles to the scene's. */
export const HALF = GRID.size / 2;
