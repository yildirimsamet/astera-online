import type { Renumbering } from './renumber.js';
import { GRID, type ShipType } from '@astera/rules/base2d';
import { SHELL_RADIUS, WELL } from '@astera/rules/siege2d';
import type { CapsuleType } from '@astera/rules/base2d';
import { CAPSULE_ART } from './art.js';
import type { FxArt } from './siegeFxArt.generated.js';
import { floorAt } from './moonLand.js';
import { SCALE } from './rocket.js';
import { alongHull } from './shipLook.js';
import type { SiegeMoment } from './siegeView.js';

/**
 * THE BATTLE'S EFFECTS (owner 2026-12-03, 7–8). VFX briefs: what happens in the world, the library picture, why.
 * - GUN FIRE AND HITS (owner 2026-12-05). What happens: a gun fires (a ragged blast leaves the barrel along the shot), the
 *   round strikes metal (a hard white spiky flash, white-hot sparks spray and fall), a heavy hit leaves a little black smoke.
 *   Library: Space Combat Kit `muzzleflash--muzzlespit` (the muzzle blast); the sheet's existing `SPIKES` (`t-impact`) for
 *   the flash and `STREAK` (via `shards`) for the sparks. Why: hard, jagged, directional shapes read as weapons tearing
 *   metal; twinkles and petals read as magic.
 * - LAND: a carrier lets a ship go; it falls in on its engines and its exhaust rolls the dust outward.
 *   `whiteshockwave01` laid on the ground, `impactwhite`-like jets left out. Says: yours, here, now.
 * - Ships, each in its hull's colour (H5), from its nose: SWARM two wing guns stitch short pulses (`projectile-energy`);
 *   SNIPER a rail gun splits the air, a lance with the air torn round it, there and gone (`beam-gun`, `laserbeam06`,
 *   `t-impact-03`); SHIELD a slow heavy slug that rings on the hull (`trail01`, `impactring01`); BOMBER a burning bomb
 *   lobbed in (`fireball`, `explosionanimated`, `explosionshockwave`); ASSASSIN a pass and two cuts across the target
 *   (`trail01`, `slash02`, `flare01`); VORTEX a twisted field that drags at the machines (`trail06`, `twirl01`,
 *   `t-vortex-1`); EMP a discharge that crawls over the metal and a ring of it let go (`electricline01`,
 *   `circlewave02`); REPAIR a steady welding beam of nanites (`beam`, `t-heal-01`).
 * - Where a shot lands (H6): a hard white flash, the weapon's own mark, bits of hot metal thrown off it (`fx--transparent-flash`)
 *   and, for the heavy ones, smoke. A ship lost bursts, and what is left of it falls burning and digs in (`fireball`).
 * - Guns: BASTION a shell with a muzzle flame (`impactflame01`); HARPOON a bolt of steel (`flare02`); MORTAR a lobbed
 *   charge (`explosionanimated`, `whiteshockwave01`); THORN a plasma lance (`laserbeam02`, `impactring01`); ARC_PYLON
 *   lightning (`electricline01`).
 * - LOSS, FALL: `explosionanimated` and its smoke, dust, a cracked floor (`groundcracklarge01`). BREAK: the barrier's
 *   charge letting go (`electricline01`, `t-impact02`). TRAP: a blast (PLASMA_MINE), a spring's shove (PULSE_SPRING), a
 *   discharge (EMP_TRAP).
 * The attacker's light is cold, the base's is warm: whose shot it is reads before what it is.
 */
export interface Mote {
  art: FxArt;
  /** Tiles and height over the ground. */
  from: readonly [number, number, number];
  to: readonly [number, number, number];
  /** Height of its arc over the straight way. */
  lob: number;
  delay: number;
  life: number;
  /** World units, at its start and its end; `wide` times as long along its way. */
  size: readonly [number, number];
  wide: number;
  /** FACE: upright to the viewer, turned `turn`; ALONG: lies along its way; BEAM: stretched from end to end. */
  reach: 'FACE' | 'ALONG' | 'BEAM';
  turn: number;
  spin: number;
  ground: boolean;
  color: string;
  /** 1: adds its light; 0: covers what is behind. */
  glow: number;
  /** Coloured by how bright the picture is (fire), not one colour. */
  heat: boolean;
  /** A fireball that cools as it lives (white, yellow, red, soot) and whose dim edges eat away (`fireOf`). */
  cool: boolean;
  /** PLAY its frames once over its life, or hold one (`held`). */
  play: boolean;
  held?: number;
  /** Parts of its life spent coming in and going out. */
  fade: readonly [number, number];
}

const HALF = GRID.size / 2;
export const SIEGE_FX_SHEET = '/assets/v2base/siege-fx.webp';
/** How high a ship flies: over the walls and the low roofs, its shadow clear of it (owner 2026-12-03, H7). */
export const SHIP_H = 2.3;
/** How long a dropped ship takes to come down. */
export const LANDING_S = 0.42;
/**
 * Colour where it is needed (owner 2026-12-06, GF-15 / UI-13): our fire is one cold tone, theirs one warm tone; only
 * a heal (green) and a hold on the enemy (violet) say something else. The type is read from the shot's shape.
 */
const OURS = '#8fd6ff';
const HEAL = '#62f0a0';
const CONTROL = '#b48cff';
const COLD: Readonly<Record<ShipType, string>> = {
  SWARM: OURS, BULWARK: OURS, SNIPER: OURS, SHIELD: OURS, REPAIR: HEAL, SHREDDER: CONTROL,
  BOMBER: OURS, HUNTER: OURS, GUARDIAN: OURS, ASSASSIN: OURS, LANCER: OURS, VORTEX: CONTROL, EMP: CONTROL, HOOK: OURS, MIRROR: OURS, COLOSSUS: OURS,
};
const HOSTILE = '#ff8a5a';
/** Bare metal: a cable, a claw, a plate torn off. It belongs to neither side's light. */
const STEEL = '#aeb9c6';
/**
 * A Bomber's fire (owner 2026-12-15: "Bombardıman yani alev, ateş", orange/red): the bomb burns whoever drops it; the mark
 * where it falls is orange for ours and red for theirs, so the side still reads. fx-lab `show=bomb`, picked of 4 (the
 * comet body over FLAME and TONGUE, the dashed ring over the RING star and SCORCH).
 */
const BOMB_FIRE = '#ff7a2a';
const BOMB_MARK = { ours: '#ff9a3c', theirs: '#ff3f2e' } as const;
/** Room a ship takes, so its blast fits it. */
// Twice the old size, as the hulls were doubled (owner 2026-12-05); a Swarm's drones half again.
/** The blast of a ship with no drawn hull (nothing on the field to measure): tiles. */
const BLAST: Readonly<Record<ShipType, number>> = { SWARM: 0.5, BULWARK: 0.9, SNIPER: 1.1, SHIELD: 0.9, REPAIR: 0.8, SHREDDER: 0.85, BOMBER: 0.8, HUNTER: 0.8, GUARDIAN: 0.8, ASSASSIN: 0.9, LANCER: 1, VORTEX: 0.8, EMP: 0.8, HOOK: 1, MIRROR: 0.8, COLOSSUS: 1.4 };
export const BULK: Readonly<Record<ShipType, number>> = { SWARM: 0.56, BULWARK: 1.5, SNIPER: 1.03, SHIELD: 1.5, REPAIR: 1.5, SHREDDER: 1.35, BOMBER: 1.22, HUNTER: 1.13, GUARDIAN: 1.5, ASSASSIN: 1.22, LANCER: 1.32, VORTEX: 1.41, EMP: 1.41, HOOK: 1.4, MIRROR: 1.46, COLOSSUS: 1.52 };
/** A ship's weight class by its hull's room: its death and its landing sound and feel by it (owner 2026-12-22). */
export type Heft = 'LIGHT' | 'MIDDLE' | 'HEAVY';
export const heftOf = (ship: ShipType): Heft => (BULK[ship] < 1.1 ? 'LIGHT' : BULK[ship] < 1.4 ? 'MIDDLE' : 'HEAVY');

type At = readonly [number, number, number];
export const mote = (art: FxArt, at: At, over: Partial<Mote>): Mote => ({
  art, from: at, to: at, lob: 0, delay: 0, life: 0.3, size: [1, 1], wide: 1, reach: 'FACE', turn: 0, spin: 0, ground: false,
  color: '#ffffff', glow: 1, heat: false, cool: false, play: true, fade: [0, 0.35], ...over,
});
const spark = (at: At, color: string, size: number, delay: number, turn = 0): Mote =>
  mote('SPARK', at, { color, delay, life: 0.24, size: [size * 0.6, size], turn });
/** A detonation (owner 2026-12-05, hard, not a soft puff): a covering fireball, red-hot at its rim, then black soot rising. */
const boom = (at: At, size: number, delay: number, color = '#ff6a1a'): Mote[] => [
  mote('BOOM', [at[0], at[1], at[2] + size * 0.12], { color, heat: true, cool: true, glow: 0.1, delay, life: 0.62, size: [size * 0.75, size], fade: [0, 0.25] }),
  mote('SMOKE', [at[0], at[1], at[2] + size * 0.2], {
    to: [at[0], at[1], at[2] + size * 0.2 + size * 0.45], color: '#2a2420', glow: 0, heat: true, delay: delay + 0.22, life: 0.9, size: [size * 0.45, size * 0.9], fade: [0.2, 0.5],
  }),
];
/**
 * A warship blows apart (savaş kalbi §10.5, B1 E1; VFX brief). What happens: the reactor lets go, a spiked white-hot core
 * tears out, rolls into a fireball throwing ejecta, then collapses into dark smoke that rises. Asset: `DEATH`, Astera's
 * own render (assets/source/battle-fx/ship-death, Blender), with `BOOM` (space-combat-kit `explosionanimated`) rolling
 * inside it, both cooling white, yellow, red, soot and breaking up (`fireOf`), then the soot of `boom`. Why: the battle's
 * biggest moment reads as one hard event at 350 px, not a soft puff (owner 2026-12-05).
 */
const death = (at: At, size: number): Mote[] => [
  mote('DEATH', [at[0], at[1], at[2] + size * 0.1], { color: '#ff6a1a', heat: true, cool: true, glow: 0.1, life: 1.3, size: [size, size], fade: [0, 0.1] }),
  // Inside the core a fireball rolls (fx-lab 2026-12-15: of DEATH alone, BOOM alone, smoke as fire and both, both read
  // deepest — white-hot pockets inside a darkening rim).
  mote('BOOM', [at[0], at[1], at[2] + size * 0.1 + 0.05], { color: '#ff6a1a', heat: true, cool: true, glow: 0.1, delay: 0.1, life: 1.25, size: [size * 0.55, size * 0.95], fade: [0, 0.1] }),
  mote('SMOKE', [at[0], at[1], at[2] + size * 0.2], {
    to: [at[0], at[1], at[2] + size * 0.2 + size * 0.55], color: '#2a2420', glow: 0, heat: true, delay: 0.7, life: 1.1, size: [size * 0.45, size * 0.9], fade: [0.2, 0.5],
  }),
];
/** Burnt ground: warm ash. Black, it read as the shadow of a ship that is not there (review 2026-12-31). */
const ASH = '#27221f';
/**
 * Burnt ground (VFX brief). What happens: a blast on the deck leaves soot where it burned. Asset: one puff of `SMOKE`
 * (`t-smoke01`) laid flat and black, picked of 5 on the battle's own ground: `SCORCH` (a thread, unseen at 350 px), `SLASH`
 * (a splat with curls), `DUST` (a disc), both together. Why: a ragged black patch reads as burnt, and hides nothing.
 */
const soot = (at: At, size: number, delay: number, life: number, turn: number): Mote =>
  mote('SMOKE', at, { ground: true, color: ASH, glow: 0, delay, life, size: [size, size], turn, play: false, held: 2 + (Math.floor(Math.abs(turn) * 7) % 4), fade: [0.002, 0.3] });
/** Dust the landing jets press out from under a hull: eight clumps starting at its edge and rolling away along the ground. */
const blownOut = ([x, y]: readonly [number, number], bulk: number, delay: number): Mote[] => {
  const seed = turnOf(x, y);
  return Array.from({ length: 8 }, (_, k) => {
    const way = seed + k * (Math.PI / 4) + Math.sin(seed * 3.1 + k * 2.39) * 0.25;
    const far = bulk * (1.35 + 0.25 * Math.cos(seed + k * 1.7));
    return mote('SMOKE', [x + Math.cos(way) * bulk * 0.6, y + Math.sin(way) * bulk * 0.6, 0.1], {
      to: [x + Math.cos(way) * far, y + Math.sin(way) * far, 0.3], color: '#8d96a8', glow: 0, heat: true, turn: way, spin: 0.6,
      delay: delay + (k % 3) * 0.02, life: 0.65, size: [bulk * 0.5, bulk * 1.1], fade: [0.04, 0.6],
    });
  });
};
/** When the Command Center's own stores go, after its first blast (s): the picture, the sound, the shake and the hand keep to it. */
export const CORE_CHAIN = [0.34, 0.6, 0.86] as const;
/**
 * THE COMMAND CENTER GOES UP (owner 2026-12-22, VFX brief). What happens: the reactor under the base's heart is breached
 * and its stores cook off one after another round the hull, each throwing hot metal, the last the biggest. Asset: `BOOM`
 * (space-combat-kit `explosionanimated`) and the shards, as every fall has. Why: only this building holds a reactor; one
 * blast more like the others did not tell that the battle's prize was won.
 */
const coreChain = (at: At, size: number, turn: number): Mote[] => CORE_CHAIN.flatMap((delay, i) => {
  const way = turn + i * 2.3, out = size * [0.34, 0.3, 0][i]!;
  const from: At = [at[0] + Math.cos(way) * out, at[1] + Math.sin(way) * out, at[2] + size * 0.08 * i];
  const big = size * [1.05, 1.2, 1.9][i]!;
  return [...boom(from, big, delay, ['#ff8a2a', '#ff7a1f', '#ff9a3c'][i]), ...shards(from, '#ffd9a0', 6, big * 0.8, delay, way)];
});
/** A different turn for each, the same every time it is drawn. */
const turnOf = (x: number, y: number): number => (x * 1.7 + y * 2.9) % 6.283;
/**
 * Dust kicked off the floor (VFX brief, fx-lab 2026-12-15). What happens: a blow or a landing throws the floor's grit
 * outward and up in clumps that roll and thin. Asset: `SMOKE` (`t-smoke01`) as six clumps, each its own way, reach and
 * size; picked of 4 (the soft `whiteshockwave01` ring, `impactring01` spikes, clumps, clumps with spikes). Why: a ring
 * of light reads as a glow halo; clumps read as matter, thrown.
 */
const dust = (at: At, size: number, delay: number, color: string, life = 0.5): Mote[] => {
  const seed = turnOf(at[0], at[1]);
  return Array.from({ length: 6 }, (_, k) => {
    const wobble = Math.sin(seed * 3.1 + k * 2.39);
    const way = seed + k * 1.047 + wobble * 0.35;
    const reach = size * 0.45 * (1 + 0.15 * Math.sin(seed + k * 1.7));
    const bulk = 1 + 0.15 * Math.cos(seed * 1.3 + k * 2.1);
    return mote('SMOKE', [at[0], at[1], 0.12], {
      to: [at[0] + Math.cos(way) * reach, at[1] + Math.sin(way) * reach, 0.12 + size * 0.2], color, glow: 0, heat: true, turn: way, spin: 0.6,
      delay: delay + k * 0.015, life: life * 1.5, size: [size * 0.25 * bulk, size * 0.5 * bulk], fade: [0.05, 0.6],
    });
  });
};

const isShip = (by: string | undefined): by is ShipType => by !== undefined && Object.hasOwn(COLD, by);

