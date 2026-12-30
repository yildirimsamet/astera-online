import type { ShipType } from '../src/base2d/ships.js';
import {
  MEYDAN, PRESS_LET_GO, createField, stepField,
  type FieldShip, type FieldState, type FleetShip, type Formation,
} from '../src/siege2d/index.js';
import { DOME, KITE_WALL, PULSE, WELL } from '../src/siege2d/roles.js';
import { domeInWay, span } from '../src/siege2d/mind/board.js';
import { coverValue } from '../src/siege2d/mind/commander.js';
import { homeLine } from './homeLine.js';

/**
 * THE FLEET MIND'S YARDSTICK (docs/savas-zekasi-plani-2026-12-16.md §3). Every ship is watched doing its own job and
 * every side is watched playing as a team, tick by tick, over a fixed set of battles. The gates in
 * `siege2d-fleet-craft.test.ts` hold these numbers to the plan's targets; the plan's baseline came from here.
 */
export type Comp = Partial<Record<ShipType, number>>;
export const fleetOf = (comp: Comp): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ShipType, level: 1, hpLost: 0 })));

/** Five line-ups that together field all thirteen ships, each several times. */
export const METRIC_COMPS: readonly [string, Comp][] = [
  ['early', { SWARM: 3, BULWARK: 2, SNIPER: 3, SHIELD: 1, REPAIR: 2, SHREDDER: 1 }],
  ['mid', { SHIELD: 2, HUNTER: 2, BOMBER: 2, REPAIR: 2, EMP: 1, GUARDIAN: 1, SNIPER: 2 }],
  ['late', { BULWARK: 1, SHIELD: 2, ASSASSIN: 2, HUNTER: 2, LANCER: 2, VORTEX: 1, BOMBER: 1, GUARDIAN: 2, REPAIR: 2, EMP: 1, SHREDDER: 1 }],
  ['swarm', { SWARM: 8, SHREDDER: 2, REPAIR: 1, GUARDIAN: 1 }],
  ['artillery', { SHIELD: 3, SNIPER: 4, LANCER: 2, REPAIR: 2, GUARDIAN: 1, VORTEX: 1 }],
];
export const METRIC_FORMATIONS: readonly Formation[] = ['STANDARD', 'PINCER'];

export function metricBattles(seeds: readonly number[] = [1]): (() => FieldState)[] {
  const out: (() => FieldState)[] = [];
  for (const seed of seeds) for (const [, ac] of METRIC_COMPS) for (const [, dc] of METRIC_COMPS) for (const af of METRIC_FORMATIONS) for (const df of METRIC_FORMATIONS) {
    out.push(() => {
      const a = fleetOf(ac);
      return createField({ seed, attack: { fleet: a, places: homeLine(a, af) }, defence: { fleet: fleetOf(dc), formation: df } });
    });
  }
  return out;
}

/** A share: hits over tries (NaN when nothing was tried). */
interface Share { hit: number; of: number }
const share = (): Share => ({ hit: 0, of: 0 });
const add = (s: Share, yes: boolean): void => { s.of++; if (yes) s.hit++; };
export const pct = (s: Share): number => (s.of === 0 ? Number.NaN : (100 * s.hit) / s.of);

interface PerShip {
  seconds: number; noseFlips: number; targetSwitches: number; sideFlips: number; shots: number; wasted: number;
  /** What a player sees as shaking: the nose swings ≥ `SHAKE_SWING` one way, then back, within `SHAKE_TICKS` of the last swing back. */
  noseShakes: number;
  /** Indecision: target A → B → A again within `PING_PONG_TICKS`, A alive and in sight all along. */
  pingPongs: number;
  /** What a player sees as swaying: the ship moves ≥ `SWAY` across the field one way, then back, within `SHAKE_TICKS` of the last move back. */
  sways: number;
}
const perShip = (): PerShip => ({ seconds: 0, noseFlips: 0, targetSwitches: 0, sideFlips: 0, shots: 0, wasted: 0, noseShakes: 0, pingPongs: 0, sways: 0 });
export const SHAKE_SWING = (3 * Math.PI) / 180;
export const SHAKE_TICKS = Math.round(0.75 * MEYDAN.tickRate);
/** A sideways move a player sees: a quarter of a tile (about 2 px on a 350 px phone, a sixth of a drone). */
export const SWAY = 0.25;
export const PING_PONG_TICKS = 2 * MEYDAN.tickRate;

