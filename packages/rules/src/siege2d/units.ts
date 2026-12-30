import { CAPSULES, capsuleHeal, type CapsuleType } from '../base2d/capsules.js';
import { SHIPS, type ShipArmourClass, type ShipType } from '../base2d/ships.js';
import { raisedBy, raisedHp, type SiegeBoosts } from '../base2d/tech.js';
import { actDefenses, burstOn, damageBuilding, hurtUnit, shootShip } from './defenses.js';
import type { CapsuleDrop } from './drops.js';
import type { WornModule } from '../base2d/modules.js';
import { AVENGE, DEATH_BLAST, EVADE, RICOCHET, RUN_UP, avenges, deathBlastOf, moduleEffects, partLift, withPart } from './modifiers.js';
import { detAtan2, detCos, detSin } from '../combat2d/detMath.js';
import { aimAlong, beginTick, closedTiles, flowField, invalidateFields, nextStep } from './flow.js';
import { actTraps } from './traps.js';
import { GUARD_SLACK, commandSiege, siegeCommands } from './mind/siegeCommander.js';
import { CABLE, DOME, FIELD_ROLE, SWEEP, barrierClock, FIRST_STRIKE, PULSE, armourAt, armourDealt, attackTicksOf, mendFatigue, SIEGE_PACE, SIEGE_REACH, STEALTH_SECONDS, WELL, facesFrom, levelMult, splashOf } from './roles.js';
import { SIEGE } from './setup.js';
import { claimPlace, dropPlace, edgeDistSq, ownWay, placeNear, placed, ringLength, roomOf, spiralDrop, spreadOut, takePlace } from './ways.js';
import type { SiegeBuilding, SiegeState, SiegeUnit } from './types.js';

/**
 * SHIPS IN A SIEGE (v2 §10.2e). A ship is the field's ship (roles.ts, Faz 5 G1): its hit points, blow, reload and
 * level growth are the same; its reach and pace are the field's times SIEGE_REACH and SIEGE_PACE.
 */
const N = SIEGE.size;
/** Body radius: units strike one another from reach + this. */
const BODY = 0.5;
/** How far inside its reach a mender closes before it holds, as a part of its reach. */
const HOLD = 0.75;
/** An attacker turns on a defending ship this close (CoC `CHAR_VS_CHAR_RADIUS_FOR_ATTACKER`). */
const RETALIATE = 7;
/** HUNTER scans for enemy ships (LIGHT first) within this radius before buildings (G9). */
export const HUNT_RADIUS = 6;
/** GUARDIAN stays within this leash of its post (by a ship of its side, under its dome, `DOME`) while firing. */
const ESCORT_LEASH = 1.4;
/** A Fleet Hangar or Clan Hangar alarms when an attacker is this close (plan §3.1). */
/** Ticks between ships taking off from an alarmed hangar (1 second at 30 ticks/s). */
/** Ships a drop puts on the field: a Swarm is three drones (owner 2026-12-25; four before, five before 2026-12-22). */
const BODIES: Partial<Record<ShipType, number>> = { SWARM: 3 };
export const bodiesOf = (ship: ShipType): number => BODIES[ship] ?? 1;
/**
 * WHAT A SHIP DOES AT A BASE, on top of its stat line (plan §3.5): verbs that only a base has a target for. The
 * Swarm and the Assassin go over walls (a Repair ship flies over them as a healer, ways.ts).
 * It goes for the guns first when on the field it draws fire (a tank), goes for armour or the back line, or when its
 * blow acts on guns: at a base the guns are what fights back.
 */
const ROLE: Partial<Record<ShipType, { jumper?: true; wallMult?: number; stealth?: number; blowEffect?: 'EMP' | 'VORTEX'; prefersShips?: true; prefersDefense?: true; escort?: true }>> = {
  SWARM: { jumper: true },
  BOMBER: { wallMult: 4 },
  HUNTER: { prefersShips: true },
  GUARDIAN: { escort: true },
  ASSASSIN: { jumper: true, stealth: STEALTH_SECONDS * SIEGE.tickRate },
  VORTEX: { blowEffect: 'VORTEX' },
  EMP: { wallMult: 3, blowEffect: 'EMP' },
  // the guns' shots are what it sends back
  MIRROR: { prefersDefense: true },
  COLOSSUS: { wallMult: 3 },
};
const prefersDefenseOf = (ship: ShipType): boolean =>
  FIELD_ROLE[ship].taunts || FIELD_ROLE[ship].pick === 'ARMORED' || FIELD_ROLE[ship].pick === 'BACKLINE' || ROLE[ship]?.blowEffect !== undefined || ROLE[ship]?.prefersDefense === true;

/** What a ship is in a battle at that level, in tiles and seconds: the figures its card shows (owner 2026-12-04). */
export interface ShipProfile {
  bodies: number; hp: number; dps: number; heal: number; range: number; splash: number; speed: number;
  armourClass: ShipArmourClass;
  prefersDefense: boolean; prefersShips: boolean; escort: boolean; jumper: boolean; wallMult: number;
  /** What sets its blow apart: an EMP's pulse, a Vortex's well, a Hook's cable, a Mirror's front, a Colossus's sweep. */
  stealthSeconds: number; effect: 'EMP' | 'VORTEX' | 'CABLE' | 'MIRROR' | 'SWEEP' | null;
  armor: number; barrier: number;
  /** The pool of its team dome (the Guardian's, `DOME`); 0: none. */
  dome: number;
}
const ACT: Partial<Record<ShipType, ShipProfile['effect']>> = { HOOK: 'CABLE', MIRROR: 'MIRROR', COLOSSUS: 'SWEEP' };
/** What a commander's own research and fitted parts add to a ship. */
export interface ShipLift { boosts?: SiegeBoosts | undefined; worn?: readonly WornModule[] | undefined }
/** A ship's figures as a battle fights with them (`deployShip`); without a lift, what its level alone makes. */
export function shipProfile(ship: ShipType, level: number, lift: ShipLift = {}): ShipProfile {
  const r = FIELD_ROLE[ship], m = levelMult(level), fx = moduleEffects(lift.worn);
  const role = ROLE[ship] ?? {};
  const bodies = bodiesOf(ship);
  const perSecond = (blow: number, research?: number): number =>
    (raisedBy(Math.max(0, blow) * m, withPart(research, fx.dmgPct)) * bodies * SIEGE.tickRate) / attackTicksOf(ship);
  return {
    bodies, hp: raisedHp(r.hp * m, withPart(lift.boosts?.shipHp, fx.hpPct)) * bodies, dps: perSecond(r.blow, lift.boosts?.shipDmg), heal: perSecond(-r.blow),
    range: r.range * SIEGE_REACH, splash: splashOf(ship), speed: r.speed * SIEGE_PACE,
    armourClass: SHIPS[ship].armourClass,
    prefersDefense: prefersDefenseOf(ship), prefersShips: role.prefersShips === true, escort: role.escort === true,
    jumper: role.jumper === true, wallMult: role.wallMult ?? 1, stealthSeconds: (role.stealth ?? 0) / SIEGE.tickRate, effect: role.blowEffect ?? ACT[ship] ?? null,
    armor: armourAt(ship, level), barrier: (r.barrier ?? 0) * m, dome: (r.dome ?? 0) * m,
  };
}

