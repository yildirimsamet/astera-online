import {
  COMMANDER_HULL_SPECS,
  COMMANDER_SIEGE_SPEED,
  commanderAbilityScale,
  commanderArmorMult,
  commanderDmgMult,
  commanderEdge,
  commanderHpMult,
  type CommanderHull,
} from '../base2d/commander.js';
import type { ShipType } from '../base2d/ships.js';
import { MEYDAN, SIEGE_PACE, SIEGE_REACH, armourDealt, smokeParts } from './roles.js';
import { SIEGE } from './setup.js';
import { damageBuilding, type BlowFrom } from './defenses.js';
import type { BattleState } from './battle.js';
import type { FleetShip } from './drops.js';
import { nearestSpot, placeRoom, quarryOf, strikeShip, type FieldPlace, type FieldShip, type FieldState } from './field.js';
import type { SiegeBuilding, SiegeState, SiegeTeam, SiegeUnit } from './types.js';
import { ownWay } from './ways.js';

/**
 * COMMANDER SHIP COMBAT ENGINE (Faz 1.2 — docs/komutan-gemisi-v2-plani-2026-12-28.md §3–§4).
 *
 * First-class deterministic combatant in both Meydan (48×64) and Kuşatma (42×42), carrying over
 * HP ratio and remaining active cooldown across `leaveField()`. The defender's fights with its gun
 * and its passive only (DI-02). Every number is in `COMMANDER_HULL_SPECS` and `COMMANDER_EDGE`.
 */
export interface BattleCommander {
  hull: CommanderHull;
  level: number;
}

/** Manual player tap of the Commander Ship's active ability (`BattleCommand` union member). */
export interface HeroAbilityCommand {
  tick: number;
  hero: true;
}

export const HERO_ABILITY_INITIAL_TICKS = 6 * MEYDAN.tickRate; // 180 ticks (6s)
export const HERO_ABILITY_CD_TICKS = 24 * MEYDAN.tickRate;     // 720 ticks (24s)
export const HERO_ABILITY_MAX = 8;                             // <= 8 casts per 180s battle
const HISAR_AEGIS_TICKS = Math.round(4.5 * MEYDAN.tickRate);   // 135 ticks (4.5s)
const HISAR_SHOCK_CD_TICKS = Math.round(4.5 * MEYDAN.tickRate);
const AKINCI_HOLD_TICKS = 70;                                  // 2.33s fleet pace alignment
const MID_Y = MEYDAN.depth / 2;
const SNAP = 1024;
const snap = (v: number): number => Math.round(v * SNAP) / SNAP;
const dist = (ax: number, ay: number, bx: number, by: number): number => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

/** Proxy ship type used ONLY by existing renderer/movement helpers; combat stats and outcomes read `u.commander`. */
const HULL_PROXY: Readonly<Record<CommanderHull, ShipType>> = {
  AKINCI: 'HUNTER',
  HISAR: 'BULWARK',
  KILAVUZ: 'SHREDDER',
};

export interface FieldCommanderRuntime {
  hull: CommanderHull;
  level: number;
  team: SiegeTeam;
  shipIdx: number;
  activeCd: number;
  activeLeft: number;
  prevHp: number;
  prevBarrier: number;
  hisarHits: number;
  hisarShockCd: number;
  akinciHold: number;
  baseSpeed: number;
  activesUsed: number;
  slowedFoes: Map<number, { until: number; origSpeed: number }>;
}

export interface SiegeCommanderRuntime {
  hull: CommanderHull;
  level: number;
  unitIdx: number;
  activeCd: number;
  activeLeft: number;
  prevHp: number;
  prevBarrier: number;
  hisarHits: number;
  hisarShockCd: number;
  activesUsed: number;
}

/** Where a hull likes to stand on its strip, in the attacker's view: Hisar in front, Akıncı on a wing, Kılavuz behind. */
function likedPlace(hull: CommanderHull): FieldPlace {
  const top = MEYDAN.depth - MEYDAN.deploy;
  return hull === 'HISAR' ? { x: MEYDAN.width / 2, y: top + 5 } : hull === 'AKINCI' ? { x: MEYDAN.width / 2 + 12, y: top + 11 } : { x: MEYDAN.width / 2, y: top + 14 };
}

