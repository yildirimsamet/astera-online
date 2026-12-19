import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import {
  FORMATIONS, KITE_WALL, MEYDAN, createField, formationPlaces, stepField,
  type FieldPlace, type FieldShip, type FieldState, type FleetShip, type Formation,
} from '../src/siege2d/index.js';

/**
 * THE FLEET MIND'S GATE (docs/filo-zekasi-plani-2026-12-14.md §4, owner 2026-12-14). It judges intent, not place: a ship
 * may fly round or behind the foe (an Assassin should), but never aimlessly. Every battle below is watched tick by tick:
 *
 * - D3 idle: an armed ship that sees a foe and has none in reach, within 3 s, fires, or flies at its mark (at least 40%
 *   of its speed toward it), or closes on the foe nearest it (≥ 1 tile in the 3 s; a line advancing as one does this).
 *   Chasing a mark that backs off counts as intent; flying past or waiting does not. A flanker's wide swing counts at
 *   25% (D2's detour); a ship whose mark is itself at the wall may follow it there, an escort may stay by its ward, and
 *   so may a Shield screening a ship its commander gave it while far guns strike it (savas-zekasi plan §5.5).
 * - D3 wall: no ship sits against the far walls for 2 s with no foe in reach.
 * - D4 flank: an Assassin reaches the back line and hits a long gun.
 *
 * A new ship, formation or part runs through this gate by itself: no case-by-case fixes.
 */
type Comp = Partial<Record<ShipType, number>>;
const fleetOf = (comp: Comp): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ShipType, level: 1, hpLost: 0 })));

const COMPS: readonly [string, Comp][] = [
  ['swarm', { SWARM: 12 }],
  ['line', { SHIELD: 2, SNIPER: 5 }],
  ['early6', { SWARM: 3, BULWARK: 2, SNIPER: 3, SHIELD: 1, REPAIR: 1, SHREDDER: 1 }],
  ['heavy', { BULWARK: 4, SNIPER: 3 }],
  ['late', { SHIELD: 2, ASSASSIN: 2, HUNTER: 2, LANCER: 1, BOMBER: 1, GUARDIAN: 1, EMP: 1 }],
];

const TICK = MEYDAN.tickRate;
const IDLE_TICKS = 3 * TICK;
const WALL_TICKS = 2 * TICK;
const WALL_BAND = 2;
/** The share of its speed a ship must fly toward its mark to count as going for it. */
const AT_MARK = 0.4;
/** A flanker swings wide around the line (plan §4 D2: a detour up to ~1.8× the straight way): a lower share counts. */
const FLANK_AT_MARK = 0.25;
const ACTS = new Set(['AIM', 'SHOT', 'HIT', 'LANCE', 'DEFLECT', 'SHRED']);

const gap = (a: FieldShip, b: FieldShip): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2) - a.radius - b.radius;

interface Watch { idle: number; near: number[]; acted: number; wall: number }

/** Run a battle to its end; the list of broken rules, one per ship and kind, as "SHIP#idx KIND @s". */
function watch(s: FieldState): string[] {
  const seen = new Map<number, Watch>();
  const out = new Map<string, string>();
  const flag = (u: FieldShip, kind: string) => {
    const key = `${String(u.idx)}${kind}`;
    if (!out.has(key)) out.set(key, `${u.team[0]!}:${u.ship}#${String(u.idx)} ${kind} @${(s.tick / TICK).toFixed(1)}s`);
  };
  while (!s.finished && s.tick < MEYDAN.maxSeconds * TICK) {
    stepField(s);
    const acted = new Set<number>();
    for (const e of s.events) if (ACTS.has(e.kind) && 'by' in e) acted.add(e.by);
    for (const u of s.ships) {
      if (!u.alive) { seen.delete(u.idx); continue; }
      const w = seen.get(u.idx) ?? { idle: 0, near: [], acted: s.tick, wall: 0 };
      seen.set(u.idx, w);
      if (acted.has(u.idx)) w.acted = s.tick;
      const foes = s.ships.filter((o) => o.alive && o.team !== u.team && o.stealth === 0);
      const nearest = foes.length === 0 ? Infinity : Math.min(...foes.map((o) => gap(u, o)));
      const inReach = nearest <= u.range + 0.5;
      // the wall: stuck against the far ends with nothing in reach — not hunting a mark there, not chasing one along it
      const walled = (o: FieldShip) => o.y - o.radius <= WALL_BAND || MEYDAN.depth - o.y - o.radius <= WALL_BAND;
      const mark = u.target >= 0 ? s.ships[u.target] : undefined;
      const d = mark?.alive ? Math.sqrt((mark.x - u.x) ** 2 + (mark.y - u.y) ** 2) : 0;
      const toward = mark?.alive && d > 1e-6 ? (u.vx * (mark.x - u.x) + u.vy * (mark.y - u.y)) / d : 0;
      const going = toward >= (u.move === 'FLANK' ? FLANK_AT_MARK : AT_MARK) * u.speed;
      // an escort stays by its ward (the nearest ally that is not a Guardian or a healer), wherever that ward is pushed
      const ward = u.move === 'ESCORT'
        ? s.ships.filter((o) => o.alive && o !== u && o.team === u.team && o.ship !== 'GUARDIAN' && o.heal === 0)
          .reduce<FieldShip | undefined>((b, o) => (!b || gap(u, o) < gap(u, b) ? o : b), undefined)
        : undefined;
      const excused = (mark?.alive === true && walled(mark)) || (ward !== undefined && walled(ward));
      w.wall = walled(u) && !inReach && !going && !excused ? w.wall + 1 : 0;
      if (w.wall > WALL_TICKS) flag(u, 'WALL');
      // idle: armed, sees a foe, none in reach, neither firing nor flying at its mark
      const screening = u.barrierMax > 0 && u.ward >= 0;
      const armed = u.hitDamage > 0 && u.move !== 'SUPPORT' && u.move !== 'ESCORT' && !screening;
      if (!armed || foes.length === 0 || inReach) { w.idle = 0; w.near = []; continue; }
      w.near.push(nearest);
      if (w.near.length > IDLE_TICKS) w.near.shift();
      const closing = w.near.length === IDLE_TICKS && w.near[0]! - nearest >= 1;
      w.idle = !going && !closing ? w.idle + 1 : 0;
      if (w.idle >= IDLE_TICKS && s.tick - w.acted >= IDLE_TICKS) flag(u, 'IDLE');
    }
  }
  return [...out.values()];
}