/** Bits of hot metal thrown off what is struck, falling. */
const shards = (at: At, color: string, count: number, reach: number, delay: number, turn: number): Mote[] =>
  Array.from({ length: count }, (_, i) => {
    const way = turn + (i / count) * Math.PI * 2 + Math.sin(turn * 7 + i * 5) * 0.5;
    const far = reach * (0.65 + 0.35 * Math.abs(Math.sin(turn * 3 + i * 2.3)));
    return mote('STREAK', at, {
      to: [at[0] + Math.cos(way) * far, at[1] + Math.sin(way) * far, Math.max(0.05, at[2] - 0.6)], color, delay, lob: 0.45,
      life: 0.26 + 0.1 * Math.abs(Math.sin(turn + i)), size: [0.16, 0.05], wide: 3.4, reach: 'ALONG', play: false, fade: [0, 0.5],
    });
  });
const glint = (at: At, size: number, delay: number, turn = 0): Mote =>
  mote('GLINT', at, { color: '#ffffff', delay, life: 0.12, size: [size, size * 0.7], turn, fade: [0, 0.4] });
/** A gun's blast leaving the barrel: it starts at the muzzle and runs along the shot. */
const muzzle = (gun: At, toward: At, length: number, color: string, delay: number): Mote => {
  const d = Math.hypot(toward[0] - gun[0], toward[1] - gun[1]) || 1;
  return mote('MUZZLE', gun, {
    to: [gun[0] + ((toward[0] - gun[0]) / d) * length, gun[1] + ((toward[1] - gun[1]) / d) * length, gun[2]], color, delay,
    life: 0.09, size: [length * 0.75, length * 0.4], reach: 'BEAM', play: false, glow: 0.75, fade: [0, 0.7],
  });
};
/**
 * A round striking metal: a hard white spiky flash and white-hot sparks. Kept small whatever the gun (owner 2026-12-06:
 * one blow must not hide the fight; big fire is for a ship lost and a bomb's burst).
 */
/**
 * A round punches into plate (savaş kalbi §10.5 lane 2, B1 E2; VFX brief). What happens: a small fireball pops on the
 * hull with a fan of sparks and a puff of smoke, then dies fast. Asset: `HULL`, Astera's own render
 * (assets/source/battle-fx/hull-hit, Blender), coloured by heat, plus `shards`. Why: a hard bright pop at 24 px says
 * "it landed, on metal" and is gone before the next one.
 */
const hit = (at: At, size: number, delay: number, turn: number): Mote[] => {
  const small = Math.min(1.1, size * 0.75);
  return [
    mote('HULL', at, { color: '#ff7a2a', heat: true, cool: true, glow: 0.15, delay, life: 0.32, size: [small * 1.08, small * 1.08], turn, fade: [0, 0.2] }),
    ...shards(at, '#ffc98a', 3, small * 1.2, delay, turn),
  ];
};

/**
 * How much of a ship's whole health one round took, in three bands (savaş okunabilirliği R1): under 10 % light, under
 * 30 % medium, more heavy. Measured over 2714 hits of three battles (owner 2026-12-22): 37 % light, 49 % medium, 14 %
 * heavy. At the old 6 and 15 % half of all hits were "heavy", so none of them read as heavy.
 */
export const HIT_BANDS = [0.1, 0.3] as const;
const HIT_SIZE = [0.5, 0.8, 1.15] as const;
const HIT_BITS = [2, 3, 4] as const;
const bandOf = (weight: number): 0 | 1 | 2 => (weight < HIT_BANDS[0] ? 0 : weight < HIT_BANDS[1] ? 1 : 2);
/** A glancing round's pop is this much of a full one at least, however little got through. */
const GLANCE_LEAST = 0.35;
/** How far a glancing round skips off the plate (tiles): far enough to read at the battle's zoom. */
const SKIP = 1.8;

/**
 * A round lands on a ship's hull (savaş okunabilirliği R1; VFX brief). What happens: the round punches into the plate,
 * a small fireball pops with hot bits thrown off, bigger the more of the ship it tore away. Asset: `HULL` (Astera's own
 * render, assets/source/battle-fx/hull-hit) and `shards` (`trail01`). Why: the size of the pop reads as "how much did
 * that hurt", the one thing a player wants of a hit; drawn when the engine says it landed, on the ship it really hit.
 */
function impactOf(at: At, weight: number, turn: number, scale = 1, bits = true): Mote[] {
  const band = bandOf(weight);
  const size = HIT_SIZE[band] * scale;
  return [
    mote('HULL', at, { color: '#ff7a2a', heat: true, cool: true, glow: 0.15, life: 0.32, size: [size, size], turn, fade: [0, 0.2] }),
    ...(bits ? shards(at, '#ffc98a', HIT_BITS[band], size * 1.1, 0, turn) : []),
  ];
}

/**
 * A round strikes a building or a wall piece (owner 2026-12-29; VFX brief). What happens: the round punches through the
 * armour plate; the plate pops, and hot scrap is thrown back out of the hole the way the round came in; a hard blow
 * knocks the dust off the walls. Assets: `HULL` (Astera's own render, assets/source/battle-fx/hull-hit), `STREAK`
 * (`trail01`) fanned back at the gun, `SMOKE` clumps (`t-smoke01`). Why: a building does not give as a ship does, so the
 * scrap flying back says "armour, and it bit"; its size says how hard, and the side it flies to says who fired.
 */
function plateHitOf(at: At, from: readonly [number, number], weight: number, turn: number, scale = 1): Mote[] {
  const band = bandOf(weight), size = HIT_SIZE[band] * 1.15 * scale, count = HIT_BITS[band] + 1;
  const back = Math.atan2(from[1] - at[1], from[0] - at[0]);
  return [
    mote('HULL', at, { color: '#ff7a2a', heat: true, cool: true, glow: 0.15, life: 0.32, size: [size, size], turn, fade: [0, 0.2] }),
    ...Array.from({ length: count }, (_, i) => {
      const way = back + (i / (count - 1) - 0.5) * 1.7 + Math.sin(turn * 7 + i * 5) * 0.15;
      const far = size * (1.5 + 0.7 * Math.abs(Math.sin(turn * 3 + i * 2.3)));
      return mote('STREAK', at, {
        to: [at[0] + Math.cos(way) * far, at[1] + Math.sin(way) * far, Math.max(0.05, at[2] - 0.5)], color: '#ffc98a', lob: 0.7,
        life: 0.3 + 0.12 * Math.abs(Math.sin(turn + i)), size: [0.18, 0.05], wide: 3.4, reach: 'ALONG', play: false, fade: [0, 0.5],
      });
    }),
    ...(band === 2 ? dust(at, 2 * scale, 0.03, '#9a9088').slice(0, 4) : []),
  ];
}

/**
 * An Assassin's first strike (savaş okunabilirliği R8; VFX brief). What happens: the blade out of stealth opens the hull
 * in one stroke, a bright sickle cut across it, gone in a blink. Asset: `CRESCENT`, picked in fx-lab `show=tear` over
 * `SLASH` (reads as a round splash), `BLADE` (cut off) and `TEAR` (square edges), in the Assassin's colour. Why: the one hit that is a crit reads apart from every other — no screen freeze
 * in a hundred-ship fight, just the tear, the heavy pop, its own sound and a "!" number.
 */
export const TEAR_ART: Mote['art'] = 'CRESCENT';
function tearOf(at: At, color: string): Mote[] {
  return [mote(TEAR_ART, [at[0], at[1], at[2] + 0.2], { color, life: 0.18, size: [0.8, 1.9], wide: 1, turn: 0, play: false, glow: 0.35, fade: [0, 0.35] })];
}

/**
 * A round the armour turns (savaş okunabilirliği R1, Faz 4; VFX brief). What happens: the round strikes the plate at an
 * angle, a white spark where steel meets steel, a small pop for what got through, and the round skips off to one side.
 * Assets: `HULL` scaled by the share that went in, `SPARK` (`t-impact02`) white, one long `STREAK` (`trail01`). Why:
 * "this gun does not go through this armour" — the player sees the round fly away and sends the ship that does.
 */
function glanceOf(at: At, from: readonly [number, number], weight: number, share: number, turn: number): Mote[] {
  const dx = at[0] - from[0], dy = at[1] - from[1];
  const d = Math.hypot(dx, dy) || 1;
  const side = Math.sin(turn * 5) >= 0 ? 1 : -1;
  // Off at ~60° from the way it came, to one side.
  const ox = (dx / d) * 0.5 + (-dy / d) * side * 0.87, oy = (dy / d) * 0.5 + (dx / d) * side * 0.87;
  return [
    ...impactOf(at, weight, turn, Math.max(GLANCE_LEAST, Math.min(1, share)), false),
    spark(at, '#ffffff', 0.55, 0, turn),
    mote('STREAK', at, { to: [at[0] + ox * SKIP, at[1] + oy * SKIP, at[2] + 0.25], color: '#e9eef5', life: 0.22, size: [0.16, 0.06], wide: 3.4, reach: 'ALONG', play: false, fade: [0, 0.5] }),
  ];
}

/**
 * A Bulwark's flak shell bursts on one ship and its blast sweeps into the ships beside it (R6; VFX brief). What happens:
 * the blast front runs out sideways from the struck hull to each neighbour it reaches, there and gone. Asset: `STREAK`
 * (`trail01`), one each way, in the shooter's colour. Why: three hits at once read as one blow spreading, not three
 * guns; the player sees why ships packed tight against a Bulwark all hurt.
 */
function sweepOf(at: At, sweep: readonly { idx: number; x: number; y: number }[], place: (idx: number) => Place | undefined, color: string): Mote[] {
  return sweep.map((p) => {
    const there = place(p.idx);
    return mote('STREAK', at, { to: [there?.x ?? p.x, there?.y ?? p.y, there?.h ?? at[2]], color, life: 0.14, size: [0.34, 0.14], wide: 3, reach: 'ALONG', play: false, fade: [0, 0.3] });
  });
}

/** How long a mend's flow takes from the healer to the hull (s). */
export const MEND_FLOW_S = 0.35;
/** The look of a mend's packets (picked in fx-lab `show=mend`). */
export const MEND_ART: Mote['art'] = 'STREAK';

/**
 * A mend (savaş okunabilirliği R2, owner 2026-12-17; VFX brief; replaces the standing link of review C8). What happens:
 * the Repair ship fires a short burst of repair packets at the ally's hull, on a low arc, and they sink into it. Asset:
 * `STREAK` (`trail01`), small and thin, in the mend's green. Why: the eye learns "this ship is being kept alive, by that
 * one" from a flicker that is there and gone, never a line held across the fight in front of the threats. A tired
 * mender (the rules' mend fatigue) sends fewer packets: 3, then 2, then 1.
 */
function mendFlowOf(a: At, b: At, pace: number): Mote[] {
  const count = pace >= 0.85 ? 3 : pace >= 0.55 ? 2 : 1;
  const run = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const life = 0.25;
  const step = (MEND_FLOW_S - life) / 2;
  return Array.from({ length: count }, (_, i) => mote(MEND_ART, a, {
    to: b, lob: Math.min(0.9, 0.12 * run), delay: i * step, life, size: [0.16, 0.08], wide: 2.6, color: COLD.REPAIR, reach: 'ALONG', play: false, fade: [0.1, 0.3],
  }));
}

/** A ship's blow, from where it flies to what it strikes; `land`, whether it draws the hull's hurt where it strikes. */
function strike(by: ShipType, middle: At, b: At, color: string, nose?: At, width?: number, land = true): Mote[] {
  const motes = strikeMotes(by, middle, b, color, nose, width, land);
  // A ship's tracer is a hull's worth thicker once the hulls are drawn big (owner 2026-12-05).
  return width === undefined ? motes : motes.map((m) => (m.art === 'MUZZLE' ? m : m.reach === 'ALONG' ? { ...m, wide: m.wide * 1.6 } : m.reach === 'BEAM' ? { ...m, size: [m.size[0], m.size[1] * 1.6] as const } : m));
}