/**
 * A ship comes into the siege: dropped at (x, y), its bodies on a ring round its spot; or, come on from the field,
 * each body where it stood there, its nose as it was (`at`, one a body).
 */
export function deployShip(state: SiegeState, drop: { ship: ShipType; level: number; x: number; y: number; hpLost?: number; modules?: readonly WornModule[] },
  at?: readonly { x: number; y: number; face: number }[]): void {
  const r = FIELD_ROLE[drop.ship], m = levelMult(drop.level);
  const fx = moduleEffects(drop.modules);
  // The field's pipeline (field.ts lineUp): level, then research and parts in one bucket.
  const maxHp = raisedHp(r.hp * m, withPart(state.boosts.shipHp, fx.hpPct));
  const hitDamage = raisedBy(r.blow * m, withPart(r.blow > 0 ? state.boosts.shipDmg : undefined, fx.dmgPct));
  const attackTicks = attackTicksOf(drop.ship);
  const range = r.range * SIEGE_REACH;
  const role = ROLE[drop.ship] ?? {};
  const dropIdx = state.drops++;
  const bodies = bodiesOf(drop.ship);
  const spot = at ? drop : spiralDrop(state, 'ATTACK', drop.ship, role.jumper === true, drop.x, drop.y);
  for (let i = 0; i < bodies; i++) {
    const p = at?.[i] ?? { ...dropPlace(spot.x, spot.y, i, bodies), face: faceIn(drop.x, drop.y) };
    state.units.push({
      idx: state.units.length, team: 'ATTACK', ship: drop.ship, level: drop.level, drop: dropIdx, x: p.x, y: p.y,
      hp: Math.max(1, maxHp - (drop.hpLost ?? 0)), maxHp, alive: true,
      speed: r.speed * SIEGE_PACE, range, attackTicks, hitDamage, splash: splashOf(drop.ship),
      jumper: role.jumper === true, prefersDefense: prefersDefenseOf(drop.ship),
      prefersShips: role.prefersShips === true, escort: role.escort === true,
      wallMult: role.wallMult ?? 1, healer: r.blow < 0, stealth: role.stealth ?? 0, blowEffect: role.blowEffect ?? null,
      cooldown: 0, struck: false, armor: armourAt(drop.ship, drop.level), face: p.face, turnRate: r.turnRate,
      barrier: (r.barrier ?? r.dome ?? 0) * m, barrierMax: (r.barrier ?? r.dome ?? 0) * m, down: 0, calm: 0, dome: r.dome !== undefined ? DOME.radius : 0, target: null, order: -1, inWay: -1, ...ownWay(state, state.units.length, range), aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: drop.x, dropY: drop.y, dropTick: state.tick, deathBlast: deathBlastOf(maxHp, fx.deathBlastPct, bodies),
      ricochetPct: fx.ricochetPct, plates: fx.plates, runUpPct: fx.runUpPct, run: 0, tetherPct: fx.tetherPct, evadeAt: fx.evadeAt, dash: 0,
      avengePct: fx.avengePct, grief: 0, mourned: false, hop: null, struckBy: null, sentBack: null, swept: null,
    });
  }
}

/** Off the base: a fleet come on from the field (owner 2026-12-17) flies over open space, nothing there to go round. */
const offBase = (u: SiegeUnit): boolean => u.x < 0 || u.y < 0 || u.x >= N || u.y >= N;

/**
 * Where a ship off the base comes in on its way along `field`: the open tile of the base's edge (not under a building,
 * nor a wall for a ship that cannot cross one) it reaches soonest — straight there, then along the way. The shortest
 * way, for nothing stands out there. −1 if no edge tile leads on. Ties go to the lower tile (both sides alike).
 */
function doorOf(state: SiegeState, u: SiegeUnit, field: Float64Array): number {
  let best = -1, bestCost = Number.POSITIVE_INFINITY;
  const consider = (x: number, y: number): void => {
    const tile = y * N + x, rest = field[tile]!;
    // under a building: another's is shut to the way (Infinity), the one it goes for is where the way ends (0)
    if (rest === Number.POSITIVE_INFINITY || rest === 0 || (!u.jumper && state.walls[tile]! > 0)) return;
    const dx = x + 0.5 - u.x, dy = y + 0.5 - u.y;
    const cost = Math.sqrt(dx * dx + dy * dy) + rest;
    if (cost < bestCost || (cost === bestCost && tile < best)) { best = tile; bestCost = cost; }
  };
  for (let x = 0; x < N; x++) { consider(x, 0); consider(x, N - 1); }
  for (let y = 1; y < N - 1; y++) { consider(0, y); consider(N - 1, y); }
  return best;
}

/** Can the ship get to building `b` from where it is (along the way, or in by the edge from off the base)? */
const canReach = (state: SiegeState, u: SiegeUnit, b: SiegeBuilding): boolean => {
  const field = flowField(state, b.idx, u.jumper);
  return offBase(u) ? doorOf(state, u, field) >= 0 : field[Math.floor(u.y) * N + Math.floor(u.x)]! < Number.POSITIVE_INFINITY;
};

/** Do other buildings close `b` in on every side? A ship nudged onto a building's tile still has a step off it. */
const closedIn = (state: SiegeState, u: SiegeUnit, b: SiegeBuilding): boolean =>
  !canReach(state, u, b) && (offBase(u) || nextStep(state, flowField(state, b.idx, u.jumper), u.x, u.y, u.jumper) === null);

/** A building with no room left on its line sends the next ship to one of this many nearest. */
const OVERFLOW_TO = 3;
/** A ship within this of its place counts as in it. */
const PLACE_TOLERANCE = 0.05;
const centreDistSq = (u: SiegeUnit, b: SiegeBuilding): number => (b.cx - u.x) * (b.cx - u.x) + (b.cy - u.y) * (b.cy - u.y);

