import { CAPSULES, type CapsuleType } from '../base2d/capsules.js';
import { SHIPS, type ShipArmourClass, type ShipType } from '../base2d/ships.js';
import { FORTRESS_SHIELD_TICKS, raisedBy, raisedHp } from '../base2d/tech.js';
import { actDefenses, hurtUnit, shootShip } from './defenses.js';
import type { CapsuleDrop } from './drops.js';
import type { WornModule } from '../base2d/modules.js';
import { DEATH_BLAST, deathBlastOf, moduleEffects, withPart } from './modifiers.js';
import { detAtan2 } from '../combat2d/detMath.js';
import { aimAlong, beginTick, closedTiles, defenderField, flowField, homeExit, invalidateFields, nextDefenderStep, nextStep, segmentBarred } from './flow.js';
import { actTraps } from './traps.js';
import { BARRIER, FIELD_ROLE, FIRST_STRIKE, PULSE, armourDealt, attackTicksOf, mendFatigue, SIEGE_PACE, SIEGE_REACH, STEALTH_SECONDS, WELL, levelMult, smokeParts, splashOf } from './roles.js';
import { ALARM_TILES, SCRAMBLE_TILES_PER_SEC, SIEGE } from './setup.js';
import { claimPlace, dropPlace, ownWay, placeNear, placed, ringLength, roomOf, spiralDrop, spreadOut, takePlace } from './ways.js';
import type { SiegeBuilding, SiegeState, SiegeTeam, SiegeUnit } from './types.js';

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
/** GUARDIAN stays within this leash of its escorted ally (inside its 2.5-tile aura) while firing. */
const ESCORT_LEASH = 1.4;
/** How far a Guardian may drift from its guard spot before it flies back (tiles). */
const GUARD_SLACK = 0.6;
/** A Guardian keeps within this of the ship it escorts (tiles). */
const ESCORT_RADIUS = 2.5;
/** A Fleet Hangar or Clan Hangar alarms when an attacker is this close (plan §3.1). */
/** Ticks between ships taking off from an alarmed hangar (1 second at 30 ticks/s). */
export const TAKEOFF_TICKS = SIEGE.takeoffTicks;
/** Ships a drop puts on the field: a Swarm is five drones (plan §3.5). */
const BODIES: Partial<Record<ShipType, number>> = { SWARM: 5 };
export const bodiesOf = (ship: ShipType): number => BODIES[ship] ?? 1;
/**
 * WHAT A SHIP DOES AT A BASE, on top of its stat line (plan §3.5): verbs that only a base has a target for. The
 * Swarm and the Assassin go over walls (a Repair ship flies over them as a healer, ways.ts).
 * It goes for the guns first when on the field it draws fire (a tank), goes for armour or the back line, or when its
 * blow acts on guns: at a base the guns are what fights back.
 */
const ROLE: Partial<Record<ShipType, { jumper?: true; wallMult?: number; stealth?: number; blowEffect?: 'EMP' | 'VORTEX'; prefersShips?: true; escort?: true }>> = {
  SWARM: { jumper: true },
  BOMBER: { wallMult: 4 },
  HUNTER: { prefersShips: true },
  GUARDIAN: { escort: true },
  ASSASSIN: { jumper: true, stealth: STEALTH_SECONDS * SIEGE.tickRate },
  VORTEX: { blowEffect: 'VORTEX' },
  EMP: { wallMult: 3, blowEffect: 'EMP' },
};
const prefersDefenseOf = (ship: ShipType): boolean =>
  FIELD_ROLE[ship].taunts || FIELD_ROLE[ship].pick === 'ARMORED' || FIELD_ROLE[ship].pick === 'BACKLINE' || ROLE[ship]?.blowEffect !== undefined;