export interface FleetMetrics {
  battles: number;
  seconds: number;
  ships: Partial<Record<ShipType, PerShip>>;
  /** REPAIR: ≥2 menders and ≥2 allies hurt below 90 %, all menders on one patient (owner 2026-12-17: the school of fish). */
  healHerd: Share;
  /** REPAIR: a mender's patient changes, per mender-minute (patient death excluded). */
  healSwitches: number; healMinutes: number;
  /** REPAIR: mend shown in HEAL events vs mend that landed. */
  healShown: number; healLanded: number;
  /** REPAIR: a hurt ally (< 90 %) exists and the mender has not mended for over 2 s. */
  healIdle: Share;
  /**
   * GUARDIAN: an ally is under fire and one under fire stands under the Guardian's dome (`DOME.radius`, centre to
   * centre). "Under fire" is fire aimed at the ally: the dome takes it, the fire is still aimed there (the job done, not missed).
   */
  guardCover: Share;
  /** GUARDIAN: an ally that does not taunt (no tank) is under fire and one of those stands under the Guardian's dome. */
  guardCoverSoft: Share;
  /**
   * GUARDIAN in the fight (its group has met the foe), every tick: the worth under its dome (`coverValue`, ships under
   * another Guardian's dome left out) and the most a post beside one of its side's ships could hold (owner 2026-12-17: B)
   * — a post it can stand at, as its commander weighs them (mind/commander.ts `guard`): in the field, clear of every hull.
   */
  guardValue: number; guardValueBest: number;
  /** GUARDIAN in the fight: its post (the ward it is set by) changes while the old ward lives, per Guardian-minute. */
  wardSwitches: number; guardMinutes: number;
  /** SHIELD (team): long-gun shots at a side that fields a live Shield, stopped by a barrier. */
  barrierStops: Share;
  /** SWARM: hits on armour ≥ 5 (its blow sinks to the floor), while a softer foe is on the field. */
  swarmOnArmour: Share;
  /** HUNTER: hits on light ships (armour ≤ 1, no taunt), while one is on the field. Only its own picks (owner 2026-12-17,
   *  question 1): a hit a taunt drew onto a tank or on a diver its commander sent it at (peel) is the field's rule or a
   *  team job, not a miss. */
  hunterOnLight: Share;
  /** ASSASSIN: hits on the back line (KITE / SUPPORT), while one is on the field. */
  assassinOnBack: Share;
  /** SNIPER: shots stopped by a barrier. */
  sniperBlocked: Share;
  /** LANCER: ships run through per lance. */
  lanceThrough: number; lances: number;
  /** BOMBER: foes hit per burst; bursts hitting none. A shell a dome stopped is not counted in either (`burstDomed`): the
   *  dome took it, as a barrier takes a bolt. */
  burstHits: number; bursts: number; burstEmpty: number; burstDomed: number;
  /** EMP: foes newly jammed per pulse; foes already jammed. */
  pulseNew: number; pulseOld: number; pulses: number;
  /** VORTEX: foes inside a well as it opens. */
  wellIn: number; wells: number;
  /**
   * SHREDDER: a shred that cracks some armour ≥ 5, while such a foe stands unbroken on the field and no dome is between
   * (owner 2026-12-17, question 3: with every armoured foe cracked, or under a dome a shred cannot pass, there is nothing
   * to strip). Only its own picks, as the Hunter's: not a shot a taunt drew, nor one at a foe pressing it at close
   * quarters (a kiting gun turns on its threat, field.ts `PRESS_LET_GO`).
   */
  shredOnArmour: Share;
  /** TEAM: a ship that dies with no ally within LONELY tiles: not its side's last ship (it has none left) and not a
   *  flanker (its job takes it round the foe, plan §5.5). */
  lonelyDeaths: Share;
  /** TEAM: a back-line ship under close attack by a diver while its side has a fighter, and a fighter on that diver. */
  peel: Share;
  /** TEAM: a back-line ship (KITE / SUPPORT) nearer the foe than every one of its side's front ships. */
  backExposed: Share;
  /** Battles each side won (for balance watching, not a gate). */
  wins: { ATTACK: number; DEFENSE: number; draw: number };
}