/**
 * The nearest standing building it can reach (defenses first for those that prefer them); ties by index. Of the three
 * nearest it takes the first with room left on the line round it for another body (plan K3); with none it takes the nearest.
 */
function chooseBuilding(state: SiegeState, u: SiegeUnit): number {
  const pick = (defenseOnly: boolean): number => {
    const order = state.buildings.filter((b) => b.alive && b.revealed && (!defenseOnly || b.isDefense))
      .sort((a, b) => centreDistSq(u, a) - centreDistSq(u, b) || a.idx - b.idx);
    const near: SiegeBuilding[] = [];
    for (const b of order) {
      if (canReach(state, u, b)) near.push(b);
      if (near.length === OVERFLOW_TO) break;
    }
    if (near.length === 0) return -1;
    const mine = 2 * roomOf(u.ship);
    for (const b of near) {
      let load = 0;
      for (const o of state.units) if (o !== u && o.alive && o.team === u.team && o.target?.kind === 'BUILDING' && o.target.idx === b.idx) load += 2 * roomOf(o.ship);
      if (load + mine <= ringLength(b, u.range * u.stand)) return b.idx;
    }
    return near[0]!.idx;
  };
  const defense = u.prefersDefense ? pick(true) : -1;
  return defense >= 0 ? defense : pick(false);
}

/** Death Shrapnel: a unit that died last tick bursts once on the foes in reach; a raider's also on the buildings it touches. */
function deathBurst(state: SiegeState, d: SiegeUnit): void {
  const rSq = DEATH_BLAST.siegeRadius * DEATH_BLAST.siegeRadius;
  for (const o of state.units) if (o.alive && o.team !== d.team && (o.x - d.x) * (o.x - d.x) + (o.y - d.y) * (o.y - d.y) <= rSq) hurtUnit(o, armourDealt(d.deathBlast, o.armor * DEATH_BLAST.armorIgnore), state.units);
  if (d.team === 'ATTACK') {
    for (const b of state.buildings) {
      const dx = Math.max(b.x - d.x, 0, d.x - (b.x + b.w)), dy = Math.max(b.y - d.y, 0, d.y - (b.y + b.h));
      if (dx * dx + dy * dy <= rSq) damageBuilding(state, b, d.deathBlast);
    }
  }
  d.deathBlast = 0;
}

/**
 * What a blow does after it lands at (mx, my), as on the field (roles.ts): an Assassin's first blow shows it; an EMP's
 * pulse locks the guns round its mark, a Vortex's well slows their reload.
 */
function blowAftermath(state: SiegeState, u: SiegeUnit, mx: number, my: number): void {
  u.struck = true;
  u.stealth = 0;
  u.run = 0;
  if (avenges(u)) u.grief = 0;
  if (!u.blowEffect) return;
  const effect = u.blowEffect === 'EMP' ? PULSE : WELL;
  for (const b of state.buildings) {
    if (!b.alive || !b.isDefense || edgeDistSq(mx, my, b.x, b.y, b.w, b.h) > effect.radius * effect.radius) continue;
    if (u.blowEffect === 'EMP') b.locked = Math.max(b.locked, effect.ticks);
    else b.slowed = Math.max(b.slowed, effect.ticks);
  }
}

function damageWall(state: SiegeState, tile: number, amount: number): void {
  if (state.walls[tile]! <= 0) return;
  state.walls[tile] = Math.max(0, state.walls[tile]! - amount);
  if (state.walls[tile] === 0) invalidateFields(state);
}

const RAGE_SPEED = 1 + (CAPSULES.RAGE.speedPct ?? 20) / 100;
const RAGE_DMG = 1 + (CAPSULES.RAGE.damagePct ?? 30) / 100;
const BREAKER_VISUAL_TICKS = 18;

function inZone(state: SiegeState, capsule: CapsuleType, x: number, y: number): boolean {
  if (state.zones.length === 0) return false;
  for (const z of state.zones) {
    if (z.capsule === capsule && (x - z.x) * (x - z.x) + (y - z.y) * (y - z.y) <= z.radius * z.radius) return true;
  }
  return false;
}

function speedMultOf(state: SiegeState, u: SiegeUnit): number {
  if (state.zones.length === 0) return 1;
  return inZone(state, 'RAGE', u.x, u.y) ? RAGE_SPEED : 1;
}

function dmgMultOf(state: SiegeState, u: SiegeUnit): number {
  const lift = partLift(u, RUN_UP.siegeTiles);
  const first = (u.ship === 'ASSASSIN' && !u.struck ? FIRST_STRIKE : 1) * (lift > 0 ? 1 + lift / 100 : 1);
  if (state.zones.length === 0 || u.team !== 'ATTACK') return first;
  return inZone(state, 'RAGE', u.x, u.y) ? RAGE_DMG * first : first;
}

function spawnZone(state: SiegeState, drop: CapsuleDrop): void {
  const spec = CAPSULES[drop.capsule];
  let endTick: number;
  let nextBoltTick = -1;
  let boltsLeft = 0;
  if (drop.capsule === 'PLASMA') {
    const bolts = spec.bolts ?? 3;
    const step = Math.round((spec.boltIntervalSeconds ?? 0.4) * SIEGE.tickRate);
    endTick = state.tick + bolts * step;
    nextBoltTick = state.tick;
    boltsLeft = bolts;
  } else if (drop.capsule === 'BREAKER') {
    endTick = state.tick + BREAKER_VISUAL_TICKS;
    nextBoltTick = state.tick;
    boltsLeft = 1;
  } else {
    endTick = state.tick + Math.round(spec.durationSeconds * SIEGE.tickRate);
  }
  state.zones.push({
    id: state.nextZoneId++, capsule: drop.capsule, x: drop.x, y: drop.y, radius: spec.radius,
    startTick: state.tick, endTick, nextBoltTick, boltsLeft,
  });
  state.capsulesUsed[drop.capsule] = (state.capsulesUsed[drop.capsule] ?? 0) + 1;
}

