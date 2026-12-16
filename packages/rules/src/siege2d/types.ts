import type { BaseBuildingType, PlacedItem } from '../base2d/grid.js';
import type { CapsuleCounts, CapsuleType } from '../base2d/capsules.js';
import type { CocTrapId } from '../base2d/cocData.generated.js';
import type { ShipType } from '../base2d/ships.js';
import type { SiegeBoosts } from '../base2d/tech.js';
import type { CapsuleDrop, FleetShip, PlannedDrop } from './drops.js';

/**
 * BASE SIEGE (v2 plan §4, §10.2e): a CoC-model attack on a 42×42 tile base. Pure data; one
 * engine unit = one tile; positions are tile coordinates with (0,0) the field's top-left corner.
 */
export type SiegeLayoutItem = PlacedItem & { level: number };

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
  isDefense: boolean;
  /** Defenses: ticks until it may fire again, and the unit it aims at (−1 none). */
  cooldown: number;
  targetIdx: number;
  /** A hidden defense (Arc Pylon) shows itself and fights only once revealed. */
  revealed: boolean;
  /** Ticks an EMP blow keeps it from firing; ticks a Vortex blow halves its reload. */
  locked: number;
  slowed: number;
}

export interface SiegeTrap {
  idx: number;
  id: string;
  type: CocTrapId;
  level: number;
  cx: number;
  cy: number;
  armed: boolean;
}

export type SiegeTeam = 'ATTACK' | 'DEFENSE';

export interface SiegeUnit {
  idx: number;
  team: SiegeTeam;
  ship: ShipType;
  level: number;
  /** Which drop put it here (0, 1, …): a Swarm's five drones share one. */
  drop: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  alive: boolean;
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
  /** Escorts nearest friendly non-Guardian/non-Repair ship to keep them in its aura (GUARDIAN, G9). */
  escort: boolean;
  /** Plan §3.5 roles: wall damage multiplier; heals instead of fighting; ticks unseen by defenses (the Thorn sees);
   *  what its blows do to defenses nearby. */
  wallMult: number;
  healer: boolean;
  /** Ticks it stays unseen: till its first blow at most (roles.ts STEALTH_SECONDS). */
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
  blowEffect: 'EMP' | 'VORTEX' | null;
  cooldown: number;
  /** Its own way (ways.ts): where in a tile it flies, its pace against its speed, how far into its reach it stops;
   *  ticks left to aim, and the target it is in its place for (−1 none). */
  laneX: number;
  laneY: number;
  pace: number;
  stand: number;
  aim: number;
  placedFor: number;
  /** A mender drawing in on the ship it follows, until well inside its reach (`actHealer`). */
  closing: boolean;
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
  /** What it is going for: a building index, a wall tile (y·size + x), a unit, or nothing. */
  target: { kind: 'BUILDING' | 'WALL' | 'UNIT'; idx: number } | null;
  /** The building its commander told it to strike (−1 none): it goes for that one first (meydan plan §2, phase 2). */
  order: number;
  /** Garrison building index a defending ship came out of (−1 none); its tiles stay open to it so it can leave. */
  homeIdx: number;
  /** Last foe tile whose defender field this ship followed (−1 none), kept for budget-spent ticks. */
  lastFieldTile: number;
}

/** The defender's held ships in one hangar (Fleet Hangar, Clan Hangar): launched one by one once alarmed while standing. */
export interface SiegeGarrison {
  buildingIdx: number;
  ships: FleetShip[];
  alarmed: boolean;
  launched: number;
  nextTick: number;
  /** Defender drop index assigned to each ship (`-1` while still inside). */
  drops: number[];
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
  /** Open-space fleet-vs-fleet mode (G9): no buildings/walls, both teams engage symmetrically until one side falls. */
  openSpace: boolean;
  seed: number;
  tick: number;
  finished: boolean;
  buildings: SiegeBuilding[];
  /** Wall hit points by tile (y·42 + x), 0 = no wall. */
  walls: Float64Array;
  wallMaxHp: Float64Array;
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
  /** The defender's held ships (Fleet Hangar, Clan Hangar): out one by one once alarmed while the building stands. */
  garrisons: SiegeGarrison[];
  /** Defending ships let out so far (their drop numbers). */
  released: number;
  /** Ticks between ships taking off from an alarmed hangar (default 30 = 1 s; fewer with SCRAMBLE). */
  takeoffTicks: number;
  /** The research tree's boosts for this battle (empty = none). */
  boosts: SiegeBoosts;
  surrendered: boolean;
  /** Distance fields by `targetIdx:ignoreWalls`, dropped whenever a wall or building falls (flow.ts). */
  fields: Map<string, Float64Array>;
  /** Fields made stale by a fall, rebuilt a few a tick (`rebuildsLeft`) so one fall never stalls a frame. */
  stale: Set<string>;
  /** Cached defender distance fields by foe tile (`y·42 + x`), dropped after 60 idle ticks. */
  defenderFields: Map<number, { field: Float64Array; stale: boolean; usedAt: number }>;
  rebuildsLeft: number;
}