/** What a ship is in a battle at that level, in tiles and seconds: the figures its card shows (owner 2026-12-04). */
export interface ShipProfile {
  bodies: number; hp: number; dps: number; heal: number; range: number; splash: number; speed: number;
  armourClass: ShipArmourClass;
  prefersDefense: boolean; prefersShips: boolean; escort: boolean; jumper: boolean; wallMult: number;
  stealthSeconds: number; effect: 'EMP' | 'VORTEX' | null;
  armor: number; barrier: number;
}
export function shipProfile(ship: ShipType, level: number): ShipProfile {
  const r = FIELD_ROLE[ship], m = levelMult(level);
  const role = ROLE[ship] ?? {};
  const bodies = bodiesOf(ship);
  const perSecond = (blow: number): number => (Math.max(0, blow) * m * bodies * SIEGE.tickRate) / attackTicksOf(ship);
  return {
    bodies, hp: r.hp * m * bodies, dps: perSecond(r.blow), heal: perSecond(-r.blow),
    range: r.range * SIEGE_REACH, splash: splashOf(ship), speed: r.speed * SIEGE_PACE,
    armourClass: SHIPS[ship].armourClass,
    prefersDefense: prefersDefenseOf(ship), prefersShips: role.prefersShips === true, escort: role.escort === true,
    jumper: role.jumper === true, wallMult: role.wallMult ?? 1, stealthSeconds: (role.stealth ?? 0) / SIEGE.tickRate, effect: role.blowEffect ?? null,
    armor: r.armor, barrier: (r.barrier ?? 0) * m,
  };
}

export function deployShip(state: SiegeState, drop: { ship: ShipType; level: number; x: number; y: number; hpLost?: number; team?: SiegeTeam; homeIdx?: number; modules?: readonly WornModule[] }): void {
  const r = FIELD_ROLE[drop.ship], m = levelMult(drop.level);
  const raider = (drop.team ?? 'ATTACK') === 'ATTACK';
  const fx = moduleEffects(drop.modules);
  // The field's pipeline (field.ts lineUp): level, then research and parts in one bucket.
  const maxHp = raisedHp(r.hp * m, withPart(raider ? state.boosts.shipHp : undefined, fx.hpPct));
  const hitDamage = raisedBy(r.blow * m, withPart(raider && r.blow > 0 ? state.boosts.shipDmg : undefined, fx.dmgPct));
  const attackTicks = attackTicksOf(drop.ship);
  const range = r.range * SIEGE_REACH;
  const role = ROLE[drop.ship] ?? {};
  const dropIdx = (drop.team ?? 'ATTACK') === 'ATTACK' ? state.drops++ : state.released++;
  const bodies = bodiesOf(drop.ship);
  const team = drop.team ?? 'ATTACK';
  const spot = spiralDrop(state, team, drop.ship, role.jumper === true, drop.x, drop.y);
  for (let i = 0; i < bodies; i++) {
    const at = dropPlace(spot.x, spot.y, i, bodies);
    state.units.push({
      idx: state.units.length, team: drop.team ?? 'ATTACK', ship: drop.ship, level: drop.level, drop: dropIdx, x: at.x, y: at.y,
      hp: Math.max(1, maxHp - (drop.hpLost ?? 0)), maxHp, alive: true,
      speed: r.speed * SIEGE_PACE, range, attackTicks, hitDamage, splash: splashOf(drop.ship),
      jumper: role.jumper === true, prefersDefense: prefersDefenseOf(drop.ship),
      prefersShips: role.prefersShips === true, escort: role.escort === true,
      wallMult: role.wallMult ?? 1, healer: r.blow < 0, stealth: role.stealth ?? 0, blowEffect: role.blowEffect ?? null,
      cooldown: 0, struck: false, armor: r.armor, face: faceIn(drop.x, drop.y), turnRate: r.turnRate,
      barrier: (r.barrier ?? 0) * m, barrierMax: (r.barrier ?? 0) * m, down: 0, calm: 0, target: null, order: -1, homeIdx: drop.homeIdx ?? -1, lastFieldTile: -1, ...ownWay(state, state.units.length, range), aim: 0, placedFor: -1, closing: false, placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1, dropX: drop.x, dropY: drop.y, dropTick: state.tick, deathBlast: deathBlastOf(maxHp, fx.deathBlastPct, bodies),
    });
  }
}

/** Squared distance from a point to a rectangle's edge (0 inside). */
function edgeDistSq(px: number, py: number, x: number, y: number, w: number, h: number): number {
  const dx = Math.max(x - px, 0, px - (x + w));
  const dy = Math.max(y - py, 0, py - (y + h));
  return dx * dx + dy * dy;
}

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
      if (flowField(state, b.idx, u.jumper)[Math.floor(u.y) * N + Math.floor(u.x)]! < Number.POSITIVE_INFINITY) near.push(b);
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

