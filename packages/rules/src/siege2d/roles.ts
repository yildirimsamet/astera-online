import type { ShipType } from '../base2d/ships.js';
import { detCos, detSin } from '../combat2d/detMath.js';

/**
 * ONE SHIP, ONE STAT LINE (Faz 5, docs/kusatma-tek-olcek-faz5-plani-2026-12-16.md G1; owner 2026-12-16: "bir gemi neyse
 * o olsun"). The field and the siege both read a ship from here: hit points, blow, reload, armour, barrier and level
 * growth are the same in both battles. The siege only shrinks reach and pace, each by one stated factor.
 */
export type Move = 'CHARGE' | 'KITE' | 'FLANK' | 'SUPPORT' | 'ESCORT';
export type Pick = 'NEAREST' | 'HEAVIEST' | 'ARMORED' | 'DENSEST' | 'LIGHT' | 'BACKLINE';

export interface FieldRoleSpec {
  readonly range: number;
  readonly near: number;
  readonly speed: number;
  readonly move: Move;
  readonly pick: Pick;
  readonly hp: number;
  readonly blow: number;
  readonly every: number;
  readonly aim: number;
  readonly fly: number;
  readonly armor: number;
  readonly turnRate: number;
  readonly taunts: boolean;
  readonly barrier?: number;
  /** The pool of a team dome round the ship (the Guardian's, `DOME`); a ship has a barrier or a dome, not both. */
  readonly dome?: number;
  readonly cleaveTargets?: number;
  readonly cleaveRadius?: number;
  readonly shredAmount?: number;
  readonly shredSecs?: number;
}

/**
 * THE FIELD'S PHYSICAL SPECS (v4.0 + K9 3-Band Range Contract).
 * - Close (Melee / Tanks & Brawlers): 5.0–6.0 tiles
 * - Mid (Support & Control):          12.0–18.0 tiles
 * - Long (Fragile High-DPS Artillery): 24.0–28.0 tiles
 */
export const FIELD_ROLE: Readonly<Record<ShipType, FieldRoleSpec>> = {
  SWARM:    { range: 5.0,  near: 0,    speed: 4.4,  move: 'CHARGE',  pick: 'NEAREST',  hp: 78,  blow: 11.5, every: 0.75, aim: 0.05, fly: 26, armor: 0, turnRate: 6.5, taunts: false },
  BULWARK:  { range: 5.5,  near: 0,    speed: 1.95, move: 'CHARGE',  pick: 'NEAREST',  hp: 475, blow: 17,  every: 1.75, aim: 0.20, fly: 22, armor: 9, turnRate: 2.5, taunts: true, cleaveTargets: 3, cleaveRadius: 3.2 },
  SHIELD:   { range: 5.5,  near: 0,    speed: 2.1,  move: 'CHARGE',  pick: 'NEAREST',  hp: 330, blow: 17,  every: 1.85, aim: 0.20, fly: 24, armor: 1, turnRate: 1.3, taunts: true, barrier: 430 },
  GUARDIAN: { range: 5.5,  near: 0,    speed: 2.5,  move: 'ESCORT',  pick: 'NEAREST',  hp: 520, blow: 18,  every: 1.75, aim: 0.20, fly: 24, armor: 7, turnRate: 2.6, taunts: false, dome: 220 },
  HUNTER:   { range: 6.0,  near: 0,    speed: 3.8,  move: 'CHARGE',  pick: 'LIGHT',    hp: 210, blow: 22,  every: 0.90, aim: 0.10, fly: 28, armor: 1, turnRate: 5.5, taunts: false },
  ASSASSIN: { range: 5.0,  near: 0,    speed: 4.5,  move: 'FLANK',   pick: 'BACKLINE', hp: 220, blow: 42,  every: 1.48, aim: 0.18, fly: 28, armor: 0, turnRate: 5.5, taunts: false },
  REPAIR:   { range: 13.5, near: 7.0,  speed: 2.3,  move: 'SUPPORT', pick: 'NEAREST',  hp: 165, blow: -19.5, every: 0.90, aim: 0,    fly: 0,  armor: 1, turnRate: 4.0, taunts: false },
  VORTEX:   { range: 15.0, near: 8.0,  speed: 2.1,  move: 'KITE',    pick: 'DENSEST',  hp: 300, blow: 24,  every: 4.05, aim: 0.45, fly: 22, armor: 2, turnRate: 3.5, taunts: false },
  SHREDDER: { range: 16.0, near: 8.5,  speed: 2.3,  move: 'KITE',    pick: 'ARMORED',  hp: 165, blow: 13,  every: 1.55, aim: 0.22, fly: 32, armor: 1, turnRate: 4.0, taunts: false, shredAmount: 9, shredSecs: 5.5 },
  EMP:      { range: 16.5, near: 8.5,  speed: 2.1,  move: 'KITE',    pick: 'DENSEST',  hp: 290, blow: 44,  every: 3.65, aim: 0.45, fly: 26, armor: 2, turnRate: 3.5, taunts: false },
  // Mid band (owner 2026-12-15: "orta mesafeye çek"): it lobs from behind the line, not from across the field.
  BOMBER:   { range: 16.0, near: 8.5,  speed: 1.8,  move: 'KITE',    pick: 'DENSEST',  hp: 155, blow: 44,  every: 3.25, aim: 0.45, fly: 12.5, armor: 0, turnRate: 3.0, taunts: false },
  LANCER:   { range: 26.0, near: 13.0, speed: 1.85, move: 'KITE',    pick: 'ARMORED',  hp: 130, blow: 85,  every: 4.80, aim: 0.55, fly: 40, armor: 1, turnRate: 3.5, taunts: false },
  SNIPER:   { range: 27.0, near: 13.5, speed: 2.0,  move: 'KITE',    pick: 'ARMORED',  hp: 112, blow: 52,  every: 3.00, aim: 0.40, fly: 44, armor: 0, turnRate: 4.0, taunts: false },
  // The mid and end game ships (docs/orta-son-oyun-savas-plani-2026-12-24.md §4): `CABLE`, `MIRROR`, `SWEEP`.
  HOOK:     { range: 18.0, near: 8.0,  speed: 2.3,  move: 'KITE',    pick: 'BACKLINE', hp: 330, blow: 80,  every: 5.00, aim: 0.50, fly: 34, armor: 0, turnRate: 3.5, taunts: false },
  MIRROR:   { range: 5.5,  near: 0,    speed: 2.1,  move: 'CHARGE',  pick: 'NEAREST',  hp: 340, blow: 22,  every: 1.80, aim: 0.20, fly: 24, armor: 1, turnRate: 1.6, taunts: false, barrier: 430 },
  COLOSSUS: { range: 17.0, near: 0,    speed: 1.4,  move: 'KITE',    pick: 'DENSEST',  hp: 620, blow: 60,  every: 6.50, aim: 1.80, fly: 40, armor: 6, turnRate: 0.7, taunts: false },
};

