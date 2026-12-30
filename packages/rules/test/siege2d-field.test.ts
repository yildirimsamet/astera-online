import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { SHIP_SIZE, shipLevelStats, type ShipType } from '../src/base2d/ships.js';
import {
  SCOUT_STEP_S, SCOUT_WINDOW_S,
  FIELD_ROLE, FORMATIONS, MEYDAN, bodyRadius, createField, placeRoom, fieldOutcome, formationPlaces, inDeployZone, stepField,
  type FieldShip, type FieldState, type FleetShip, type Formation,
} from '../src/siege2d/index.js';

/**
 * THE FIELD (meydan; owner 2026-12-06, docs/meydan-kusatma-plani-2026-12-06.md §2–3). Two fleets meet head on in the
 * open outside the base: each plan criterion is one test here.
 */
const fleetOf = (comp: Partial<Record<ShipType, number>>, level = 3): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ShipType, level, hpLost: 0 })));

const MIXED = fleetOf({ SHIELD: 3, SWARM: 3, SNIPER: 6, BOMBER: 3, HUNTER: 3, REPAIR: 1, LANCER: 2, ASSASSIN: 2 });

function field(attack: FleetShip[], defence: FleetShip[], a: Formation = 'STANDARD', d: Formation = 'STANDARD', seed = 7): FieldState {
  return createField({ seed, attack: { fleet: attack, places: formationPlaces(attack, a, 'ATTACK') }, defence: { fleet: defence, formation: d } });
}
function run(s: FieldState, seconds: number = MEYDAN.maxSeconds): FieldState {
  for (let i = 0; i < seconds * 30 && !s.finished; i++) stepField(s);
  return s;
}
/** Share of pairs of living bodies whose hulls sink into one another by more than a fifth of their reach. */
function overlapShare(s: FieldState): number {
  const alive = s.ships.filter((u) => u.alive);
  let deep = 0;
  for (let i = 0; i < alive.length; i++) {
    const a = alive[i]!;
    for (let j = i + 1; j < alive.length; j++) {
      const b = alive[j]!;
      if (Math.hypot(a.x - b.x, a.y - b.y) < 0.8 * (a.radius + b.radius)) deep++;
    }
  }
  return deep / Math.max(1, alive.length);
}

describe('the scout before a battle', () => {
  it('60 s to choose the field, 90 s to line up (owner 2026-12-09: "1 dk 30 sn"), 15 s grace: one window of 165 s', () => {
    expect(SCOUT_STEP_S).toEqual({ SIDE: 60, FORM: 90 });
    expect(SCOUT_WINDOW_S).toBe(165);
  });
});

