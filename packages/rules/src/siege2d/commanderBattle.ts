import {
  COMMANDER_HULL_SPECS,
  commanderAbilityScale,
  commanderArmorMult,
  commanderDmgMult,
  commanderHpMult,
  type CommanderHull,
} from '../base2d/commander.js';
import type { ShipType } from '../base2d/ships.js';
import { MEYDAN, SIEGE_PACE, SIEGE_REACH, armourDealt, smokeParts } from './roles.js';
import { SIEGE } from './setup.js';
import { damageBuilding } from './defenses.js';
import type { FieldPlace, FieldShip, FieldState } from './field.js';
import type { SiegeBuilding, SiegeState, SiegeTeam, SiegeUnit } from './types.js';
import { ownWay } from './ways.js';

/**
 * COMMANDER SHIP COMBAT ENGINE (Faz 1.2 — docs/komutan-gemisi-v2-plani-2026-12-28.md §3–§4).
 *
 * First-class deterministic combatant in both Meydan (48×64) and Kuşatma (42×42), carrying over
 * HP ratio and remaining active cooldown across `leaveField()`. Defender Commander runs with
 * `allowActive = false` (passive + basic weapon only, DI-02). All numbers are Pass 4 calibrated.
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
  allowActive: boolean;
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

/** Default collision-free deploy strip position for a Commander Ship when `BattlePlan.commanderPlace` is omitted. */
export function defaultCommanderPlace(hull: CommanderHull, team: SiegeTeam): FieldPlace {
  const x = hull === 'AKINCI' ? MEYDAN.width / 2 + 12 : MEYDAN.width / 2;
  const baseY = hull === 'HISAR'
    ? MEYDAN.depth - MEYDAN.deploy + 5
    : hull === 'AKINCI'
      ? MEYDAN.depth - MEYDAN.deploy + 11
      : MEYDAN.depth - MEYDAN.deploy + 14;
  return { x, y: team === 'ATTACK' ? baseY : MEYDAN.depth - baseY };
}

/** Validates an explicit attacker `BattlePlan.commanderPlace` inside the attacker deploy strip. */
export function commanderPlaceFits(place: FieldPlace): boolean {
  if (!Number.isFinite(place.x) || !Number.isFinite(place.y)) return false;
  const r = 1.25;
  return place.x >= r && place.x <= MEYDAN.width - r
    && place.y >= MEYDAN.depth - MEYDAN.deploy + r && place.y <= MEYDAN.depth - r;
}