/** Expire finished capsule zones, then apply MEND per-tick and PLASMA/BREAKER strikes. */
function actZones(state: SiegeState): void {
  if (state.zones.length === 0) return;
  state.zones = state.zones.filter((z) => z.endTick > state.tick);
  for (const z of state.zones) {
    const rSq = z.radius * z.radius;
    if (z.capsule === 'MEND' || z.capsule === 'FIELD_MEND') {
      const rate = capsuleHeal(z.capsule, state.boosts) / (100 * SIEGE.tickRate);
      for (const u of state.units) {
        if (u.alive && u.team === 'ATTACK' && (u.x - z.x) * (u.x - z.x) + (u.y - z.y) * (u.y - z.y) <= rSq) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * rate);
        }
      }
    } else if (z.capsule === 'PLASMA' && z.boltsLeft > 0 && state.tick >= z.nextBoltTick) {
      const share = (CAPSULES.PLASMA.boltMaxHpPct ?? 0) / 100;
      const step = Math.round((CAPSULES.PLASMA.boltIntervalSeconds ?? 0.4) * SIEGE.tickRate);
      for (const b of state.buildings) {
        if (b.alive && edgeDistSq(z.x, z.y, b.x, b.y, b.w, b.h) <= rSq) damageBuilding(state, b, b.maxHp * share);
      }
      z.boltsLeft--;
      z.nextBoltTick = state.tick + step;
    } else if (z.capsule === 'BREAKER' && z.boltsLeft > 0 && state.tick >= z.nextBoltTick) {
      const wallShare = (CAPSULES.BREAKER.wallMaxHpPct ?? 30) / 100;
      const bldShare = (CAPSULES.BREAKER.buildingMaxHpPct ?? 8) / 100;
      const x0 = Math.max(0, Math.floor(z.x - z.radius));
      const x1 = Math.min(N - 1, Math.floor(z.x + z.radius));
      const y0 = Math.max(0, Math.floor(z.y - z.radius));
      const y1 = Math.min(N - 1, Math.floor(z.y + z.radius));
      for (let wy = y0; wy <= y1; wy++) {
        for (let wx = x0; wx <= x1; wx++) {
          const tile = wy * N + wx;
          if (state.walls[tile]! > 0 && (wx + 0.5 - z.x) * (wx + 0.5 - z.x) + (wy + 0.5 - z.y) * (wy + 0.5 - z.y) <= rSq) {
            damageWall(state, tile, state.wallMaxHp[tile]! * wallShare);
          }
        }
      }
      for (const b of state.buildings) {
        if (b.alive && b.hp > 1 && edgeDistSq(z.x, z.y, b.x, b.y, b.w, b.h) <= rSq) {
          const dmg = Math.min(b.hp - 1, b.maxHp * bldShare);
          if (dmg > 0) damageBuilding(state, b, dmg);
        }
      }
      z.boltsLeft = 0;
    }
  }
}

function moveToward(state: SiegeState, u: SiegeUnit, tx: number, ty: number): void {
  const dx = tx - u.x, dy = ty - u.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const base = u.speed * u.pace * SIEGE.dt;
  const mult = speedMultOf(state, u);
  const step = mult === 1 ? base : base * mult;
  if (d <= step) { u.x = tx; u.y = ty; return; }
  u.x += (dx / d) * step;
  u.y += (dy / d) * step;
}

const unitDistSq = (a: SiegeUnit, b: SiegeUnit): number => (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);

function nearestFoe(state: SiegeState, u: SiegeUnit, within: number, armour?: ShipArmourClass): SiegeUnit | undefined {
  let best: SiegeUnit | undefined;
  const maxSq = within * within;
  for (const o of state.units) {
    if (!o.alive || o.team === u.team) continue;
    if (armour !== undefined && SHIPS[o.ship].armourClass !== armour) continue;
    const d = unitDistSq(u, o);
    if (d <= maxSq && (!best || d < unitDistSq(u, best))) best = o;
  }
  return best;
}

function wait(state: SiegeState, u: SiegeUnit): void {
  if (u.cooldown > 0) u.cooldown--;
  if (u.aim > 0) u.aim--;
}

/** Land a blow on a ship already within reach (splashing its side). */
function strikeUnit(state: SiegeState, u: SiegeUnit, foe: SiegeUnit): void {
  takePlace(state, u);
  if (u.cooldown > 0 || u.aim > 0) return;
  u.cooldown = u.attackTicks;
  const mult = dmgMultOf(state, u);
  blowAftermath(state, u, foe.x, foe.y);
  const blow = mult === 1 ? u.hitDamage : u.hitDamage * mult;
  if (u.splash <= 0) { shootShip(state, foe, blow, u.x, u.y); return; }
  burstOn(state, state.units.filter((o) => o.alive && o.team === foe.team), blow, u.x, u.y, foe.x, foe.y, u.splash * u.splash);
}

/** Fight a ship: strike from reach + body (splashing its side), else close in. */
function fightUnit(state: SiegeState, u: SiegeUnit, foe: SiegeUnit): void {
  const reach = u.range + BODY;
  if (unitDistSq(u, foe) > reach * reach) { moveToward(state, u, foe.x, foe.y); return; }
  strikeUnit(state, u, foe);
}

/**
 * GUARDIAN (owner K2, the dome): keeps to the post its side's commander gave it by a ship of its side (owner 2026-12-17:
 * B, by the most valuable group, at the building that ship strikes where its dome loses nobody by it;
 * mind/siegeCommander.ts) and fires in reach. With no post it fights as any ship.
 */
function actGuardian(state: SiegeState, u: SiegeUnit): boolean {
  const ward = u.ward >= 0 ? state.units[u.ward] : undefined;
  if (!ward?.alive) return false;
  wait(state, u);
  const gx = ward.x + u.postX, gy = ward.y + u.postY;
  const dGuardSq = (gx - u.x) * (gx - u.x) + (gy - u.y) * (gy - u.y);
  if (dGuardSq > ESCORT_LEASH * ESCORT_LEASH) {
    u.target = { kind: 'UNIT', idx: ward.idx };
    moveToward(state, u, gx, gy);
    return true;
  }
  const foe = nearestFoe(state, u, u.range + BODY);
  if (foe && u.hitDamage > 0) {
    u.target = { kind: 'UNIT', idx: foe.idx };
    strikeUnit(state, u, foe);
    return true;
  }
  if (u.hitDamage > 0) {
    let bestB: SiegeBuilding | undefined;
    for (const b of state.buildings) {
      if (!b.alive || !b.revealed) continue;
      const dSq = edgeDistSq(u.x, u.y, b.x, b.y, b.w, b.h);
      if (dSq <= u.range * u.range && (!bestB || dSq < edgeDistSq(u.x, u.y, bestB.x, bestB.y, bestB.w, bestB.h))) bestB = b;
    }
    if (bestB) {
      u.target = { kind: 'BUILDING', idx: bestB.idx };
      takePlace(state, u);
      if (u.cooldown === 0 && u.aim === 0) {
        const mult = dmgMultOf(state, u);
        damageBuilding(state, bestB, mult === 1 ? u.hitDamage : u.hitDamage * mult);
        u.cooldown = u.attackTicks;
        blowAftermath(state, u, bestB.cx, bestB.cy);
      }
      return true;
    }
  }
  u.target = { kind: 'UNIT', idx: ward.idx };
  // Back only to the edge of its slack, not to the spot itself: a neighbour pushing it out each tick and it flying all
  // the way back made it shake (siege2d-straight, rectangular hangar 2026-12-11); now the two cancel out.
  if (dGuardSq > GUARD_SLACK * GUARD_SLACK) {
    const d = Math.sqrt(dGuardSq), k = (d - GUARD_SLACK) / d;
    moveToward(state, u, u.x + (gx - u.x) * k, u.y + (gy - u.y) * k);
  }
  return true;
}