const formed = (attack: Comp, af: Formation, defence: Comp, df: Formation, seed: number): FieldState => {
  const a = fleetOf(attack);
  return createField({ seed, attack: { fleet: a, places: formationPlaces(a, af, 'ATTACK') }, defence: { fleet: fleetOf(defence), formation: df } });
};
const placed = (attack: Comp, at: (i: number) => FieldPlace, defence: Comp, df: Formation, seed: number): FieldState => {
  const a = fleetOf(attack);
  return createField({ seed, attack: { fleet: a, places: a.map((_, i) => at(i)) }, defence: { fleet: fleetOf(defence), formation: df } });
};

/** Hand placements the formations never make: one wing, two far wings, a scatter. Attack deploys at y ∈ [37, 64]. */
const HANDS: readonly [string, (i: number) => FieldPlace][] = [
  ['one-wing', (i) => ({ x: 45.5 - (i % 2) * 2.2, y: 40 + Math.floor(i / 2) * 2.4 })],
  ['two-wings', (i) => ({ x: i % 2 === 0 ? 3 + (i % 4) * 0.6 : 45 - (i % 4) * 0.6, y: 40 + Math.floor(i / 2) * 2.2 })],
  ['scatter', (i) => ({ x: 4 + ((i * 17) % 40), y: 39 + ((i * 7) % 22) })],
];

const report = (bad: string[]): string => `${String(bad.length)} broken:\n${bad.slice(0, 40).join('\n')}`;