function strikeMotes(by: ShipType, middle: At, b: At, color: string, nose?: At, width?: number, land = true): Mote[] {
  const struck = (at: At, size: number, delay: number, turn: number): Mote[] => (land ? hit(at, size, delay, turn) : []);
  const turn = turnOf(b[0] + middle[1], b[1] + middle[0]);
  const from = nose ?? middle;
  const dx = b[0] - from[0], dy = b[1] - from[1];
  const d = Math.hypot(dx, dy) || 1;
  const out = Math.min(d * 0.6, BULK[by] * 0.42);
  // Seen from a hull in the world its nose is where it fires from; otherwise a little way out from the middle.
  const a: At = nose ?? [middle[0] + (dx / d) * out, middle[1] + (dy / d) * out, middle[2]];
  // Sized to the hull drawn (a third of its width), so it is seen at the nose of a big ship and not drowned by it.
  const blast = width === undefined ? BLAST[by] : Math.max(0.9, width * 0.32);
  const beside = (p: At, side: number): At => [p[0] - (dy / d) * side, p[1] + (dx / d) * side, p[2]];
  switch (by) {
    case 'SWARM': return [
      ...[0, 1].flatMap((i) => {
        const gun = beside(a, i === 0 ? 0.16 : -0.16);
        return [
          muzzle(gun, b, blast, color, i * 0.07),
          mote('PULSE', gun, { to: b, color, delay: i * 0.07, life: 0.12, size: [0.17, 0.17], wide: 5.5, reach: 'ALONG', play: false, fade: [0, 0] }),
        ];
      }),
      ...struck(b, 0.55, 0.12, turn),
    ];
    case 'SNIPER': return [
      muzzle(a, b, blast, color, 0),
      mote('RAIL', a, { to: b, color, life: 0.3, size: [0.62, 0.12], reach: 'BEAM', play: false, fade: [0, 0.75] }),
      mote('LINE', a, { to: b, color: '#ffffff', life: 0.1, size: [0.12, 0.05], reach: 'BEAM', play: false, fade: [0, 0.5] }),
      ...struck(b, 1.5, 0, turn),
    ];
    case 'SHIELD': return [
      muzzle(a, b, blast, color, 0),
      mote('TEAR', a, { to: b, color, life: 0.2, size: [0.5, 0.5], wide: 2.2, reach: 'ALONG', play: false, fade: [0, 0] }),
      ...struck(b, 0.9, 0.2, turn),
    ];
    // BULWARK (VFX brief): short-range heavy flak shell that kicks wide metal sparks on impact to signal 2-target cleave.
    // Assets: MUZZLE, TEAR slug, SPIKES cleave burst, hit shards. Why: visually separates close armored flak from Shield's single slug.
    case 'BULWARK': return [
      muzzle(a, b, blast, color, 0),
      mote('TEAR', a, { to: b, color, life: 0.16, size: [0.46, 0.46], wide: 2.4, reach: 'ALONG', play: false, fade: [0, 0] }),
      mote('SPIKES', b, { color, delay: 0.16, life: 0.22, size: [0.65, 1.15], turn, fade: [0, 0.45] }),
      ...struck(b, 0.95, 0.16, turn),
    ];
    // SHREDDER (VFX brief): mid-range violet corrosive bolt that pops into a tight burst on impact so armor shred reads cleanly.
    // Assets: MUZZLE, BOLT, BURST, hit shards. Why: keeps per-hit FX compact per owner 2026-12-06 clarity rule while signalling corrosion.
    case 'SHREDDER': return [
      muzzle(a, b, blast, color, 0),
      mote('BOLT', a, { to: b, color, life: 0.2, size: [0.36, 0.36], wide: 3.0, reach: 'ALONG', play: false, fade: [0, 0] }),
      mote('BURST', b, { color, delay: 0.2, life: 0.34, size: [0.65, 1.15], turn, fade: [0, 0.45] }),
      ...struck(b, 0.85, 0.2, turn),
    ];
    case 'BOMBER': return [
      mote('COMET', a, { to: b, color: BOMB_FIRE, life: 0.26, lob: 1.1, size: [0.46, 0.5], wide: 2.1, reach: 'ALONG', play: false, fade: [0, 0] }),
      ...struck(b, 1.5, 0.25, turn), ...boom(b, 2.2, 0.26),
      // The shock on the ground is as wide as the burst that hurts: the bomb's reach, read at a glance.
      mote('WAVE', [b[0], b[1], 0.1], { ground: true, color: '#ffa86a', delay: 0.27, life: 0.3, size: [0.8, 3.2], turn, play: false, fade: [0, 0.6] }),
    ];
    case 'ASSASSIN': return [
      mote('TEAR', a, { to: b, color, life: 0.1, size: [0.3, 0.3], wide: 5, reach: 'ALONG', play: false, fade: [0, 0] }),
      mote('SLASH', b, { color, delay: 0.07, life: 0.2, size: [0.8, 1.2], turn: turn + 0.8, play: false, fade: [0, 0.5] }),
      mote('CRESCENT', b, { color: '#ffffff', delay: 0.1, life: 0.18, size: [0.8, 1.1], turn, spin: 7, play: false, fade: [0, 0.6] }),
      ...struck(b, 0.9, 0.1, turn),
    ];
    case 'VORTEX': return [
      mote('TWIRL', a, { color, life: 0.26, size: [0.9, 0.3], turn, spin: 14, play: false, fade: [0, 0.4] }),
      mote('TWIST', a, { to: b, color, life: 0.36, size: [0.9, 0.35], reach: 'BEAM', play: false, fade: [0.1, 0.5] }),
      mote('TWIRL', b, { color, delay: 0.06, life: 0.5, size: [1.2, 0.8], turn, spin: -11, play: false, fade: [0.15, 0.4] }),
      mote('VORTEX', b, { color: '#e2c8ff', delay: 0.1, life: 0.42, size: [0.5, 1.2], turn, spin: -9, play: false, fade: [0.15, 0.5] }),
      ...shards(b, color, 3, 1.1, 0.16, turn),
    ];
    case 'EMP': return [
      mote('ELECTRIC', a, { to: b, color, life: 0.26, size: [1.0, 1.0], reach: 'BEAM', fade: [0, 0.3] }),
      mote('ELECTRIC', beside(a, 0.12), { to: b, color: '#ffffff', delay: 0.05, life: 0.2, size: [0.6, 0.6], reach: 'BEAM', fade: [0, 0.3] }),
      mote('BURST', b, { color, delay: 0.05, life: 0.42, size: [0.6, 1.2], turn, fade: [0, 0.4] }),
      mote('ELECTRIC', b, { color, delay: 0.1, life: 0.34, size: [1.1, 1.1], turn, fade: [0, 0.3] }),
      ...struck(b, 1.0, 0.04, turn),
    ];
    case 'HUNTER': return [
      muzzle(a, b, blast, color, 0),
      mote('BOLT', a, { to: b, color, life: 0.14, size: [0.3, 0.3], wide: 3.4, reach: 'ALONG', play: false, fade: [0, 0] }),
      ...struck(b, 1.1, 0.14, turn),
    ];
    case 'GUARDIAN': return [
      muzzle(a, b, blast, color, 0),
      mote('PULSE', a, { to: b, color, life: 0.18, size: [0.32, 0.32], wide: 2.6, reach: 'ALONG', play: false, fade: [0, 0] }),
      mote('SPIKES', b, { color, delay: 0.18, life: 0.2, size: [0.6, 1.0], turn, fade: [0, 0.4] }),
      ...struck(b, 0.75, 0.18, turn),
    ];
    // A lance of plasma, thicker and slower to fade than the Sniper's hair-thin rail: the shape tells them apart.
    case 'LANCER': return [
      muzzle(a, b, blast, color, 0),
      mote('PLASMA', a, { to: b, color, glow: 0.5, life: 0.26, size: [0.3, 0.16], reach: 'BEAM', play: false, fade: [0.1, 0.5] }),
      ...struck(b, 1.5, 0, turn),
    ];
    // HOOK (VFX brief): a steel claw leaves the bow, jaws open, paying out its chain; its links stay once it bites
    // (`cableMotes`). Assets: `LOCK` (four brackets, turning: the jaws), `STREAK` links behind it. Why: a thing thrown on a
    // line, not a shot. Picked in fx-lab over `BLADE`, a blob at the battle's zoom.
    case 'HOOK': return [
      muzzle(a, b, blast, color, 0),
      mote('LOCK', a, { to: b, color, glow: 0.2, life: 0.3, size: [0.8, 1.3], turn: 0.785, spin: 6, play: false, fade: [0, 0] }),
      ...[1, 2].map((i) => mote('STREAK', a, { to: b, color: STEEL, glow: 0, delay: i * 0.045, life: 0.3, size: [0.2, 0.2], wide: 4.4, reach: 'ALONG', play: false, fade: [0, 0] })),
      ...struck(b, 1.2, 0.3, turn),
    ];
    case 'MIRROR': return [
      muzzle(a, b, blast, color, 0),
      mote('PULSE', a, { to: b, color, life: 0.16, size: [0.3, 0.3], wide: 2.6, reach: 'ALONG', play: false, fade: [0, 0] }),
      ...struck(b, 0.75, 0.16, turn),
    ];
    // Its beam is a sweep of its own (`sweepOf`); told as a plain blow, the same beam held on one mark.
    case 'COLOSSUS': return [
      muzzle(a, b, blast, color, 0),
      mote('RAIL', a, { to: b, color, life: 0.4, size: [0.9, 0.5], reach: 'BEAM', play: false, fade: [0, 0.5] }),
      ...struck(b, 1.5, 0, turn),
    ];
    case 'REPAIR': return [spark(b, color, 0.8, 0, turn)];
  }
}

/**
 * A gun's shot, from its muzzle to the ship it is after, or to the barrier that stops it (`motesOf` cuts what would land):
 * in the air for `flight` s, as the engine flies it; `land`, whether it draws the hull's hurt where it strikes. A mortar's
 * burst is its own moment (`burstOf`), where the shell came down.
 */
function shot(by: string | undefined, a: At, b: At, flight: number | undefined, land: boolean): Mote[] {
  const color = HOSTILE;
  const turn = turnOf(b[0], b[1]);
  switch (by) {
    // THE HARPOON'S SPEAR (owner 2026-12-29; VFX brief). What happens: a rail throws a spear so fast that its tail burns. Asset:
    // `TEAR` (unique-projectiles-v1 trail01), picked over `BLADE` and `COMET` filmed at 350 px: a blade read as a pebble, a
    // comet as smoke. Why: a sharp head and a long tail tell which way it flies and which gun threw it.
    case 'HARPOON': {
      const t = flight ?? 0.13;
      return [
        muzzle(a, b, 1.2, color, 0),
        mote('TEAR', a, { to: b, color, life: t, size: [0.44, 0.44], wide: 4.4, reach: 'ALONG', play: false, fade: [0, 0] }),
        ...(land ? hit(b, 0.9, t, turn) : []),
      ];
    }
    // THE MORTAR'S SHELL (owner 2026-12-29 & 2027-01-02; VFX brief). What happens: a heavy shell is thrown high and falls
    // burning onto a marked drop ring on the ground. Assets: `COMET` (the Bomber's shell, half as large again) + ground
    // `RING` (`circlewave02`) at `[b[0], b[1], 0.1]` for the shell's flight time. Why: one consistent ground ring tells
    // the player where slow splash fire is about to land in both phases.
    case 'MORTAR': {
      const t = flight ?? 0.34;
      return [
        mote('FLAME', a, { color, life: 0.22, size: [1.2, 1.6], turn }),
        mote('COMET', a, { to: b, color: BOMB_FIRE, life: t, lob: 4.5, size: [0.72, 0.8], wide: 2.1, reach: 'ALONG', play: false, fade: [0, 0] }),
        mote('RING', [b[0], b[1], 0.1], { ground: true, color: BOMB_MARK.theirs, life: t, size: [3.4, 2.4], play: false, fade: [0.3, 0] }),
      ];
    }
    case 'THORN': {
      const t = flight ?? 0.17;
      return [
        muzzle(a, b, 0.7, color, 0),
        mote('BOLT', a, { to: b, color, life: t, size: [0.55, 0.55], wide: 3, reach: 'ALONG', play: false, fade: [0, 0] }),
        mote('RING', b, { color, delay: t, life: 0.28, size: [1.2, 2.4], turn, fade: [0, 0.4] }),
        mote('FLAME', b, { color, delay: t, life: 0.3, size: [1.4, 2.0], turn }),
      ];
    }
    // THE ARC PYLON DISCHARGES (owner 2026-12-29; VFX brief). What happens: charge crawls over the coil until it is full,
    // then the bolt jumps to the ship at once, as lightning does. Assets: `ELECTRIC` on the coil and as the forks, `PLASMA` as
    // the bolt's hot core (alone, the forks were a thread at 350 px). Why: the coil lit before the strike says which gun it is
    // and that it is about to; nothing flies, for lightning does not.
    case 'ARC_PYLON': {
      const t = flight ?? 0;
      return [
        ...(t > 0 ? [mote('ELECTRIC', a, { color, life: t, size: [0.6, 1.5], turn, fade: [0.2, 0] })] : []),
        mote('PLASMA', a, { to: b, color, delay: t, life: 0.22, size: [0.7, 0.3], reach: 'BEAM', play: false, fade: [0, 0.5] }),
        mote('ELECTRIC', a, { to: b, color, delay: t, life: 0.2, size: [1.3, 1.3], reach: 'BEAM', fade: [0, 0.2] }),
        mote('ELECTRIC', b, { color, delay: t, life: 0.26, size: [1.6, 1.6], turn, fade: [0, 0.3] }),
      ];
    }
    default: {
      const t = flight ?? 0.13;
      return [
        muzzle(a, b, 0.9, color, 0),
        mote('FLAME', a, { color, life: 0.18, size: [0.9, 1.3], turn }),
        mote('BOLT', a, { to: b, color, life: t, size: [0.6, 0.6], wide: 2.6, reach: 'ALONG', play: false, fade: [0, 0] }),
        ...(land ? [spark(b, color, 1.3, t, turn)] : []),
      ];
    }
  }
}

/**
 * A mortar's shell goes off (owner 2026-12-29; VFX brief). What happens: the shell digs in and bursts, the shock runs out
 * along the ground as far as it hurts and throws the floor's grit; on a dome it bursts in the air and the ground is
 * untouched. Assets: `BOOM` (space-combat-kit `explosionanimated`), `WAVE` and the `SMOKE` clumps (`dust`). Why: a big
 * slow gun's blow must be seen where it came down, and the shock's edge says who was near enough to be hurt.
 */
function burstOf([x, y]: readonly [number, number], reach: number, air: boolean): Mote[] {
  if (air) return boom([x, y, SHIP_H], 3, 0);
  return [
    ...boom([x, y, 0.8], 3.4, 0), ...dust([x, y, 0], 4, 0, '#9a9088'),
    mote('WAVE', [x, y, 0.1], { ground: true, color: '#ffa86a', life: 0.3, size: [0.8, reach * 2], turn: turnOf(x, y), play: false, fade: [0, 0.6] }),
  ];
}

/**
 * A field shot in flight (owner 2026-12-07; VFX brief). What happens: the round leaves the muzzle, crosses the gap
 * for as long as the engine flies it, and only then strikes. Assets: the ship's own strike motes, re-timed; a BOLT
 * dart (`flare02`) for the rail and lance guns, whose beam alone would land at once. Why: the hit comes when the
 * eye has followed the shot to it, so who hurt whom reads.
 */
function flown(motes: Mote[], b: readonly [number, number], flight: number | undefined): Mote[] {
  if (flight === undefined) return motes;
  const at = (m: Mote): boolean => m.from[0] === b[0] && m.from[1] === b[1];
  const going = (m: Mote): boolean => !at(m) && m.to[0] === b[0] && m.to[1] === b[1];
  const impacts = motes.filter(at);
  const first = impacts.length > 0 ? Math.min(...impacts.map((m) => m.delay)) : 0;
  // No cheap line laid from gun to mark on the field (owner 2026-12-07: "hedefe kadar uzayan uzun bir ışın gibi değil. Çıkıp giden
  // ışınlar gibi olmalı"); a beam that leaves the gun and travels is fine.
  const out = motes.filter((m) => !(going(m) && m.reach === 'BEAM')).map((m): Mote => {
    if (at(m)) return { ...m, delay: flight + m.delay - first };
    if (!going(m)) return m;
    const delay = Math.min(m.delay, flight * 0.5);
    return { ...m, delay, life: flight - delay };
  });
  const beam = motes.find((m) => going(m) && m.reach === 'BEAM');
  if (beam && !motes.some((m) => going(m) && m.reach !== 'BEAM')) {
    out.push(mote('BOLT', beam.from, { to: beam.to, color: beam.color, life: flight, size: [0.22, 0.22], wide: 3.4, reach: 'ALONG', play: false, fade: [0, 0] }));
  }
  return out;
}

/**
 * The aim before a heavy or control shot (owner 2026-12-07 & 2027-01-02; VFX brief). What happens: long guns and cable
 * launchers lock brackets onto their mark; Bomber/Vortex/EMP mark the ground impact ring; Colossus charges its prism
 * and marks the sweep origin. Assets: `LOCK` (Synty `crosshair-01`), ground `RING` (`circlewave02`), `ELECTRIC`
 * (`electricline01`) on charge. Why: every big threat telegraphs before landing so the player reads danger at 350 px.
 */
function aimOf(ship: ShipType, a: At, b: At, aim: number, color: string): Mote[] {
  if (aim <= 0) return [];
  if (ship === 'SNIPER' || ship === 'LANCER' || ship === 'HOOK') {
    const big = ship === 'LANCER' ? 1.25 : 1;
    return [mote('LOCK', b, { color, life: aim, size: [2.6 * big, 1.5 * big], play: false, fade: [0.25, 0] })];
  }
  if (ship === 'COLOSSUS') {
    return [
      mote('LOCK', b, { color, life: aim, size: [3.4, 1.9], play: false, fade: [0.2, 0] }),
      mote('RING', [b[0], b[1], 0.1], { ground: true, color, life: aim, size: [4.2, 2.8], play: false, fade: [0.35, 0] }),
    ];
  }
  if (ship === 'BOMBER') {
    return [mote('RING', [b[0], b[1], 0.1], { ground: true, color: color === HOSTILE ? BOMB_MARK.theirs : BOMB_MARK.ours, life: aim, size: [3.6, 3.2], play: false, fade: [0.5, 0] })];
  }
  if (ship === 'VORTEX' || ship === 'EMP') {
    const markColor = color === HOSTILE ? HOSTILE : CONTROL;
    return [
      mote('RING', [b[0], b[1], 0.1], { ground: true, color: markColor, life: aim, size: [4.0, 2.8], play: false, fade: [0.35, 0] }),
      ...(ship === 'EMP' ? [mote('ELECTRIC', a, { color: markColor, life: aim, size: [0.8, 1.5], turn: turnOf(a[0], a[1]), fade: [0.2, 0] })] : []),
    ];
  }
  return [];
}

/** How far in front of a Shield's middle its barrier stands, as a share of the hull's room (`BULK`). */
const BARRIER_AT = 0.62;
/**
 * A Shield stops a shot on its front (K1, owner 2026-12-07; VFX brief). What happens: the round meets the energy barrier a
 * little in front of the hull, the barrier's hex cells light along the arc that faces the shooter and the round bursts on
 * it, not on the ship behind. Assets: `BARRIER` (`t-hexagongrid02`, cut to a 200° band, tools/v2-siege-fx.py) and `SPARK`
 * (`t-impact02`). Why: the tank is seen covering its fleet — the shot visibly ends on the wall.
 */