/** Whether a Commander Ship may stand at (x, y) of the attacker's strip: all of it on the strip, clear of every ship of its fleet. */
export function commanderFits(hull: CommanderHull, fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const r = COMMANDER_HULL_SPECS[hull].radius;
  if (x < r || x > MEYDAN.width - r || y < MEYDAN.depth - MEYDAN.deploy + r || y > MEYDAN.depth - r) return false;
  return places.every((p, i) => !p || dist(p.x, p.y, x, y) >= (r + placeRoom(fleet[i]!.ship)) * 0.99);
}

/** Its place when none is named: the clear one nearest to where its hull likes to stand (only a full strip has none left). */
export function commanderSpot(hull: CommanderHull, fleet: readonly FleetShip[], places: readonly (FieldPlace | null)[], team: SiegeTeam): FieldPlace {
  const mirror = (p: FieldPlace): FieldPlace => (team === 'ATTACK' ? p : { x: p.x, y: MEYDAN.depth - p.y });
  const mine = places.map((p) => p && mirror(p)), liked = likedPlace(hull);
  return mirror(nearestSpot((x, y) => commanderFits(hull, fleet, mine, x, y), liked.x, liked.y, MEYDAN.width) ?? liked);
}

/** Appends a first-class Commander Ship (`commander: hull`, `fleetIdx: -1`) into `FieldState`. */
export function injectFieldCommander(
  state: FieldState,
  team: SiegeTeam,
  cmdr: BattleCommander,
  at: FieldPlace,
): FieldCommanderRuntime {
  const spec = COMMANDER_HULL_SPECS[cmdr.hull];
  const hpM = commanderHpMult(cmdr.level);
  const dmgM = commanderDmgMult(cmdr.level);
  const armM = commanderArmorMult(cmdr.level);
  const maxHp = Math.round(spec.hp * hpM);
  const blow = spec.blow * dmgM;
  const armor = Math.round(spec.armor * armM);
  const attackTicks = Math.max(1, Math.round(spec.every * MEYDAN.tickRate));
  const x = snap(at.x);
  const sy = team === 'ATTACK' ? snap(at.y - MID_Y) : -snap((MEYDAN.depth - at.y) - MID_Y);
  const idx = state.ships.length;
  const localId = state.ships.filter((s) => s.team === team).length;
  const move = cmdr.hull === 'AKINCI' ? 'FLANK' : cmdr.hull === 'HISAR' ? 'CHARGE' : 'KITE';
  const pick = cmdr.hull === 'AKINCI' ? 'BACKLINE' : cmdr.hull === 'HISAR' ? 'NEAREST' : 'ARMORED';
  const turnRate = cmdr.hull === 'AKINCI' ? 6.0 : cmdr.hull === 'HISAR' ? 2.2 : 4.0;

  const unit: FieldShip = {
    idx, localId, team, ship: HULL_PROXY[cmdr.hull], level: cmdr.level, fleetIdx: -1,
    commander: cmdr.hull,
    x, y: MID_Y + sy, sy, vx: 0, vy: 0, face: team === 'ATTACK' ? -Math.PI / 2 : Math.PI / 2, spin: 0, onWay: false,
    hp: maxHp, maxHp, alive: true,
    armor, shredded: 0, shredTicks: 0,
    taunts: cmdr.hull === 'HISAR', turnRate,
    cleaveTargets: cmdr.hull === 'HISAR' ? 2 : 1, cleaveRadius: cmdr.hull === 'HISAR' ? 2.5 : 0,
    shredAmount: 0, shredTicksApply: 0,
    incomingDmg: 0, aimedDmg: 0, focus: [], ward: -1, postX: 0, postSy: 0,
    threat: 0, farThreat: 0, drawnOff: -1, peel: -1,
    radius: spec.radius, range: spec.range, near: spec.near, speed: spec.speed, move, pick,
    attackTicks, hitDamage: blow, heal: 0,
    cooldown: 0, target: -1, stealth: 0, struck: false,
    group: -1, leg: 0, jammed: 0, barred: 0, bar: -1, queued: false, wayX: 0, waySy: 0, pressed: false, crowded: 0,
    aiming: 0, aimAt: -1, aimTicks: cmdr.hull === 'AKINCI' ? 2 : 5, fly: 32, aimToll: 0,
    barrier: 0, barrierMax: 0, down: 0, calm: 0, dome: 0,
    vsBrokenPct: 0, deathBlast: 0,
    ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0,
    dash: 0, dashX: 0, dashSy: 0, avengePct: 0, grief: 0, mourned: false,
  };
  state.ships.push(unit);

  const rt: FieldCommanderRuntime = {
    hull: cmdr.hull,
    level: cmdr.level,
    team,
    shipIdx: idx,
    activeCd: HERO_ABILITY_INITIAL_TICKS,
    activeLeft: 0,
    prevHp: maxHp,
    prevBarrier: 0,
    hisarHits: 0,
    hisarShockCd: 0,
    akinciHold: AKINCI_HOLD_TICKS,
    baseSpeed: spec.speed,
    activesUsed: 0,
    slowedFoes: new Map(),
  };
  state.commanderRuntime ??= {};
  state.commanderRuntime[team] = rt;
  return rt;
}

