import type { BaseBuildingType, PlacedItem } from '../base2d/grid.js';
import type { CapsuleCounts, CapsuleType } from '../base2d/capsules.js';
import type { CocTrapId } from '../base2d/cocData.generated.js';
import type { CommanderHull } from '../base2d/commander.js';
import type { ShipType } from '../base2d/ships.js';
import type { SiegeBoosts } from '../base2d/tech.js';
import type { SiegeCommanderRuntime } from './commanderBattle.js';
import type { CapsuleDrop, PlannedDrop } from './drops.js';

/**
 * BASE SIEGE (v2 plan §4, §10.2e): a CoC-model attack on a 42×42 tile base. Pure data; one
 * engine unit = one tile; positions are tile coordinates with (0,0) the field's top-left corner.
 */
export type SiegeLayoutItem = PlacedItem & { level: number };

/** A shot a barrier took on its way: whose, and where on the shot's line (a dome's edge, a Shield, the mark's own front). */
export interface ShotStop { by: number; x: number; y: number }

/** A building (its index), a wall piece (its tile, y·size + x) or a ship (its index): what fires, what is struck. */
export interface SiegeMark { kind: 'BUILDING' | 'WALL' | 'UNIT'; idx: number }

/**
 * A blow in the air (owner 2026-12-29: the siege strikes as the field does, rounds.ts). It was weighed as it left; all it
 * does, it does as it lands.
 */
export interface SiegeRound {
  by: SiegeMark;
  /** Where it left from. */
  x: number;
  y: number;
  to: SiegeMark;
  land: number;
  blow: number;
  /** What it holds in its mark's ledger (`incoming`, `soaking`, `wallIncoming`) until it lands. */
  toll: number;
  /** A shell's burst, its radius in tiles; 0: it lands on its mark alone. */
  burst: number;
  /** The barrier that takes it on its way, and where, as seen when it left; null: none. */
  stop: ShotStop | null;
  /** A Ricochet's second leg, a Mirror's shot back, a sweep past its mark: it carries no further. */
  hop?: true;
}

/** What happened this tick, for the picture (as `FieldEvent`): it never feeds back into the battle. */
export type SiegeEvent =
  | { kind: 'AIM'; by: number; ticks: number }
  | { kind: 'SHOT'; by: SiegeMark; to: SiegeMark; flight: number; stop: ShotStop | null; burst: number }
  /** From (x, y): what came off a hull, a building or a wall piece, and what its armour kept out. `by` null: a trap, a capsule, a wreck. */
  | { kind: 'HIT'; by: SiegeMark | null; x: number; y: number; to: SiegeMark; amount: number; absorbed: number }
  /** A gun's or a Bomber's shell bursts, on the ground or (`stopped`) on the dome it met. */
  | { kind: 'BURST'; by: SiegeMark; x: number; y: number; radius: number; stopped: boolean }
  | { kind: 'BLOCK'; by: number; from: { x: number; y: number }; x: number; y: number }
  | { kind: 'SHRAPNEL'; by: number; radius: number }
  | { kind: 'TETHER'; from: number; to: number; amount: number }
  | { kind: 'RICOCHET'; by: number; from: number; to: number; flight: number }
  | { kind: 'REFLECT'; by: number; to: number; flight: number }
  | { kind: 'SWEEP'; by: number; face: number; ticks: number };

export interface SiegeBuilding {
  idx: number;
  id: string;
  type: BaseBuildingType;
  level: number;
  x: number;
  y: number;
  /** Its tiles along x and y (`spanAt`): a rectangle's turn is already in them. */
  w: number;
  h: number;
  cx: number;
  cy: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** What the rounds in the air will take off it. */
  incoming: number;
  isDefense: boolean;
  /** Defenses: ticks until it may fire again, and the unit it aims at (−1 none). */
  cooldown: number;
  targetIdx: number;
  /** A hidden defense (Arc Pylon) shows itself and fights only once revealed. */
  revealed: boolean;
  /** Ticks an EMP blow keeps it from firing; ticks a Vortex blow halves its reload. */
  locked: number;
  slowed: number;
  /** A Hook's cable or Hisar's Aegis Wall pin on it: till that tick it can fire at nothing but `by`. */
  held: { by: number; until: number } | null;
}