/**
 * A Mirror's reflective plate (2027-01-02; VFX brief). What happens: a sharp silver-white reflective crescent stands over
 * the Mirror's front arc so incoming fire clearly meets a mirror plate rather than a plain Shield hex wall. Asset:
 * `CRESCENT` (`flare01`, hard curved edge, no soft glow). Why: at 350 px the player must separate Mirror from Shield.
 */
function mirrorPlate(at: At, toward: readonly [number, number], bulk: number, look: { delay?: number; life: number; fade: readonly [number, number] }): Mote {
  const dx = toward[0] - at[0], dy = toward[1] - at[1];
  const d = Math.hypot(dx, dy) || 1;
  const r = bulk * BARRIER_AT;
  const turn = Math.atan2(dy, dx);
  return mote('CRESCENT', [at[0] + (dx / d) * r, at[1] + (dy / d) * r, at[2]], {
    color: '#eef6ff', delay: look.delay ?? 0, life: look.life, size: [bulk * 1.15, bulk * 1.55], turn, play: false, fade: look.fade,
  });
}

function guardOf(at: At, shooter: readonly [number, number], bulk: number, flight: number, color: string, mirror = false): Mote[] {
  const dx = shooter[0] - at[0], dy = shooter[1] - at[1];
  const d = Math.hypot(dx, dy) || 1;
  const turn = Math.atan2(-dx, -dy);
  const r = bulk * BARRIER_AT;
  const hit: At = [at[0] + (dx / d) * r, at[1] + (dy / d) * r, at[2]];
  return [
    barrierArc(at, shooter, bulk, color, { delay: flight, life: 0.42, fade: [0.05, 0.7] }),
    ...(mirror ? [mirrorPlate(at, shooter, bulk, { delay: flight, life: 0.36, fade: [0.05, 0.65] })] : []),
    // Where the shot meets the wall its hex cells light and a wave runs out through them (B1 E4: `HEX`, Astera's own render).
    mote('HEX', hit, { color, delay: flight, life: 0.45, size: [bulk * 1.1, bulk * 1.1], turn, fade: [0, 0.3] }),
    mote('SPARK', hit, { color, delay: flight, life: 0.24, size: [bulk * 0.5, bulk * 0.5], turn, fade: [0, 0.5] }),
  ];
}

/**
 * A Lancer's lance (K2, owner 2026-12-07; VFX brief). What happens: a charged lance leaves the nose with a hard blast and
 * runs straight to the end of its reach; each ship on its line bursts as the head passes it. Assets: `MUZZLE`
 * (`impactflame01`), a long `PLASMA` head travelling along (`flare02`, not a beam laid end to end), `hit` (`t-impact02`
 * spikes + `trail01` shards). Why: the player sees one shot punch through a lined-up fleet — the reason not to stack.
 */
function lanceOf(a: At, end: At, flight: number, through: readonly { x: number; y: number; delay: number }[], color: string, blast: number, land = true): Mote[] {
  const turn = turnOf(end[0], end[1]);
  return [
    muzzle(a, end, blast * 1.3, color, 0),
    mote('PLASMA', a, { to: end, color, glow: 0.6, life: flight, size: [0.5, 0.24], wide: 6, reach: 'ALONG', play: false, fade: [0, 0.15] }),
    mote('STREAK', a, { to: end, color: '#ffffff', life: flight, size: [0.22, 0.08], wide: 9, reach: 'ALONG', play: false, fade: [0, 0.2] }),
    ...(land ? through.flatMap((p) => hit([p.x, p.y, a[2]], 1.6, p.delay, turn)) : []),
  ];
}

/** A Shield's barrier arc lying round it, its open side away from `toward`. */
function barrierArc(at: At, toward: readonly [number, number], bulk: number, color: string, look: { delay?: number; life: number; fade: readonly [number, number] }): Mote {
  const turn = Math.atan2(-(toward[0] - at[0]), -(toward[1] - at[1]));
  return mote('BARRIER', at, { ground: true, color, delay: look.delay ?? 0, life: look.life, size: [bulk * 1.45, bulk * 1.45], turn, play: false, fade: look.fade });
}

/**
 * A Shield's barrier breaks (K1b / X4, owner 2026-12-07; VFX brief). What happens: worn through, the hex barrier flashes
 * once and bursts into pieces thrown off its front; the Shield stands bare. Assets: `BARRIER` (`t-hexagongrid02` band),
 * `STREAK` shards (`trail01`), `ELECTRIC` (`electricline01`) for the short-circuit. Why: the moment the wall falls is the
 * moment to strike the ships behind it — it has to be seen.
 */
function shatterOf(at: At, toward: readonly [number, number], bulk: number, color: string): Mote[] {
  const dx = toward[0] - at[0], dy = toward[1] - at[1];
  const d = Math.hypot(dx, dy) || 1;
  const base = Math.atan2(dy, dx);
  const bits = Array.from({ length: 7 }, (_, i) => {
    const way = base + (i - 3) * 0.42;
    const from: At = [at[0] + Math.cos(way) * bulk * 0.7, at[1] + Math.sin(way) * bulk * 0.7, at[2]];
    const far = bulk * (1.4 + 0.25 * (i % 3));
    return mote('STREAK', from, {
      to: [at[0] + Math.cos(way) * far, at[1] + Math.sin(way) * far, Math.max(0.05, at[2] - 0.5)], color, delay: 0.05, lob: 0.3,
      life: 0.32, size: [0.18, 0.06], wide: 3, reach: 'ALONG', play: false, fade: [0, 0.5],
    });
  });
  const turn = Math.atan2(-dx / d, -dy / d);
  return [
    barrierArc(at, toward, bulk, '#ffffff', { life: 0.16, fade: [0, 0.6] }),
    ...bits,
    mote('ELECTRIC', [at[0] + (dx / d) * bulk * 0.6, at[1] + (dy / d) * bulk * 0.6, at[2]], { color, delay: 0.04, life: 0.3, size: [bulk * 0.9, bulk * 0.9], turn, fade: [0, 0.4] }),
  ];
}

/**
 * A shot stops on a Guardian's dome (G3; VFX brief). What happens: the round meets the dome's edge out from the ships
 * it covers; the hex cells there light and a wave runs out through them, sparks thrown back at the gun. Assets: `HEX`
 * (Astera's hex-cell render, the Shield's own hit) and `SPARK` at the stop point the rules give. Why: the player sees
 * where the dome is struck and that the ships under it are not — and which side the fire comes from.
 */
function domeHitOf(at: At, shooter: readonly [number, number], bulk: number, flight: number, color: string): Mote[] {
  const turn = Math.atan2(-(shooter[0] - at[0]), -(shooter[1] - at[1]));
  return [
    mote('HEX', at, { color, delay: flight, life: 0.45, size: [bulk * 1.1, bulk * 1.1], turn, fade: [0, 0.3] }),
    mote('SPARK', at, { color, delay: flight, life: 0.24, size: [bulk * 0.5, bulk * 0.5], turn, fade: [0, 0.5] }),
  ];
}

/**
 * A Guardian's dome breaks (G3; VFX brief). What happens: worn through, its plates burst off all round its edge at once
 * and are thrown outwards, a short-circuit crackling at four points; the ships under it stand bare. Assets: `STREAK`
 * shards (`trail01`), `ELECTRIC` (`electricline01`), as the Shield's break. Why: the moment it falls is the moment to
 * strike the ships it covered, from any side.
 */
function domeShatterOf(at: At, reach: number, color: string): Mote[] {
  const bits = Array.from({ length: 12 }, (_, i) => {
    const way = (i / 12) * Math.PI * 2;
    const from: At = [at[0] + Math.cos(way) * reach, at[1] + Math.sin(way) * reach, at[2]];
    const far = reach + 1.1 + 0.35 * (i % 3);
    return mote('STREAK', from, {
      to: [at[0] + Math.cos(way) * far, at[1] + Math.sin(way) * far, Math.max(0.05, at[2] - 0.5)], color, delay: 0.03 * (i % 4), lob: 0.3,
      life: 0.36, size: [0.2, 0.07], wide: 3, reach: 'ALONG', play: false, fade: [0, 0.5],
    });
  });
  const sparks = [0, 1, 2, 3].map((k) => {
    const way = (k / 4) * Math.PI * 2 + Math.PI / 4;
    return mote('ELECTRIC', [at[0] + Math.cos(way) * reach, at[1] + Math.sin(way) * reach, at[2]], { color, delay: 0.02, life: 0.3, size: [1.2, 1.2], turn: way, fade: [0, 0.4] });
  });
  return [...bits, ...sparks];
}

/** A cable now: `by`, the Hook; `to`, the ship on it, or `at`, the gun it holds. */
export interface Cable { by: number; to?: number; at?: { x: number; y: number }; foe: boolean }
/** Tiles between two links, and how fast they are winched in (tiles a second). */
const LINK_GAP = 0.34;
const WINCH = 3.2;
/** The look of a link (fx-lab `show=cable`). */
export const LINK_ART: Mote['art'] = 'CELL';
/** The end of a held mote's life never comes: it is drawn anew each frame. */
const HELD_S = 1;

/**
 * A HOOK'S CABLE (2026-12-24; VFX brief). What happens: a steel chain stands taut between the Hook's claws and the ship it
 * bit, its links running back into the Hook as the winch turns; the claw sits in the hull. Asset: `CELL`
 * links (`t-hexagon-1x2`) in bare steel, one lying flat and the next on edge, over a hair-thin `LINE` (`laserbeam06`)
 * in the side's colour, `LOCK` brackets on the catch; picked in fx-lab `show=cable` over `STREAK` links (they blur), `BLADE` ribs and
 * the `LINE` alone, which reads as a laser. Why: the player sees at once which
 * ship is being dragged, by whom, and that shooting the Hook lets it go.
 */
export function cableMotes(cables: readonly Cable[], place: (idx: number) => Place | undefined, now: number): Held[] {
  return cables.flatMap((c): Held[] => {
    const hook = place(c.by);
    const end = c.to !== undefined ? place(c.to) : c.at && { ...c.at, h: 1.1 };
    if (!hook || !end) return [];
    const bow = alongHull(hook.x, hook.y, hook.yaw, hook.width, 0.36);
    const run = Math.hypot(end.x - bow.x, end.y - bow.y);
    if (run < LINK_GAP) return [];
    const a: At = [bow.x, bow.y, hook.h], b: At = [end.x, end.y, end.h];
    const turn = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    const shift = (now * WINCH) % LINK_GAP;
    const links = Array.from({ length: Math.floor((run - shift) / LINK_GAP) + 1 }, (_, i): Held => {
      const k = Math.max(0, 1 - (shift + i * LINK_GAP) / run);
      const at: At = [b[0] + (a[0] - b[0]) * k, b[1] + (a[1] - b[1]) * k, b[2] + (a[2] - b[2]) * k];
      const flat = (Math.floor(now * WINCH / LINK_GAP) + i) % 2 === 0;
      return { mote: mote(LINK_ART, at, { color: flat ? STEEL : '#7f8b99', glow: 0, life: HELD_S, size: flat ? [0.3, 0.3] : [0.17, 0.17], wide: flat ? 1.7 : 2.6, turn, play: false, fade: [0, 0] }), age: 0.5 };
    });
    return [
      { mote: mote('LINE', a, { to: b, color: c.foe ? HOSTILE : OURS, glow: 0.3, life: HELD_S, size: [0.09, 0.09], reach: 'BEAM', play: false, fade: [0, 0] }), age: 0.5 },
      ...links,
      { mote: mote('LOCK', b, { color: c.foe ? HOSTILE : OURS, life: HELD_S, size: [1.7, 1.7], turn: 0.785, play: false, fade: [0, 0] }), age: 0.5 },
    ];
  });
}

/** A Colossus charging: the arc it will sweep (ground angles), where from, how far, and how far through its charge (0–1). */
export interface Charge { idx: number; x: number; y: number; reach: number; arc: readonly [number, number]; done: number; foe: boolean }
/** Marks across the far edge of the arc; from which part of the way out its two sides are drawn; how wide its lines are drawn (tiles). */
const CHARGE_RIM = 9;
const CHARGE_NEAR = 0.45;
const CHARGE_LINE = 0.11;

/**
 * A COLOSSUS CHARGES (2026-12-24; VFX brief). What happens: its fire control paints the arc it is about to burn on the
 * deck: a thin line down both edges and the far rim filling from the edge the beam starts at. Asset: `PULSE`
 * (`projectile-energy`) flat on the ground, picked in fx-lab `show=charge` over `BLADE` (teeth that point nowhere),
 * `STREAK` and `TEAR` (soft). One line an edge, its outer half (2026-12-31): as loose dashes, or whole, eight Colossi's arcs crossed into a net.
 * Why: the most dangerous blow in the fight is read before it lands: where, whose, and how soon; get out or break it.
 */
export function chargeMotes(charges: readonly Charge[], now: number): Held[] {
  return charges.flatMap((c): Held[] => {
    // The sides stay dim, so the rim filling is what the eye goes to.
    const color = c.foe ? '#ff5a3c' : OURS, side = c.foe ? '#8a3a2e' : '#3a6f8c';
    const mark = (angle: number, far: number, along: number, long: number, lit: boolean, tone = color): Held => ({
      mote: mote('PULSE', [c.x + Math.cos(angle) * far, c.y + Math.sin(angle) * far, 0.08], {
        ground: true, color: tone, glow: lit ? 0.6 : 0.2, life: HELD_S, size: [CHARGE_LINE, CHARGE_LINE], wide: long / CHARGE_LINE, turn: -along, play: false, fade: [0, 0],
      }),
      age: 0,
    });
    const sides = c.arc.map((angle) => mark(angle, c.reach * (1 + CHARGE_NEAR) / 2, angle, c.reach * (1 - CHARGE_NEAR), false, side));
    const lit = Math.ceil(c.done * CHARGE_RIM);
    const rim = Array.from({ length: lit }, (_, i) => {
      const angle = c.arc[0] + (c.arc[1] - c.arc[0]) * ((i + 0.5) / CHARGE_RIM);
      return mark(angle, c.reach, angle + Math.PI / 2, (c.reach * Math.abs(c.arc[1] - c.arc[0]) / CHARGE_RIM) * 0.86, i < lit - 1 || now % 0.2 < 0.12);
    });
    return [...sides, ...rim];
  });
}

/**
 * A COLOSSUS'S BEAM (2026-12-24; VFX brief). What happens: the batteries let go in one thick beam that swings across the
 * arc, burning a line along the deck behind it and throwing slag up where it passes. Asset: `RAIL` (Space Combat Kit
 * `beam-gun`) stretched to the reach, one short stroke after another round the arc, with `STREAK` slag and `SCORCH`
 * burns; picked in fx-lab `show=sweep` over `PLASMA` and `BOLT` (solid white slabs that hide the ships in them). Why: a moving wall of fire: who stands in the arc, and in
 * what order they are struck, reads in one look.
 */
const SWEEP_STROKES = 22;
/** How many strokes of it burn at once: a blade whose ships show on either side of it (owner 2026-12-31; at 5 it was a white wall). */
const SWEEP_HELD = 2.4;
function sweptOf(m: SiegeMoment, from: At, color: string): Mote[] {
  if (!m.arc) return [];
  const [a0, a1] = m.arc, reach = m.reach ?? 1, time = m.flight ?? 0.8;
  return Array.from({ length: SWEEP_STROKES }, (_, i) => {
    const k = i / (SWEEP_STROKES - 1), angle = a0 + (a1 - a0) * k, delay = time * k * 0.96;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const nose: At = [from[0] + cos * 0.9, from[1] + sin * 0.9, from[2]], end: At = [from[0] + cos * reach, from[1] + sin * reach, 0.4];
    const life = (time / SWEEP_STROKES) * SWEEP_HELD;
    const beam = [
      mote('RAIL', nose, { to: end, color, glow: 0.7, delay, life, size: [1.6, 0.9], reach: 'BEAM', play: false, fade: [0, 0.6] }),
      mote('LINE', nose, { to: end, color: '#ffffff', delay, life: life * 0.5, size: [0.24, 0.12], reach: 'BEAM', play: false, fade: [0, 0.5] }),
    ];
    if (i % 3 !== 1) return beam;
    const far = reach * (0.55 + 0.4 * Math.abs(Math.sin(i * 2.3)));
    const burn: At = [from[0] + cos * far, from[1] + sin * far, 0.3];
    return [
      ...beam,
      soot([burn[0], burn[1], floorAt(burn[0] - GRID.size / 2, burn[1] - GRID.size / 2) + 0.06], 2, delay, 12, angle),
      ...shards(burn, '#ffd9a0', 3, 1.5, delay, angle),
    ];
  }).flat();
}