function fieldSees(state: FieldState, by: FieldShip, u: FieldShip): boolean {
  return u.alive && u.stealth === 0 && (by.team === 'ATTACK' || !smokeParts(state.zones, by.x, by.sy + MID_Y, u.x, u.sy + MID_Y));
}

const overload = (state: FieldState, f: FieldShip): void => {
  f.barrier = 0;
  f.down = Math.round(3.8 * MEYDAN.tickRate);
  state.events.push({ kind: 'OVERLOAD', to: f.idx });
};

/** What a cast now would land on, on the field; null: nothing, so it is not cast. `alone`: nobody commands, and the ship waits for a good moment. */
function fieldMarks(state: FieldState, u: FieldShip, alone: boolean): FieldShip[] | null {
  const foes = state.ships.filter((f) => f.alive && f.team !== u.team);
  const apart = (f: FieldShip): number => dist(u.x, u.sy, f.x, f.sy);
  if (u.commander === 'AKINCI') {
    const score = (f: FieldShip): number => (f.armor <= 3 ? (f.commander ? -190 : -40) : 0) + apart(f);
    const mark = foes.filter((f) => fieldSees(state, u, f) && apart(f) <= COMMANDER_HULL_SPECS.AKINCI.salvo.reach)
      .sort((a, b) => score(a) - score(b) || a.localId - b.localId)[0];
    return mark ? [mark] : null;
  }
  if (u.commander === 'HISAR') {
    const { reach } = COMMANDER_HULL_SPECS.HISAR.aegis;
    // A wall is worth its wait only where a gun can reach it.
    if (!foes.some((f) => f.hitDamage > 0 && apart(f) <= Math.max(reach, f.range + f.radius + u.radius))) return null;
    if (alone && !(foes.some((f) => apart(f) <= 10.5) && u.hp < u.maxHp * 0.85)) return null;
    return foes.filter((f) => apart(f) <= reach && f.heal === 0);
  }
  const { reach, radius } = COMMANDER_HULL_SPECS.KILAVUZ.breaker;
  const slowed = state.commanderRuntime?.[u.team]?.slowedFoes;
  const heavy = (f: FieldShip): boolean => f.barrierMax > 0 || f.armor >= 5;
  const breaks = (f: FieldShip): boolean => f.barrier > 0 || (f.armor >= 5 && f.shredded < f.armor) || (f.speed <= 2.3 && !slowed?.has(f.idx));
  const rank = (f: FieldShip): number => (heavy(f) ? -100 : 0) + (f.commander ? -10 : 0) + apart(f);
  const mark = foes.filter((f) => fieldSees(state, u, f) && apart(f) <= reach && breaks(f) && (!alone || heavy(f)))
    .sort((a, b) => rank(a) - rank(b) || a.localId - b.localId)[0];
  return mark ? foes.filter((f) => dist(mark.x, mark.sy, f.x, f.sy) <= radius) : null;
}