export interface SiegeTrap {
  idx: number;
  id: string;
  type: CocTrapId;
  level: number;
  cx: number;
  cy: number;
  armed: boolean;
  /** Ticks left on a telegraphed trap's fuse once triggered (EMP_TRAP: 21 ticks / 0.7 s); undefined while dormant. */
  fuse?: number;
}

export type SiegeTeam = 'ATTACK' | 'DEFENSE';

export interface SiegeUnit {
  idx: number;
  team: SiegeTeam;
  ship: ShipType;
  level: number;
  /** Which drop put it here (0, 1, …): a Swarm's drones share one; −1 for Commander Ship. */
  drop: number;
  /** Present when this unit is a Commander Ship (first-class discriminant, excluded from regular fleet losses). */
  commander?: CommanderHull;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  /** What the rounds in the air will take off its hull, and off its barrier. */
  incoming: number;
  soaking: number;
  /** Tiles a second, reach in tiles (to the target's edge), ticks between blows, damage a blow, splash radius in tiles. */
  speed: number;
  range: number;
  attackTicks: number;
  hitDamage: number;
  splash: number;
  /** Walks over walls instead of breaking them. */
  jumper: boolean;
  /** Goes for defenses before anything else. */
  prefersDefense: boolean;
  /** Hunts enemy ships (LIGHT first within 6 tiles) before buildings (HUNTER, G9). */
  prefersShips: boolean;
  /** Escorts nearest friendly non-Guardian/non-Repair ship to keep it under its dome (GUARDIAN, G9; dome owner K2). */
  escort: boolean;
  /** Plan §3.5 roles: wall damage multiplier; heals instead of fighting; ticks unseen by defenses (the Thorn sees);
   *  what its blows do to defenses nearby. */
  wallMult: number;
  healer: boolean;
  /** Ticks over the base it stays unseen: till its first blow at most (roles.ts STEALTH_SECONDS). */
  stealth: number;
  /** It has landed a blow: an Assassin's first one lands FIRST_STRIKE times, as on the field. */
  struck: boolean;
  /** The field's flat armour (roles.ts): every gun, trap and ship blow loses this much, the floor always gets through. */
  armor: number;
  /** Where its nose points (radians, x right, y down) and how fast it turns: a barrier covers the arc round the nose. */
  face: number;
  turnRate: number;
  /** A Shield's barrier, as on the field: soaks shots from its front arc; broken, it is down for the overload. */
  barrier: number;
  barrierMax: number;
  down: number;
  calm: number;
  /** A team dome's radius round it (the Guardian's, `DOME`), its pool in `barrier`; 0: a front round the nose, if any. */
  dome: number;
  blowEffect: 'EMP' | 'VORTEX' | null;
  cooldown: number;
  /** Its own way (ways.ts): where in a tile it flies, its pace against its speed, how far into its reach it stops;
   *  ticks left to aim, and the target it is in its place for (−1 none). */
  laneX: number;
  laneY: number;
  pace: number;
  stand: number;
  aim: number;
  /** Its aim for the next blow has been told (`AIM`). */
  aimed: boolean;
  placedFor: number;
  /** A mender drawing in on the ship it follows, until well inside its reach (`actHealer`). */
  closing: boolean;
  /** What a mender's last mend put back, ship by ship, the one it landed on first (the picture's to tell). */
  mends: readonly { to: number; amount: number }[];
  /** A Guardian's post (mind/siegeCommander.ts): the ship of its side it is set by (−1 none) and where by it, in tiles
   *  off that ship's middle. */
  ward: number;
  postX: number;
  postY: number;
  /** The place round its building or wall target it stands in (NaN none): see `claimPlace`. */
  placeX: number;
  placeY: number;
  /** The point it last aimed at walking to building `wayFor` (−1 none), kept by `aimAlong` at a corner. */
  wayX: number;
  wayY: number;
  wayFor: number;
  /** Where and when it was dropped: the next drop on the same spot lands on a spiral round it (`spiralDrop`). */
  dropX: number;
  dropY: number;
  dropTick: number;
  /** Death Shrapnel (Faz 3): the blast still to go off where it dies; 0 = none or spent. */
  deathBlast: number;
  /** The mid and end game parts, as on the field (`FieldShip`). */
  ricochetPct: number; plates: number; runUpPct: number; run: number;
  tetherPct: number; evadeAt: number; dash: number; avengePct: number; grief: number; mourned: boolean;
  /** The gun or trap of the base (its id) that hurt its hull last, through a Tether too; null: none has (the picture's to tell). */
  struckBy: string | null;
  /** What it is going for: a building index, a wall tile (y·size + x), a unit, or nothing. */
  target: SiegeMark | null;
  /** The building its commander told it to strike (−1 none): it goes for that one first (meydan plan §2, phase 2). */
  order: number;
  /** The building it breaks through on its way to one closed in on every side (index), −1 none. */
  inWay: number;
}

