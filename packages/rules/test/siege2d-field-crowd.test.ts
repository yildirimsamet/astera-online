import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import type { FleetShip } from '../src/siege2d/drops.js';
import { createField, formationPlaces, placeRoom, stepField, type FORMATIONS, type FieldPlace, type FieldShip, type FieldState } from '../src/siege2d/field.js';
import { gapOf, span } from '../src/siege2d/mind/board.js';
import { MEYDAN } from '../src/siege2d/roles.js';
import { homeLine } from './homeLine.js';

/**
 * A crowded field (owner 2026-12-25; docs/kalabalik-savas-plani-2026-12-25.md): ships of one side do not fly into each
 * other, the row in front moves up and those behind go round, so the crowd fights instead of standing jammed.
 */
const TICK = MEYDAN.tickRate;
type Comp = Partial<Record<ShipType, number>>;
const fleetOf = (comp: Comp): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ShipType, level: 1, hpLost: 0 })));
const field = (a: Comp, d: Comp, formation: (typeof FORMATIONS)[number] = 'STANDARD'): FieldState => {
  const attack = fleetOf(a);
  return createField({
    seed: 1,
    attack: { fleet: attack, places: formationPlaces(attack, formation, 'ATTACK') },
    defence: { fleet: fleetOf(d), formation: 'STANDARD' },
  });
};
/** A gun of the front line: it closes in and is not off screening another. */
const front = (u: FieldShip): boolean => u.alive && u.move === 'CHARGE' && u.hitDamage > 0 && u.ward < 0;

interface Clash { overlap: number; shoved: number; firing: number }
/** The front's clash, from 1.5 s after the fronts meet to when one is nearly gone (15 % left) or 25 s have gone by. */
function clash(s: FieldState): Clash {
  const count = (team: string): number => s.ships.filter((u) => front(u) && u.team === team).length;
  const began = { ATTACK: count('ATTACK'), DEFENSE: count('DEFENSE') };
  const last = new Map<number, number>();
  let met = -1, seen = 0, inside = 0, guns = 0, firing = 0, shoved = 0, secs = 0;
  while (!s.finished) {
    const was = s.ships.map((u) => ({ x: u.x, sy: u.sy }));
    stepField(s);
    for (const e of s.events) {
      if (e.kind !== 'AIM' && e.kind !== 'SHOT') continue;
      last.set(e.by, s.tick);
      if (met < 0 && s.ships[e.by]!.range <= 7) met = s.tick;
    }
    if (met < 0 || s.tick < met + 1.5 * TICK) continue;
    if (s.tick > met + 25 * TICK || count('ATTACK') < 0.15 * began.ATTACK || count('DEFENSE') < 0.15 * began.DEFENSE) break;
    const live = s.ships.filter((u) => u.alive);
    for (const u of live) {
      if (u.move !== 'CHARGE') continue;
      // moved other than by its own way: shoved
      shoved += span(u.x - was[u.idx]!.x - u.vx / TICK, u.sy - was[u.idx]!.sy - u.vy / TICK);
      secs += 1 / TICK;
    }
    if (s.tick % 6 !== 0) continue;
    for (const u of live) {
      seen++;
      if (live.some((o) => o !== u && span(o.x - u.x, o.sy - u.sy) < 0.95 * (o.radius + u.radius))) inside++;
      if (!front(u)) continue;
      guns++;
      if (s.tick - (last.get(u.idx) ?? -1e6) <= u.attackTicks + 6) firing++;
    }
  }
  return { overlap: (100 * inside) / seen, shoved: shoved / secs, firing: (100 * firing) / guns };
}

describe('a crowded field: hulls stay apart and the crowd fights', () => {
  // Live before this (engine v4.4): 17 %, 35 % and 33 % of ship-moments inside another hull, shoved 1.1 to 1.6 tiles/s.
  const CASES: readonly [string, Comp, Comp, number][] = [
    ['a mixed fleet against drones', { SWARM: 24, SNIPER: 10, SHIELD: 4, GUARDIAN: 3, REPAIR: 4 }, { SWARM: 14, SNIPER: 4, REPAIR: 3 }, 75],
    ['45 Swarms against 45', { SWARM: 45 }, { SWARM: 45 }, 68],
    ['40 Swarms against a line of tanks', { SWARM: 40 }, { BULWARK: 12, SHIELD: 6, SNIPER: 10, REPAIR: 5 }, 72],
  ];
  it.each(CASES)('%s: no ship flies into another or shoves it, and the front fires', (_, a, d, least) => {
    const c = clash(field(a, d));
    expect(c.overlap).toBeLessThanOrEqual(0.5);
    expect(c.shoved).toBeLessThanOrEqual(0.15);
    expect(c.firing).toBeGreaterThanOrEqual(least);
  }, 60_000);
});