function castOnField(state: FieldState, rt: FieldCommanderRuntime, u: FieldShip, marks: readonly FieldShip[]): void {
  const abM = commanderAbilityScale(rt.level);
  rt.activeCd = HERO_ABILITY_CD_TICKS;
  rt.activesUsed++;
  if (rt.hull === 'AKINCI') {
    const mark = marks[0]!, { shots, blow } = COMMANDER_HULL_SPECS.AKINCI.salvo;
    const rocket = armourDealt(blow * commanderDmgMult(rt.level) * abM * commanderEdge(u.commander, mark.commander), Math.max(0, mark.armor - mark.shredded));
    for (let i = 0; i < shots && mark.alive; i++) {
      let left = rocket;
      if (mark.barrier > 0 && mark.down === 0) {
        const taken = Math.min(mark.barrier, left);
        mark.barrier -= taken;
        mark.calm = 0;
        left -= taken;
        if (mark.barrier <= 0) overload(state, mark);
      }
      strikeShip(state, u, mark, left);
    }
    const d = Math.max(0.1, dist(u.x, u.sy, mark.x, mark.sy));
    u.x = snap(Math.max(1, Math.min(MEYDAN.width - 1, u.x + ((u.x - mark.x) / d) * 1.5)));
    u.sy = snap(Math.max(-MID_Y + 1, Math.min(MID_Y - 1, u.sy + ((u.sy - mark.sy) / d) * 1.5)));
    u.y = MID_Y + u.sy;
    return;
  }
  if (rt.hull === 'HISAR') {
    rt.activeLeft = HISAR_AEGIS_TICKS;
    u.barrierMax = Math.round(COMMANDER_HULL_SPECS.HISAR.aegis.wall * commanderHpMult(rt.level) * abM);
    u.barrier = u.barrierMax;
    u.down = 0;
    for (const f of marks) f.target = u.idx;
    return;
  }
  for (const f of marks) {
    if (f.barrier > 0) {
      f.barrier *= 0.25;
      f.calm = 0;
      if (f.barrier < 20) overload(state, f);
    }
    if (f.armor >= 5) {
      f.shredded = f.armor;
      f.shredTicks = Math.max(f.shredTicks, 120);
    }
    if (f.speed <= 2.3 && !rt.slowedFoes.has(f.idx)) {
      rt.slowedFoes.set(f.idx, { until: state.tick + 105, origSpeed: f.speed });
      f.speed *= 0.60;
    }
  }
}