/**
 * A MIRROR SENDS A SHOT BACK (2026-12-24; VFX brief). What happens: the round meets the plate square, the plate rings white
 * for an instant and the same round leaves it again, faster to the eye, at the gun that fired it. Asset: `CRESCENT`
 * (`flare01`, a hard curved edge) across the plate, `SPIKES`, then a `TEAR` (`trail01`) with a white `STREAK` in it flying
 * back. Why: a plain block ends on the wall; here the line visibly turns round, which is the whole lesson: aim elsewhere.
 */
function sentBackOf(a: At, b: At, flight: number, color: string): Mote[] {
  const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return [
    mote('CRESCENT', a, { color: '#ffffff', life: 0.24, size: [1.6, 2.8], turn, play: false, fade: [0, 0.5] }),
    mote('SPIKES', a, { color, life: 0.16, size: [0.9, 1.5], turn, fade: [0, 0.4] }),
    mote('TEAR', a, { to: b, color, life: flight, size: [0.62, 0.62], wide: 3.6, reach: 'ALONG', play: false, fade: [0, 0] }),
    mote('STREAK', a, { to: b, color: '#ffffff', life: flight, size: [0.2, 0.2], wide: 7, reach: 'ALONG', play: false, fade: [0, 0] }),
  ];
}

/**
 * A RICOCHET (2026-12-24; VFX brief). What happens: the slug skips off the plate it struck, sparks where it glanced, and
 * goes on into the next hull. Asset: `SPARK` (`t-impact02`), a `TEAR` slug (`trail01`) with a hot `STREAK` along its short
 * hop. Why: two hits joined by one line say "they stood too close".
 */
function bounceOf(a: At, b: At, flight: number, color: string): Mote[] {
  return [
    spark(a, '#ffffff', 1, 0, turnOf(a[0], a[1])),
    mote('TEAR', a, { to: b, color, life: flight, size: [0.4, 0.4], wide: 3, reach: 'ALONG', play: false, fade: [0, 0] }),
    mote('STREAK', a, { to: b, color: '#ffe9c4', life: flight, size: [0.2, 0.2], wide: 4, reach: 'ALONG', play: false, fade: [0, 0] }),
  ];
}

/**
 * A WELL CLOSES (2026-12-24; VFX brief). What happens: the twisted space snaps shut: what it held is wrenched inward and
 * bursts. Asset: `TWIRL` (`twirl01`) shrinking fast, `STREAK`s running in from the rim, then `SPIKES` (`t-impact`). Why:
 * inward first, then the hit: the player learns the well has an end, and that being in it at that instant is what hurts.
 */
function crushOf(at: At, radius: number): Mote[] {
  const seed = turnOf(at[0], at[1]);
  return [
    mote('TWIRL', at, { color: CONTROL, life: 0.18, size: [radius * 2.2, radius * 0.5], turn: seed, spin: -16, play: false, fade: [0, 0.2] }),
    ...Array.from({ length: 8 }, (_, i) => {
      const way = seed + (i / 8) * Math.PI * 2;
      return mote('STREAK', [at[0] + Math.cos(way) * radius, at[1] + Math.sin(way) * radius, at[2]], { to: at, color: '#e2c8ff', life: 0.15, size: [0.22, 0.12], wide: 4, reach: 'ALONG', play: false, fade: [0, 0.1] });
    }),
    mote('SPIKES', at, { color: '#e2c8ff', delay: 0.14, life: 0.26, size: [radius * 0.7, radius * 1.5], turn: seed, fade: [0, 0.5] }),
  ];
}

/**
 * A PLATE IS SPENT (2026-12-24; VFX brief). What happens: the bolted-on plate goes off under the blow and flies away from
 * the hull in three pieces, taking the blow with it. Asset: `CELL` pieces in bare steel, `SPARK`. Why: the hit is seen
 * to cost a plate and not the hull; three such bursts and the ship is bare.
 */
function plateOf(at: At, from: readonly [number, number], turn: number): Mote[] {
  const toward = Math.atan2(from[1] - at[1], from[0] - at[0]) || turn;
  return [
    spark(at, '#ffffff', 0.9, 0, turn),
    ...[-0.7, 0, 0.7].map((off, i) => mote('CELL', at, {
      to: [at[0] + Math.cos(toward + off) * 1.9, at[1] + Math.sin(toward + off) * 1.9, 0.3], lob: 0.8, color: STEEL, glow: 0, life: 0.5, size: [0.55, 0.42], turn: i, spin: 9, play: false, fade: [0, 0.25],
    })),
  ];
}

/**
 * A TETHER PASSES A BLOW ON (2026-12-24; VFX brief). What happens: the strain runs down the line from the struck hull into
 * its partner. Asset: one `ELECTRIC` stroke (`electricline01`), thin, there and gone. Why: the partner's bar drops for a
 * reason the eye can follow; never a line held across the fight.
 */
const sharedOf = (a: At, b: At, color: string): Mote[] => [
  mote('ELECTRIC', a, { to: b, color, life: 0.18, size: [0.55, 0.55], reach: 'BEAM', fade: [0, 0.4] }),
];

/**
 * A SHIP LEAPS CLEAR (2026-12-24; VFX brief). What happens: side thrusters fire all at once and blow the field's dust out
 * from where it stood. Asset: `SPIKES` (`t-impact`), `dust` clumps (`t-smoke01`). Why: it marks the empty spot the shots
 * then fall on; the ship itself is already seen moving.
 */
const leapOf = (at: At, bulk: number, color: string): Mote[] => [
  mote('SPIKES', at, { color, life: 0.16, size: [bulk * 1.2, bulk * 1.8], turn: turnOf(at[0], at[1]), fade: [0, 0.5] }),
  ...dust([at[0], at[1], 0], bulk * 2, 0, '#8d96a8', 0.45),
];

/**
 * AN AVENGER'S BLOW (2026-12-24; VFX brief). What happens: the charge it took from its fallen goes out with the shot: the
 * muzzle tears open wider than the gun and a blood-red slug leaves inside the shot. Asset: `MUZZLE`, `TONGUE`
 * (`whiteflames01`), `TEAR`. Why: one shot in the fight is clearly not like the others, right after three ships fell.
 */
const VENGEANCE = '#ff3b4e';
function avengedOf(a: At, b: At, bulk: number): Mote[] {
  return [
    muzzle(a, b, bulk * 2.2, VENGEANCE, 0),
    mote('TONGUE', a, { color: VENGEANCE, life: 0.32, size: [bulk * 0.8, bulk * 1.4], turn: turnOf(a[0], a[1]), fade: [0, 0.5] }),
    mote('TEAR', a, { to: b, color: VENGEANCE, life: 0.22, size: [0.8, 0.8], wide: 3, reach: 'ALONG', play: false, fade: [0, 0] }),
  ];
}

/**
 * A Shredder tears the armour open (Faz 4; VFX brief). What happens: the plates split and a crack opens in the hull,
 * splinters flying. Assets: `CRACK` on the hull, three `STREAK` splinters. Why: torn armour is the target to finish —
 * every gun, and the Fracture Amp, hits it harder.
 */
const shredOf = (at: At, bulk: number, turn: number): Mote[] => [
  mote('CRACK', [at[0], at[1], at[2] + 0.05], { color: '#ffb070', glow: 0.4, life: 0.7, size: [bulk * 0.9, bulk * 0.9], turn, play: false, fade: [0, 0.4] }),
  ...shards(at, '#ffc890', 3, bulk * 0.9, 0, turn),
];

/**
 * A dying ship's shrapnel goes off (Faz 4, owner 2026-12-14 reach 6 field tiles; VFX brief). What happens: its charge
 * bursts and hot splinters fly out flat to the real reach. Assets: `STREAK` splinters, `SPARK` at the heart, a still
 * `DASHES` ring on the ground at the reach (no growing halo). Why: the player sees how far from a dying Swarm to stay.
 */
function shrapnelOf(at: At, reach: number, turn: number): Mote[] {
  const bits = Array.from({ length: 12 }, (_, i) => {
    const way = turn + (i / 12) * Math.PI * 2;
    const far = reach * (0.8 + 0.2 * Math.abs(Math.sin(turn * 3 + i * 2.3)));
    return mote('STREAK', at, {
      to: [at[0] + Math.cos(way) * far, at[1] + Math.sin(way) * far, Math.max(0.3, at[2] - 0.4)], color: '#ffb040',
      life: 0.3, size: [0.2, 0.06], wide: 3.4, reach: 'ALONG', play: false, fade: [0, 0.4],
    });
  });
  return [
    spark(at, '#ffe0a0', 0.9, 0, turn),
    ...bits,
    mote('DASHES', [at[0], at[1], 0.08], { ground: true, color: '#ffb040', glow: 0.3, life: 0.45, size: [reach * 2, reach * 2], spin: 0.6, play: false, fade: [0.05, 0.6] }),
  ];
}

/** Where a ship is drawn: its place in the crowd, its height, which way it points, how wide it is; `fire`, it breathes fire. */
export interface Place { x: number; y: number; h: number; yaw: number; width: number; fire?: boolean }

/**
 * A dragon breathes fire (owner 2026-12-16: the dragon-skinned Sniper, "ışın değil alev"; VFX brief). What happens:
 * pressurised fuel leaves the dragon's mouth, lights in the air and rolls to the target as a swelling, turning stream of
 * flame; where it lands the plate burns and throws sparks, a little smoke rising. Assets: `BOOM` (`explosionanimated`)
 * puffs one after another, swelling as they fly (fx-lab `show=breath` 2026-12-16, picked of 5: FLAME read as stars, TONGUE
 * as smoke), a `FLAME` at the mouth, `hit` and a burning `FLAME` with `SMOKE` on the target. Why: a thick, hot, moving
 * orange stream reads as fire breathed, not a beam; the shot's owner still reads by its mark.
 */
const BREATH = '#ff7a2a';
const BREATH_PUFFS = 10;
function breathOf(a: At, b: At, flight: number | undefined, width: number | undefined, land = true): Mote[] {
  const turn = turnOf(b[0], b[1]);
  const big = width === undefined ? 1 : Math.min(1.3, Math.max(0.7, width * 0.3));
  // The stream's head reaches the target when the shot does.
  const reach = flight ?? 0.28;
  const gap = 0.025;
  const puffs = Array.from({ length: BREATH_PUFFS }, (_, k) => mote('BOOM', a, {
    to: b, color: BREATH, heat: true, glow: 0.25, delay: k * gap, life: reach, size: [0.75 * big, 2.4 * big],
    turn: turn + k * 0.9, spin: 3, fade: [0, 0.3],
  }));
  const lands = reach + (BREATH_PUFFS - 1) * gap * 0.5;
  return [
    mote('FLAME', a, { color: BREATH, heat: true, glow: 0.3, life: reach + BREATH_PUFFS * gap, size: [0.45 * big, 0.6 * big], turn, fade: [0, 0.3] }),
    ...puffs,
    ...(land ? hit(b, 1.2, reach, turn) : []),
    mote('FLAME', b, { color: BREATH, heat: true, cool: true, glow: 0.2, delay: reach, life: 0.45, size: [0.9 * big, 1.5 * big], turn, fade: [0, 0.35] }),
    mote('SMOKE', [b[0], b[1], b[2] + 0.2], { to: [b[0], b[1], b[2] + 0.8], color: '#2a2420', glow: 0, heat: true, delay: lands, life: 0.8, size: [0.4, 0.9], fade: [0.2, 0.5] }),
  ];
}

/** What a moment draws. `place` is where a ship is drawn, when it is on the field. */
/** How long a thrown capsule flies before it lands (Faz 5 step 5.8b); its sound swells to this moment. */
export const DROP_S = 0.25;

const isCapsule = (by: string | undefined): by is CapsuleType => by !== undefined && Object.hasOwn(CAPSULE_ART, by);

/**
 * THE CAPSULES' BEATS (Faz 5 step 5.8b; owner 2026-12-16: "Şuanda basit kalmışlar. Oyuncuya geçen his sıfır"). VFX briefs,
 * each picked against 2–3 stand-ins in the sheet (fx-lab looks at 350 px):
 * - THROW. What happens: a sealed canister is fired from the nearest of my ships and arcs onto the spot, burning; with no
 *   ship left it falls from orbit. Asset: `COMET` (`projectile` head with its tail; over `BOLT` and `STREAK`, which read as
 *   gunfire). Why: the player sees their own act travel and land — the zone opens where something arrived, not by magic.
 * - RAGE. What happens: the canister splits and its overdrive charge vents: a hard shock runs along the deck and jagged
 *   red-violet tongues tear upward. Asset: `WAVE` (`whiteshockwave01`) on the ground, `SPIKES` (`t-impact`), `TONGUE`
 *   rising, `STREAK` ejecta (over `STAR` and `RING`, soft). Why: violent, upward and hot reads as "faster, harder" at once.
 * - MEND / FIELD MEND. What happens: the canister unlocks and throws out hull plates as its repair collar clamps onto the
 *   deck (`mendMotes`). Asset: `CELL` plates, `SPARK` (over a green `WAVE`, a soft ring that said nothing of repair; owner
 *   2026-12-24). Why: the same plates then fly onto the hulls. The free one is smaller.
 * - BLIGHT. What happens: the canister bursts and spills a heavy corrosive vapour that rolls low across the deck, staining
 *   it. Asset: `SMOKE` clumps (`dust`, glow 0) in acid green, `BURST`, `SCORCH` (over `TWIST` and `VORTEX`, which read as
 *   pull). Why: low, heavy, sickly matter says "poison over their hulls", never a buff.
 * - BREAKER. What happens: a shaped charge slams into the deck: the floor cracks open, chunks fly, a shock wave runs out.
 *   Asset: `CRACK` (`groundcrack01`), `WAVE`, `SPIKES`, `STREAK` chunks, `dust` (over `SCORCH` alone and `BOOM`, which reads
 *   as a ship's death). Why: a broken floor says "structure breaks here" — walls and gates.
 * - SMOKE. What happens: the canister pops and blows out thick grey smoke that rolls out to fill the zone. Asset: `BURST`
 *   pop, `SMOKE` clumps and rising banks, glow 0, covering (over `DUST`, too thin, and `SCORCH`). Why: it hides what is
 *   behind it, as the rule does (no sight across its edge).
 * - PLASMA. What happens: the fleet paints the spot and an orbital battery fires three bolts straight down onto it. Asset:
 *   `DASHES` mark (`polygon-scifi-space` circle-dashes), `PLASMA` beam from the sky, `ELECTRIC`, `SPIKES`, `SCORCH`, `STREAK`
 *   (over `BOLT`, too short, and `RAIL`, sideways). Why: one bolt per strike, counted on sight, each with its own sound.
 */