/** Whether a ship takes the player's orders, in both battles: they send it to strike, and a Repair ship strikes nothing. */
export const takesOrders = (ship: ShipType): boolean => FIELD_ROLE[ship].move !== 'SUPPORT';

/** Ticks between a ship's blows (both battles run at 30 ticks a second). */
export const attackTicksOf = (ship: ShipType): number => Math.max(1, Math.round(FIELD_ROLE[ship].every * 30));

/** What a level adds to a ship's hit points and blow, in both battles (PE-01: every level the same step). */
export const LEVEL_STEP = 0.08;
export const levelMult = (level: number): number => 1 + LEVEL_STEP * (Math.max(1, level) - 1);
/**
 * A ship's flat armour, and the armour a Shredder's round strips, at its level (owner 2026-12-22): they grow by the same
 * step as the blows they meet, so a counter holds at every level. Whole points: the card shows what the battle uses.
 */
export const armourAt = (ship: ShipType, level: number): number => Math.round(FIELD_ROLE[ship].armor * levelMult(level));
export const shredAt = (ship: ShipType, level: number): number => Math.round((FIELD_ROLE[ship].shredAmount ?? 0) * levelMult(level));

/**
 * The base is 42 tiles with guns reaching 7–11 tiles; the field is 48 × 64 with reaches to 28. In the siege every
 * ship's reach is its field reach times SIEGE_REACH, so the three bands keep their order and the long band stays
 * inside the guns' reach; its pace is its field pace times SIEGE_PACE. Bodies and areas keep their size.
 */
export const SIEGE_REACH = 0.25;
export const SIEGE_PACE = 0.75;

/** An Assassin stays unseen until it strikes or this long, in both battles (at a base: this long over it); its first blow lands FIRST_STRIKE times. */
export const STEALTH_SECONDS = 10;
export const FIRST_STRIKE = 1.75;
/**
 * A Vortex well and an EMP pulse, round the mark of the blow, in both battles. On the field the well slows and pulls
 * ships, then closes on them and strikes those still in it with `crush` times the blow, and the pulse jams them; at a base the well slows the guns' reload and the pulse locks them.
 */