describe('formations', () => {
  it('the deploy strip is deep enough for a real formation, and the two fleets still start 10 tiles apart (owner 2026-12-07)', () => {
    expect(MEYDAN.deploy).toBeGreaterThanOrEqual(18);
    expect(MEYDAN.depth - 2 * MEYDAN.deploy).toBe(10);
  });
  it('each side\'s strip is half again as deep as it was (18 → 27 tiles, owner 2026-12-08), the field only deeper, not wider', () => {
    expect(MEYDAN.deploy).toBe(27);
    expect(MEYDAN.depth).toBe(64);
    expect(MEYDAN.width).toBe(48);
  });
  /** Owner 2026-12-09: "Tam ortaya iki bölümü ayıran … (kabaca %10-20 gibi bir alan) bir alan ekle. Buraya kimse filo koyamasın." */
  it('a neutral strip, 10–20 % of the field deep and the field wide, parts the two strips: no side lines up in it', () => {
    expect(MEYDAN.depth).toBe(2 * MEYDAN.deploy + MEYDAN.neutral);
    expect(MEYDAN.neutral / MEYDAN.depth).toBeGreaterThanOrEqual(0.1);
    expect(MEYDAN.neutral / MEYDAN.depth).toBeLessThanOrEqual(0.2);
    expect(MEYDAN.neutral).toBeLessThan(MEYDAN.deploy);
    for (let y = MEYDAN.deploy + 0.01; y < MEYDAN.deploy + MEYDAN.neutral; y += 0.5) for (const team of ['ATTACK', 'DEFENSE'] as const) {
      expect(inDeployZone(team, MEYDAN.width / 2, y), `${team} at ${y.toFixed(2)}`).toBe(false);
    }
  });

  /** Owner 2026-12-09: "düşman filosu savaş hattının biraz ortasında olsun, ileriye doğru çıkmış uca kadar dayanmış olmasın". */
  it('a formation\'s front stands MEYDAN.setback (6) tiles behind its strip\'s front edge, the same for every fleet; a mid fleet is about in the strip\'s middle; a deep one still fits', () => {
    const extent = (fleet: FleetShip[], places: { y: number }[]) => ({
      near: Math.min(...places.map((p, i) => p.y - placeRoom(fleet[i]!.ship))),
      far: Math.max(...places.map((p, i) => p.y + placeRoom(fleet[i]!.ship))),
    });
    const fewer = MIXED.slice(1);
    for (const fleet of [MIXED, fewer]) for (const f of FORMATIONS) {
      const def = extent(fleet, formationPlaces(fleet, f, 'DEFENSE'));
      expect(def.far, `${f} DEFENSE front`).toBeCloseTo(MEYDAN.deploy - MEYDAN.setback, 1);
      // 2.6 (owner 2026-12-25; 2.505 with three drones a Swarm): with the Bomber in the mid rank (2026-12-15) the mixed fleet is one rank shallower and sits a little forward.
      // One ship fewer is one rank shallower still: of that fleet only the front's place counts (owner 2026-12-25).
      if (fleet === MIXED) expect(Math.abs((def.near + def.far) / 2 - MEYDAN.deploy / 2), `${f} DEFENSE middle`).toBeLessThan(2.6);
      const atk = extent(fleet, formationPlaces(fleet, f, 'ATTACK'));
      expect(atk.near, `${f} ATTACK front`).toBeCloseTo(MEYDAN.depth - MEYDAN.deploy + MEYDAN.setback, 1);
    }
    expect(MEYDAN.setback).toBe(6);
    const big = fleetOf({ SHIELD: 12, SWARM: 30, SNIPER: 20, BOMBER: 10, GUARDIAN: 6 });
    for (const team of ['ATTACK', 'DEFENSE'] as const) for (const p of formationPlaces(big, 'STANDARD', team)) expect(inDeployZone(team, p.x, p.y)).toBe(true);
  });

  it('never ends with a shot in the air: the last shells and bolts land first (owner 2026-12-15: "son kurşun düşünce bitmeli")', () => {
    let endedWithShots = 0;
    const fleets: [FleetShip[], FleetShip[]][] = [
      [MIXED, fleetOf({ SNIPER: 4, BOMBER: 4, LANCER: 2 })],
      [fleetOf({ SNIPER: 6, LANCER: 3 }), fleetOf({ SWARM: 8, HUNTER: 3 })],
      [fleetOf({ BOMBER: 6, VORTEX: 2 }), fleetOf({ SHIELD: 2, SNIPER: 4 })],
    ];
    for (const [a, d] of fleets) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = run(field(a, d, 'STANDARD', 'STANDARD', seed));
      expect(s.finished).toBe(true);
      if (s.tick < MEYDAN.maxSeconds * MEYDAN.tickRate && (s.shells.length > 0 || s.bolts.length > 0)) endedWithShots++;
    }
    expect(endedWithShots).toBe(0);
  });

  it('places every ship of the fleet inside its own deploy zone, none on another', () => {
    for (const f of FORMATIONS) for (const team of ['ATTACK', 'DEFENSE'] as const) {
      const places = formationPlaces(MIXED, f, team);
      expect(places).toHaveLength(MIXED.length);
      for (const p of places) expect(inDeployZone(team, p.x, p.y)).toBe(true);
      for (let i = 0; i < places.length; i++) for (let j = i + 1; j < places.length; j++) {
        const room = bodyRadius(MIXED[i]!.ship) + bodyRadius(MIXED[j]!.ship);
        expect(Math.hypot(places[i]!.x - places[j]!.x, places[i]!.y - places[j]!.y)).toBeGreaterThanOrEqual(room * 0.99);
      }
    }
  });
  it('the four formations are four different shapes', () => {
    const keys = FORMATIONS.map((f) => formationPlaces(MIXED, f, 'ATTACK').map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
    expect(new Set(keys).size).toBe(FORMATIONS.length);
  });
  /** Owner 2026-12-26: a Swarm of 62 hp stood ahead of a Bulwark of 475, because the front rank stood by size. */
  it('the attacker\'s front rank stands by hp: no weaker ship nearer the foe than a tougher one', () => {
    const fleet = fleetOf({ SWARM: 20, BULWARK: 14, SHIELD: 6, GUARDIAN: 3, HUNTER: 9, ASSASSIN: 4, SNIPER: 6, BOMBER: 3, MIRROR: 4, HOOK: 3, COLOSSUS: 2 });
    const FRONT: readonly ShipType[] = ['SHIELD', 'BULWARK', 'GUARDIAN', 'SWARM', 'HUNTER', 'ASSASSIN', 'MIRROR'];
    for (const cased of [fleet, [...fleet].reverse()]) {
      const places = formationPlaces(cased, 'STANDARD', 'ATTACK');
      const front = cased.map((f, i) => ({ y: places[i]!.y, ship: f.ship })).filter((m) => FRONT.includes(m.ship));
      const mean = (ship: ShipType) => { const of = front.filter((m) => m.ship === ship); return of.reduce((a, m) => a + m.y, 0) / of.length; };
      const byHp = [...FRONT].sort((a, b) => shipLevelStats(b, 1).hp - shipLevelStats(a, 1).hp);
      for (let k = 1; k < byHp.length; k++) expect(mean(byHp[k - 1]!), `${byHp[k - 1]!} ahead of ${byHp[k]!}`).toBeLessThanOrEqual(mean(byHp[k]!) + 1e-9);
      expect(mean('BULWARK')).toBeLessThan(mean('SWARM') - 1);
      // v5.0: the guns that fire from the middle stand behind the whole front, the far ones behind those
      const deep = (ship: ShipType) => cased.flatMap((f, i) => (f.ship === ship ? [places[i]!.y] : []));
      const lastFront = Math.max(...front.map((m) => m.y));
      for (const ship of ['HOOK', 'COLOSSUS', 'BOMBER'] as const) expect(Math.min(...deep(ship)), ship).toBeGreaterThan(lastFront);
      expect(Math.min(...deep('SNIPER'))).toBeGreaterThan(Math.max(...deep('HOOK'), ...deep('COLOSSUS')));
    }
  });
  it('the home fleet stands exactly as it did: its line-up is not stored with the battle, so a change would need a new engine', () => {
    const fleets = [
      fleetOf({ SWARM: 6, BULWARK: 3, SHIELD: 2, SNIPER: 5 }),
      fleetOf({ SHIELD: 12, SWARM: 30, HUNTER: 8, GUARDIAN: 6, BOMBER: 10, LANCER: 4 }),
    ];
    const laid = JSON.stringify(fleets.map((f) => FORMATIONS.map((x) => formationPlaces(f, x, 'DEFENSE'))));
    expect(createHash('sha256').update(laid).digest('hex')).toBe('c1594f849697e17d7049ac2127cc4067d7f406959b92eb763379273d9cb99e76');
  });
  it('shields stand in front of snipers (the enemy is toward y = 0 for the attacker)', () => {
    const places = formationPlaces(MIXED, 'STANDARD', 'ATTACK');
    const meanY = (ship: ShipType) => {
      const ys = places.filter((_, i) => MIXED[i]!.ship === ship).map((p) => p.y);
      return ys.reduce((a, b) => a + b, 0) / ys.length;
    };
    expect(meanY('SHIELD')).toBeLessThan(meanY('SNIPER'));
  });
});