/**
 * A Repair ship (CoC Healer): goes to its patient — its side's commander's choice (mind/siegeCommander.ts), else the
 * nearest hurt ship of its side, else the nearest one — and restores |DPS| × reload to every ship of its side within its
 * splash of where its mend lands (`mendLanding`). It never heals another Repair ship and never strikes.
 */
function actHealer(state: SiegeState, u: SiegeUnit): void {
  wait(state, u);
  // It stays with the ship it follows (owner 2026-12-05: no swinging between two): only a hurt one draws it off a whole
  // one, the nearest hurt one (owner 2026-12-09: not the first listed, however far).
  const was = u.target?.kind === 'UNIT' ? state.units[u.target.idx] : undefined;
  const kept = was?.alive && was.team === u.team && !was.healer ? was : undefined;
  const allies = state.units.filter((o) => o.alive && o.team === u.team && !o.healer);
  const nearest = (list: SiegeUnit[]): SiegeUnit | undefined =>
    list.reduce<SiegeUnit | undefined>((b, o) => (!b || unitDistSq(u, o) < unitDistSq(u, b) ? o : b), undefined);
  const best = kept && kept.hp < kept.maxHp ? kept : nearest(allies.filter((o) => o.hp < o.maxHp)) ?? kept ?? nearest(allies);
  u.target = best ? { kind: 'UNIT', idx: best.idx } : null;
  if (!best) return;
  // It closes to well inside its reach and holds there until the ship it follows draws out of reach: on the edge of
  // reach it walked in and was pushed out by turns, and shook (owner 2026-12-15).
  const reach = u.range + BODY;
  const far = unitDistSq(u, best) > reach * reach;
  if (far) u.closing = true;
  if (u.closing && unitDistSq(u, best) > (HOLD * reach) * (HOLD * reach)) moveToward(state, u, best.x, best.y);
  else u.closing = false;
  if (u.cooldown > 0) return;
  const at = mendLanding(state, u, best, reach);
  if (!at) return;
  u.cooldown = u.attackTicks;
  // It tires as on the field (SB-03), counted from the siege's first ship.
  const mend = -u.hitDamage * mendFatigue((state.tick - (state.firstDropTick ?? state.tick)) / SIEGE.tickRate);
  const r = u.splash * u.splash, bx = at.x, by = at.y;
  const mends: { to: number; amount: number }[] = [];
  for (const o of state.units) {
    if (!o.alive || o.team !== u.team || o.healer || o.hp >= o.maxHp || (o.x - bx) * (o.x - bx) + (o.y - by) * (o.y - by) > r) continue;
    const hp = Math.min(o.maxHp, o.hp + mend), got = { to: o.idx, amount: hp - o.hp };
    if (o === at) mends.unshift(got); else mends.push(got);
    o.hp = hp;
  }
  u.mends = mends;
}

/**
 * Where a mender's mend lands, as on the field (field.ts `mendLanding`; owner 2026-12-17: no field/siege split): on its
 * patient when a wound is there in its reach; else on the ship in its reach that lacks the most. A mend is never lost
 * while a ship it can reach is hurt, and its patient stays its patient.
 */
function mendLanding(state: SiegeState, u: SiegeUnit, patient: SiegeUnit, reach: number): SiegeUnit | undefined {
  const mine = (o: SiegeUnit): boolean => o.alive && o.team === u.team && !o.healer;
  const r = u.splash * u.splash;
  if (unitDistSq(u, patient) <= reach * reach && state.units.some((o) => mine(o) && o.hp < o.maxHp && unitDistSq(o, patient) <= r)) return patient;
  let best: SiegeUnit | undefined, lack = 0;
  for (const o of state.units) {
    if (!mine(o) || o.hp >= o.maxHp || unitDistSq(u, o) > reach * reach) continue;
    const l = 1 - o.hp / o.maxHp;
    if (!best || l > lack) { best = o; lack = l; }
  }
  return best;
}

/** How far past its reach a ship striking a wall piece starts looking for its place, and waits when there is none. */
const WALL_WAIT = 1.5;

/**
 * A place round the wall piece a ship strikes, else round a standing piece beside it on the same wall (up to two away,
 * `close` to the ship, nearest first): the breach widens rather than the crowd piling up. False when none: it keeps its piece.
 */
function wallPlace(state: SiegeState, u: SiegeUnit, close: (tile: number) => boolean): boolean {
  const first = u.target!.idx;
  const fx = first % N, fy = (first - fx) / N;
  const near: number[] = [first];
  for (const k of [1, 2]) for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]] as const) {
    const x = fx + dx, y = fy + dy;
    if (x < 0 || y < 0 || x >= N || y >= N) continue;
    const tile = y * N + x;
    if (state.walls[tile]! > 0 && state.gates[tile] === 0) near.push(tile);
  }
  const dist = (tile: number): number => { const dx = (tile % N) + 0.5 - u.x, dy = Math.floor(tile / N) + 0.5 - u.y; return Math.sqrt(dx * dx + dy * dy); };
  const order = [first, ...near.slice(1).sort((a, b) => dist(a) - dist(b) || a - b)];
  for (const tile of order) {
    if (tile !== first && !close(tile)) continue;
    u.target = { kind: 'WALL', idx: tile };
    if (claimPlace(state, u, { x: tile % N, y: Math.floor(tile / N), w: 1, h: 1 })) return true;
  }
  u.target = { kind: 'WALL', idx: first };
  return false;
}