function dropOf(m: SiegeMoment, from: At, end: At, capsule: CapsuleType): Mote[] {
  const color = CAPSULE_ART[capsule].color;
  const d = m.flight ?? DROP_S;
  const [x, y] = end;
  const turn = turnOf(x, y);
  if (capsule === 'PLASMA') {
    return [
      mote('DASHES', [x, y, 0.08], { ground: true, color, glow: 0.4, life: 1.1, size: [2.6, 3], spin: 1.4, play: false, fade: [0.05, 0.2] }),
      mote('LOCK', [x, y, 0.1], { ground: true, color, glow: 0.5, life: 1.1, size: [1.4, 1.1], play: false, fade: [0, 0.25] }),
      mote('STREAK', [x, y, 0.15], { to: [x, y, 12], color, life: 0.18, size: [0.12, 0.12], wide: 30, reach: 'ALONG', play: false, fade: [0, 0.4] }),
    ];
  }
  const sky = from[0] === x && from[1] === y;
  const throwFrom: At = sky ? [x, y, 9] : from;
  const canister = mote('COMET', throwFrom, { to: [x, y, 0.3], color, lob: sky ? 0 : 2.2, life: d, size: [0.55, 0.55], wide: 2.4, reach: 'ALONG', play: false, fade: [0, 0] });
  const ground = (art: FxArt, size: readonly [number, number], life: number, glow = 0.6): Mote =>
    mote(art, [x, y, 0.07], { ground: true, color, glow, delay: d, life, size, turn, fade: [0, 0.5] });
  const rise = (art: FxArt, k: number, of: number, reach: number, h: number, size: number, life: number): Mote => {
    const way = turn + (k / of) * Math.PI * 2;
    const at: At = [x + Math.cos(way) * reach, y + Math.sin(way) * reach, 0.2];
    return mote(art, at, { to: [at[0], at[1], h], color, delay: d + k * 0.03, life, size: [size, size], fade: [0.1, 0.45] });
  };
  switch (capsule) {
    case 'RAGE': return [canister,
      ground('WAVE', [0.6, 6], 0.38),
      mote('SPIKES', [x, y, 0.6], { color, delay: d, life: 0.24, size: [1.4, 2.6], turn, fade: [0, 0.4] }),
      ...Array.from({ length: 4 }, (_, k) => rise('TONGUE', k, 4, 1.2, 2.4, 1.1, 0.5)),
      ...shards([x, y, 0.4], color, 8, 2.6, d, turn),
    ];
    case 'MEND': case 'FIELD_MEND': {
      const r = capsule === 'MEND' ? 1 : 0.8;
      return [canister,
        spark([x, y, 0.5], '#d8ffe8', 1.4 * r, d, turn),
        ...Array.from({ length: 8 }, (_, k) => {
          const way = turn + k * 0.785;
          return mote('CELL', [x, y, 0.4], {
            to: [x + Math.cos(way) * 2.3 * r, y + Math.sin(way) * 2.3 * r, 0.15], lob: 0.9, color: '#7df5b4', glow: 0.35, delay: d, life: 0.4, size: [0.24, 0.42], turn: way, spin: 3, play: false, fade: [0, 0.3],
          });
        }),
      ];
    }
    case 'BLIGHT': return [canister,
      mote('BURST', [x, y, 0.5], { color, delay: d, life: 0.26, size: [0.8, 1.8], turn, fade: [0, 0.4] }),
      ground('SCORCH', [6, 6], 2.2, 0.15),
      ...dust([x, y, 0], 6, d, '#7d9a1c', 0.95),
    ];
    case 'BREAKER': return [canister,
      ground('CRACK', [7, 7], 3, 0.5),
      ground('WAVE', [0.6, 7], 0.34),
      mote('SPIKES', [x, y, 0.5], { color: '#fff0d0', delay: d, life: 0.2, size: [1.6, 2.8], turn, fade: [0, 0.4] }),
      ...shards([x, y, 0.5], color, 12, 3.2, d, turn),
      ...dust([x, y, 0], 4.5, d + 0.03, '#9a8c78', 0.7),
    ];
    case 'SMOKE': return [canister,
      mote('BURST', [x, y, 0.4], { color: '#e8eef4', delay: d, life: 0.2, size: [0.6, 1.4], turn, fade: [0, 0.4] }),
      ...dust([x, y, 0], 7, d, '#8a929c', 1.3),
      ...Array.from({ length: 4 }, (_, k) => mote('SMOKE', [x + Math.cos(turn + k * 1.57) * 1.2, y + Math.sin(turn + k * 1.57) * 1.2, 0.3], {
        to: [x + Math.cos(turn + k * 1.57) * 2.2, y + Math.sin(turn + k * 1.57) * 2.2, 1.4], color: '#7c848e', glow: 0, heat: true, turn: turn + k,
        delay: d + 0.05 + k * 0.04, life: 1.6, size: [1.6, 3], fade: [0.1, 0.55],
      })),
    ];
  }
}

/** One of a Plasma capsule's strikes: a bolt straight down from orbit, the deck scorched and spraying where it lands. */
function boltOf(x: number, y: number): Mote[] {
  const color = CAPSULE_ART.PLASMA.color;
  const turn = turnOf(x, y);
  return [
    mote('PLASMA', [x, y, 12], { to: [x, y, 0.15], color, life: 0.22, size: [1.1, 1.1], reach: 'BEAM', play: false, fade: [0, 0.5] }),
    mote('ELECTRIC', [x, y, 6], { to: [x, y, 0.2], color: '#d8f4ff', life: 0.2, size: [1.4, 1.4], reach: 'BEAM', fade: [0, 0.4] }),
    mote('SPIKES', [x, y, 0.5], { color: '#e8f8ff', life: 0.2, size: [1.4, 2.4], turn, fade: [0, 0.4] }),
    mote('WAVE', [x, y, 0.08], { ground: true, color, glow: 0.6, life: 0.3, size: [0.5, 3.4], turn, fade: [0, 0.5] }),
    mote('SCORCH', [x, y, 0.06], { ground: true, color: '#3a3a44', glow: 0, life: 2.4, size: [1.8, 1.8], turn, play: false, fade: [0, 0.6] }),
    ...shards([x, y, 0.4], color, 6, 2, 0, turn),
  ];
}

/**
 * Where a lobbed shell will land (savaş kalbi §10.5 lane 1; DS: a telegraph you can step out of; VFX brief). What
 * happens: the gunners' fire-control paints the mark on the ground, a dashed ring that closes to the blast's reach
 * as the shell falls. Asset: `DASHES` (`polygon-scifi-space` circle-dashes). Why: the ring says "here, in this much
 * time", in the firing side's colour; it is gone the moment the shell bursts. A shot at a ship has no mark.
 */
function markOf(m: SiegeMoment, color: string): Mote[] {
  if (m.by !== 'BOMBER' || m.to !== undefined || m.through || !m.flight) return [];
  const reach = SHELL_RADIUS * 2;
  return [mote('DASHES', [m.x1, m.y1, 0.08], { ground: true, color, glow: 0.3, life: m.flight, size: [reach * 1.6, reach], spin: 1.2, play: false, fade: [0.15, 0.05] })];
}

export function motesOf(m: SiegeMoment, place: (idx: number) => Place | undefined): Mote[] {
  const src = m.from === undefined ? undefined : place(m.from);
  const dst = m.to === undefined ? undefined : place(m.to);
  const x0 = src?.x ?? m.x0, y0 = src?.y ?? m.y0;
  const still = m.x0 === m.x1 && m.y0 === m.y1;
  const x1 = dst?.x ?? (still ? x0 : m.x1), y1 = dst?.y ?? (still ? y0 : m.y1);
  const h0 = src?.h ?? SHIP_H, h1 = dst?.h ?? SHIP_H;
  const tip = src ? alongHull(src.x, src.y, src.yaw, src.width, 0.42) : undefined;
  const nose: At | undefined = tip ? [tip.x, tip.y, h0] : undefined;
  const ship = isShip(m.by) ? m.by : null;
  const bulk = ship ? BULK[ship] : 1;
  const turn = turnOf(x0, y0);
  // On the field the landing is its own moment (savaş okunabilirliği R1): the shot draws no hull hurt. One a barrier
  // stops ends on the barrier, in front of the Shield toward the shooter (a dome's edge is told as it is, with no `to`),
  // and nothing of it lands on the hull.
  const land = m.hurtApart !== true;
  const stop = m.blocked === true && m.to !== undefined ? BULK.SHIELD * BARRIER_AT / (Math.hypot(x0 - x1, y0 - y1) || 1) : 0;
  const ex = x1 + (x0 - x1) * stop, ey = y1 + (y0 - y1) * stop;
  const ended = (motes: Mote[]): Mote[] => (m.blocked === true ? motes.filter((x) => !(x.from[0] === ex && x.from[1] === ey)) : motes);
  const eh = m.to === undefined && m.blocked !== true ? 0.8 : h1;
  const fired = (color: string, mark: string): Mote[] => {
    if (m.through) return lanceOf(nose ?? [x0, y0, h0], [x1, y1, h0], m.flight ?? 0, m.through, color, BLAST.LANCER, land);
    if (ship === 'SNIPER' && src?.fire) return ended(breathOf(nose ?? [x0, y0, h0], [ex, ey, eh], m.flight, src.width, land));
    return [...ended(flown(strike(ship ?? 'SWARM', [x0, y0, h0], [ex, ey, eh], color, nose, src?.width, land), [ex, ey], m.flight)), ...markOf(m, mark)];
  };
  const turretShot = (): Mote[] => ended(shot(m.by, [x0, y0, m.by === 'ARC_PYLON' ? 2.2 : 1.6], [ex, ey, h1], m.flight, land));
  switch (m.kind) {
    case 'BLOW': return fired(COLD[ship ?? 'SWARM'], BOMB_MARK.ours);
    case 'SHOT': return ship ? fired(HOSTILE, BOMB_MARK.theirs) : turretShot();
    case 'GUARD': return m.dome ? domeHitOf([x1, y1, h1], [x0, y0], bulk, m.flight ?? 0, m.foe === true ? HOSTILE : COLD.SHIELD)
      : guardOf([x1, y1, h1], [x0, y0], bulk, m.flight ?? 0, m.foe === true ? HOSTILE : COLD.SHIELD, m.by === 'MIRROR');
    case 'SHATTER': return m.dome ? domeShatterOf([x0, y0, h0], m.dome, m.foe === true ? HOSTILE : COLD.SHIELD)
      : shatterOf([x0, y0, h0], [x1, y1], bulk, m.foe === true ? HOSTILE : COLD.SHIELD);
    case 'DEFLECT': return glanceOf([x1, y1, h1], [x0, y0], m.weight ?? HIT_BANDS[0], m.share ?? 0, turn);
    case 'SHRED': return shredOf([x1, y1, h1], dst?.width ?? 1, turn);
    case 'SHRAPNEL': return shrapnelOf([x0, y0, h0], m.reach ?? 1, turn);
    case 'DROP': return isCapsule(m.by) ? dropOf(m, src ? [src.x, src.y, src.h] : [m.x0, m.y0, SHIP_H], [m.x1, m.y1, 0], m.by) : [];
    case 'BOLT': return boltOf(m.x1, m.y1);
    // It bit: the claw's sparks and the plate it tore; the cable itself is held while it lasts (`cableMotes`).
    case 'HOOKED': return [mote('SPIKES', [x1, y1, h1], { color: STEEL, life: 0.2, size: [0.9, 1.7], turn, fade: [0, 0.4] }), ...shards([x1, y1, h1], '#ffd9a0', 6, 1.7, 0, turn)];
    case 'REFLECT': return sentBackOf(nose ?? [x0, y0, h0], [x1, y1, m.to === undefined ? 1.2 : h1], m.flight ?? 0.2, m.foe === true ? HOSTILE : OURS);
    case 'SWEEP': return sweptOf(m, [x0, y0, h0], m.foe === true ? HOSTILE : OURS);
    case 'CRUSH': return crushOf([x0, y0, 0.6], WELL.radius);
    case 'BOUNCE': return bounceOf([x0, y0, m.from === undefined ? 1.4 : h0], [x1, y1, m.to === undefined ? 1.4 : h1], m.flight ?? 0.15, m.foe === true ? HOSTILE : OURS);
    case 'PLATE': return plateOf([x1, y1, h1], [m.x0, m.y0], turn);
    case 'SHARE': return sharedOf([x0, y0, h0], [x1, y1, h1], m.foe === true ? HOSTILE : OURS);
    case 'EVADE': return leapOf([x0, y0, h0], bulk, m.foe === true ? HOSTILE : OURS);
    case 'AVENGE': return avengedOf(nose ?? [x0, y0, h0], m.to === undefined && !still ? [x1, y1, h1] : dst ? [x1, y1, h1] : [x0 + 2, y0, h0], bulk);
    // A dome comes up on its own, its ring filling (`TauntRings`); a Shield's arc fades in, a Mirror adds its reflective plate.
    case 'RAISE': return m.dome ? [] : [
      barrierArc([x0, y0, h0], [x1, y1], bulk, m.foe === true ? HOSTILE : COLD.SHIELD, { life: 0.6, fade: [0.45, 0.4] }),
      ...(m.by === 'MIRROR' ? [mirrorPlate([x0, y0, h0], [x1, y1], bulk, { life: 0.6, fade: [0.35, 0.45] })] : []),
    ];
    case 'AIM': return ship ? aimOf(ship, nose ?? [x0, y0, h0], [x1, y1, h1], m.aim ?? 0, m.foe === true ? HOSTILE : COLD[ship]) : [];
    case 'HEAL': return [
      ...(m.splash === true ? [] : mendFlowOf(nose ?? [x0, y0, h0], [x1, y1, h1], m.pace ?? 1)),
      ...[0, 1].map((i) => mote('PLUS', [x1 + i * 0.5 - 0.25, y1, h1 + 0.3], {
        to: [x1 + i * 0.5 - 0.25, y1, h1 + 1.5], color: COLD.REPAIR, delay: MEND_FLOW_S * 0.6 + i * 0.12, life: 0.6, size: [0.34, 0.5], play: false, fade: [0.15, 0.4],
      })),
    ];
    // SET DOWN IN THE LINE-UP (owner 2026-12-22, VFX brief). What happens: the ship brakes on its engines over the field,
    // and their jets blow the field's dust out along the ground. Asset: the SMOKE sheet's puffs (`dust`), and the hull's
    // own exhaust. Why: only dust rolling out low says "something heavy came down here"; no ring, no beam of light.
    case 'LAND': return blownOut([x0, y0], bulk, LANDING_S * 0.72);
    case 'OUT': return [...dust([x0, y0, 0], bulk * 1.6, 0, '#b09a8c'), mote('RING', [x0, y0, 0.1], { ground: true, color: HOSTILE, life: 0.3, size: [bulk * 0.7, bulk * 1.7], turn, fade: [0, 0.5] })];
    case 'LOSS': {
      // Where the rest of it comes down, and what lies under that place (the sunken road is below the deck).
      const dx = x0 + Math.cos(turn) * bulk * 0.8, dy = y0 + Math.sin(turn) * bulk * 0.8, floor = floorAt(dx - HALF, dy - HALF);
      return [
        ...death([x0, y0, h0], bulk * 1.6),
        ...shards([x0, y0, h0], '#ffd9a0', 7, bulk * 1.5, 0.03, turn),
        // What is left of it falls burning and digs in.
        mote('COMET', [x0, y0, h0], {
          to: [dx, dy, floor + 0.1], color: '#ff8a3a', delay: 0.06, life: 0.42, lob: 0.3,
          size: [bulk * 0.42, bulk * 0.3], wide: 2, reach: 'ALONG', play: false, fade: [0, 0.1],
        }),
        ...dust([dx, dy, floor], bulk * 1.5, 0.46, '#7d7468'),
        // THE FIELD KEEPS ITS SCARS (owner 2026-12-31; VFX brief). What happens: the wreck melts a crater that glows, cools and
        // leaves ash. Assets: `CRACK` (Astera's render) hot, over `soot`. Why: late in a battle the ground tells where it was fought.
        ...(heftOf(ship ?? 'SWARM') === 'LIGHT' ? [] : [mote('CRACK', [dx, dy, floor + 0.08], { ground: true, color: '#ff6a2a', glow: 0.7, delay: 0.46, life: 4.5, size: [bulk * 1.1, bulk * 1.1], turn, play: false, fade: [0.02, 0.9] })]),
        soot([dx, dy, floor + 0.07], bulk * 2, 0.46, SCAR_S, turn),
      ];
    }
    case 'HERO_ACTIVE':
    case 'HERO_SHOCK':
      return [];
    case 'FALL': {
      const size = m.size ?? 3;
      return [
        ...(m.by === 'COMMAND_CENTER' ? coreChain([x0, y0, size * 0.35], size, turn) : []),
        glint([x0, y0, size * 0.4], size * 1.3, 0, turn),
      ...boom([x0, y0, size * 0.3], size * 1.8, 0.02),
      ...shards([x0, y0, size * 0.4], '#ffd9a0', 10, size * 1.3, 0.03, turn),
      mote('WAVE', [x0, y0, 0.1], { ground: true, color: '#ffd9a8', delay: 0.04, life: 0.42, size: [size, size * 3], turn, play: false, fade: [0, 0.6] }),
        ...boom([x0 + size * 0.22, y0 - size * 0.18, size * 0.2], size * 1.0, 0.12, '#ff8a2a'),
        ...boom([x0 - size * 0.24, y0 + size * 0.16, size * 0.2], size * 0.9, 0.2, '#e8481c'),
        mote('RING', [x0, y0, size * 0.35], { color: '#ffe2b4', life: 0.26, size: [size * 0.8, size * 2], turn, fade: [0, 0.5] }),
        ...dust([x0, y0, 0], size * 2.1, 0.05, '#a4a8b0', 0.75),
        mote('TONGUE', [x0, y0, size * 0.35], { color: '#ff9a3c', delay: 0.2, life: 0.9, size: [size * 0.7, size * 0.9], fade: [0.1, 0.4] }),
        mote('SMOKE', [x0, y0, size * 0.5], { to: [x0, y0, size * 0.5 + 2], color: '#565b64', glow: 0, heat: true, delay: 0.3, life: 1.3, size: [size, size * 1.7], fade: [0.2, 0.5] }),
        mote('CRACK', [x0, y0, 0.07], { ground: true, color: '#ff8a3a', glow: 0.5, life: 5, size: [size * 1.5, size * 1.5], turn, play: false, fade: [0, 0.85] }),
      ];
    }
    case 'BREAK': return [
      mote('ELECTRIC', [x0, y0, 0.7], { color: '#7cc4ff', life: 0.32, size: [1.6, 1.6], turn, fade: [0, 0.3] }),
      spark([x0, y0, 0.7], '#9fd6ff', 1.5, 0, turn),
      ...dust([x0, y0, 0], 1.5, 0.04, '#9aa4b4'),
    ];
    /*
      VFX brief (Phase 1 — 2.4a EMP Trap 0.7 s telegraph):
      - What happens: a crisp ground blast-radius RING marks the exact 3-tile kill zone while an inner contracting RING
        and two staggered ELECTRIC arcs crackle over the revealed EMP coil across its 0.7 s fuse (zero soft glow/halo).
      - Assets: procedural ground RING and ELECTRIC motes already in SiegeFx.
      - Why: players read the exact blast radius and timing window at phone scale before the heavy EMP strike lands.
    */
    case 'TRAP_ARM': {
      const life = Math.max(0.2, m.flight ?? 0.7);
      const span = Math.max(2, (m.reach ?? 3) * 2);
      return [
        mote('RING', [x0, y0, 0.1], { ground: true, color: '#ffd257', life, size: [span * 0.96, span], turn, fade: [0.08, 0.25] }),
        mote('RING', [x0, y0, 0.13], { ground: true, color: '#7cc4ff', life, size: [span, 0.8], turn, fade: [0.08, 0.2] }),
        mote('ELECTRIC', [x0, y0, 0.55], { color: '#7cc4ff', life: life * 0.55, size: [1.8, 2.5], turn, fade: [0.05, 0.25] }),
        mote('ELECTRIC', [x0, y0, 0.65], { color: '#ffe27a', delay: life * 0.45, life: life * 0.55, size: [2.2, 3.2], turn: turn + 1.2, fade: [0.05, 0.2] }),
      ];
    }
    case 'TRAP': return m.by === 'PULSE_SPRING'
      ? [mote('RING', [x0, y0, 0.12], { ground: true, color: '#ffb05a', life: 0.34, size: [0.6, 3], turn, fade: [0, 0.4] }), ...dust([x0, y0, 0], 2, 0, '#b0a090')]
      : m.by === 'EMP_TRAP'
        ? [...boom([x0, y0, 0.5], 4, 0, '#ffb44a'), mote('ELECTRIC', [x0, y0, 0.6], { color: '#ffe27a', life: 0.4, size: [4, 4], turn, fade: [0, 0.3] }), ...dust([x0, y0, 0], 5, 0.04, '#a0988c', 0.7)]
        : [...boom([x0, y0, 0.4], 2.8, 0), ...dust([x0, y0, 0], 3.4, 0.03, '#a0988c', 0.6)];
    case 'BURST': return burstOf([x1, y1], m.reach ?? 1.5, m.blocked === true);
    // On a building or a wall piece the plate pops and its scrap flies back; a wall's field flickers with it (owner
    // 2026-12-15). One with no weight is a trap's or a capsule's, whose own fire tells it.
    case 'HIT': {
      if (m.weight === undefined) return [];
      const at: At = [x1, y1, m.to === undefined ? 0.8 : h1], hard = m.first === true ? Math.max(m.weight, HIT_BANDS[1]) : m.weight;
      const torn = m.first === true ? tearOf(at, m.foe === true ? HOSTILE : COLD.ASSASSIN) : [];
      if (m.to === undefined) return [
        ...(m.wall === true ? [mote('ELECTRIC', at, { color: '#7cc4ff', life: 0.2, size: [0.75, 0.75], turn, fade: [0, 0.3] })] : []),
        ...plateHitOf(at, [m.x0, m.y0], hard, turnOf(x1 + x0, y1 + y0), m.wall === true ? 0.8 : 1), ...torn,
      ];
      return [...impactOf(at, hard, turn), ...torn, ...(m.sweep && m.first !== true ? sweepOf(at, m.sweep, place, m.foe === true ? HOSTILE : COLD[ship ?? 'SWARM']) : [])];
    }
  }
}