/** Every Commander Ship's clocks and its own way of fighting on the field (its ability: `castAbility`). */
export function stepFieldCommanders(state: FieldState): void {
  const runtimes = state.commanderRuntime;
  if (!runtimes) return;

  for (const team of ['ATTACK', 'DEFENSE'] as const) {
    const rt = runtimes[team];
    if (!rt) continue;

    // Expire Kılavuz slow debuffs deterministically
    for (const [id, info] of rt.slowedFoes) {
      if (state.tick >= info.until) {
        const f = state.ships[id];
        if (f) f.speed = info.origSpeed;
        rt.slowedFoes.delete(id);
      }
    }

    const u = state.ships[rt.shipIdx];
    if (!u?.alive) continue;
    const dmgM = commanderDmgMult(rt.level);
    const abM = commanderAbilityScale(rt.level);
    const foes = state.ships.filter((f) => f.alive && f.team !== team);
    if (rt.activeCd > 0) rt.activeCd--;
    if (rt.hisarShockCd > 0) rt.hisarShockCd--;
    if (foes.length === 0) continue;

    if (rt.hull === 'AKINCI') {
      if (rt.akinciHold > 0) { rt.akinciHold--; u.speed = 2.0; } else u.speed = rt.baseSpeed;
      if (u.focus.length === 0 && state.tick % 10 === 0 && !quarryOf(u, foes.filter((f) => fieldSees(state, u, f)))) {
        const taunter = foes.find((f) => f.taunts && dist(u.x, u.sy, f.x, f.sy) <= 5.5);
        const fragile = foes
          .filter((f) => fieldSees(state, u, f) && f.armor <= 3 && (f.move === 'KITE' || f.move === 'SUPPORT' || f.commander !== undefined))
          .sort((a, b) => ((a.commander !== undefined ? -12 : 0) + dist(u.x, u.sy, a.x, a.sy)) - ((b.commander !== undefined ? -12 : 0) + dist(u.x, u.sy, b.x, b.sy)) || a.localId - b.localId);
        if (taunter) u.target = taunter.idx;
        else if (fragile[0] && dist(u.x, u.sy, fragile[0].x, fragile[0].sy) <= 22) u.target = fragile[0].idx;
      }
    } else if (rt.hull === 'HISAR') {
      // Non-regenerating temporary Aegis Wall: clears on break or timeout
      if (rt.activeLeft > 0) {
        rt.activeLeft--;
        if (u.down > 0 || u.barrier <= 0 || rt.activeLeft === 0) {
          u.barrierMax = 0;
          u.barrier = 0;
          u.down = 0;
          rt.activeLeft = 0;
        }
      } else if (u.barrierMax > 0) {
        u.barrierMax = 0;
        u.barrier = 0;
      }
      // Close-range Shock Body (<= 9.2 tiles)
      const took = (rt.prevHp - u.hp) + (rt.prevBarrier - u.barrier);
      if (took > 4) {
        const close = foes.filter((f) => dist(u.x, u.sy, f.x, f.sy) <= 9.2);
        if (close.length > 0 && ++rt.hisarHits >= 5 && rt.hisarShockCd <= 0) {
          rt.hisarHits = 0;
          rt.hisarShockCd = HISAR_SHOCK_CD_TICKS;
          for (const f of close) {
            const d = dist(u.x, u.sy, f.x, f.sy);
            if (d > 6.2) continue;
            strikeShip(state, u, f, armourDealt(COMMANDER_HULL_SPECS.HISAR.shock.blow * dmgM * abM * commanderEdge(u.commander, f.commander), Math.max(0, f.armor - f.shredded)));
            if (!f.alive) continue;
            const nx = d > 0.01 ? (f.x - u.x) / d : 0;
            const ny = d > 0.01 ? (f.sy - u.sy) / d : (team === 'ATTACK' ? -1 : 1);
            f.x = snap(Math.max(1, Math.min(MEYDAN.width - 1, f.x + nx * 2.2)));
            f.sy = snap(Math.max(-MID_Y + 1, Math.min(MID_Y - 1, f.sy + ny * 2.2)));
            f.y = MID_Y + f.sy;
          }
        }
      }
    } else if (state.tick % 30 === 0) {
      const target = foes
        .filter((f) => fieldSees(state, u, f) && dist(u.x, u.sy, f.x, f.sy) <= 17.5 && (f.barrierMax > 0 || f.dome > 0 || f.armor >= 5))
        .sort((a, b) => ((a.commander !== undefined ? -8 : 0) + dist(u.x, u.sy, a.x, a.sy)) - ((b.commander !== undefined ? -8 : 0) + dist(u.x, u.sy, b.x, b.sy)) || a.localId - b.localId)[0];
      if (target) {
        if (target.barrier > 0) {
          target.calm = 0;
          target.barrier = Math.max(0, target.barrier - COMMANDER_HULL_SPECS.KILAVUZ.breaker.scan * dmgM * abM);
          if (target.barrier === 0 && target.down === 0) overload(state, target);
        }
        if (target.armor >= 5) {
          target.shredded = Math.max(target.shredded, Math.round(target.armor * 0.7));
          target.shredTicks = Math.max(target.shredTicks, 75);
        }
      }
    }

    rt.prevHp = u.hp;
    rt.prevBarrier = u.barrier;
  }
}

/** Collision-checked step-back inside the 42×42 base (never enters buildings, skips walls, or exits map). */
export function safeSiegeStepBack(state: SiegeState, u: SiegeUnit, fromX: number, fromY: number, tiles: number): void {
  const dx = u.x - fromX;
  const dy = u.y - fromY;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-6) return;
  const nx = dx / len;
  const ny = dy / len;
  const steps = Math.max(1, Math.ceil(tiles / 0.25));
  const step = tiles / steps;
  for (let i = 0; i < steps; i++) {
    const cx = u.x + nx * step;
    const cy = u.y + ny * step;
    if (cx < 0.5 || cx > SIEGE.size - 0.5 || cy < 0.5 || cy > SIEGE.size - 0.5) break;
    const tile = Math.floor(cy) * SIEGE.size + Math.floor(cx);
    if (!u.jumper && (state.walls[tile] ?? 0) > 0) break;
    const blocked = state.buildings.some((b) => b.alive && cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h);
    if (blocked) break;
    u.x = cx;
    u.y = cy;
  }
}