describe('a ship held up by its own side', () => {
  // Drones on a still tank: a wall of its own standing ships between one Hunter and its mark.
  const walled = (): FieldState => {
    const wall = [18, 21, 24, 27, 30].map((x): FieldPlace => ({ x, y: 40 }));
    const s = createField({
      seed: 1,
      attack: { fleet: fleetOf({ BULWARK: 5, HUNTER: 1 }), places: [...wall, { x: 24, y: 45 }] },
      defence: { fleet: fleetOf({ BULWARK: 1 }), formation: 'STANDARD', places: [{ x: 24, y: 27 }] },
    });
    for (const g of s.groups) g.engaged = true;
    for (const u of s.ships) if (u.ship === 'BULWARK') { u.speed = 0; u.hitDamage = 1e-6; }
    return s;
  };

  it('goes round them to its mark and pushes none of them', () => {
    const s = walled();
    const hunter = s.ships.find((u) => u.ship === 'HUNTER')!, tank = s.ships.find((u) => u.team === 'DEFENSE')!;
    const wall = s.ships.filter((u) => u.team === 'ATTACK' && u !== hunter);
    const stood = wall.map((u) => ({ x: u.x, sy: u.sy }));
    let reached = -1;
    for (let t = 0; t < 12 * TICK && reached < 0; t++) {
      stepField(s);
      for (const u of wall) expect(span(u.x - hunter.x, u.sy - hunter.sy)).toBeGreaterThan(0.97 * (u.radius + hunter.radius));
      if (gapOf(hunter, tank) <= hunter.range) reached = t;
    }
    expect(reached).toBeGreaterThan(0);
    wall.forEach((u, i) => { expect(span(u.x - stood[i]!.x, u.sy - stood[i]!.sy)).toBeLessThan(0.1); });
  });

  it('the guns beside the one it waits behind close up too; one farther off holds its place', () => {
    // three Hunters in reach of a tank, a fourth waiting behind the right one: the middle one is close to it, not in its way
    const s = createField({
      seed: 1,
      attack: { fleet: fleetOf({ HUNTER: 4 }), places: [{ x: 24, y: 34.6 }, { x: 26.2, y: 34.7 }, { x: 20.9, y: 34.4 }, { x: 26.6, y: 37 }] },
      defence: { fleet: fleetOf({ BULWARK: 1 }), formation: 'STANDARD', places: [{ x: 24, y: 27 }] },
    });
    for (const g of s.groups) g.engaged = true;
    const [middle, right, left, behind] = s.ships.filter((u) => u.team === 'ATTACK') as [FieldShip, FieldShip, FieldShip, FieldShip];
    const tank = s.ships.find((u) => u.team === 'DEFENSE')!;
    tank.speed = 0; tank.hitDamage = 1e-6;
    stepField(s);
    expect([behind.queued, right.pressed, middle.pressed, left.pressed]).toEqual([true, true, true, false]);
  });

  it('a step short of its reach it keeps close behind the ones in front, to come in when there is room', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleetOf({ HUNTER: 3 }), places: [{ x: 23, y: 34.1 }, { x: 25, y: 34.1 }, { x: 24, y: 35.2 }] },
      defence: { fleet: fleetOf({ BULWARK: 1 }), formation: 'STANDARD', places: [{ x: 24, y: 27 }] },
    });
    for (const g of s.groups) g.engaged = true;
    const u = s.ships.filter((o) => o.team === 'ATTACK')[2]!, tank = s.ships.find((o) => o.team === 'DEFENSE')!;
    tank.speed = 0; tank.hitDamage = 1e-6;
    stepField(s);
    const d = span(tank.x - u.x, tank.sy - u.sy);
    expect(u.queued).toBe(true);
    // straight at the tank, not back and round the two
    expect((u.wayX * (tank.x - u.x) + u.waySy * (tank.sy - u.sy)) / d).toBeGreaterThan(0.99);
  });

  it('a gun in reach with nobody behind it holds its place', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleetOf({ HUNTER: 1 }), places: [{ x: 24, y: 40 }] },
      defence: { fleet: fleetOf({ BULWARK: 1 }), formation: 'STANDARD', places: [{ x: 24, y: 27 }] },
    });
    for (const g of s.groups) g.engaged = true;
    const [hunter, tank] = [s.ships.find((u) => u.ship === 'HUNTER')!, s.ships.find((u) => u.ship === 'BULWARK')!];
    tank.speed = 0; tank.hitDamage = 1e-6; tank.hp = tank.maxHp = 1e6;
    for (let t = 0; t < 6 * TICK; t++) stepField(s);
    expect(gapOf(hunter, tank)).toBeGreaterThan(0.75 * hunter.range);
  });
});