/** A round of light is drawn as a tracer (`SiegeFx`): a hot head and a thinning tail. A solid thing in flight, one that gives no light (a rocket, a steel cable), keeps its whole picture. */
export const isTracer = (m: Mote): boolean => m.reach === 'ALONG' && m.glow > 0;

/**
 * A SHIP UNDER HEAVY FIRE (review 2026-12-31): ten rounds a second each burst on the hull they hit, and the bursts ran into
 * one white blob over it. A hull bursts once in this long (s); the rounds between only throw their sparks.
 */
const POP_REST_S = 0.22;
export class HitPops {
  private readonly at = new Map<number, number>();
  /** Whether the round that lands on ship `idx` now bursts. */
  shows(idx: number, now: number): boolean {
    if (now - (this.at.get(idx) ?? Number.NEGATIVE_INFINITY) < POP_REST_S) return false;
    this.at.set(idx, now);
    return true;
  }
}

/** How long a lost ship's burn stays on the ground (s): the rest of most battles; the oldest go first when the sheet is full (`MOST`). */
const SCAR_S = 60;

/**
 * How hard a moment shakes the view, 0–1. Only the big ones (GF-05/06, review C6): a building's fall, a big trap, a
 * Shield's barrier breaking, a Lancer's lance, a Colossus's sweep, a well closing; never the crowd of ordinary shots and losses.
 */
export function shakeOf(m: SiegeMoment): number {
  if (m.kind === 'FALL') return m.by === 'COMMAND_CENTER' ? 1 : 0.35;
  if (m.kind === 'HERO_ACTIVE') return 0.38;
  if (m.kind === 'HERO_SHOCK') return 0.26;
  if (m.kind === 'LOSS' && m.commander === true) return 0.55;
  if (m.kind === 'SHATTER') return 0.3;
  if (m.kind === 'DROP') return m.by === 'BREAKER' ? 0.4 : 0;
  if (m.kind === 'BOLT') return 0.25;
  if (m.kind === 'SWEEP') return 0.3;
  if (m.kind === 'CRUSH') return 0.12;
  if (m.kind === 'SHOT' && m.through !== undefined) return 0.25;
  return m.kind === 'TRAP' && m.by !== 'PULSE_SPRING' ? 0.3 : 0;
}

/** A round's burst on a hull starts this hot: orange with a yellow core. White-hot it hid the hull it struck (review 2026-12-31). */
const PLATE_HEAT = 0.68;
/**
 * How hot a cooling fireball still is and how much of its dim edge is eaten, `t` (0–1) through its life (review 2026-12-15
 * C2). `heat` scales the picture's brightness before the fire ramp (1: as drawn, white-hot core); `erode`: brightness under
 * which it is gone. A flash first, then it cools and breaks up from its edges inward, as a real blast does.
 */
export function fireOf(m: Mote, t: number): { heat: number; erode: number } {
  if (!m.cool) return { heat: 1, erode: 0 };
  const k = Math.min(1, Math.max(0, t));
  const cooled = Math.min(1, Math.max(0, (k - 0.08) / 0.84));
  const eaten = Math.min(1, Math.max(0, (k - 0.3) / 0.7));
  return { heat: (m.art === 'HULL' ? PLATE_HEAT : 1) * (1 - 0.6 * cooled * cooled * (3 - 2 * cooled)), erode: 0.7 * eaten };
}

/** A beam that starts farther than this from the hull that fired (tiles) starts somewhere else: a chain's second leg. */
const ROOT_NEAR = 2;
/**
 * Where a beam starts now: it left a ship at `fired`, which is at `now`; its other end stays where it was aimed. Without
 * this a Colossus that flew on left its beam behind, as if another ship had fired it (owner 2026-12-31).
 */
export function beamRoot(m: Mote, fired: Spot, now: Spot): Mote['from'] {
  if (m.reach !== 'BEAM' || Math.hypot(m.from[0] - fired.x, m.from[1] - fired.y) > ROOT_NEAR) return m.from;
  return [m.from[0] + (now.x - fired.x), m.from[1] + (now.y - fired.y), m.from[2] + (now.h - fired.h)];
}
type Spot = Readonly<{ x: number; y: number; h: number }>;
/** The ship some motes left, where it was then. `ends`: once it is gone, what has not begun never does (a Colossus shot down in the middle of its sweep). */
export interface Rider extends Spot { idx: number; ends: boolean; last?: Spot }
/** The battle numbered its ships anew: a rider keeps to its own ship, and to none if another took its number. */
export function renumberRider(r: Rider, moved: Renumbering): void {
  const to = moved.get(r.idx);
  if (to !== undefined) r.idx = to;
  else if ([...moved.values()].includes(r.idx)) r.idx = -1;
}
/** Where a rider is now, or was last seen; `gone`, it no longer flies. */
export function seenAt(r: Rider, place: (idx: number) => Spot | undefined): { at: Spot; gone: boolean } {
  const now = place(r.idx);
  if (now) r.last = now;
  return { at: now ?? r.last ?? r, gone: !now };
}

/** Where a mote is, `t` (0–1) through its life. */
export function moteAt(m: Mote, t: number): { x: number; y: number; h: number; size: number; alpha: number } {
  const size = m.size[0] + (m.size[1] - m.size[0]) * (1 - (1 - t) * (1 - t));
  const alpha = Math.min(m.fade[0] > 0 ? Math.min(1, t / m.fade[0]) : 1, m.fade[1] > 0 ? Math.min(1, (1 - t) / m.fade[1]) : 1);
  const flies = m.reach !== 'BEAM';
  const k = flies ? t : 0.5;
  return {
    x: m.from[0] + (m.to[0] - m.from[0]) * k,
    y: m.from[1] + (m.to[1] - m.from[1]) * k,
    h: m.from[2] + (m.to[2] - m.from[2]) * k + (flies ? m.lob * 4 * t * (1 - t) : 0),
    size, alpha,
  };
}

/**
 * The rocket's touchdown and liftoff (owner 2026-12-05): a dust blast along the ground, grey smoke rolling out, a hard ring
 * on touchdown, a white flash on liftoff. Sized by `SCALE`, as the rocket is drawn.
 */
export function rocketMotes(kind: 'TOUCHDOWN' | 'LIFTOFF', x: number, y: number): Mote[] {
  const lift = kind === 'LIFTOFF';
  const count = lift ? 6 : 4;
  const reach = (lift ? 2.4 : 1.8) * SCALE;
  const smoke = Array.from({ length: count }, (_, i) => {
    const way = (i / count) * Math.PI * 2;
    return mote('SMOKE', [x, y, 0.4 * SCALE], {
      to: [x + Math.cos(way) * reach, y + Math.sin(way) * reach, 0.7 * SCALE], color: '#4a4f58', glow: 0, heat: true,
      life: lift ? 1.8 : 1.3, size: lift ? [1.4 * SCALE, 3.2 * SCALE] : [1.2 * SCALE, 2.6 * SCALE], fade: [0.1, 0.5],
    });
  });
  if (lift) {
    return [
      mote('SPIKES', [x, y, 0.3 * SCALE], { color: '#ffffff', life: 0.12, size: [1.2 * SCALE, 2.2 * SCALE], fade: [0, 0.5] }),
      ...smoke, ...dust([x, y, 0], 6 * SCALE, 0, '#8f949c', 1),
    ];
  }
  return [
    ...dust([x, y, 0], 5 * SCALE, 0, '#8f949c', 0.8), ...smoke,
    mote('RING', [x, y, 0.1], { ground: true, color: '#c9d3df', life: 0.35, size: [1 * SCALE, 4.5 * SCALE], fade: [0, 0.5] }),
    // It scorches the ground for the whole battle.
    mote('SCORCH', [x, y, 0.07], { ground: true, color: '#1c1410', glow: 0, life: 999, size: [2.4 * SCALE, 2.4 * SCALE], play: false, fade: [0.02, 0] }),
  ];
}

/**
 * A COMMANDER SHIP THAT FELL FLIES HOME (owner 2026-12-29, VFX brief). What happens: one engine is out and oil burns under
 * torn plates, so dirty smoke leaks from the hull (grey: black is lost on the dark deck) and stays behind on its way in; on the deck it rises. Asset: `SMOKE`
 * (`t-smoke01`), the soot of every wreck here. Why: smoke behind a moving ship says "hurt" at a glance from afar.
 */
export function hurtMotes(x: number, y: number, z: number, still: boolean): Mote[] {
  const way = Math.random() * Math.PI * 2, drift = 0.12 + Math.random() * 0.2;
  return [mote('SMOKE', [x + Math.cos(way) * 0.12, y + Math.sin(way) * 0.12, z], {
    to: [x + Math.cos(way) * drift, y + Math.sin(way) * drift, z + (still ? 1.9 : 0.6)], color: '#7d746c', glow: 0, heat: true,
    life: still ? 1.5 : 1, size: [0.35, still ? 1.2 : 0.9], turn: way, spin: 0.5, fade: [0.08, 0.6],
  })];
}

/**
 * THE BASE AT WORK (owner 2026-12-15: "Üs'de hiç animasyon hareket vs yok. Ölü gibi."): each working building gives off
 * small effects from the spots its model marks (empties named `fx_*`, BuildingRig `spots`), on its own clock. VFX briefs
 * in test/v2base-base-fx.test.ts: a refinery stack's exhaust (SMOKE), a pump's steam jets (SMOKE, light and quick), a
 * drill's crystal chips (GLINT, SPARK), a robot arm's arc weld (GLINT, SPARK) in bursts while the arm holds.
 */