/** Transfers surviving attacker Commander Ship seamlessly from FieldState into SiegeState. */
export function handoffSiegeCommander(
  siege: SiegeState,
  from: FieldShip,
  fieldRt: FieldCommanderRuntime,
  worldX: number,
  worldY: number,
  worldFace: number,
): void {
  if (!from.alive) {
    siege.commanderRuntime = null;
    return;
  }
  const spec = COMMANDER_HULL_SPECS[fieldRt.hull];
  const hpM = commanderHpMult(fieldRt.level);
  const dmgM = commanderDmgMult(fieldRt.level);
  const armM = commanderArmorMult(fieldRt.level);
  const maxHp = Math.round(spec.hp * hpM);
  const hp = Math.max(1, maxHp * (from.hp / from.maxHp));
  const range = spec.range * SIEGE_REACH;
  const idx = siege.units.length;

  const unit: SiegeUnit = {
    idx, team: 'ATTACK', ship: HULL_PROXY[fieldRt.hull], level: fieldRt.level, drop: -1,
    commander: fieldRt.hull,
    x: worldX, y: worldY, hp, maxHp, alive: true,
    speed: COMMANDER_SIEGE_SPEED * SIEGE_PACE, range,
    attackTicks: Math.max(1, Math.round(spec.every * SIEGE.tickRate)),
    hitDamage: spec.blow * spec.siegeFire * dmgM, splash: 0,
    jumper: false, prefersDefense: true, prefersShips: false, escort: false,
    wallMult: 1, healer: false, stealth: 0, struck: false,
    armor: Math.round(spec.armor * armM),
    face: worldFace, turnRate: fieldRt.hull === 'AKINCI' ? 6.0 : fieldRt.hull === 'HISAR' ? 2.2 : 4.0,
    barrier: 0, barrierMax: 0, down: 0, calm: 0, dome: 0,
    blowEffect: null, cooldown: 0,
    ...ownWay(siege, idx, range),
    aim: 0, placedFor: -1, closing: false, mends: [], ward: -1, postX: 0, postY: 0,
    placeX: Number.NaN, placeY: Number.NaN, wayX: Number.NaN, wayY: Number.NaN, wayFor: -1,
    dropX: worldX, dropY: worldY, dropTick: siege.tick, deathBlast: 0,
    ricochetPct: 0, plates: 0, runUpPct: 0, run: 0, tetherPct: 0, evadeAt: 0, dash: 0,
    avengePct: 0, grief: 0, mourned: false, struckBy: null, incoming: 0, soaking: 0, aimed: false,
    target: null, order: -1, inWay: -1,
  };
  siege.units.push(unit);

  siege.commanderRuntime = {
    hull: fieldRt.hull,
    level: fieldRt.level,
    unitIdx: idx,
    activeCd: fieldRt.activeCd,
    activeLeft: 0,
    prevHp: hp,
    prevBarrier: 0,
    hisarHits: 0,
    hisarShockCd: 0,
    activesUsed: fieldRt.activesUsed,
  };
}

const guns = (siege: SiegeState): SiegeBuilding[] => siege.buildings.filter((b) => b.alive && b.revealed && b.isDefense);
const nearestTo = (u: SiegeUnit) => (a: SiegeBuilding, c: SiegeBuilding): number => dist(u.x, u.y, a.cx, a.cy) - dist(u.x, u.y, c.cx, c.cy) || a.idx - c.idx;