/** An active battle capsule zone on the field (G7). */
export interface SiegeZone {
  id: number;
  capsule: CapsuleType;
  x: number;
  y: number;
  radius: number;
  startTick: number;
  endTick: number;
  /** PLASMA (3 bolts 0.4 s apart) and BREAKER (1 instant pulse): remaining strikes and next strike tick. */
  nextBoltTick: number;
  boltsLeft: number;
}

export interface SiegeState {
  seed: number;
  tick: number;
  finished: boolean;
  buildings: SiegeBuilding[];
  /** Wall hit points by tile (y·42 + x), 0 = no wall. */
  walls: Float64Array;
  wallMaxHp: Float64Array;
  /** What the rounds in the air will take off each wall tile. */
  wallIncoming: Float64Array;
  /** The blows in the air, in the order they left; and this tick's news. */
  rounds: SiegeRound[];
  events: SiegeEvent[];
  /** Gate tiles (y·42 + x): 1 = gate (defenders pass through, attackers break like a wall). */
  gates: Uint8Array;
  traps: SiegeTrap[];
  units: SiegeUnit[];
  /** Buildings that count toward destruction % (walls and traps never do). */
  countedBuildings: number;
  /** Drops not yet on the field, in order; and the tick of the first one (the commit), null before. */
  pending: PlannedDrop[];
  /** Capsule drops not yet on the field, in order (G7). */
  pendingCapsules: CapsuleDrop[];
  /** Active capsule effect zones on the field, in drop order (G7). */
  zones: SiegeZone[];
  nextZoneId: number;
  /** Capsules actually landed in this battle (G7). */
  capsulesUsed: CapsuleCounts;
  firstDropTick: number | null;
  /** Drops made so far, and ships the attacker still holds back (the battle ends when none is left and all are down). */
  drops: number;
  reserve: number;
  /** The research tree's boosts for this battle (empty = none). */
  boosts: SiegeBoosts;
  /** The tick the first building was hit, when the base has a Fortress Shield: its 30 s run from here (null = not hit yet). */
  shieldFrom: number | null;
  surrendered: boolean;
  /** Distance fields by `targetIdx:ignoreWalls`, dropped whenever a wall or building falls (flow.ts). */
  fields: Map<string, Float64Array>;
  /** Fields made stale by a fall, rebuilt a few a tick (`rebuildsLeft`) so one fall never stalls a frame. */
  stale: Set<string>;
  rebuildsLeft: number;
  /** Attacking Commander Ship runtime state carried from Meydan; absent/null when none. */
  commanderRuntime?: SiegeCommanderRuntime | null;
}