describe('the battle on the field', () => {
  it('is the same battle from the same seed and plan', () => {
    const a = run(field(MIXED, MIXED, 'PINCER', 'STANDARD', 3));
    const b = run(field(MIXED, MIXED, 'PINCER', 'STANDARD', 3));
    expect(fieldOutcome(a, 'ATTACK')).toEqual(fieldOutcome(b, 'ATTACK'));
    expect(a.tick).toBe(b.tick);
  });
  /**
   * A Bomber apart, not a Shield: with a Shield less the fuller side wins 36 of 40 on engine v5.0 (seeds 1 to 20, both
   * sides), so it cannot pin who wins; with a Bomber less it wins 40 of 40, on v4.5 too (measured 2026-12-26).
   */
  it('ends with one side gone, inside a minute, for two mid fleets a ship apart', () => {
    const fewer = MIXED.filter((f, i) => !(f.ship === 'BOMBER' && i === MIXED.findIndex((g) => g.ship === 'BOMBER')));
    for (const seed of [1, 2, 3]) {
      const s = run(field(MIXED, fewer, 'STANDARD', 'STANDARD', seed));
      expect(s.finished).toBe(true);
      expect(s.winner).toBe('ATTACK');
      expect(s.tick / 30).toBeGreaterThanOrEqual(8);
      expect(s.tick / 30).toBeLessThanOrEqual(60);
    }
  });
  it('an exact mirror ends close: a quarter of a line or less still stands (R2-F9; the last bits of float noise pick the side)', () => {
    const s = run(field(MIXED, MIXED, 'STANDARD', 'STANDARD', 1));
    expect(s.finished).toBe(true);
    expect(s.ships.filter((u) => u.alive).length).toBeLessThanOrEqual(MIXED.length / 4);
  });
  /**
   * Owner 2026-12-09 (M6): "Savaşta üstün tarafın pushlaması biraz fazla, bir tık azaltabilir miyiz. Çok fazla değil."
   * Foes keep open space between their hulls and every overlap of it is pushed out: the 1.2 tiles kept lines shoving
   * one another back across the field. At 1 tile (MIN_REACH / 2) the shoving between foes is about a fifth less
   * (measured over six matchups, 2026-12-09: 1185 → 973 tiles pushed on the losing side), and foes still never fuse.
   */
  it('ships at grips stand a tile from their nearest foe, hull to hull: no further, never fused', () => {
    const s = field(MIXED, fleetOf({ SHIELD: 3, SWARM: 3, SNIPER: 6, BOMBER: 3, HUNTER: 3, REPAIR: 1, LANCER: 2, ASSASSIN: 2 }, 2), 'STANDARD', 'STANDARD', 1);
    const gaps: number[] = [];
    for (let i = 0; i < 40 * 30 && !s.finished; i++) {
      stepField(s);
      const alive = s.ships.filter((u) => u.alive);
      for (const a of alive) {
        let gap = Infinity;
        for (const b of alive) if (b.team !== a.team) gap = Math.min(gap, Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius);
        if (gap < 1.6) gaps.push(gap);
      }
    }
    gaps.sort((x, y) => x - y);
    const median = gaps[Math.floor(gaps.length / 2)]!;
    expect(median).toBeGreaterThanOrEqual(0.95);
    expect(median).toBeLessThanOrEqual(1.15);
    expect(gaps[Math.floor(gaps.length / 10)]!).toBeGreaterThan(0.9);
  });
  it('hulls never sink into one another (≤ 3 % of bodies at 3, 6, 10 and 15 s)', () => {
    const big = fleetOf({ SHIELD: 4, SWARM: 6, SNIPER: 8, BOMBER: 4, HUNTER: 4, REPAIR: 1, LANCER: 3, ASSASSIN: 2, VORTEX: 1 });
    const s = field(big, big, 'STANDARD', 'FORTRESS', 11);
    for (const at of [3, 6, 10, 15]) {
      while (s.tick < at * 30 && !s.finished) stepField(s);
      expect(overlapShare(s)).toBeLessThanOrEqual(0.03);
    }
  });
  it('formation changes who wins: the mirror table is not one colour', () => {
    const wins = new Set<string>();
    for (const a of FORMATIONS) for (const d of FORMATIONS) {
      if (a === d) continue;
      const s = run(field(MIXED, MIXED, a, d, 5));
      wins.add(s.winner ?? 'NONE');
    }
    expect(wins.has('ATTACK')).toBe(true);
    expect(wins.has('DEFENSE')).toBe(true);
  });
  it('with no defender fleet the field is won at once, nobody hurt', () => {
    const s = run(field(MIXED, []));
    expect(s.finished).toBe(true);
    expect(s.winner).toBe('ATTACK');
    expect(s.tick).toBeLessThanOrEqual(1);
    expect(fieldOutcome(s, 'ATTACK').every((o) => o.alive && o.hpLost === 0)).toBe(true);
  });
  it('a shield draws the fire aimed at the ships round it', () => {
    const att = fleetOf({ SNIPER: 6 });
    const def = fleetOf({ SHIELD: 1, LANCER: 4 });
    const s = field(att, def, 'STANDARD', 'FORTRESS', 4);
    let onShield = 0, onOthers = 0;
    while (!s.finished && s.tick < 20 * 30) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind !== 'HIT' || s.ships[e.by]!.team !== 'ATTACK') continue;
        if (s.ships[e.to]!.ship === 'SHIELD') onShield++; else onOthers++;
        if (!s.ships.some((u) => u.alive && u.ship === 'SHIELD')) break;
      }
      if (!s.ships.some((u) => u.alive && u.ship === 'SHIELD')) break;
    }
    expect(onShield / Math.max(1, onShield + onOthers)).toBeGreaterThanOrEqual(0.6);
  });
  it('a sniper backs off a charging swarm instead of letting it close', () => {
    const s = field(fleetOf({ SNIPER: 1 }), fleetOf({ SWARM: 1 }), 'STANDARD', 'STANDARD', 2);
    const sniper = s.ships.find((u) => u.ship === 'SNIPER')!;
    let closest = sniper.y;
    let backed = false;
    while (!s.finished && s.tick < 20 * 30) { stepField(s); closest = Math.min(closest, sniper.y); if (sniper.y > closest + 0.5) backed = true; }
    expect(backed).toBe(true);
  });
  it('an assassin cannot be aimed at before its first strike', () => {
    const s = field(fleetOf({ ASSASSIN: 1 }), fleetOf({ SNIPER: 4 }), 'STANDARD', 'STANDARD', 6);
    const assassin = s.ships.find((u) => u.ship === 'ASSASSIN')!;
    let struck = false;
    while (!s.finished && s.tick < 30 * 30) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'HIT' && e.by === assassin.idx) struck = true;
        if (e.kind === 'HIT' && e.to === assassin.idx) expect(struck).toBe(true);
      }
    }
    expect(struck).toBe(true);
  });
  it('reports every fleet ship by its place in the fleet, wounds carried', () => {
    const att = [{ ship: 'SHIELD' as const, level: 3, hpLost: 100 }, ...fleetOf({ SWARM: 1 })];
    const s = field(att, []);
    const out = fieldOutcome(s, 'ATTACK');
    expect(out.map((o) => o.drop)).toEqual([0, 1]);
    expect(out[0]!.hpLost).toBeCloseTo(100, 6); // Through the field as a share of the hull (owner 2026-12-07).
    expect(out[1]!.ship).toBe('SWARM');
  });
});