const gap = (a: FieldShip, b: FieldShip): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) - a.radius - b.radius;
const centre = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
const wrap = (d: number): number => { let x = d; while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return x; };
const isBack = (u: FieldShip): boolean => u.move === 'KITE' || u.move === 'SUPPORT';
const isFront = (u: FieldShip): boolean => u.move === 'CHARGE' || u.move === 'ESCORT';
const effArmour = (u: FieldShip): number => Math.max(0, u.armor - u.shredded);
const isLight = (u: FieldShip): boolean => u.armor <= 1 && !u.taunts;
/** A death with no ally this close (centre to centre) is a lonely death. */
const LONELY = 8;

export function measure(battles: readonly (() => FieldState)[]): FleetMetrics {
  const m: FleetMetrics = {
    battles: battles.length, seconds: 0, ships: {},
    healHerd: share(), healSwitches: 0, healMinutes: 0, healShown: 0, healLanded: 0, healIdle: share(),
    guardCover: share(), guardCoverSoft: share(), guardValue: 0, guardValueBest: 0, wardSwitches: 0, guardMinutes: 0, barrierStops: share(), swarmOnArmour: share(), hunterOnLight: share(), assassinOnBack: share(),
    sniperBlocked: share(), lanceThrough: 0, lances: 0, burstHits: 0, bursts: 0, burstEmpty: 0, burstDomed: 0,
    pulseNew: 0, pulseOld: 0, pulses: 0, wellIn: 0, wells: 0, shredOnArmour: share(), backExposed: share(),
    lonelyDeaths: share(), peel: share(),
    wins: { ATTACK: 0, DEFENSE: 0, draw: 0 },
  };
  const T = MEYDAN.tickRate;
  for (const make of battles) {
    const s = make();
    const n = s.ships.length;
    const lastFace = new Float64Array(n), lastTurn = new Int8Array(n), lastSide = new Int8Array(n), lastX = new Float64Array(n);
    const lastTarget = new Int32Array(n).fill(-2), lastMend = new Int32Array(n), lastWard = new Int32Array(n).fill(-1);
    const swingDir = new Int8Array(n), swing = new Float64Array(n), lastSwing = new Float64Array(n), lastBack = new Int32Array(n).fill(-1e6);
    const swayDir = new Int8Array(n), sway = new Float64Array(n), lastSway = new Float64Array(n), lastSwayBack = new Int32Array(n).fill(-1e6);
    const prevTarget = new Int32Array(n).fill(-1), switchedAt = new Int32Array(n).fill(-1e6);
    const died = new Int32Array(n).fill(0x7fffffff);
    const landing: { by: number; to: number; land: number }[] = [];
    for (const u of s.ships) { lastFace[u.idx] = u.face; lastX[u.idx] = u.x; }
    while (!s.finished && s.tick < MEYDAN.maxSeconds * T) {
      const hpBefore = s.ships.map((u) => u.hp);
      const jamBefore = s.ships.map((u) => u.jammed);
      const shredBefore = s.ships.map((u) => u.shredded);
      const shellsBefore = [...s.shells];
      stepField(s);
      const now = s.tick;
      const burstBy = new Map<number, number>(), hitsBy = new Map<number, number>();
      const domed = new Set(shellsBefore.filter((x) => x.dome >= 0 && !s.shells.includes(x)).map((x) => x.by));
      const blockedBy = new Set<number>();
      for (const e of s.events) if (e.kind === 'BLOCK') blockedBy.add(e.by);
      const healTo = new Map<number, number>();
      const shredBy = new Map<number, { armoured: boolean; mark: number }>();
      for (const e of s.events) {
        const by = 'by' in e ? s.ships[e.by] : undefined;
        switch (e.kind) {
          case 'DOWN': died[e.to] = now; break;
          case 'SHOT': {
            landing.push({ by: e.by, to: e.to, land: now + e.flight });
            const to = s.ships[e.to]!;
            if (by && by.range >= 12 && by.hitDamage > 0) {
              const guarded = s.ships.some((o) => o.alive && o.team === to.team && o.barrierMax > 0);
              if (guarded) add(m.barrierStops, blockedBy.has(e.by));
            }
            if (by?.ship === 'SNIPER') add(m.sniperBlocked, blockedBy.has(e.by));
            break;
          }
          case 'HIT': {
            const to = s.ships[e.to]!;
            if (!by) break;
            hitsBy.set(e.by, (hitsBy.get(e.by) ?? 0) + 1);
            // each job is judged only when the right prey is on the field
            const prey = s.ships.filter((o) => o.alive && o.team !== by.team && o.stealth === 0);
            if (by.ship === 'SWARM' && prey.some((o) => effArmour(o) < 5)) add(m.swarmOnArmour, effArmour(to) >= 5);
            if (by.ship === 'HUNTER' && prey.some(isLight) && by.drawnOff < 0 && by.peel !== to.idx) add(m.hunterOnLight, isLight(to));
            if (by.ship === 'ASSASSIN' && prey.some(isBack)) add(m.assassinOnBack, isBack(to));
            break;
          }
          case 'HEAL': m.healShown += e.amount; healTo.set(e.to, (healTo.get(e.to) ?? 0) + e.amount); lastMend[e.by] = now; break;
          case 'LANCE': m.lances++; m.lanceThrough += e.through.length; break;
          case 'BURST': if (domed.has(e.by)) m.burstDomed++; else { burstBy.set(e.by, (burstBy.get(e.by) ?? 0) + 1); m.bursts++; } break;
          case 'PULSE': {
            m.pulses++;
            for (const o of s.ships) if (o.alive && by && o.team !== by.team && centre(o, e) <= PULSE.radius) {
              if (jamBefore[o.idx] === 0) m.pulseNew++; else m.pulseOld++;
            }
            break;
          }
          case 'WELL': {
            m.wells++;
            for (const o of s.ships) if (o.alive && by && o.team !== by.team && centre(o, e) <= WELL.radius) m.wellIn++;
            break;
          }
          case 'SHRED': shredBy.set(e.by, { armoured: (shredBy.get(e.by)?.armoured ?? false) || s.ships[e.to]!.armor >= 5, mark: s.ships[e.by]!.target }); break;
          default: break;
        }
      }
      for (const [by, k] of burstBy) {
        const hits = hitsBy.get(by) ?? 0;
        m.burstHits += hits;
        if (hits === 0) m.burstEmpty += k;
      }
      for (const [by, { armoured, mark }] of shredBy) {
        const u = s.ships[by]!;
        const pressing = s.ships[mark];
        if (u.drawnOff >= 0 || (pressing?.alive && gap(u, pressing) < u.near * PRESS_LET_GO)) continue;
        const domes = s.ships.filter((o) => o.alive && o.team !== u.team && o.dome > 0);
        if (s.ships.some((o) => o.alive && o.team !== u.team && o.armor >= 5 && shredBefore[o.idx] === 0 && !domeInWay(u, o, domes))) add(m.shredOnArmour, armoured);
      }
      for (const e of s.events) if (e.kind === 'DOWN') {
        const d = s.ships[e.to]!;
        // nobody that fights is left to stand by it: a Guardian with menders only flies out alone (owner 2026-12-23)
        if (d.move === 'FLANK' || !s.ships.some((o) => o.alive && o !== d && o.team === d.team && o.heal === 0)) continue;
        add(m.lonelyDeaths, !s.ships.some((o) => o.alive && o !== d && o.team === d.team && centre(o, d) <= LONELY));
      }
      for (const [to, amt] of healTo) m.healLanded += Math.min(amt, Math.max(0, s.ships[to]!.hp - hpBefore[to]!));
      for (let i = landing.length - 1; i >= 0; i--) {
        const l = landing[i]!;
        if (l.land > now) continue;
        const ps = (m.ships[s.ships[l.by]!.ship] ??= perShip());
        ps.shots++;
        if (died[l.to]! < l.land) ps.wasted++;
        landing.splice(i, 1);
      }

      for (const team of ['ATTACK', 'DEFENSE'] as const) {
        const mine = s.ships.filter((u) => u.alive && u.team === team);
        const foes = s.ships.filter((u) => u.alive && u.team !== team);
        // menders
        const menders = mine.filter((u) => u.heal > 0);
        const hurt = mine.filter((u) => u.heal === 0 && u.hp < 0.9 * u.maxHp);
        if (menders.length >= 2 && hurt.length >= 2) add(m.healHerd, new Set(menders.map((h) => h.target)).size === 1);
        for (const h of menders) {
          m.healMinutes += 1 / T / 60;
          const was = lastTarget[h.idx]!;
          // leaving a patient made whole is the job done; leaving one still hurt is a change of mind
          const left = was >= 0 ? s.ships[was] : undefined;
          if (left?.alive && was !== h.target && left.team === team && left.hp < left.maxHp - 1e-6) m.healSwitches++;
          const needs = mine.some((o) => o.heal === 0 && o.hp < 0.9 * o.maxHp);
          if (needs) add(m.healIdle, now - lastMend[h.idx]! > 2 * T);
          else lastMend[h.idx] = now;
        }
        // guardians
        const underFire = new Set<number>();
        for (const f of foes) {
          const t = f.target >= 0 ? s.ships[f.target] : undefined;
          if (!t?.alive || t.team !== team || f.hitDamage <= 0 || gap(f, t) > f.range + 0.5) continue;
          if (t.ship !== 'GUARDIAN') underFire.add(t.idx);
          else if (f.drawnOff >= 0 && s.ships[f.drawnOff]!.alive) underFire.add(f.drawnOff);
        }
        const softUnderFire = [...underFire].filter((i) => !s.ships[i]!.taunts);
        const guardians = mine.filter((u) => u.ship === 'GUARDIAN');
        const under = (g: FieldShip, i: number): boolean => centre(g, s.ships[i]!) <= DOME.radius;
        for (const g of guardians) {
          if (underFire.size > 0) add(m.guardCover, [...underFire].some((i) => under(g, i)));
          if (softUnderFire.length > 0) add(m.guardCoverSoft, softUnderFire.some((i) => under(g, i)));
          // a Guardian takes a post once its group meets the foe (mind/commander.ts); until then it marches
          if (s.groups[g.group]?.engaged === false) continue;
          // what its dome holds against the most a post beside one of its side's ships could (another's dome left out)
          const free = mine.filter((o) => o.move !== 'ESCORT' && !guardians.some((x) => x !== g && under(x, o.idx)));
          const held = (x: number, sy: number): number => free.reduce((sum, o) => (span(o.x - x, o.sy - sy) <= DOME.radius ? sum + coverValue(o) : sum), 0);
          const clear = (x: number, sy: number): boolean => x >= g.radius && x <= MEYDAN.width - g.radius
            && Math.abs(sy) <= MEYDAN.depth / 2 - g.radius - KITE_WALL && mine.every((v) => v === g || span(v.x - x, v.sy - sy) >= v.radius + g.radius);
          let best = 0;
          for (const o of free) {
            const reach = o.radius + g.radius + 0.6;
            for (let k = 0; k < 8; k++) {
              const x = o.x + Math.cos((k * Math.PI) / 4) * reach, sy = o.sy + Math.sin((k * Math.PI) / 4) * reach;
              if (clear(x, sy)) best = Math.max(best, held(x, sy));
            }
          }
          m.guardValue += Math.min(best, held(g.x, g.sy));
          m.guardValueBest += best;
          m.guardMinutes += 1 / T / 60;
          const was = lastWard[g.idx]!;
          if (was !== g.ward && was >= 0 && s.ships[was]!.alive) m.wardSwitches++;
          lastWard[g.idx] = g.ward;
        }
        // peel: a back-line ship hit at close quarters by a diver, and some fighter of its side on that diver
        for (const b of mine.filter(isBack)) {
          const divers = foes.filter((f) => f.target === b.idx && f.hitDamage > 0 && f.range <= 7 && gap(f, b) <= f.range + 0.5);
          // only while the side still has a fighter to send
          if (divers.length === 0 || !mine.some((o) => o.hitDamage > 0 && !isBack(o))) continue;
          add(m.peel, mine.some((o) => o.hitDamage > 0 && !isBack(o) && divers.some((f) => f.idx === o.target)));
        }
        // the back line behind the front
        const front = mine.filter(isFront);
        if (front.length > 0 && foes.length > 0) {
          const nearestFoe = (u: FieldShip): number => Math.min(...foes.map((o) => gap(u, o)));
          const frontBest = Math.min(...front.map(nearestFoe));
          for (const b of mine.filter(isBack)) add(m.backExposed, nearestFoe(b) < frontBest - 0.5);
        }
      }

      for (const u of s.ships) {
        if (!u.alive) continue;
        const ps = (m.ships[u.ship] ??= perShip());
        ps.seconds += 1 / T;
        const d = wrap(u.face - lastFace[u.idx]!);
        const turn = Math.abs(d) > 1e-4 ? Math.sign(d) : 0;
        if (turn !== 0 && lastTurn[u.idx] !== 0 && turn !== lastTurn[u.idx]) ps.noseFlips++;
        if (turn !== 0) lastTurn[u.idx] = turn;
        if (turn !== 0) {
          if (turn === swingDir[u.idx]) swing[u.idx]! += Math.abs(d);
          else { lastSwing[u.idx] = swing[u.idx]!; swing[u.idx] = Math.abs(d); swingDir[u.idx] = turn; }
          // a swing back has just grown to a visible size after a visible swing the other way
          if (lastSwing[u.idx]! >= SHAKE_SWING && swing[u.idx]! >= SHAKE_SWING && swing[u.idx]! - Math.abs(d) < SHAKE_SWING) {
            if (now - lastBack[u.idx]! <= SHAKE_TICKS) ps.noseShakes++;
            lastBack[u.idx] = now;
          }
        }
        lastFace[u.idx] = u.face;
        const dx = u.x - lastX[u.idx]!;
        const side = Math.abs(dx) > 0.01 ? Math.sign(dx) : 0;
        if (side !== 0 && lastSide[u.idx] !== 0 && side !== lastSide[u.idx]) ps.sideFlips++;
        if (side !== 0) lastSide[u.idx] = side;
        const way = Math.abs(dx) > 1e-4 ? Math.sign(dx) : 0;
        if (way !== 0) {
          if (way === swayDir[u.idx]) sway[u.idx]! += Math.abs(dx);
          else { lastSway[u.idx] = sway[u.idx]!; sway[u.idx] = Math.abs(dx); swayDir[u.idx] = way; }
          if (lastSway[u.idx]! >= SWAY && sway[u.idx]! >= SWAY && sway[u.idx]! - Math.abs(dx) < SWAY) {
            if (now - lastSwayBack[u.idx]! <= SHAKE_TICKS) ps.sways++;
            lastSwayBack[u.idx] = now;
          }
        }
        lastX[u.idx] = u.x;
        // a ship's decision is the ship it means to strike: a taunt that draws its fire is a rule of the field applied
        // after the decision (plan §5.3), not a change of mind
        const meant = u.drawnOff >= 0 ? u.drawnOff : u.target;
        const was = lastTarget[u.idx]!;
        const old = was >= 0 ? s.ships[was] : undefined;
        // leaving a target the ledger already finishes (shots in flight and being aimed) is the mind saving its fire
        // (Zero-K), not a doubt
        const doomed = old !== undefined && old.hp + (old.down === 0 ? old.barrier : 0) <= (old.incomingDmg + old.aimedDmg) * 0.95;
        // a Shredder leaving a mark its shred has cracked is its job there done (owner 2026-12-17, question 2): it strips
        // the next, and comes back once the crack fades
        const done = u.shredAmount > 0 && old !== undefined && old.shredded > 0;
        if (was !== -2 && was !== meant && u.heal === 0 && old?.alive && old.stealth === 0 && !doomed && !done) ps.targetSwitches++;
        if (was !== -2 && was !== meant && u.heal === 0 && !done) {
          const back = meant >= 0 ? s.ships[meant] : undefined;
          // a side's last two ships: it strikes the one it can harm now, the Guardian or, its dome down, the mender (owner 2026-12-23)
          const lastTwo = s.ships.filter((o) => o.alive && o.team !== u.team).length <= 2;
          if (meant === prevTarget[u.idx] && now - switchedAt[u.idx]! <= PING_PONG_TICKS && back?.alive && back.stealth === 0 && !lastTwo) ps.pingPongs++;
          prevTarget[u.idx] = was;
          switchedAt[u.idx] = now;
        }
        lastTarget[u.idx] = meant;
      }
    }
    m.seconds += s.tick / T;
    if (s.winner === 'ATTACK') m.wins.ATTACK++; else if (s.winner === 'DEFENSE') m.wins.DEFENSE++; else m.wins.draw++;
  }
  return m;
}