/** The standing wall piece nearest the ship that it can strike from where it is; -1 if none. */
function wallInReach(state: SiegeState, u: SiegeUnit): number {
  const r = Math.ceil(u.range) + 1, cx = Math.floor(u.x), cy = Math.floor(u.y);
  let best = -1, bestD = u.range * u.range;
  for (let y = Math.max(0, cy - r); y <= Math.min(N - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(N - 1, cx + r); x++) {
    const tile = y * N + x;
    if (state.walls[tile]! <= 0) continue;
    const d = edgeDistSq(u.x, u.y, x, y, 1, 1);
    if (d <= bestD) { best = tile; bestD = d; }
  }
  return best;
}

/** One tick of an attacking ship: (re)target, then hit if in reach, else walk the shared path. */
function actAttacker(state: SiegeState, u: SiegeUnit): void {
  // Its cloak runs out over the base only (owner 2026-12-22): on the road in it would be spent before the first gun.
  if (u.stealth > 0 && !offBase(u)) u.stealth--;
  if (u.healer) { actHealer(state, u); return; }
  if (u.escort && actGuardian(state, u)) return;
  wait(state, u);
  if (u.hitDamage > 0) {
    const kept = u.target?.kind === 'UNIT' && state.units[u.target.idx]?.team !== u.team ? state.units[u.target.idx] : undefined;
    let foe: SiegeUnit | undefined;
    if (u.prefersShips) {
      const light = nearestFoe(state, u, HUNT_RADIUS, 'LIGHT');
      foe = light ?? (kept?.alive ? kept : nearestFoe(state, u, RETALIATE));
    } else {
      foe = kept?.alive ? kept : nearestFoe(state, u, RETALIATE);
    }
    if (foe) { u.target = { kind: 'UNIT', idx: foe.idx }; fightUnit(state, u, foe); return; }
    if (u.target?.kind === 'UNIT') u.target = null;
  }
  // Its commander's order comes first while that building stands (meydan plan §2, phase 2); a wall piece in its way
  // there it strikes until the piece falls. Put back on the building each tick, it never struck the wall and only shook
  // before it until others broke through (owner 2026-12-16).
  if (u.order >= 0 && !state.buildings[u.order]!.alive) u.order = -1;
  // A building it breaks through keeps it too, until that falls or the way to the ordered one opens (owner 2026-12-24).
  if (u.inWay >= 0 && (!state.buildings[u.inWay]!.alive || u.order < 0 || !closedIn(state, u, state.buildings[u.order]!))) u.inWay = -1;
  if (u.order >= 0 && u.target?.kind !== 'WALL' && (u.target?.kind !== 'BUILDING' || (u.target.idx !== u.order && u.target.idx !== u.inWay))) {
    u.target = { kind: 'BUILDING', idx: u.order };
    u.placedFor = -1;
    u.placeX = Number.NaN;
    u.placeY = Number.NaN;
  }
  const t = u.target;
  if (!t || (t.kind === 'BUILDING' && !state.buildings[t.idx]!.alive) || (t.kind === 'WALL' && state.walls[t.idx]! <= 0)) {
    const idx = u.order >= 0 ? u.order : chooseBuilding(state, u);
    u.target = idx >= 0 ? { kind: 'BUILDING', idx } : null;
  }
  if (!u.target || u.hitDamage <= 0) return;
  if (u.target.kind === 'WALL') {
    // A wall piece is struck like a building (owner 2026-12-15: "hepsi bir noktaya toplanmaya çalışıyor"): each ship
    // near it takes its own place round it, or round a piece beside it when that one is full. With none free it waits
    // where it is, a little way off, until one frees; walking in to be pushed out again made it shake.
    const close = (tile: number): boolean => edgeDistSq(u.x, u.y, tile % N, Math.floor(tile / N), 1, 1) <= (u.range + WALL_WAIT) * (u.range + WALL_WAIT);
    if (!placed(u) && close(u.target.idx)) wallPlace(state, u, close);
    const wx = u.target.idx % N, wy = (u.target.idx - wx) / N;
    // All the way to its place: a place lies on the edge of reach, a body's room from the others'.
    if (placed(u) && Number.isFinite(u.placeX) && (u.placeX !== u.x || u.placeY !== u.y)) moveToward(state, u, u.placeX, u.placeY);
    else if (!placed(u) && !close(u.target.idx)) moveToward(state, u, wx + 0.5, wy + 0.5);
    if (inReach(state, u, u.x, u.y)) {
      if (u.cooldown === 0 && u.aim === 0) {
        const mult = dmgMultOf(state, u);
        damageWall(state, u.target.idx, mult === 1 ? u.hitDamage * u.wallMult : u.hitDamage * u.wallMult * mult);
        if (u.ship === 'COLOSSUS') sweepOn(state, u, null, wx + 0.5, wy + 0.5, u.hitDamage * SWEEP.buildings * mult);
        u.cooldown = u.attackTicks;
        blowAftermath(state, u, wx + 0.5, wy + 0.5);
      }
    }
    return;
  }
  const b = state.buildings[u.target.idx]!;
  const near = edgeDistSq(u.x, u.y, b.x, b.y, b.w, b.h);
  const within = near <= u.range * u.range;
  // Off the base and out of reach, it flies straight on to its way in (owner 2026-12-17): nothing there to go round.
  if (!within && offBase(u)) {
    const door = doorOf(state, u, flowField(state, b.idx, u.jumper, closedIn(state, u, b)));
    if (door >= 0) moveToward(state, u, (door % N) + 0.5, Math.floor(door / N) + 0.5);
    else moveToward(state, u, b.cx, b.cy);
    return;
  }
  // Other buildings close it in on every side: the way leads through them.
  const settled = (within && placed(u)) || offBase(u);
  const closed = !settled && closedIn(state, u, b) ? closedTiles(state, b.idx) : null;
  const step = settled ? null : nextStep(state, flowField(state, b.idx, u.jumper, closed !== null), u.x, u.y, u.jumper, closed);
  const wallAhead = step !== null && !u.jumper && state.walls[step.y * N + step.x]! > 0;
  const barred = wallAhead || (step !== null && closed?.[step.y * N + step.x] === 1);
  // In reach it comes on to its own distance, unless a wall or a way round would cost it that.
  const deep = near <= u.range * u.stand * u.range * u.stand;
  if (within && (placed(u) || deep || !step || barred || edgeDistSq(step.x + 0.5, step.y + 0.5, b.x, b.y, b.w, b.h) > near)) {
    if (!placed(u) && !claimPlace(state, u, b) && !placeNear(state, u, b)) {
      // No room at its building: it widens the way meanwhile at a wall piece in its reach, else it stands where it is.
      // Let stand, a crowd at a narrow breach piled up on itself (owner 2026-12-16: "iç içe yığılıyor").
      const piece = u.jumper ? -1 : wallInReach(state, u);
      if (piece >= 0) { u.target = { kind: 'WALL', idx: piece }; return; }
      takePlace(state, u);
    }
    // In its place it walks the last of the way, and fires meanwhile if its target is still in reach.
    else if (Number.isFinite(u.placeX) && Math.sqrt((u.placeX - u.x) * (u.placeX - u.x) + (u.placeY - u.y) * (u.placeY - u.y)) > PLACE_TOLERANCE) moveToward(state, u, u.placeX, u.placeY);
    if (u.cooldown === 0 && u.aim === 0 && inReach(state, u, u.x, u.y)) {
      const mult = dmgMultOf(state, u);
      const base = u.ship === 'COLOSSUS' ? u.hitDamage * SWEEP.buildings : u.hitDamage;
      const blow = mult === 1 ? base : base * mult;
      damageBuilding(state, b, blow);
      if (u.ricochetPct > 0) hopOn(state, u, b, blow);
      if (u.ship === 'COLOSSUS') sweepOn(state, u, b, b.cx, b.cy, blow);
      if (u.ship === 'HOOK' && b.isDefense) b.held = { by: u.idx, until: state.tick + CABLE.holdSeconds * SIEGE.tickRate };
      u.cooldown = u.attackTicks;
      blowAftermath(state, u, b.cx, b.cy);
    }
    return;
  }
  if (!step) return;
  if (wallAhead) { u.target = { kind: 'WALL', idx: step.y * N + step.x }; return; }
  if (barred) {
    const inWay = state.buildings.findIndex((o) => o.alive && o.revealed && step.x >= o.x && step.x < o.x + o.w && step.y >= o.y && step.y < o.y + o.h);
    u.target = { kind: 'BUILDING', idx: inWay };
    u.inWay = inWay;
    return;
  }
  const field = flowField(state, b.idx, u.jumper, closed !== null);
  const shut = (x: number, y: number): boolean => x < 0 || y < 0 || x >= N || y >= N || field[y * N + x] === Number.POSITIVE_INFINITY || closed?.[y * N + x] === 1
    || (!u.jumper && state.walls[y * N + x]! > 0);
  const toGo = (x: number, y: number): number => (x < 0 || y < 0 || x >= N || y >= N ? Number.POSITIVE_INFINITY : field[y * N + x]!);
  const aim = aimAlong(u.x, u.y, step, { x: u.laneX, y: u.laneY }, (at) => nextStep(state, field, at.x + 0.5, at.y + 0.5, u.jumper, closed), shut, toGo,
    { x: b.x + b.w / 2, y: b.y + b.h / 2 }, u.wayFor === b.idx ? { x: u.wayX, y: u.wayY } : undefined);
  u.wayX = aim.x;
  u.wayY = aim.y;
  u.wayFor = b.idx;
  moveToward(state, u, aim.x, aim.y);
}

/** A Ricochet over the base: the blow carries on to the nearest seen building beside the one it struck. */
function hopOn(state: SiegeState, u: SiegeUnit, from: SiegeBuilding, blow: number): void {
  let next: SiegeBuilding | undefined, best = RICOCHET.siegeRadius * RICOCHET.siegeRadius;
  for (const o of state.buildings) {
    if (o === from || !o.alive || !o.revealed) continue;
    const dx = Math.max(o.x - (from.x + from.w), from.x - (o.x + o.w), 0), dy = Math.max(o.y - (from.y + from.h), from.y - (o.y + o.h), 0);
    const d = dx * dx + dy * dy;
    if (d < best || (d === best && !next)) { next = o; best = d; }
  }
  if (!next) return;
  damageBuilding(state, next, (blow * u.ricochetPct) / 100);
  u.hop = { tick: state.tick, from: from.idx, to: next.idx };
}

/** A Colossus's beam over the base, swept round (x, y): every seen building a part of which is in its arc and reach, but `struck`. */
function sweepOn(state: SiegeState, u: SiegeUnit, struck: SiegeBuilding | null, x: number, y: number, blow: number): void {
  const face = detAtan2(y - u.y, x - u.x), reach = u.range + SWEEP.past * SIEGE_REACH;
  const inArc = (px: number, py: number): boolean => facesFrom(face, px - u.x, py - u.y, detCos(SWEEP.arc / 2));
  for (const b of state.buildings) {
    if (b === struck || !b.alive || !b.revealed || edgeDistSq(u.x, u.y, b.x, b.y, b.w, b.h) > reach * reach) continue;
    if (inArc(b.cx, b.cy) || [b.x, b.x + b.w].some((px) => [b.y, b.y + b.h].some((py) => inArc(px, py)))) damageBuilding(state, b, blow);
  }
  u.swept = { tick: state.tick, face };
}

/** An Evade over the base: straight back from where its nose points, never onto a building; its place there is given up. */
function backOff(state: SiegeState, u: SiegeUnit): void {
  u.dash--;
  if (u.cooldown > 0) u.cooldown--;
  u.placedFor = -1;
  u.placeX = Number.NaN;
  u.placeY = Number.NaN;
  const step = (EVADE.siegeTiles / EVADE.seconds) * SIEGE.dt;
  const x = u.x - detCos(u.face) * step, y = u.y - detSin(u.face) * step;
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx >= 0 && ty >= 0 && tx < N && ty < N && (closedTiles(state, -1)[ty * N + tx] === 1 || state.walls[ty * N + tx]! > 0)) { u.dash = 0; return; }
  u.x = x;
  u.y = y;
}