describe('the fleet mind: every ship fights with intent (plan §4)', () => {
  it('formation against formation, every line-up: no idle gun, no ship stuck on a wall', () => {
    const bad: string[] = [];
    for (const [an, ac] of COMPS) for (const [dn, dc] of COMPS) for (const af of FORMATIONS) for (const df of FORMATIONS) {
      for (const v of watch(formed(ac, af, dc, df, 1))) bad.push(`${an}/${af} vs ${dn}/${df}: ${v}`);
    }
    expect(bad, report(bad)).toEqual([]);
  }, 600_000);

  it('hand placements (one wing, two wings, a scatter) against every formation: the same', () => {
    const bad: string[] = [];
    for (const [hn, at] of HANDS) for (const [an, ac] of COMPS) for (const [dn, dc] of COMPS) for (const df of FORMATIONS) for (const seed of [1]) {
      for (const v of watch(placed(ac, at, dc, df, seed))) bad.push(`${an}@${hn} vs ${dn}/${df} s${String(seed)}: ${v}`);
    }
    expect(bad, report(bad)).toEqual([]);
  }, 600_000);

  it('an Assassin flanks: it reaches the back line and hits a long gun within 25 s, whatever the formations (D4)', () => {
    const bad: string[] = [];
    for (const af of FORMATIONS) for (const df of FORMATIONS) {
      const s = formed({ ASSASSIN: 3, SHIELD: 2, SWARM: 4 }, af, { SHIELD: 3, SNIPER: 6 }, df, 1);
      let reached = false;
      while (!s.finished && s.tick < 25 * TICK && !reached) {
        stepField(s);
        reached = s.events.some((e) => e.kind === 'HIT' && s.ships[e.by]?.ship === 'ASSASSIN' && s.ships[e.to]?.ship === 'SNIPER');
      }
      if (!reached) bad.push(`${af} vs ${df}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it('a flanker swings round the open end of the foe’s line, the end nearest it, never down the far wall', () => {
    // the foe is one wing on the right wall: the open side is the left; both Assassins close in, none runs off
    const s = placed({ SHIELD: 2, SNIPER: 5 }, HANDS[0]![1], COMPS[4]![1], 'PINCER', 1);
    const flankers = s.ships.filter((u) => u.ship === 'ASSASSIN');
    const nearestFoe = (u: FieldShip) => Math.min(...s.ships.filter((o) => o.alive && o.team !== u.team).map((o) => gap(u, o)));
    stepField(s);
    const before = flankers.map(nearestFoe);
    for (let t = 0; t < 4 * TICK; t++) stepField(s);
    flankers.forEach((u, i) => { expect(nearestFoe(u), `ASSASSIN#${String(u.idx)}`).toBeLessThan(before[i]! - 3); });
  });

  it('a gun that backs off from a foe never backs into the far wall', () => {
    const s = formed({ EMP: 2, LANCER: 2, SNIPER: 2 }, 'STANDARD', { BULWARK: 4 }, 'STANDARD', 1);
    for (const g of s.groups) g.engaged = true;
    let worst = Infinity;
    while (!s.finished && s.tick < 40 * TICK) {
      stepField(s);
      for (const u of s.ships) if (u.alive && u.team === 'ATTACK') worst = Math.min(worst, MEYDAN.depth - u.y - u.radius);
    }
    expect(worst).toBeGreaterThan(WALL_BAND);
  });

  it('a gun at its stop line before the far wall steps back onto it when its own ships crowd it past', () => {
    const a = fleetOf({ LANCER: 3 });
    const s = createField({ seed: 1, attack: { fleet: a, places: a.map((_, i) => ({ x: 20 + i * 3, y: 50 })) }, defence: { fleet: fleetOf({ SNIPER: 1 }), formation: 'STANDARD' } });
    for (const g of s.groups) g.engaged = true;
    const [pinned, left, right] = s.ships.filter((u) => u.team === 'ATTACK');
    const foe = s.ships.find((u) => u.team === 'DEFENSE')!;
    const put = (u: FieldShip, x: number, y: number): void => { u.x = x; u.y = y; u.sy = y - MEYDAN.depth / 2; };
    const line = MEYDAN.depth - pinned!.radius - KITE_WALL;
    // the two behind just touch it, and back off into it
    const behind = Math.sqrt((2 * pinned!.radius + 0.1) ** 2 - 0.6 ** 2);
    put(pinned!, 24, line);
    put(left!, 23.4, line - behind);
    put(right!, 24.6, line - behind);
    put(foe, 24, line - 10);
    foe.maxHp = foe.hp = 1e6; // the fight lasts
    for (let t = 0; t < 4 * TICK; t++) stepField(s);
    expect(MEYDAN.depth - pinned!.y - pinned!.radius).toBeGreaterThan(KITE_WALL - 0.02);
  });

  it('against a line wall to wall, a flanker goes for its mark the short way, not round the far end', () => {
    const late = COMPS[4]![1];
    const s = placed(late, HANDS[1]![1], late, 'PINCER', 1);
    const a = s.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'ASSASSIN' && u.x > MEYDAN.width / 2)!;
    for (let t = 0; t < 4 * TICK && !s.finished; t++) stepField(s);
    const mark = s.ships[a.target]!;
    expect(Math.sign(a.vx) === Math.sign(mark.x - a.x) || Math.abs(mark.x - a.x) < 3, `${mark.ship} at ${mark.x.toFixed(1)}, flanker at ${a.x.toFixed(1)} going ${a.vx.toFixed(2)}`).toBe(true);
  });
  it('a ship whose way a foe\'s hull bars turns on it: two flankers nose to nose do not stand off till time runs out', () => {
    // F5 lab watch (mirror-late, seed 3): two mirrored Assassins met head on and pushed for 177 s, never firing.
    const pair = (back: ShipType): FleetShip[] => fleetOf({ ASSASSIN: 1, [back]: 1 });
    const s = createField({
      seed: 1,
      attack: { fleet: pair('REPAIR'), places: [{ x: 24, y: 40 }, { x: 24, y: 60 }] },
      defence: { fleet: pair('REPAIR'), formation: 'STANDARD', places: [{ x: 24, y: 24 }, { x: 24, y: 4 }] },
    });
    const [a, d] = [s.ships.find((u) => u.team === 'ATTACK' && u.ship === 'ASSASSIN')!, s.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'ASSASSIN')!];
    let met = -1;
    while (!s.finished && met < 0 && s.tick < 30 * TICK) {
      stepField(s);
      if (s.events.some((e) => e.kind === 'HIT' && ((e.by === a.idx && e.to === d.idx) || (e.by === d.idx && e.to === a.idx)))) met = s.tick;
    }
    // They meet cloaked (`STEALTH_SECONDS`, 10 s): no ship turns on a foe it cannot see.
    expect(met, 'the two Assassins strike each other within 12 s').toBeGreaterThan(0);
    expect(met).toBeLessThanOrEqual(12 * TICK);
  });
});