/**
 * The longest any ship but the front line's stood, in seconds, with its work out of reach: a far gun or a flanker with no
 * foe in reach, a healer off its patient, a Shield off the ship it screens. From 5 s on, when the fleets are under way.
 */
function longestStand(s: FieldState): number {
  const run = new Map<number, number>();
  let longest = 0;
  while (!s.finished) {
    stepField(s);
    if (s.tick < 5 * TICK) continue;
    for (const u of s.ships) {
      const screens = u.ward >= 0, on = s.ships[screens ? u.ward : u.target];
      if (!u.alive || u.move === 'ESCORT' || front(u)) continue;
      const foeInReach = s.ships.some((o) => o.alive && o.team !== u.team && o.stealth === 0 && gapOf(u, o) <= u.range);
      const idle = on?.alive === true && on !== u && gapOf(u, on) > (screens ? 1.6 : u.range) && (screens || on.team === u.team || !foeInReach);
      const n = idle && u.aiming === 0 && span(u.vx, u.vy) < 0.1 * u.speed ? (run.get(u.idx) ?? 0) + 1 : 0;
      run.set(u.idx, n);
      longest = Math.max(longest, n / TICK);
    }
  }
  return longest;
}

describe('no ship is shut in behind its own side', () => {
  // Every ship brakes for its own side, so every ship needs a way round it. Before the guns, the healers, the flankers
  // and the screens had one they stood this long (the live engine v4.4, whose ships shove through each other: 0 s).
  const GUNS: Comp = { SNIPER: 10, GUARDIAN: 3, SHIELD: 2, REPAIR: 2 };
  const SHUT_IN: readonly [string, Comp, Comp, (typeof FORMATIONS)[number]][] = [
    ['a Bomber (15.5 s)', { BULWARK: 3, SHIELD: 2, SNIPER: 6, REPAIR: 2, BOMBER: 3, GUARDIAN: 1 }, GUNS, 'FORTRESS'],
    ['a Repair ship (14.1 s)', GUNS, { SWARM: 4, BULWARK: 3, SNIPER: 5, SHIELD: 2, REPAIR: 2, SHREDDER: 1 }, 'FORTRESS'],
    ['a screening Shield (63.5 s)', GUNS, GUNS, 'FORTRESS'],
    ['an Assassin (8.1 s)', { ASSASSIN: 10, SHIELD: 3, REPAIR: 3, SNIPER: 4 }, { ASSASSIN: 10, SHIELD: 3, REPAIR: 3, SNIPER: 4 }, 'FORTRESS'],
  ];
  it.each(SHUT_IN)('%s goes round its own side to its work', (_, a, d, formation) => {
    expect(longestStand(field(a, d, formation))).toBeLessThan(2);
  }, 60_000);

  it('a far gun going round its own keeps its shot for its mark', () => {
    // two still tanks hull to hull before a Shredder, its armoured mark out of reach and a drone in it
    const s = createField({
      seed: 1,
      attack: { fleet: fleetOf({ BULWARK: 2, SHREDDER: 1 }), places: [{ x: 22.9, y: 44 }, { x: 25.1, y: 44 }, { x: 24, y: 46 }] },
      defence: { fleet: fleetOf({ BULWARK: 1, SWARM: 1 }), formation: 'STANDARD', places: [{ x: 24, y: 24 }, { x: 24, y: 33 }] },
    });
    for (const g of s.groups) g.engaged = true;
    for (const u of s.ships) if (u.ship !== 'SHREDDER') { u.speed = 0; u.hitDamage = 1e-6; u.hp = u.maxHp = 1e6; }
    const gun = s.ships.find((u) => u.ship === 'SHREDDER')!, tank = s.ships.find((u) => u.ship === 'BULWARK' && u.team === 'DEFENSE')!;
    let queued = false;
    for (let t = 0; t < 12 * TICK && gapOf(gun, tank) > gun.range; t++) {
      stepField(s);
      queued ||= gun.queued;
      for (const e of s.events) if (e.kind === 'SHOT' && e.by === gun.idx) expect(s.ships[e.to]!.ship).toBe('BULWARK');
    }
    expect(queued).toBe(true);
    expect(gapOf(gun, tank)).toBeLessThanOrEqual(gun.range);
  });
});