/** Whoever of the raid fell since the last tick loads the Avengers near it, as on the field. */
function mourn(state: SiegeState): void {
  const r = AVENGE.siegeRadius * AVENGE.siegeRadius;
  for (const d of state.units) {
    if (d.alive || d.mourned) continue;
    d.mourned = true;
    for (const u of state.units) if (u.alive && u.team === d.team && u.avengePct > 0 && unitDistSq(u, d) <= r) u.grief += 1 / bodiesOf(d.ship);
  }
}

/** Would the ship have its target within reach from (x, y)? */
function inReach(state: SiegeState, u: SiegeUnit, x: number, y: number): boolean {
  const t = u.target;
  if (!t) return false;
  if (t.kind === 'UNIT') {
    const foe = state.units[t.idx]!;
    const reach = u.range + BODY;
    return (foe.x - x) * (foe.x - x) + (foe.y - y) * (foe.y - y) <= reach * reach;
  }
  if (t.kind === 'WALL') {
    const wx = t.idx % N;
    return edgeDistSq(x, y, wx, (t.idx - wx) / N, 1, 1) <= u.range * u.range;
  }
  const b = state.buildings[t.idx]!;
  return edgeDistSq(x, y, b.x, b.y, b.w, b.h) <= u.range * u.range;
}