export const WELL = { radius: 3.4, ticks: 75, slow: 0.45, pull: 2, crush: 2 } as const;
export const PULSE = { radius: 3.4, ticks: 90, damage: 0.5 } as const;
/** A Bomber's shell bursts over this radius. */
export const SHELL_RADIUS = 1.8;
/** A Bomber's shell is lobbed: it flies at least this long (s), however near it falls, so a ship that turns sometimes
 *  gets out (owner 2026-12-17, question 7: 0.7–0.8 s). */
export const SHELL_MIN_FLIGHT = 0.75;
/** A Shredder's round strips the armour of every ship within this radius of the ship it lands on. */
export const SHRED_RADIUS = 3.4;
/**
 * A Lancer's lance runs `past` its reach and strikes every ship within `wide` of its line (past the hull); each hull it
 * runs through leaves it `share` of its blow, so a ship in front covers the ones behind it. Before 2026-12-24 the mark took
 * it whole wherever it stood and every other ship 0.7: no line-up answered a Lancer fleet (plan 2026-12-24 §7).
 */
export const LANCE = { past: 1.5, wide: 0.5, share: 0.6 } as const;
/**
 * A Hook's cable takes the first hull squarely on its way (its line within `wide` of a hull's radius from the middle: it
 * slips past the edge of a hull, through the gaps of a line) and drags it to the Hook at `pull` tiles a
 * second by its armour class, up to `slack` from it, and holds it there: `seconds` in all. The ship on it still fires. A dome
 * does not stop it: it is no shot. At a base it holds a gun for `holdSeconds`: the gun can fire at nothing but the Hook.
 */
export const CABLE = { wide: 0.45, pull: { LIGHT: 6, SUPPORT: 5, HEAVY: 2.8 }, seconds: 3, slack: 2, holdSeconds: 4 } as const;
/**
 * A Mirror's front sends the straight shots of far guns back at the gun, once, with `share` of their blow (all of it); its front is
 * narrower than a Shield's (`frontCos`: 65° to either side of its nose).
 */
export const MIRROR = { share: 1, frontCos: 0.4226 } as const;
/** A Colossus's beam sweeps `arc` radians round its nose in `seconds`, out to `past` beyond its reach, and strikes
 *  each foe there once; at a base it burns through buildings, `buildings` times its blow. */
export const SWEEP = { arc: 1.22, seconds: 0.8, past: 1.5, buildings: 2.5 } as const;
/** A Repair ship's mend reaches allies within this radius of its ward. */
export const MEND_SPLASH = 1.8;
/** A taunting tank draws fire aimed at an ally within this radius (centre to centre). */
export const TAUNT_RADIUS = 4.4;

/** The area a ship's blow covers: a Repair ship's mend, a Bomber's shell, a Bulwark's cleave; 0 for a single mark. */
export function splashOf(ship: ShipType): number {
  if (ship === 'REPAIR') return MEND_SPLASH;
  if (ship === 'BOMBER') return SHELL_RADIUS;
  return FIELD_ROLE[ship].cleaveRadius ?? 0;
}

/** Minimum share of raw damage that always penetrates flat armour (observable deflect floor). */
export const ARMOR_FLOOR = 0.20;
/** What a blow of `raw` leaves after flat `armour` (both battles; the floor always gets through). */
export const armourDealt = (raw: number, armour: number): number => (armour <= 0 ? raw : Math.max(raw * ARMOR_FLOOR, raw - armour));

/** K1b directional barrier (Starsector-style overload and calm regeneration), both battles. */
export const BARRIER = { max: 430, downSeconds: 3.8, raised: 0.5, calmSeconds: 2.2, mendPerSecond: 38 } as const;
/**
 * The Guardian's team dome (owner K2 2026-12-08; docs/savas-zekasi-plani-2026-12-16.md §6 G3): a circle of `radius` round
 * it that stops every foe shot coming into it from outside (Spring's exterior shield, FAF's bubble, Winston's dome). The
 * same in both battles: a body is the same size in both, so the dome is not shrunk with reach. Its pool wears, breaks and
 * comes back as a Shield's barrier does, on its own clock. Its pool (the role's `dome`) is about half a Shield's barrier,
 * as Winston's dome is about half Reinhardt's: the Shield stays the toughest ship (owner 2026-12-07), and the pool fills
 * from empty in the same time as the Shield's. The radius covers a tight three (one beside, two on the diagonal) from a
 * post beside them. Starting numbers; calibration is a step of its own.
 */
export const DOME = { radius: 4.5, downSeconds: 5, raised: 0.5, calmSeconds: 2.2, mendPerSecond: 20 } as const;
/**
 * Where a shot from (fx, fy) to (tx, ty) comes into a dome of radius `r` round (cx, cy), as a share of the line (0–1)
 * (Ericson, Real-Time Collision Detection §5.3.2, segment against sphere); none if it is fired from under the dome
 * (a dome stops only what comes in from outside) or ends short of the edge. Both battles.
 */