describe('a crowded field is fair and repeats', () => {
  it('two like crowds mirror each other to the last bit', () => {
    const crowd = fleetOf({ SWARM: 30, HUNTER: 6 });
    const s = createField({ seed: 1, attack: { fleet: crowd, places: homeLine(crowd) }, defence: { fleet: crowd, formation: 'STANDARD' } });
    const a = s.ships.filter((u) => u.team === 'ATTACK'), d = s.ships.filter((u) => u.team === 'DEFENSE');
    for (let t = 0; t < 12 * TICK && !s.finished; t++) {
      stepField(s);
      a.forEach((u, i) => { expect([u.x - d[i]!.x, u.sy + d[i]!.sy, u.hp - d[i]!.hp]).toEqual([0, 0, 0]); });
    }
  });
});

describe('a wide front (owner 2026-12-25): the Standard line-up of a crowd opens', () => {
  const rows = (fleet: FleetShip[], formation: (typeof FORMATIONS)[number]) => {
    const places = formationPlaces(fleet, formation, 'ATTACK');
    return { deep: new Set(places.map((p) => p.y)).size, wide: Math.max(...places.map((p) => p.x)) - Math.min(...places.map((p) => p.x)) };
  };

  it('a front that would stand more than three rows deep opens wider', () => {
    const small = rows(fleetOf({ SWARM: 20 }), 'STANDARD'), big = rows(fleetOf({ SWARM: 40 }), 'STANDARD');
    expect(small.deep).toBe(3);
    expect(big.wide).toBeGreaterThan(small.wide + 3);
  });

  // The camera shows the fight at 10.3 px a tile or nearer (owner 2026-12-22, `SHIP_PX`): 30 tiles between the outer ships
  // on a 350 px phone. A wider front would make every ship small.
  it('the largest front stays as wide as a phone shows with its ships readable', () => {
    for (const n of [18, 24, 40]) {
      const fleet = fleetOf({ SWARM: n }), s = createField({ seed: 1, attack: { fleet, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, defence: { fleet, formation: 'STANDARD' } });
      const x = s.ships.map((u) => u.x);
      expect(Math.max(...x) - Math.min(...x), String(n)).toBeLessThanOrEqual(30);
    }
  });

  it('a front of up to three rows stands no wider than it always did', () => {
    for (const n of [6, 14, 20]) expect(rows(fleetOf({ SWARM: n }), 'STANDARD').wide, String(n)).toBeLessThan(28);
  });

  it('every ship of a big fleet stands on the field, clear of the others', () => {
    const fleet = fleetOf({ SWARM: 45, BULWARK: 10, SHIELD: 4 });
    const places = formationPlaces(fleet, 'STANDARD', 'ATTACK');
    places.forEach((p, i) => {
      expect(p).not.toBeNull();
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(MEYDAN.width);
      for (let j = 0; j < i; j++) expect(span(p.x - places[j]!.x, p.y - places[j]!.y)).toBeGreaterThanOrEqual(0.98 * (placeRoom(fleet[i]!.ship) + placeRoom(fleet[j]!.ship)));
    });
  });
});