function damageBuilding(state: SiegeState, b: SiegeBuilding, amount: number): void {
  if (!b.alive) return;
  b.hp -= state.boosts.shieldPct !== undefined && state.tick < FORTRESS_SHIELD_TICKS ? (amount * (100 - state.boosts.shieldPct)) / 100 : amount;
  if (b.hp <= 0) { b.hp = 0; b.alive = false; invalidateFields(state); }
}

/** Death Shrapnel: a unit that died last tick bursts once on the foes in reach; a raider's also on the buildings it touches. */
function deathBurst(state: SiegeState, d: SiegeUnit): void {
  const rSq = DEATH_BLAST.siegeRadius * DEATH_BLAST.siegeRadius;
  for (const o of state.units) if (o.alive && o.team !== d.team && (o.x - d.x) * (o.x - d.x) + (o.y - d.y) * (o.y - d.y) <= rSq) hurtUnit(o, armourDealt(d.deathBlast, o.armor * DEATH_BLAST.armorIgnore));
  if (d.team === 'ATTACK' && !state.openSpace) {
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
const BLIGHT_SPEED = 1 - (CAPSULES.BLIGHT.slowPct ?? 30) / 100;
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
  if (u.team === 'ATTACK') return inZone(state, 'RAGE', u.x, u.y) ? RAGE_SPEED : 1;
  return inZone(state, 'BLIGHT', u.x, u.y) ? BLIGHT_SPEED : 1;
}

function dmgMultOf(state: SiegeState, u: SiegeUnit): number {
  const first = u.ship === 'ASSASSIN' && !u.struck ? FIRST_STRIKE : 1;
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

/** Expire finished capsule zones, then apply MEND/BLIGHT per-tick and PLASMA/BREAKER strikes. */
function actZones(state: SiegeState): void {
  if (state.zones.length === 0) return;
  state.zones = state.zones.filter((z) => z.endTick > state.tick);
  for (const z of state.zones) {
    const rSq = z.radius * z.radius;
    if (z.capsule === 'MEND' || z.capsule === 'FIELD_MEND') {
      const rate = (CAPSULES[z.capsule].healPctPerSecond ?? 0) / (100 * SIEGE.tickRate);
      for (const u of state.units) {
        if (u.alive && u.team === 'ATTACK' && (u.x - z.x) * (u.x - z.x) + (u.y - z.y) * (u.y - z.y) <= rSq) {
          u.hp = Math.min(u.maxHp, u.hp + u.maxHp * rate);
        }
      }
    } else if (z.capsule === 'BLIGHT') {
      const rate = (CAPSULES.BLIGHT.damagePctPerSecond ?? 5) / (100 * SIEGE.tickRate);
      for (const u of state.units) {
        if (u.alive && u.team === 'DEFENSE' && (u.x - z.x) * (u.x - z.x) + (u.y - z.y) * (u.y - z.y) <= rSq) {
          hurtUnit(u, u.maxHp * rate);
        }
      }
    } else if (z.capsule === 'PLASMA' && z.boltsLeft > 0 && state.tick >= z.nextBoltTick) {
      const share = (CAPSULES.PLASMA.boltMaxHpPct ?? 0) / 100;
      const step = Math.round((CAPSULES.PLASMA.boltIntervalSeconds ?? 0.4) * SIEGE.tickRate);
      for (const b of state.buildings) {
        if (b.alive && edgeDistSq(z.x, z.y, b.x, b.y, b.w, b.h) <= rSq) damageBuilding(state, b, b.maxHp * share);
      }
      for (const u of state.units) {
        if (u.alive && u.team === 'DEFENSE' && (u.x - z.x) * (u.x - z.x) + (u.y - z.y) * (u.y - z.y) <= rSq) hurtUnit(u, u.maxHp * share);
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
    if (u.team === 'DEFENSE' && smokeParts(state.zones, u.x, u.y, o.x, o.y)) continue;
    const d = unitDistSq(u, o);
    if (d <= maxSq && (!best || d < unitDistSq(u, best))) best = o;
  }
  return best;
}

/** Pick an enemy ship for `u`: HUNTER prefers LIGHT ships within HUNT_RADIUS before heavier foes. */
function huntFoe(state: SiegeState, u: SiegeUnit, within: number): SiegeUnit | undefined {
  if (u.prefersShips) {
    const light = nearestFoe(state, u, Math.min(within, HUNT_RADIUS), 'LIGHT');
    if (light) return light;
  }
  return nearestFoe(state, u, within);
}

function wait(state: SiegeState, u: SiegeUnit): void {
  if (u.cooldown > 0) {
    const slowed = u.team === 'DEFENSE' && inZone(state, 'BLIGHT', u.x, u.y);
    if (!slowed || state.tick % 5 !== 0) u.cooldown--;
  }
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
  const fx = foe.x, fy = foe.y, r = u.splash * u.splash;
  for (const o of state.units) {
    if (o.alive && o.team === foe.team && (o.x - fx) * (o.x - fx) + (o.y - fy) * (o.y - fy) <= r) shootShip(state, o, blow, u.x, u.y);
  }
}

/** Fight a ship: strike from reach + body (splashing its side), else close in. */
function fightUnit(state: SiegeState, u: SiegeUnit, foe: SiegeUnit): void {
  const reach = u.range + BODY;
  if (unitDistSq(u, foe) > reach * reach) { moveToward(state, u, foe.x, foe.y); return; }
  strikeUnit(state, u, foe);
}

/** Nearest friendly non-Guardian, non-Repair ship to escort (like REPAIR picks its patient, G9). */
function nearestWard(state: SiegeState, u: SiegeUnit): SiegeUnit | undefined {
  let best: SiegeUnit | undefined;
  for (const o of state.units) {
    if (!o.alive || o.team !== u.team || o.escort || o.healer) continue;
    if (!best || unitDistSq(u, o) < unitDistSq(u, best)) best = o;
  }
  return best;
}

/** GUARDIAN escort behaviour (G9): screens on the enemy-facing side of its nearest friendly non-Guardian/non-Repair ship (inside its 2.5-tile aura) and fires in reach. */
function actGuardian(state: SiegeState, u: SiegeUnit): boolean {
  const ward = nearestWard(state, u);
  if (!ward) return false;
  wait(state, u);
  const threat = nearestFoe(state, ward, state.openSpace ? Number.POSITIVE_INFINITY : RETALIATE);
  let gx = ward.x, gy = ward.y;
  if (threat) {
    const dx = threat.x - ward.x, dy = threat.y - ward.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 1e-6) {
      const lead = Math.min(1.2, d * 0.5);
      gx = Math.min(N - 0.5, Math.max(0.5, ward.x + (dx / d) * lead));
      gy = Math.min(N - 0.5, Math.max(0.5, ward.y + (dy / d) * lead));
    }
  }
  const dWardSq = unitDistSq(u, ward);
  const dGuardSq = (gx - u.x) * (gx - u.x) + (gy - u.y) * (gy - u.y);
  if (dWardSq > (ESCORT_RADIUS - 0.3) * (ESCORT_RADIUS - 0.3) || dGuardSq > ESCORT_LEASH * ESCORT_LEASH) {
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
  if (!state.openSpace && u.team === 'ATTACK' && u.hitDamage > 0) {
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

/** Symmetric open-space combat (G9): both teams seek and fight enemy ships across the whole field. */
function actOpenSpace(state: SiegeState, u: SiegeUnit): void {
  if (u.stealth > 0) u.stealth--;
  if (u.healer) { actHealer(state, u); return; }
  if (u.escort && actGuardian(state, u)) return;
  wait(state, u);
  const kept = u.target?.kind === 'UNIT' ? state.units[u.target.idx] : undefined;
  let foe: SiegeUnit | undefined;
  if (u.prefersShips) {
    const keptLight = kept?.alive && kept.team !== u.team && SHIPS[kept.ship].armourClass === 'LIGHT' && unitDistSq(u, kept) <= HUNT_RADIUS * HUNT_RADIUS ? kept : undefined;
    foe = keptLight ?? nearestFoe(state, u, HUNT_RADIUS, 'LIGHT') ?? (kept?.alive && kept.team !== u.team ? kept : nearestFoe(state, u, Number.POSITIVE_INFINITY));
  } else {
    foe = kept?.alive && kept.team !== u.team ? kept : nearestFoe(state, u, Number.POSITIVE_INFINITY);
  }
  u.target = foe ? { kind: 'UNIT', idx: foe.idx } : null;
  if (foe && u.hitDamage > 0) fightUnit(state, u, foe);
}

/** A defending ship hunts the nearest attacker; non-jumpers/healers route around standing buildings and non-gate walls. */
function actDefender(state: SiegeState, u: SiegeUnit): void {
  if (u.healer) { actHealer(state, u); return; }
  if (u.escort && actGuardian(state, u)) return;
  wait(state, u);
  const kept = u.target?.kind === 'UNIT' && state.units[u.target.idx]?.team !== u.team ? state.units[u.target.idx] : undefined;
  if (u.jumper) {
    const foe = kept?.alive ? kept : huntFoe(state, u, Number.POSITIVE_INFINITY);
    u.target = foe ? { kind: 'UNIT', idx: foe.idx } : null;
    if (foe && u.hitDamage > 0) fightUnit(state, u, foe);
    return;
  }
  const closed = closedTiles(state, -1);
  const home = u.homeIdx >= 0 && state.buildings[u.homeIdx]?.alive ? state.buildings[u.homeIdx] : undefined;
  const tx = Math.floor(u.x), ty = Math.floor(u.y);
  const insideHome = home !== undefined && tx >= home.x && tx < home.x + home.w && ty >= home.y && ty < home.y + home.h ? home : undefined;
  const moveByField = (field: Float64Array): void => {
    if (insideHome) {
      const exit = homeExit(state, field, closed, insideHome);
      if (!exit) return;
      if (tx === exit.inX && ty === exit.inY) moveToward(state, u, exit.outX + 0.5, exit.outY + 0.5);
      else moveToward(state, u, exit.inX + 0.5, exit.inY + 0.5);
      return;
    }
    const step = nextDefenderStep(state, field, closed, u.x, u.y);
    if (!step) return;
    const shut = (x: number, y: number): boolean => x < 0 || y < 0 || x >= N || y >= N || field[y * N + x] === Number.POSITIVE_INFINITY
      || closed[y * N + x] === 1 || (state.walls[y * N + x]! > 0 && state.gates[y * N + x] === 0);
    const aim = aimAlong(u.x, u.y, step, { x: u.laneX, y: u.laneY }, (at) => nextDefenderStep(state, field, closed, at.x + 0.5, at.y + 0.5), shut);
    moveToward(state, u, aim.x, aim.y);
  };
  const reachable = (field: Float64Array): boolean => {
    if (insideHome) return field[ty * N + tx]! < Number.POSITIVE_INFINITY || homeExit(state, field, closed, insideHome) !== null;
    return (field[ty * N + tx] ?? Number.POSITIVE_INFINITY) < Number.POSITIVE_INFINITY;
  };
  const reach = u.range + BODY;
  const huntPriority = (o: SiegeUnit): number =>
    u.prefersShips && SHIPS[o.ship].armourClass === 'LIGHT' && unitDistSq(u, o) <= HUNT_RADIUS * HUNT_RADIUS ? 0 : 1;
  const others = state.units.filter((o) => o.alive && o.team !== u.team && o !== kept)
    .sort((a, b) => huntPriority(a) - huntPriority(b) || unitDistSq(u, a) - unitDistSq(u, b) || a.idx - b.idx);
  const keepFirst = kept?.alive && (!u.prefersShips || huntPriority(kept) === 0 || !others.some((o) => huntPriority(o) === 0));
  const candidates = keepFirst ? [kept, ...others] : kept?.alive ? [...others, kept] : others;
  for (const foe of candidates) {
    if (unitDistSq(u, foe) <= reach * reach) {
      u.target = { kind: 'UNIT', idx: foe.idx };
      if (u.hitDamage > 0) strikeUnit(state, u, foe);
      return;
    }
    if (!segmentBarred(state, closed, home, u.x, u.y, foe.x, foe.y)) {
      u.target = { kind: 'UNIT', idx: foe.idx };
      if (u.hitDamage > 0) moveToward(state, u, foe.x, foe.y);
      return;
    }
    const foeTile = Math.floor(foe.y) * N + Math.floor(foe.x);
    const field = defenderField(state, foeTile);
    if (!field) {
      u.target = { kind: 'UNIT', idx: foe.idx };
      const last = u.lastFieldTile >= 0 ? state.defenderFields.get(u.lastFieldTile)?.field : undefined;
      if (last && u.hitDamage > 0) moveByField(last);
      return;
    }
    if (reachable(field)) {
      u.target = { kind: 'UNIT', idx: foe.idx };
      u.lastFieldTile = foeTile;
      if (u.hitDamage > 0) moveByField(field);
      return;
    }
  }
  u.target = null;
}

/** Held ships take off one by one every TAKEOFF_TICKS once alarmed, as long as their hangar stands. */
function releaseGarrisons(state: SiegeState): void {
  for (const g of state.garrisons) {
    if (g.launched >= g.ships.length) continue;
    const b = state.buildings[g.buildingIdx]!;
    if (!b.alive) continue;
    if (!g.alarmed) {
      const alarm = ALARM_TILES + (state.boosts.scrambleSecs ?? 0) * SCRAMBLE_TILES_PER_SEC;
      const near = state.units.some((u) => u.alive && u.team === 'ATTACK' && (u.x - b.cx) * (u.x - b.cx) + (u.y - b.cy) * (u.y - b.cy) <= alarm * alarm);
      if (!near) continue;
      g.alarmed = true;
      g.nextTick = state.tick;
    }
    if (state.tick < g.nextTick) continue;
    const i = g.launched++;
    g.drops[i] = state.released;
    deployShip(state, { ...g.ships[i]!, x: b.cx, y: b.cy, team: 'DEFENSE', homeIdx: g.buildingIdx });
    g.nextTick = state.tick + state.takeoffTicks;
  }
}

/**
 * A Repair ship (CoC Healer): goes to the nearest hurt ship of its side (else the nearest one) and,
 * in reach, restores |DPS| × reload to every ship of its side within its splash of that one. It
 * never heals another Repair ship and never strikes.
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
  const hurt = best !== undefined && best.hp < best.maxHp;
  u.target = best ? { kind: 'UNIT', idx: best.idx } : null;
  if (!best) return;
  // It closes to well inside its reach and holds there until the ship it follows draws out of reach: on the edge of
  // reach it walked in and was pushed out by turns, and shook (owner 2026-12-15).
  const reach = u.range + BODY;
  const far = unitDistSq(u, best) > reach * reach;
  if (far) u.closing = true;
  if (u.closing && unitDistSq(u, best) > (HOLD * reach) * (HOLD * reach)) moveToward(state, u, best.x, best.y);
  else u.closing = false;
  if (far || !hurt || u.cooldown > 0) return;
  u.cooldown = u.attackTicks;
  // It tires as on the field (SB-03), counted from the siege's first ship.
  const mend = -u.hitDamage * mendFatigue((state.tick - (state.firstDropTick ?? state.tick)) / SIEGE.tickRate);
  const r = u.splash * u.splash, bx = best.x, by = best.y;
  for (const o of state.units) {
    if (o.alive && o.team === u.team && !o.healer && (o.x - bx) * (o.x - bx) + (o.y - by) * (o.y - by) <= r) o.hp = Math.min(o.maxHp, o.hp + mend);
  }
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
  if (u.stealth > 0) u.stealth--;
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
  if (u.order >= 0 && u.target?.kind !== 'WALL' && (u.target?.kind !== 'BUILDING' || u.target.idx !== u.order)) {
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
        u.cooldown = u.attackTicks;
        blowAftermath(state, u, wx + 0.5, wy + 0.5);
      }
    }
    return;
  }
  const b = state.buildings[u.target.idx]!;
  const near = edgeDistSq(u.x, u.y, b.x, b.y, b.w, b.h);
  const within = near <= u.range * u.range;
  const step = within && placed(u) ? null : nextStep(state, flowField(state, b.idx, u.jumper), u.x, u.y, u.jumper);
  const barred = step !== null && !u.jumper && state.walls[step.y * N + step.x]! > 0;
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
      damageBuilding(state, b, mult === 1 ? u.hitDamage : u.hitDamage * mult);
      u.cooldown = u.attackTicks;
      blowAftermath(state, u, b.cx, b.cy);
    }
    return;
  }
  if (!step) return;
  if (barred) { u.target = { kind: 'WALL', idx: step.y * N + step.x }; return; }
  const field = flowField(state, b.idx, u.jumper);
  const shut = (x: number, y: number): boolean => x < 0 || y < 0 || x >= N || y >= N || field[y * N + x] === Number.POSITIVE_INFINITY
    || (!u.jumper && state.walls[y * N + x]! > 0);
  const aim = aimAlong(u.x, u.y, step, { x: u.laneX, y: u.laneY }, (at) => nextStep(state, field, at.x + 0.5, at.y + 0.5, u.jumper), shut,
    { x: b.x + b.w / 2, y: b.y + b.h / 2 }, u.wayFor === b.idx ? { x: u.wayX, y: u.wayY } : undefined);
  u.wayX = aim.x;
  u.wayY = aim.y;
  u.wayFor = b.idx;
  moveToward(state, u, aim.x, aim.y);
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
 * 5. Alarmed garrisons launch held defenders (`releaseGarrisons`)
 * 6. Units act in drop order (querying live RAGE/BLIGHT zones) and make room (`spreadOut`)
 * 7. Traps fire (`actTraps`), then defenses fire (`actDefenses`)
 * 8. `tick++` and battle-end check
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

/** Where it strikes: its target's middle (a wall piece's, a building's, a ship's). */
function markOf(state: SiegeState, u: SiegeUnit): { x: number; y: number } | null {
  const t = u.target;
  if (!t) return null;
  if (t.kind === 'WALL') return { x: (t.idx % N) + 0.5, y: Math.floor(t.idx / N) + 0.5 };
  if (t.kind === 'BUILDING') { const b = state.buildings[t.idx]!; return { x: b.cx, y: b.cy }; }
  const o = state.units[t.idx]!;
  return { x: o.x, y: o.y };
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

/** A barrier, as on the field: down for its overload, back at half; whole again after a calm. */
function mendBarrier(w: SiegeUnit): void {
  if (w.down > 0) {
    if (--w.down === 0) { w.barrier = w.barrierMax * BARRIER.raised; w.calm = 0; }
    return;
  }
  if (++w.calm >= BARRIER.calmSeconds * SIEGE.tickRate) w.barrier = Math.min(w.barrierMax, w.barrier + BARRIER.mendPerSecond * SIEGE.dt);
}

export function stepSiege(state: SiegeState): void {
  if (state.finished) return;
  if (state.surrendered) { state.finished = true; return; }
  beginTick(state);
  if (!state.openSpace) unmaskLast(state);
  for (const d of state.units) if (!d.alive && d.deathBlast > 0) deathBurst(state, d);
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
  releaseGarrisons(state);
  const before = new Float64Array(2 * state.units.length);
  for (const u of state.units) { before[2 * u.idx] = u.x; before[2 * u.idx + 1] = u.y; }
  for (const u of state.units) {
    if (!u.alive) continue;
    if (state.openSpace) actOpenSpace(state, u);
    else if (u.team === 'ATTACK') actAttacker(state, u);
    else actDefender(state, u);
  }
  spreadOut(state, (u, x, y) => inReach(state, u, x, y), before);
  for (const u of state.units) {
    if (!u.alive) continue;
    turnNose(state, u, before[2 * u.idx]!, before[2 * u.idx + 1]!);
    if (u.barrierMax > 0) mendBarrier(u);
  }
  actTraps(state);
  actDefenses(state);
  state.tick++;
  if (state.openSpace) {
    const aliveA = state.units.some((u) => u.alive && u.team === 'ATTACK');
    const aliveB = state.units.some((u) => u.alive && u.team === 'DEFENSE');
    const fighters = state.units.some((u) => u.alive && u.hitDamage > 0);
    const ready = state.firstDropTick !== null && state.pending.length === 0 && state.reserve === 0;
    if (state.tick >= SIEGE.maxTicks || (ready && (!aliveA || !aliveB || !fighters))) state.finished = true;
    return;
  }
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