/** Its blows are its own to the picture (`SiegeEvent` HIT). */
const strikes = (u: SiegeUnit): BlowFrom => ({ by: { kind: 'UNIT', idx: u.idx }, x: u.x, y: u.y });
/** `fieldMarks` over the base: the building Akıncı strikes, the guns Hisar draws, the guns Kılavuz slows (its mark first). */
function siegeMarks(siege: SiegeState, u: SiegeUnit, alone: boolean): SiegeBuilding[] | null {
  const apart = (b: SiegeBuilding): number => dist(u.x, u.y, b.cx, b.cy);
  if (u.commander === 'AKINCI') {
    const { siegeReach } = COMMANDER_HULL_SPECS.AKINCI.salvo;
    const inReach = (list: SiegeBuilding[]): SiegeBuilding | undefined => list.filter((b) => apart(b) <= siegeReach).sort(nearestTo(u))[0];
    const mark = inReach(guns(siege)) ?? inReach(siege.buildings.filter((b) => b.alive && b.revealed));
    // Alone it waits until it is closer, but for the same mark: a replay casts at this tick as a tap.
    return mark && (!alone || apart(mark) <= 6.5) ? [mark] : null;
  }
  if (u.commander === 'HISAR') {
    const near = guns(siege).filter((b) => b.locked <= 0 && apart(b) <= 7.5);
    return near.length === 0 || (alone && u.hp >= u.maxHp * 0.85) ? null : near;
  }
  const near = guns(siege).filter((b) => apart(b) <= COMMANDER_HULL_SPECS.KILAVUZ.breaker.siegeReach).sort(nearestTo(u));
  return near.length > 0 ? near : null;
}

function castOverBase(siege: SiegeState, rt: SiegeCommanderRuntime, u: SiegeUnit, marks: readonly SiegeBuilding[]): void {
  const power = commanderDmgMult(rt.level) * commanderAbilityScale(rt.level);
  rt.activeCd = HERO_ABILITY_CD_TICKS;
  rt.activesUsed++;
  if (rt.hull === 'AKINCI') {
    const mark = marks[0]!, { shots, blow } = COMMANDER_HULL_SPECS.AKINCI.salvo;
    damageBuilding(siege, mark, shots * blow * power, strikes(u));
    safeSiegeStepBack(siege, u, mark.cx, mark.cy, 1.5);
    return;
  }
  if (rt.hull === 'HISAR') {
    const { wall, siegeReach } = COMMANDER_HULL_SPECS.HISAR.aegis;
    rt.activeLeft = HISAR_AEGIS_TICKS;
    u.barrierMax = Math.round(wall * commanderHpMult(rt.level) * commanderAbilityScale(rt.level));
    u.barrier = u.barrierMax;
    u.down = 0;
    for (const b of marks) if (dist(u.x, u.y, b.cx, b.cy) <= siegeReach) b.held = { by: u.idx, until: siege.tick + HISAR_AEGIS_TICKS };
    return;
  }
  // Every gun in reach fires slower (phase 14, B3); the nearest and those round it are stopped short and struck.
  const { radius, siegeBlow, siegeSlowS } = COMMANDER_HULL_SPECS.KILAVUZ.breaker;
  const mark = marks[0]!;
  for (const b of marks) {
    b.slowed = Math.max(b.slowed, Math.round(siegeSlowS * SIEGE.tickRate));
    if (dist(mark.cx, mark.cy, b.cx, b.cy) > radius) continue;
    b.locked = Math.max(b.locked, Math.round(2.0 * SIEGE.tickRate));
    damageBuilding(siege, b, siegeBlow * power, strikes(u));
  }
}

/** Why the attacker's ability would do nothing now. NO_SHIP: none flies in this battle, or it is down. */
export type AbilityBlock = 'NO_SHIP' | 'COOLDOWN' | 'NO_TARGET';

/**
 * Whether the ability pressed now would work (phase 14, B3), null: it would. The one rule the engine casts by and the
 * button opens by; both ask it of the same state, the one before the tick, so a tap from an open button always lands and
 * one from a shut button starts no wait. `validateBattle` has no state to ask: it holds the stored taps to the same wait.
 */
export function commanderAbilityBlocked(state: BattleState, alone = false): AbilityBlock | null {
  if (state.finished) return 'NO_SHIP';
  const live = attackerShip(state);
  if (!live) return 'NO_SHIP';
  if (live.rt.activeCd > 0) return 'COOLDOWN';
  return (live.at === 'FIELD' ? fieldMarks(state.field, live.u, alone) : siegeMarks(state.siege, live.u, alone)) === null ? 'NO_TARGET' : null;
}