/**
 * Advance the siege one tick. Fixed tick order:
 * 1. `beginTick` (flow-field rebuild budget)
 * 2. Due ship drops land (`pending`, sets `firstDropTick`)
 * 3. Due capsule drops land (`pendingCapsules`, only after `firstDropTick !== null`)
 * 4. Active capsule zones expire and apply per-tick / instant effects (`actZones`)
 * 5. Units act in drop order (querying live RAGE zones) and make room (`spreadOut`)
 * 6. Traps fire (`actTraps`), then defenses fire (`actDefenses`)
 * 7. `tick++` and battle-end check
 */
/** A hidden defence left alone shows itself (R2-F4): the fleet is never left waiting out the clock for a building it cannot see. */
function unmaskLast(state: SiegeState): void {
  if (state.buildings.some((b) => b.alive && b.revealed)) return;
  let shown = false;
  for (const b of state.buildings) if (b.alive && !b.revealed) { b.revealed = true; shown = true; }
  if (shown) invalidateFields(state);
}

/** A ship comes in with its nose to the middle of the base. */
const faceIn = (x: number, y: number): number => detAtan2(N / 2 - y, N / 2 - x);

/** What its nose looks at: its target's middle (a wall piece's, a building's, a ship's); a Guardian does not look at the ship it guards (owner 2026-12-22). */
function markOf(state: SiegeState, u: SiegeUnit): { x: number; y: number } | null {
  const t = u.target;
  if (!t) return null;
  if (t.kind === 'WALL') return { x: (t.idx % N) + 0.5, y: Math.floor(t.idx / N) + 0.5 };
  if (t.kind === 'BUILDING') { const b = state.buildings[t.idx]!; return { x: b.cx, y: b.cy }; }
  const o = state.units[t.idx]!;
  return u.escort && o.team === u.team ? null : { x: o.x, y: o.y };
}

/**
 * Its nose turns, at its turn rate, as on the field: to its mark when it has one in reach or is standing, else the
 * way it moved. A barrier covers the arc round the nose.
 */
function turnNose(state: SiegeState, u: SiegeUnit, px: number, py: number): void {
  const mx = u.x - px, my = u.y - py;
  const moved = mx * mx + my * my > 1e-8;
  const mark = markOf(state, u);
  const goal = mark && (!moved || inReach(state, u, u.x, u.y)) ? detAtan2(mark.y - u.y, mark.x - u.x) : moved ? detAtan2(my, mx) : u.face;
  let d = goal - u.face;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const most = u.turnRate * SIEGE.dt;
  u.face += Math.max(-most, Math.min(most, d));
}

/** A barrier or a dome, as on the field: down for its overload, back at its raised share; whole again after a calm. */
function mendBarrier(w: SiegeUnit): void {
  const clock = barrierClock(w.dome);
  if (w.down > 0) {
    if (--w.down === 0) { w.barrier = w.barrierMax * clock.raised; w.calm = 0; }
    return;
  }
  if (++w.calm >= clock.calmSeconds * SIEGE.tickRate) w.barrier = Math.min(w.barrierMax, w.barrier + clock.mendPerSecond * SIEGE.dt);
}

export function stepSiege(state: SiegeState): void {
  if (state.finished) return;
  if (state.surrendered) { state.finished = true; return; }
  beginTick(state);
  unmaskLast(state);
  for (const d of state.units) if (!d.alive && d.deathBlast > 0) deathBurst(state, d);
  mourn(state);
  let landed = 0;
  while (landed < state.pending.length && state.pending[landed]!.tick <= state.tick) {
    const drop = state.pending[landed++]!;
    deployShip(state, drop);
    state.reserve = Math.max(0, state.reserve - 1);
    state.firstDropTick ??= state.tick;
  }
  if (landed > 0) state.pending.splice(0, landed);
  if (state.pendingCapsules.length > 0 && state.firstDropTick !== null) {
    let capsLanded = 0;
    while (capsLanded < state.pendingCapsules.length && state.pendingCapsules[capsLanded]!.tick <= state.tick) {
      spawnZone(state, state.pendingCapsules[capsLanded++]!);
    }
    if (capsLanded > 0) state.pendingCapsules.splice(0, capsLanded);
  }
  actZones(state);
  if (siegeCommands(state)) commandSiege(state);
  const before = new Float64Array(2 * state.units.length);
  for (const u of state.units) { before[2 * u.idx] = u.x; before[2 * u.idx + 1] = u.y; }
  for (const u of state.units) {
    if (!u.alive) continue;
    if (u.dash > 0) { backOff(state, u); continue; }
    actAttacker(state, u);
    if (u.runUpPct > 0) {
      const mx = u.x - before[2 * u.idx]!, my = u.y - before[2 * u.idx + 1]!;
      u.run = Math.min(RUN_UP.siegeTiles, u.run + Math.sqrt(mx * mx + my * my));
    }
  }
  spreadOut(state, (u, x, y) => inReach(state, u, x, y), before);
  for (const u of state.units) {
    if (!u.alive) continue;
    turnNose(state, u, before[2 * u.idx]!, before[2 * u.idx + 1]!);
    if (u.barrierMax > 0 && !u.commander) mendBarrier(u);
  }
  actTraps(state);
  actDefenses(state);
  state.tick++;
  const allDown = state.countedBuildings > 0 && state.buildings.every((b) => !b.alive);
  const spent = state.firstDropTick !== null && state.pending.length === 0 && state.reserve === 0
    && state.pendingCapsules.length === 0 && !state.zones.some((z) => z.boltsLeft > 0)
    && !state.units.some((u) => u.alive && u.team === 'ATTACK' && !u.healer);
  if (state.tick >= SIEGE.maxTicks || allDown || spent) state.finished = true;
}

/** The attacker calls it off; the battle ends on the next step. */
export function surrender(state: SiegeState): void {
  state.surrendered = true;
}