export type SpotKind = 'SMOKE' | 'STEAM' | 'CHIPS' | 'WELD';
const SPOT_NAMES: readonly [string, SpotKind][] = [['fx_smoke', 'SMOKE'], ['fx_steam', 'STEAM'], ['fx_chips', 'CHIPS'], ['fx_weld', 'WELD']];
export const spotKind = (name: string): SpotKind | null =>
  SPOT_NAMES.find(([head]) => name === head || name.startsWith(`${head}_`))?.[1] ?? null;
/** How often a spot gives off (s), and the part of each cycle it works in (a pump's stroke, an arm holding still). */
const SPOT_BEAT: Readonly<Record<SpotKind, { every: number; cycle: number; on: number }>> = {
  SMOKE: { every: 0.55, cycle: 1, on: 1 },
  STEAM: { every: 0.12, cycle: 1.8, on: 0.45 },
  CHIPS: { every: 0.11, cycle: 1, on: 1 },
  WELD: { every: 0.07, cycle: 2.2, on: 1.1 },
};
/** A hidden tab's frames come back as one long one: a spot then gives at most this much of its work. */
const SPOT_CATCH_UP = 0.25;
const roll = (seed: number, k: number): number => { const v = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };

/** The motes a working spot of this kind at `at` gives off from `from` to `to` (s), `seed` (0–1) its own offset. */
export function spotMotes(kind: SpotKind, at: At, from: number, to: number, seed: number): Mote[] {
  const { every, cycle, on } = SPOT_BEAT[kind];
  const start = Math.max(from, to - SPOT_CATCH_UP);
  const shift = seed * cycle;
  const out: Mote[] = [];
  // Beat k falls at k·every − shift; a window owns the beats past its start, up to and with its end, the same sum both ways.
  for (let k = Math.floor((start + shift) / every) + 1, last = Math.floor((to + shift) / every); k <= last; k++) {
    if ((k * every) % cycle >= on) continue;
    const r = roll(seed, k), r2 = roll(seed + 0.5, k), way = r * Math.PI * 2;
    const [x, y, h] = at;
    if (kind === 'SMOKE') {
      out.push(mote('SMOKE', at, {
        to: [x + Math.cos(way) * 0.35, y + Math.sin(way) * 0.35, h + 1.5 + r2 * 0.5], color: '#8d929b', glow: 0, heat: true,
        life: 2.4, size: [0.4, 1.3 + r2 * 0.4], turn: way, fade: [0.15, 0.6],
      }));
    } else if (kind === 'STEAM') {
      out.push(mote('SMOKE', at, {
        to: [x + Math.cos(way) * 0.7, y + Math.sin(way) * 0.7, h + 0.35 + r2 * 0.3], color: '#e4ebf2', glow: 0,
        life: 0.6, size: [0.15, 0.6], turn: way, fade: [0.05, 0.6],
      }));
    } else if (kind === 'CHIPS') {
      if (k % 2 === 0) out.push(mote('GLINT', at, { color: '#a8f4ff', life: 0.1, size: [0.26, 0.16], turn: way, fade: [0, 0.4] }));
      out.push(mote('SPARK', at, {
        to: [x + Math.cos(way) * 0.55, y + Math.sin(way) * 0.55, h - 0.2], lob: 0.12, color: '#6fe3ff', glow: 0.6,
        life: 0.32, size: [0.14, 0.08], turn: way, fade: [0, 0.5],
      }));
    } else {
      out.push(mote('GLINT', at, { color: '#d4e8ff', life: 0.06, size: [0.32, 0.2], turn: way, fade: [0, 0.5] }));
      for (const side of [0, 1]) {
        const w = way + side * Math.PI;
        out.push(mote('SPARK', at, {
          to: [x + Math.cos(w) * (0.2 + r2 * 0.25), y + Math.sin(w) * (0.2 + r2 * 0.25), h - 0.55], lob: 0.12, color: '#ffc46b',
          life: 0.3, size: [0.12, 0.06], turn: w, fade: [0, 0.5],
        }));
      }
    }
  }
  return out;
}

/** A ship as its state is drawn on it: where it flies, how whole it is, whether an EMP has it. */
export interface ShipState { idx: number; ship: ShipType; x: number; y: number; h: number; health: number; jammed: boolean; shredded?: boolean; /** Where its nose points: its smoke and fire go the other way. */ yaw?: number }
/** A mote held on a ship this frame, `age` seconds into its loop. */
export interface Held { mote: Mote; age: number }
/** The EMP arc's loop: 16 frames at 24 a second (B1 E5). */
const ARC_LIFE = 16 / 24;
const SMOKE_LIFE = 1.4;
const SPARK_LIFE = 0.5;
const TONGUE_LIFE = 0.55;
/** From this much of its health a hurt ship burns. */
const BURNING = 1 / 3;

/**
 * What a ship is going through, drawn on it while it lasts (savaş kalbi §10.5 lane 3; UI-15: a small ship's state is read
 * from smoke and sparks, not from bars). VFX brief:
 * - Jammed: electricity crawls over the disabled hull, arcs jumping between points (`ARC`, B1 E5, Astera's own render,
 *   looping), so the player sees which ships the EMP has silenced and for how long.
 * - Half its health gone (not a Swarm drone): dark smoke (`SMOKE`) pours from the breach and is left behind as it flies.
 * - A third left: the breach burns (`TONGUE`, picked over `FLAME`, a four-armed star), licking astern, the smoke thicker (owner 2026-12-31).
 * - A quarter left: sparks spit from it too (`SPARK`): one more hit.
 * Each ship's loops start at their own point, so a jammed line does not crackle in step.
 */
/** A building as the siege holds it, for its ruin's fire (`ruinMotes`). */
export interface RuinSite { id: string; type: string; cx: number; cy: number; w: number; h: number; alive: boolean }
const RUIN_SMOKE_LIFE = 3.2;
const EMBER_LIFE = 0.9;

/**
 * A fallen building burns on for the rest of the battle (review 2026-12-15 C5; VFX brief). What happens: its fuel and
 * cabling smoulder in the rubble, throwing a dark column of smoke that rises and leans, with embers glowing low. Asset:
 * `SMOKE` (`t-smoke01`) three staggered puffs; embers `FLAME` (`impactflame01`), picked in fx-lab over `SPARK` and
 * `TONGUE`. Why: a ruin that only darkens reads as switched off; one that burns reads as destroyed.
 */
export function ruinMotes(sites: readonly RuinSite[], now: number): Held[] {
  const out: Held[] = [];
  for (const b of sites) {
    if (b.alive || b.type === 'ENERGY_WALL') continue;
    let seed = 0;
    for (const c of b.id) seed = (seed * 31 + c.charCodeAt(0)) % 9973;
    const phase = (seed * 0.6180339887) % 1;
    const span = Math.max(b.w, b.h);
    const lean = phase * Math.PI * 2;
    for (let k = 0; k < 3; k++) {
      const off = ((k * 0.37 + phase) % 1 - 0.5) * span * 0.4;
      const from: At = [b.cx + off, b.cy - off * 0.6, 0.4];
      const to: At = [from[0] + Math.cos(lean) * span * 0.35, from[1] + Math.sin(lean) * span * 0.35, 0.4 + span * 1.1];
      out.push({
        mote: mote('SMOKE', from, { to, color: '#6b655f', glow: 0, heat: true, life: RUIN_SMOKE_LIFE, size: [span * 0.45, span * 1.05], turn: lean + k, fade: [0.15, 0.55] }),
        age: (((now / RUIN_SMOKE_LIFE) + phase + k / 3) % 1) * RUIN_SMOKE_LIFE,
      });
    }
    for (let k = 0; k < 2; k++) {
      const a = lean + k * 2.6;
      const at: At = [b.cx + Math.cos(a) * span * 0.2, b.cy + Math.sin(a) * span * 0.2, 0.35];
      out.push({
        mote: mote('FLAME', at, { color: '#ff7a2a', glow: 0.3, life: EMBER_LIFE, size: [span * 0.34, span * 0.46], turn: a, fade: [0.2, 0.5] }),
        age: (((now / EMBER_LIFE) + phase + k * 0.5) % 1) * EMBER_LIFE,
      });
    }
  }
  return out;
}

/** How long one breath of torn armour's glow lasts before it comes round again (s). */
const CRACK_LIFE = 1.2;
/** A Vortex well's life (s): the rules' `WELL.ticks`. */
export const WELL_S = 2.5;
const WELL_FADE_S = 0.3;

/**
 * A Vortex well (savaş okunabilirliği R5; VFX brief). What happens: where the round landed, space twists — a slow dark
 * violet swirl as wide as the well's reach, dragging and slowing the ships in it, gone when it closes. Asset: `VORTEX`
 * (`t-vortex-1`), flat on the deck, picked in fx-lab `show=well` over `TWIRL` and `WAVE`. Why: the player sees where not
 * to fly and why those ships crawl, for exactly as long as it holds.
 */
export function wellMotes(wells: readonly { x: number; y: number; radius: number; left: number }[]): Held[] {
  return wells.filter((w) => w.left > 0).map((w) => ({
    mote: mote(WELL_ART, [w.x, w.y, 0.06], { color: '#4a2f8a', glow: 0, life: WELL_S, size: [w.radius * 2, w.radius * 2], ground: true, spin: 0.9, play: false, fade: [0.08, WELL_FADE_S / WELL_S] }),
    age: Math.max(0, WELL_S - w.left),
  }));
}
/** The look of a well (fx-lab `show=well`). */
export const WELL_ART: Mote['art'] = 'VORTEX';

/** A repair field open now: `open` seconds since its canister landed, `left` to run, `rate` the percent it heals a second. */
export interface MendField { id: number; x: number; y: number; radius: number; open: number; left: number; rate: number; hulls: { idx: number; ship: ShipType; x: number; y: number; h: number }[] }
/** Hulls one field is drawn on at most: what a phone still reads, and a bound on its cost. */
const MEND_HULLS = 40;
const PLATE_S = 0.85;
const CROSS_S = 0.95;
/** How much of its picture the collar fills, from the middle. */
const COUPLER_REACH = 0.67;

/**
 * A REPAIR FIELD (owner 2026-12-24: "vfx'ini de baştan seç"; VFX brief). What happens: the canister unlocks into a repair
 * collar clamped on the deck, and hull plates leave it, fly to each of my damaged ships inside and lock on. Asset:
 * `COUPLER` (`unique-scifi-pack` t-circle04v2), `CELL` (t-hexagon-1x2), `PLUS` (t-heal-01); picked in fx-lab `show=heal`
 * over the `spiralwhite01` stream and the `fire-flarering` ring with light streaks, both soft glows. Why: plates landing
 * on a hull say "it is being put back together", and there are as many of them as the percent it heals a second.
 */
export function mendMotes(fields: readonly MendField[], now: number): Held[] {
  return fields.flatMap((f) => {
    const snap = Math.min(1, 0.45 + (f.open / 0.18) * 0.55);
    const wide = (f.radius * 2 * 0.94 * snap) / COUPLER_REACH;
    const life = f.open + f.left;
    const collar: Held = {
      mote: mote('COUPLER', [f.x, f.y, 0.07], { ground: true, color: '#17804c', glow: 0.1, life, size: [wide, wide], turn: now * 0.3 + f.id, play: false, fade: [0, Math.min(1, 0.4 / life)] }),
      age: f.open,
    };
    const onHulls = f.hulls.slice(0, MEND_HULLS).flatMap((u) => {
      const own = (u.idx * 0.6180339887) % 1;
      const loop = (length: number, k: number): number => ((now / length + own + k) % 1) * length;
      const bulk = BULK[u.ship];
      const plates = Array.from({ length: f.rate }, (_, k): Held => {
        const way = (k / f.rate + own) * Math.PI * 2;
        const far = 0.5 + bulk * 0.55, on = bulk * 0.22;
        return {
          mote: mote('CELL', [u.x + Math.cos(way) * far, u.y + Math.sin(way) * far, 0.25], {
            to: [u.x + Math.cos(way) * on, u.y + Math.sin(way) * on, u.h + 0.1], lob: 0.45, color: '#7df5b4', glow: 0.35, life: PLATE_S, size: [0.2, 0.34], turn: way, spin: 1.2, play: false, fade: [0.15, 0.15],
          }),
          age: loop(PLATE_S, k / f.rate),
        };
      });
      const cross: Held = {
        mote: mote('PLUS', [u.x, u.y, u.h + 0.35], { to: [u.x, u.y, u.h + 1.35], color: HEAL, life: CROSS_S, size: [0.3, 0.5], play: false, fade: [0.15, 0.45] }),
        age: loop(CROSS_S, 0),
      };
      return [...plates, cross];
    });
    return [collar, ...onHulls];
  });
}

export function statusMotes(ships: readonly ShipState[], now: number): Held[] {
  const out: Held[] = [];
  for (const s of ships) {
    const bulk = BULK[s.ship];
    const phase = (s.idx * 0.6180339887) % 1;
    const loop = (life: number): number => ((now / life + phase) % 1) * life;
    if (s.jammed) {
      const arc = mote('ARC', [s.x, s.y, s.h + 0.05], { color: '#c9b8ff', life: ARC_LIFE, size: [bulk * 1.55, bulk * 1.55], turn: phase * Math.PI * 2, fade: [0, 0] });
      out.push({ mote: arc, age: loop(ARC_LIFE) });
    } else if (s.shredded === true) {
      // Torn armour (R5; VFX brief): the Shredder's teeth left the plates split, their edges glowing hot while it lasts.
      // `CRACK` (Astera's render), hot orange, on the hull. One state mark a ship: a jam outranks it.
      const seams = mote('CRACK', [s.x, s.y, s.h + 0.08], { color: '#ff7a3a', glow: 0.25, life: CRACK_LIFE, size: [bulk * 1.1, bulk * 1.1], turn: phase * Math.PI * 2, play: false, fade: [0.15, 0.15] });
      out.push({ mote: seams, age: loop(CRACK_LIFE) });
    }
    if (s.ship === 'SWARM' || s.health > 0.5) continue;
    const astern = s.yaw === undefined ? { x: 0, y: 0 } : { x: -Math.sin(s.yaw), y: -Math.cos(s.yaw) };
    const breach: At = [s.x + astern.x * bulk * 0.12, s.y + astern.y * bulk * 0.12, s.h + 0.2];
    const burning = s.health <= BURNING;
    for (let k = 0; k < (burning ? 2 : 1); k++) out.push({
      mote: mote('SMOKE', breach, {
        to: [breach[0] + astern.x * bulk * 1.1, breach[1] + astern.y * bulk * 1.1, breach[2] + bulk * 0.7], color: '#3a3430', glow: 0, heat: true,
        life: SMOKE_LIFE, size: [bulk * 0.35, bulk * 0.85], turn: phase * Math.PI * 2 + k, fade: [0.12, 0.6],
      }),
      age: (loop(SMOKE_LIFE) + k * SMOKE_LIFE / 2) % SMOKE_LIFE,
    });
    if (burning) out.push({
      mote: mote('TONGUE', breach, {
        to: [breach[0] + astern.x * bulk * 0.35, breach[1] + astern.y * bulk * 0.35, breach[2] + 0.1], color: '#ff8a2a', glow: 0.35, heat: true,
        life: TONGUE_LIFE, size: [bulk * 0.45, bulk * 0.7], turn: phase * Math.PI * 2, fade: [0.15, 0.4],
      }),
      age: loop(TONGUE_LIFE),
    });
    if (s.health > 0.25) continue;
    out.push({ mote: mote('SPARK', [s.x, s.y, s.h + 0.1], { color: '#ffb35a', life: SPARK_LIFE, size: [bulk * 0.4, bulk * 0.6], turn: phase * Math.PI * 2, fade: [0, 0.5] }), age: loop(SPARK_LIFE) });
  }
  return out;
}