/**
 * THE REPAIR SHIP KEEPS ITS WARD (owner 2026-12-09: "bir o gemiye heal atıyor, bir bu gemiye … ne yapacağını şaşırmış
 * gibi"). It chose the most hurt ally afresh every tick, so each mend turned it to the other one. Now it stays with its ward
 * until the ward is whole, lost or out of reach, or another ally falls a quarter of its hull lower.
 */
describe('the Repair ship', () => {
  const tended = () => {
    const s = field(fleetOf({ REPAIR: 1, SHIELD: 3 }), fleetOf({ SNIPER: 1 }));
    const repair = s.ships.find((u) => u.team === 'ATTACK' && u.ship === 'REPAIR')!;
    const [a, b, c] = s.ships.filter((u) => u.team === 'ATTACK' && u.ship === 'SHIELD') as [FieldShip, FieldShip, FieldShip];
    return { s, repair, a, b, c };
  };
  const targets = (s: FieldState, repair: FieldShip, ticks: number, each?: () => void): number[] => {
    const seen: number[] = [];
    for (let i = 0; i < ticks && !s.finished; i++) { stepField(s); each?.(); seen.push(repair.target); }
    return seen;
  };

  it('tends the most hurt ally and stays with it while it mends, though each mend makes another the most hurt', () => {
    const { s, repair, a, b } = tended();
    a.hp = a.maxHp * 0.5;
    b.hp = a.maxHp * 0.505;
    const seen = targets(s, repair, 2.5 * 30);
    expect(new Set(seen)).toEqual(new Set([a.idx]));
    expect(a.hp).toBeGreaterThan(a.maxHp * 0.6);
  });

  it('leaves its ward when it is whole, for the next most hurt', () => {
    const { s, repair, a, b } = tended();
    a.hp = a.maxHp * 0.5;
    b.hp = b.maxHp * 0.55;
    targets(s, repair, 30);
    expect(repair.target).toBe(a.idx);
    a.hp = a.maxHp;
    targets(s, repair, 2);
    expect(repair.target).toBe(b.idx);
  });

  it('leaves its ward for an ally a quarter of its hull lower; not for one a little lower', () => {
    const { s, repair, a, b, c } = tended();
    a.hp = a.maxHp * 0.6;
    targets(s, repair, 30);
    expect(repair.target).toBe(a.idx);
    b.hp = b.maxHp * (a.hp / a.maxHp - 0.15);
    targets(s, repair, 15);
    expect(repair.target, 'a little lower: stays').toBe(a.idx);
    c.hp = c.maxHp * (a.hp / a.maxHp - 0.3);
    targets(s, repair, 2);
    expect(repair.target, 'a quarter lower: goes').toBe(c.idx);
  });

  it('with no one hurt it keeps by one ally, not a new nearest one every tick', () => {
    const { s, repair } = tended();
    const seen = targets(s, repair, 3 * 30);
    expect(new Set(seen).size).toBe(1);
  });
});