/** Appends a first-class Commander Ship (`commander: hull`, `fleetIdx: -1`) into `FieldState`. */
export function injectFieldCommander(
  state: FieldState,
  team: SiegeTeam,
  cmdr: BattleCommander,
  place: FieldPlace | undefined,
  allowActive: boolean,
): FieldCommanderRuntime {
  const spec = COMMANDER_HULL_SPECS[cmdr.hull];
  const hpM = commanderHpMult(cmdr.level);
  const dmgM = commanderDmgMult(cmdr.level);
  const armM = commanderArmorMult(cmdr.level);
  const maxHp = Math.round(spec.hp * hpM);
  const blow = spec.blow * dmgM;
  const armor = Math.round(spec.armor * armM);
  const attackTicks = Math.max(1, Math.round(spec.every * MEYDAN.tickRate));
  const at = place ?? defaultCommanderPlace(cmdr.hull, team);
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
    allowActive,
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

function castFieldActive(state: FieldState, rt: FieldCommanderRuntime, u: FieldShip, foes: readonly FieldShip[], manual: boolean): void {
  const hpM = commanderHpMult(rt.level);
  const dmgM = commanderDmgMult(rt.level);
  const abM = commanderAbilityScale(rt.level);

  if (rt.hull === 'AKINCI') {
    const visible = foes.filter((f) => fieldSees(state, u, f) && dist(u.x, u.sy, f.x, f.sy) <= 15);
    const mark = visible.sort((a, b) => {
      const score = (x: FieldShip): number => (x.armor <= 3 && x.commander !== undefined ? -150 : 0) + (x.armor <= 3 ? -40 : 0) + dist(u.x, u.sy, x.x, x.sy);
      return score(a) - score(b) || a.localId - b.localId;
    })[0];
    if (!mark) return;
    rt.activeCd = HERO_ABILITY_CD_TICKS;
    rt.activesUsed++;
    let tot = 4 * armourDealt(62 * dmgM * abM, Math.max(0, mark.armor - mark.shredded));
    if (mark.barrier > 0 && mark.down === 0) {
      const abs = Math.min(mark.barrier, tot);
      mark.barrier -= abs;
      tot -= abs;
      if (mark.barrier <= 0) { mark.barrier = 0; mark.down = Math.round(3.8 * MEYDAN.tickRate); }
    }
    mark.hp = Math.max(0, mark.hp - tot);
    if (mark.hp <= 0) mark.alive = false;
    const d = Math.max(0.1, dist(u.x, u.sy, mark.x, mark.sy));
    u.x = snap(Math.max(1, Math.min(MEYDAN.width - 1, u.x + ((u.x - mark.x) / d) * 1.5)));
    u.sy = snap(Math.max(-MID_Y + 1, Math.min(MID_Y - 1, u.sy + ((u.sy - mark.sy) / d) * 1.5)));
    u.y = MID_Y + u.sy;
    return;
  }

  if (rt.hull === 'HISAR') {
    const readyAuto = foes.some((f) => dist(u.x, u.sy, f.x, f.sy) <= 10.5) && u.hp < u.maxHp * 0.85;
    if (!manual && !readyAuto) return;
    rt.activeCd = HERO_ABILITY_CD_TICKS;
    rt.activeLeft = HISAR_AEGIS_TICKS;
    rt.activesUsed++;
    const wall = Math.round(420 * hpM * abM);
    u.barrierMax = wall;
    u.barrier = wall;
    u.down = 0;
    for (const f of foes) {
      if (dist(u.x, u.sy, f.x, f.sy) <= 8.5 && f.heal === 0) f.target = u.idx;
    }
    return;
  }

  // KILAVUZ
  const heavy = foes
    .filter((f) => fieldSees(state, u, f) && dist(u.x, u.sy, f.x, f.sy) <= 17.5 && (f.barrierMax > 0 || f.armor >= 5))
    .sort((a, b) => ((a.commander !== undefined ? -10 : 0) + dist(u.x, u.sy, a.x, a.sy)) - ((b.commander !== undefined ? -10 : 0) + dist(u.x, u.sy, b.x, b.sy)) || a.localId - b.localId)[0];
  const anchor = heavy ?? (manual ? foes.filter((f) => fieldSees(state, u, f)).sort((a, b) => dist(u.x, u.sy, a.x, a.sy) - dist(u.x, u.sy, b.x, b.sy))[0] : undefined);
  if (!anchor) return;
  rt.activeCd = HERO_ABILITY_CD_TICKS;
  rt.activesUsed++;
  for (const f of foes) {
    if (dist(anchor.x, anchor.sy, f.x, f.sy) > 3.8) continue;
    if (f.barrier > 0) {
      f.barrier *= 0.25;
      f.calm = 0;
      if (f.barrier < 20) { f.barrier = 0; f.down = Math.round(3.8 * MEYDAN.tickRate); }
    }
    if (f.armor >= 5) {
      f.shredded = f.armor;
      f.shredTicks = Math.max(f.shredTicks, 120);
    }
    if (f.alive && f.speed <= 2.3 && !rt.slowedFoes.has(f.idx)) {
      rt.slowedFoes.set(f.idx, { until: state.tick + 105, origSpeed: f.speed });
      f.speed *= 0.60;
    }
  }
}

/** Steps all Commander Ships' physical passives and attacker manual/auto active ability on `FieldState`. */
export function stepFieldCommanders(state: FieldState, triggerAttackActive: boolean, autoCommander: boolean): void {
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
    if (foes.length === 0) continue;

    if (rt.activeCd > 0) rt.activeCd--;
    if (rt.hisarShockCd > 0) rt.hisarShockCd--;

    if (rt.hull === 'AKINCI') {
      if (rt.akinciHold > 0) { rt.akinciHold--; u.speed = 2.0; } else u.speed = rt.baseSpeed;
      if (u.focus.length === 0 && state.tick % 10 === 0) {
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
            f.hp = Math.max(0, f.hp - armourDealt(55 * dmgM * abM, Math.max(0, f.armor - f.shredded)));
            if (f.hp <= 0) { f.alive = false; continue; }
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
          target.barrier = Math.max(0, target.barrier - 38 * dmgM * abM);
          if (target.barrier === 0 && target.down === 0) target.down = Math.round(3.8 * MEYDAN.tickRate);
        }
        if (target.armor >= 5) {
          target.shredded = Math.max(target.shredded, Math.round(target.armor * 0.7));
          target.shredTicks = Math.max(target.shredTicks, 75);
        }
      }
    }

    // Active ability: ONLY for ATTACK (Defender is always passive-only, DI-02)
    if (rt.allowActive && team === 'ATTACK' && rt.activeCd <= 0) {
      if (triggerAttackActive) castFieldActive(state, rt, u, foes, true);
      else if (autoCommander) castFieldActive(state, rt, u, foes, false);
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
    speed: spec.speed * SIEGE_PACE, range,
    attackTicks: Math.max(1, Math.round(spec.every * SIEGE.tickRate)),
    hitDamage: spec.blow * dmgM, splash: 0,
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
    avengePct: 0, grief: 0, mourned: false, hop: null, sentBack: null, swept: null,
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

function castSiegeActive(siege: SiegeState, rt: SiegeCommanderRuntime, u: SiegeUnit, manual: boolean): void {
  const hpM = commanderHpMult(rt.level);
  const dmgM = commanderDmgMult(rt.level);
  const abM = commanderAbilityScale(rt.level);
  const revGuns = siege.buildings.filter((b) => b.alive && b.revealed && b.isDefense);
  const revAny = siege.buildings.filter((b) => b.alive && b.revealed);

  if (rt.hull === 'AKINCI') {
    const tgt: SiegeBuilding | undefined = revGuns.sort((a, c) => dist(u.x, u.y, a.cx, a.cy) - dist(u.x, u.y, c.cx, c.cy) || a.idx - c.idx)[0]
      ?? revAny.sort((a, c) => dist(u.x, u.y, a.cx, a.cy) - dist(u.x, u.y, c.cx, c.cy) || a.idx - c.idx)[0];
    if (!tgt || (!manual && dist(u.x, u.y, tgt.cx, tgt.cy) > 6.5)) return;
    if (dist(u.x, u.y, tgt.cx, tgt.cy) > 10) return;
    rt.activeCd = HERO_ABILITY_CD_TICKS;
    rt.activesUsed++;
    damageBuilding(siege, tgt, 4 * 62 * dmgM * abM);
    safeSiegeStepBack(siege, u, tgt.cx, tgt.cy, 1.5);
    return;
  }

  if (rt.hull === 'HISAR') {
    const nearGuns = revGuns.filter((b) => dist(u.x, u.y, b.cx, b.cy) <= 7.5);
    if (!manual && (nearGuns.length === 0 || u.hp >= u.maxHp * 0.85)) return;
    rt.activeCd = HERO_ABILITY_CD_TICKS;
    rt.activeLeft = HISAR_AEGIS_TICKS;
    rt.activesUsed++;
    const wall = Math.round(420 * hpM * abM);
    u.barrierMax = wall;
    u.barrier = wall;
    u.down = 0;
    for (const b of nearGuns) {
      if (dist(u.x, u.y, b.cx, b.cy) <= 5.5) b.held = { by: u.idx, until: siege.tick + HISAR_AEGIS_TICKS };
    }
    return;
  }

  // KILAVUZ
  const anchor = revGuns
    .filter((b) => dist(u.x, u.y, b.cx, b.cy) <= 7.5)
    .sort((a, c) => dist(u.x, u.y, a.cx, a.cy) - dist(u.x, u.y, c.cx, c.cy) || a.idx - c.idx)[0];
  if (!anchor) return;
  rt.activeCd = HERO_ABILITY_CD_TICKS;
  rt.activesUsed++;
  for (const b of revGuns) {
    if (dist(anchor.cx, anchor.cy, b.cx, b.cy) <= 3.8) {
      b.locked = Math.max(b.locked, Math.round(2.0 * SIEGE.tickRate));
      damageBuilding(siege, b, 65 * dmgM * abM);
    }
  }
}

/** Steps the attacking Commander Ship's real `SiegeBuilding` passives and active ability in Phase 2 (Kuşatma). */
export function stepSiegeCommander(siege: SiegeState, triggerAttackActive: boolean, autoCommander: boolean): void {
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
          damageBuilding(siege, b, 45 * dmgM * abM);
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
      if (hasAllies) damageBuilding(siege, gun, 32 * dmgM * abM);
    }
  }

  if (rt.activeCd <= 0) {
    if (triggerAttackActive) castSiegeActive(siege, rt, u, true);
    else if (autoCommander) castSiegeActive(siege, rt, u, false);
  }

  rt.prevHp = u.hp;
  rt.prevBarrier = u.barrier;
}