type Attacker =
  | { at: 'FIELD'; rt: FieldCommanderRuntime; u: FieldShip }
  | { at: 'SIEGE'; rt: SiegeCommanderRuntime; u: SiegeUnit };
/** The attacker's Commander Ship where the battle stands now, if it is up. */
function attackerShip(state: BattleState): Attacker | null {
  if (state.phase === 'FIELD') {
    const rt = state.field.commanderRuntime?.ATTACK, u = rt && state.field.ships[rt.shipIdx];
    return rt && u?.alive ? { at: 'FIELD', rt, u } : null;
  }
  const rt = state.siege.commanderRuntime, u = rt && state.siege.units[rt.unitIdx];
  return rt && u?.alive ? { at: 'SIEGE', rt, u } : null;
}

/** The ability cast; the caller has asked `commanderAbilityBlocked`. */
export function castAbility(state: BattleState, alone: boolean): void {
  const live = attackerShip(state);
  if (!live) return;
  if (live.at === 'FIELD') castOnField(state.field, live.rt, live.u, fieldMarks(state.field, live.u, alone) ?? []);
  else castOverBase(state.siege, live.rt, live.u, siegeMarks(state.siege, live.u, alone) ?? []);
}

/** The attacking Commander Ship's clocks and passives over the base (its ability: `castAbility`). */
export function stepSiegeCommander(siege: SiegeState): void {
  const rt = siege.commanderRuntime;
  if (!rt) return;
  const u = siege.units[rt.unitIdx];
  if (!u?.alive) return;

  const dmgM = commanderDmgMult(rt.level);
  const abM = commanderAbilityScale(rt.level);
  if (rt.activeCd > 0) rt.activeCd--;
  if (rt.hisarShockCd > 0) rt.hisarShockCd--;

  if (rt.hull === 'HISAR') {
    if (rt.activeLeft > 0) {
      rt.activeLeft--;
      if (u.down > 0 || u.barrier <= 0 || rt.activeLeft === 0) {
        u.barrierMax = 0;
        u.barrier = 0;
        u.down = 0;
        rt.activeLeft = 0;
      }
    } else if (u.barrierMax > 0) {
      u.barrierMax = 0;
      u.barrier = 0;
    }
    const took = (rt.prevHp - u.hp) + (rt.prevBarrier - u.barrier);
    if (took > 4 && ++rt.hisarHits >= 5 && rt.hisarShockCd <= 0) {
      rt.hisarHits = 0;
      rt.hisarShockCd = HISAR_SHOCK_CD_TICKS;
      for (const b of siege.buildings) {
        if (b.alive && b.revealed && dist(u.x, u.y, b.cx, b.cy) <= 4.2) {
          if (b.isDefense) b.slowed = Math.max(b.slowed, 60);
          damageBuilding(siege, b, COMMANDER_HULL_SPECS.HISAR.shock.siegeBlow * dmgM * abM, strikes(u));
        }
      }
    }
  } else if (rt.hull === 'KILAVUZ' && siege.tick % 30 === 0) {
    const gun = siege.buildings
      .filter((b) => b.alive && b.revealed && b.isDefense && dist(u.x, u.y, b.cx, b.cy) <= 7.0)
      .sort((a, c) => dist(u.x, u.y, a.cx, a.cy) - dist(u.x, u.y, c.cx, c.cy) || a.idx - c.idx)[0];
    if (gun) {
      gun.slowed = Math.max(gun.slowed, 45);
      // Ally-only vulnerability mark (never deals bonus solo damage when Kılavuz is alone!)
      const hasAllies = siege.units.some((o) => o.alive && o.team === u.team && o.idx !== u.idx && dist(o.x, o.y, gun.cx, gun.cy) <= 9.0);
      if (hasAllies) damageBuilding(siege, gun, COMMANDER_HULL_SPECS.KILAVUZ.breaker.siegeScan * dmgM * abM, strikes(u));
    }
  }

  rt.prevHp = u.hp;
  rt.prevBarrier = u.barrier;
}