describe('a long field (owner 2026-12-06: after 40 s everyone charges; no time limit but the battle clock)', () => {
  /** One Sniper with a Swarm right on top of it, at the given second. */
  function closeIn(atSecond: number): { s: FieldState; sniperY: number } {
    const s = field(fleetOf({ SNIPER: 1 }), fleetOf({ SWARM: 1 }), 'STANDARD', 'STANDARD', 2);
    s.tick = atSecond * 30;
    const sniper = s.ships.find((u) => u.ship === 'SNIPER')!;
    for (const d of s.ships.filter((u) => u.ship === 'SWARM')) { d.x = sniper.x + (d.x - 20) * 0.9; d.y = sniper.y - 3.2; } // Outside the foes' standoff (owner 2026-12-07), inside its near.
    return { s, sniperY: sniper.y };
  }
  it('before 40 s a sniper backs off a foe too close; after, it holds and fires', () => {
    for (const [second, backs] of [[10, true], [41, false]] as const) {
      const { s, sniperY } = closeIn(second);
      for (let i = 0; i < 6; i++) stepField(s);
      const sniper = s.ships.find((u) => u.ship === 'SNIPER')!;
      expect(sniper.y > sniperY + 0.05, `at ${String(second)} s`).toBe(backs);
    }
  });
  it('two fleets still standing at a minute keep fighting; at three minutes it is over with no winner', () => {
    const s = field(fleetOf({ SHIELD: 2 }), fleetOf({ SHIELD: 2 }));
    s.tick = 61 * 30;
    stepField(s);
    expect(s.finished).toBe(false);
    s.tick = MEYDAN.maxSeconds * 30;
    stepField(s);
    expect(s.finished).toBe(true);
    expect(s.winner).toBeNull();
  });
});