export function domeEntry(fx: number, fy: number, tx: number, ty: number, cx: number, cy: number, r: number): number | undefined {
  const lx = tx - fx, ly = ty - fy, a = lx * lx + ly * ly;
  const mx = fx - cx, my = fy - cy, c = mx * mx + my * my - r * r;
  if (a < 1e-9 || c <= 0) return undefined;
  const b = mx * lx + my * ly, disc = b * b - a * c;
  if (b >= 0 || disc < 0) return undefined;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? t : undefined;
}
/** The clock a barrier keeps as it breaks and mends: a dome's (`dome`, its radius, above 0) or a Shield's front's. */
export const barrierClock = (dome: number): { readonly downSeconds: number; readonly raised: number; readonly calmSeconds: number; readonly mendPerSecond: number } =>
  (dome > 0 ? DOME : BARRIER);
/** A barrier's front cone: cos(95°) ≈ -0.0872, a 190° arc round the ship's true nose. */
export const FRONT_COS = -0.0872;
/** Hisar Commander Ship's directional Aegis Wall cone: cos(80°) ≈ 0.1736, a 160° front arc (flankable from sides/rear). */
export const HISAR_AEGIS_COS = 0.17364817766693041;
/** A barrier covers a shot passing this far outside its ship's hull. */
export const BARRIER_REACH = 0.65;
/** Whether a ship whose nose points at `face` has (dx, dy), the way to the shooter, inside its barrier's arc. */
export function facesFrom(face: number, dx: number, dy: number, front: number = FRONT_COS): boolean {
  const l = Math.sqrt(dx * dx + dy * dy);
  return l < 1e-6 || (detCos(face) * dx + detSin(face) * dy) / l >= front;
}
/** How wide a ship's barrier covers round its nose, as the cosine `facesFrom` takes. */
export const frontOf = (ship: ShipType): number => (ship === 'MIRROR' ? MIRROR.frontCos : FRONT_COS);
/** A straight shot from afar, the kind a Mirror sends back: not a lobbed shell, a cable, a pulse or a well, nor a gun at close quarters. */
export const returnable = (ship: ShipType): boolean =>
  FIELD_ROLE[ship].range > CLOSE_BAND && ship !== 'BOMBER' && ship !== 'HOOK' && ship !== 'EMP' && ship !== 'VORTEX' && ship !== 'REPAIR';
/** The close band's edge, in field tiles: guns with a longer reach strike from afar. */
export const CLOSE_BAND = 7;

/** The charge: the first seconds of a battle; after it a mender tires (SB-03). */
export const CHARGE_SECONDS = 40;
/** The field (meydan): its size in tiles, the deploy and neutral bands, its clock (field.ts). */
export const MEYDAN = { width: 48, depth: 64, deploy: 27, neutral: 10, setback: 6, maxSeconds: 180, chargeSeconds: CHARGE_SECONDS, tickRate: 30 } as const;
/** How far short of a far end of the field a gun stops backing off (and a Guardian takes no post). */
export const KITE_WALL = 3;
const MEND_FATIGUE_END_S = 100;
const MEND_FATIGUE_FLOOR = 0.35;
/** A mend's strength `seconds` into a battle (or a siege): whole through the charge, down to 35 % by 100 s. */
export function mendFatigue(seconds: number): number {
  if (seconds <= CHARGE_SECONDS) return 1;
  const t = Math.min(1, (seconds - CHARGE_SECONDS) / (MEND_FATIGUE_END_S - CHARGE_SECONDS));
  return 1 - t * (1 - MEND_FATIGUE_FLOOR);
}

/**
 * SMOKE (Faz 5, owner 2026-12-16: "Duman olabilir"): a defender's sight never crosses a cloud's edge, on the field and in
 * the siege alike. From inside it sees only inside; from outside it never sees in. Raiders see through their own smoke.
 */
export function smokeParts(
  zones: readonly { capsule: string; x: number; y: number; radius: number }[], ax: number, ay: number, bx: number, by: number,
): boolean {
  for (const z of zones) {
    if (z.capsule !== 'SMOKE') continue;
    const r = z.radius * z.radius;
    const a = (ax - z.x) * (ax - z.x) + (ay - z.y) * (ay - z.y), b = (bx - z.x) * (bx - z.x) + (by - z.y) * (by - z.y);
    if ((a <= r) !== (b <= r)) return true;
  }
  return false;
}