const f1 = (v: number): string => (Number.isNaN(v) ? '—' : v.toFixed(1));

export function formatMetrics(m: FleetMetrics): string {
  const rows: string[] = [];
  rows.push(`battles ${String(m.battles)}, avg ${f1(m.seconds / m.battles)} s, wins A/D/draw ${String(m.wins.ATTACK)}/${String(m.wins.DEFENSE)}/${String(m.wins.draw)}`);
  rows.push('ship      nose/min  target/min  side/min  wasted%  shake/min  pingpong/min  sway/min');
  for (const [ship, p] of Object.entries(m.ships)) {
    const min = p.seconds / 60;
    rows.push(`${ship.padEnd(9)} ${f1(p.noseFlips / min).padStart(8)} ${f1(p.targetSwitches / min).padStart(11)} ${f1(p.sideFlips / min).padStart(9)} ${f1(p.shots ? (100 * p.wasted) / p.shots : Number.NaN).padStart(8)} ${f1(p.noseShakes / min).padStart(10)} ${f1(p.pingPongs / min).padStart(13)} ${f1(p.sways / min).padStart(9)}`);
  }
  rows.push(`REPAIR   herd ${f1(pct(m.healHerd))}%  switches ${f1(m.healSwitches / Math.max(1e-9, m.healMinutes))}/min  overheal ${f1(100 * (1 - m.healLanded / Math.max(1e-9, m.healShown)))}%  idle-while-hurt ${f1(pct(m.healIdle))}%`);
  rows.push(`GUARDIAN cover ${f1(pct(m.guardCover))}%  cover of non-tanks ${f1(pct(m.guardCoverSoft))}%  worth held ${f1((100 * m.guardValue) / Math.max(1e-9, m.guardValueBest))}%  post switches ${f1(m.wardSwitches / Math.max(1e-9, m.guardMinutes))}/min`);
  rows.push(`SHIELD   long shots stopped ${f1(pct(m.barrierStops))}%`);
  rows.push(`SWARM    hits on armour≥5 ${f1(pct(m.swarmOnArmour))}%`);
  rows.push(`HUNTER   hits on light ${f1(pct(m.hunterOnLight))}%`);
  rows.push(`ASSASSIN hits on back line ${f1(pct(m.assassinOnBack))}%`);
  rows.push(`SNIPER   shots blocked ${f1(pct(m.sniperBlocked))}%`);
  rows.push(`LANCER   through/lance ${f1(m.lanceThrough / Math.max(1, m.lances))}`);
  rows.push(`BOMBER   hits/burst ${f1(m.burstHits / Math.max(1, m.bursts))}  empty ${f1((100 * m.burstEmpty) / Math.max(1, m.bursts))}%  on a dome ${f1((100 * m.burstDomed) / Math.max(1, m.bursts + m.burstDomed))}%`);
  rows.push(`EMP      new jams/pulse ${f1(m.pulseNew / Math.max(1, m.pulses))}  already-jammed/pulse ${f1(m.pulseOld / Math.max(1, m.pulses))}`);
  rows.push(`VORTEX   foes in well ${f1(m.wellIn / Math.max(1, m.wells))}`);
  rows.push(`SHREDDER shred on armour≥5 ${f1(pct(m.shredOnArmour))}%`);
  rows.push(`TEAM     back line ahead of front ${f1(pct(m.backExposed))}%  lonely deaths ${f1(pct(m.lonelyDeaths))}%  peel ${f1(pct(m.peel))}%`);
  return rows.join('\n');
}