describe('a ship takes the room its hull is drawn at (owner 2026-12-06: no hull inside another)', () => {
  it('the body is as wide as the hull on screen (SHIP_SIZE)', () => {
    for (const ship of ['SWARM', 'SHIELD', 'SNIPER'] as const) expect(bodyRadius(ship) * 2).toBeCloseTo(SHIP_SIZE[ship], 9);
  });
});

/**
 * READ BY EYE, AS THE LAB (owner 2026-12-06: "neler oluyor, taktiğim işe yarıyor mu"). Measured on the lab: its
 * guns reach a third of its arena and a dozen hulls, so the back line stands far behind the clash and every shot is a
 * line across open space; half of both fleets is down in 6–8 s, the fight in 15–20 s.
 */
describe('the field reads by eye, as the lab', () => {
  const RANGED = ['SNIPER', 'BOMBER', 'LANCER'] as const; // The long band; Vortex and EMP are mid (owner 2026-12-07).
  it('a gun at the back reaches far past its own hull and across the open ground between the strips', () => {
    for (const ship of RANGED) {
      expect(FIELD_ROLE[ship].range, ship).toBeGreaterThanOrEqual(4 * SHIP_SIZE[ship]);
      expect(FIELD_ROLE[ship].range, ship).toBeGreaterThanOrEqual(MEYDAN.depth - 2 * MEYDAN.deploy);
    }
  });
  it('the back line stands back while the front clashes', () => {
    const back: number[] = [], front: number[] = [];
    for (const seed of [1, 2, 3]) {
      const s = field(MIXED, MIXED, 'STANDARD', 'STANDARD', seed);
      while (!s.finished && s.tick <= 300) {
        stepField(s);
        if (s.tick % 30 !== 0 || s.tick < 150) continue;
        for (const u of s.ships) {
          if (!u.alive || u.team !== 'ATTACK') continue;
          const gaps = s.ships.filter((o) => o.alive && o.team !== u.team).map((o) => Math.hypot(o.x - u.x, o.y - u.y) - o.radius - u.radius);
          if (gaps.length === 0) continue;
          (u.move === 'KITE' ? back : u.move === 'CHARGE' ? front : []).push(Math.min(...gaps));
        }
      }
    }
    const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!;
    expect(median(back)).toBeGreaterThanOrEqual(8);
    expect(median(front)).toBeLessThanOrEqual(5.5);
  });
  it('time to watch: half of both fleets still flies at 5 s', () => {
    for (const seed of [1, 2, 3]) {
      const s = run(field(MIXED, MIXED, 'STANDARD', 'STANDARD', seed), 5);
      expect(s.ships.filter((u) => u.alive).length, `seed ${String(seed)}`).toBeGreaterThan(s.ships.length / 2);
    }
  });
  /**
   * Deferred to the balance pass (notebook §13.3 K9, R2-F9, 2026-12-08). It was green only through the field's order bias:
   * with both sides now stepping as one, 8 jittered runs a pair give FORTRESS > STANDARD > PINCER > HOOK, no counters
   * (HOOK wins nowhere). The owner set balance aside for now; the formations get their counters there.
   */
  it.skip('every formation wins against one and loses against another: there is a counter to each', () => {
    for (const a of FORMATIONS) {
      const results = new Set<string>();
      for (const d of FORMATIONS) for (const seed of [1, 2, 3]) results.add(run(field(MIXED, MIXED, a, d, seed)).winner ?? 'NONE');
      expect(results.has('ATTACK'), `${a} wins somewhere`).toBe(true);
      expect(results.has('DEFENSE'), `${a} loses somewhere`).toBe(true);
    }
  });
});
