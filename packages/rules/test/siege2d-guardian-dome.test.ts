import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import {
  DOME, FIELD_ROLE, MEYDAN, createField, createSiege, deployShip, formationPlaces, stepField, stepSiege,
  type FieldShip, type FieldState, type FleetShip, type SiegeLayoutItem, type SiegeState,
} from '../src/siege2d/index.js';
import { span, THREAT_FADE } from '../src/siege2d/mind/board.js';
import { command } from '../src/siege2d/mind/commander.js';
import { worthOf } from '../src/siege2d/mind/utility.js';

/**
 * THE GUARDIAN'S DOME (owner K2 2026-12-08, savas-kalbi-plani §4.1; built 2026-12-17, docs/savas-zekasi-plani-2026-12-16.md
 * §6 G3). A dome round the Guardian takes every foe shot that comes into it from outside — at a ship under it or behind
 * it — whole, as a Shield's barrier does (Spring's exterior shield, FAF's bubble, Winston's dome); a foe that gets inside
 * strikes freely, and the Guardian's side fires out. Worn through it is down for a while; an EMP pops it at once.
 */
const one = (ship: ShipType): FleetShip => ({ ship, level: 1, hpLost: 0 });
const T = MEYDAN.tickRate;
const X = MEYDAN.width / 2;
/** The ships stand where they are put and do not move: the dome is seen alone. */
function stage(attack: readonly ShipType[], defence: readonly ShipType[]): { s: FieldState; a: FieldShip[]; d: FieldShip[] } {
  const af = attack.map(one), df = defence.map(one);
  const s = createField({ seed: 1, attack: { fleet: af, places: formationPlaces(af, 'STANDARD', 'ATTACK') }, defence: { fleet: df, formation: 'STANDARD' } });
  for (const u of s.ships) u.speed = 0;
  for (const g of s.groups) g.engaged = true;
  return { s, a: s.ships.filter((u) => u.team === 'ATTACK'), d: s.ships.filter((u) => u.team === 'DEFENSE') };
}
const put = (u: FieldShip, x: number, y: number): void => { u.x = x; u.y = y; u.sy = y - MEYDAN.depth / 2; };
interface Seen { hits: { by: number; to: number }[]; blocks: { by: number; to: number; meant: number; x: number; y: number }[]; overloads: number[]; raises: number[]; bursts: { x: number; y: number }[] }
function run(s: FieldState, seconds: number, until?: (seen: Seen) => boolean): Seen {
  const seen: Seen = { hits: [], blocks: [], overloads: [], raises: [], bursts: [] };
  for (let t = 0; t < seconds * T && !(until?.(seen) ?? false); t++) {
    stepField(s);
    for (const e of s.events) {
      if (e.kind === 'HIT') seen.hits.push({ by: e.by, to: e.to });
      if (e.kind === 'BLOCK') seen.blocks.push({ by: e.by, to: e.to, meant: e.meant, x: e.x, y: e.y });
      if (e.kind === 'OVERLOAD') seen.overloads.push(s.tick);
      if (e.kind === 'RAISE') seen.raises.push(s.tick);
      if (e.kind === 'BURST') seen.bursts.push({ x: e.x, y: e.y });
    }
  }
  return seen;
}
const struck = (seen: Seen, u: FieldShip, by?: FieldShip): boolean => seen.hits.some((h) => h.to === u.idx && (by === undefined || h.by === by.idx));

describe('the Guardian carries a dome, and no longer taunts (owner K2: the dome takes the place of the taunt)', () => {
  it('its card: a dome pool, no taunt; the Shield still taunts', () => {
    expect(FIELD_ROLE.GUARDIAN.taunts).toBe(false);
    expect(FIELD_ROLE.GUARDIAN.dome ?? 0).toBeGreaterThan(0);
    expect(FIELD_ROLE.SHIELD.taunts).toBe(true);
    const { d: [g] } = stage(['SNIPER'], ['GUARDIAN']);
    expect(g!.dome).toBe(DOME.radius);
    expect(g!.barrier).toBe(g!.barrierMax);
  });
});

describe('the dome stops what comes into it from outside', () => {
  it('a shot from outside at a ship under the dome stops at the dome\'s edge: the dome wears, no hull does', () => {
    const { s, a: [sniper], d: [g, mark] } = stage(['SNIPER'], ['GUARDIAN', 'SNIPER']);
    put(g!, X, 10); put(mark!, X + 2, 10); put(sniper!, X, 24);
    sniper!.pick = 'BACKLINE';
    const seen = run(s, 5);
    expect(struck(seen, mark!, sniper), 'the ship under the dome').toBe(false);
    expect(struck(seen, g!, sniper), 'the Guardian is under its own dome').toBe(false);
    expect(g!.barrier).toBeLessThan(g!.barrierMax);
    const mine = seen.blocks.filter((b) => b.by === sniper!.idx);
    expect(mine.length).toBeGreaterThan(0);
    for (const b of mine) {
      expect(b.to).toBe(g!.idx);
      expect(span(b.x - g!.x, b.y - g!.y), 'it meets the dome at its edge').toBeCloseTo(DOME.radius, 6);
    }
  });

  it('a ship behind the dome is covered too: the shot meets the dome on its way', () => {
    const { s, a: [sniper], d: [g, mark] } = stage(['SNIPER'], ['GUARDIAN', 'SNIPER']);
    put(g!, X, 12); put(mark!, X, 4); put(sniper!, X, 24);
    sniper!.pick = 'BACKLINE';
    const seen = run(s, 5);
    expect(struck(seen, mark!, sniper)).toBe(false);
    expect(g!.barrier).toBeLessThan(g!.barrierMax);
  });

  it('a ship beside the dome, the line of fire not crossing it, is struck', () => {
    const { s, a: [sniper], d: [g, mark] } = stage(['SNIPER'], ['GUARDIAN', 'SNIPER']);
    put(g!, X, 10); put(mark!, X + 9, 10); put(sniper!, X + 9, 24);
    sniper!.pick = 'BACKLINE';
    const seen = run(s, 5);
    expect(struck(seen, mark!, sniper)).toBe(true);
    expect(g!.barrier).toBe(g!.barrierMax);
  });

  it('a foe that gets inside the dome strikes the ships under it (Winston: inside, nothing stands between)', () => {
    const { s, a: [hunter], d: [g, mark] } = stage(['HUNTER'], ['GUARDIAN', 'SNIPER']);
    put(g!, X, 10); put(mark!, X + 2, 10); put(hunter!, X + 2, 12.5);
    expect(span(hunter!.x - g!.x, hunter!.y - g!.y)).toBeLessThan(DOME.radius);
    const seen = run(s, 4);
    expect(struck(seen, mark!, hunter)).toBe(true);
    expect(g!.barrier).toBe(g!.barrierMax);
  });

  it('its own side fires out of it freely', () => {
    const { s, a: [far], d: [g, gun] } = stage(['SNIPER'], ['GUARDIAN', 'SNIPER']);
    put(g!, X, 10); put(gun!, X + 2, 10); put(far!, X, 26);
    far!.hp = far!.maxHp = 5000; // a harmless ship is no mark; this one lives through it
    gun!.pick = 'NEAREST';
    expect(struck(run(s, 5), far!, gun)).toBe(true);
  });
});

describe('the dome holds, breaks under fire and comes back (Starsector overload; FAF ShieldRechargeTime)', () => {
  it('worn through, it is down for its overload: shots reach the ships under it; then it comes back at its raised share', () => {
    const { s, a: [sniper], d: [g, mark] } = stage(['SNIPER'], ['GUARDIAN', 'SNIPER']);
    put(g!, X, 10); put(mark!, X + 2, 10); put(sniper!, X, 24);
    sniper!.pick = 'BACKLINE';
    sniper!.hp = sniper!.maxHp = 5000;
    mark!.hp = mark!.maxHp = 5000;
    g!.barrier = 1;
    let markHit = -1, raisedAt = -1;
    const brokeAt: number[] = [];
    for (let t = 0; t < (DOME.downSeconds + 4) * T; t++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'OVERLOAD' && e.to === g!.idx) brokeAt.push(s.tick);
        if (e.kind === 'RAISE' && e.to === g!.idx && raisedAt < 0) { raisedAt = s.tick; expect(g!.barrier).toBeCloseTo(g!.barrierMax * DOME.raised, 9); }
        if (e.kind === 'HIT' && e.to === mark!.idx && e.by === sniper!.idx && markHit < 0) markHit = s.tick;
      }
    }
    expect(brokeAt.length).toBeGreaterThan(0);
    expect(markHit).toBeGreaterThan(brokeAt[0]!);
    expect(markHit).toBeLessThan(raisedAt);
    // down for its overload, counted from the tick it breaks (the barriers mend after the blows land, so that tick counts)
    expect(raisedAt - brokeAt[0]!).toBe(Math.round(DOME.downSeconds * T) - 1);
  });

  it('unhurt for a while, it mends itself', () => {
    const { s, a: [far], d: [g] } = stage(['SNIPER'], ['GUARDIAN']);
    put(far!, X, 60); put(g!, X, 2);
    const start = g!.barrierMax * 0.2;
    g!.barrier = start;
    run(s, 6);
    expect(g!.barrier).toBeGreaterThan(start + DOME.mendPerSecond * 3);
  });

  it('an EMP shot that meets the dome pops it at once, however full it was', () => {
    const { s, a: [emp], d: [g, mark] } = stage(['EMP'], ['GUARDIAN', 'SNIPER']);
    put(g!, X, 10); put(mark!, X + 2, 10); put(emp!, X, 22);
    expect(g!.barrier).toBe(g!.barrierMax);
    const seen = run(s, 8, (x) => x.blocks.some((b) => b.by === emp!.idx) && x.overloads.length > 0);
    expect(seen.blocks.some((b) => b.by === emp!.idx && b.to === g!.idx)).toBe(true);
    expect(seen.overloads.length).toBe(1);
    expect(g!.barrier).toBe(0);
    expect(g!.down).toBe(Math.round(DOME.downSeconds * T) - 1);
  });

  it('an EMP that gets under the dome and pulses the Guardian pops its dome too (its shot, from inside, is not stopped)', () => {
    const { s, a: [emp], d: [g] } = stage(['EMP'], ['GUARDIAN']);
    put(g!, X, 10); put(emp!, X + 1, 13.4);
    expect(span(emp!.x - g!.x, emp!.y - g!.y)).toBeLessThan(DOME.radius);
    emp!.pick = 'NEAREST';
    const seen = run(s, 8, (x) => x.overloads.length > 0);
    expect(seen.overloads.length).toBe(1);
    expect(g!.barrier).toBe(0);
    expect(g!.hp).toBeLessThan(g!.maxHp);
  });
});

describe('what else meets the dome', () => {
  it('a Bomber\'s shell that meets the dome bursts on it: the dome takes it once, the ships under it nothing', () => {
    const { s, a: [bomber], d: [g, m1, m2] } = stage(['BOMBER'], ['GUARDIAN', 'SNIPER', 'SNIPER']);
    put(g!, X, 10); put(m1!, X - 2, 10.5); put(m2!, X + 2, 10.5); put(bomber!, X, 23);
    const seen = run(s, 8, (x) => x.bursts.length > 0);
    expect(seen.bursts.length).toBe(1);
    expect(span(seen.bursts[0]!.x - g!.x, seen.bursts[0]!.y - g!.y), 'it bursts at the dome\'s edge').toBeCloseTo(DOME.radius, 6);
    for (const u of [g!, m1!, m2!]) expect(u.hp).toBe(u.maxHp);
    const worn = g!.barrierMax - g!.barrier;
    expect(worn).toBeGreaterThan(0);
    expect(worn).toBeLessThanOrEqual(bomber!.hitDamage * 1.0001);
  });

  it('a lance runs through the dome: every ship under it on its line wears the dome, the ship past it is struck', () => {
    const { s, a: [lancer], d: [g, inside, past] } = stage(['LANCER'], ['GUARDIAN', 'SNIPER', 'SNIPER']);
    put(g!, X, 10); put(inside!, X, 12.6); put(past!, X, 4.6); put(lancer!, X, 26);
    lancer!.pick = 'NEAREST';
    const seen = run(s, 6, (x) => x.hits.some((h) => h.by === lancer!.idx));
    expect(struck(seen, past!, lancer), 'past the dome').toBe(true);
    expect(struck(seen, inside!, lancer), 'under the dome').toBe(false);
    expect(struck(seen, g!, lancer), 'the Guardian').toBe(false);
    expect(g!.barrier).toBeLessThan(g!.barrierMax);
  });
});

describe('the foe\'s mind sees where its shot will land', () => {
  it('a Hunter weighs a light ship under the dome less than a like one in the open', () => {
    const { s, a: [hunter], d: [g, under, open] } = stage(['HUNTER'], ['GUARDIAN', 'SNIPER', 'SNIPER']);
    put(g!, X, 10); put(under!, X + 2, 10); put(open!, X + 12, 10); put(hunter!, X + 7, 16);
    const foes = s.ships.filter((u) => u.team === 'DEFENSE');
    const sight = { barriers: [g!], strikers: new Map<number, FieldShip[]>(), back: [], cabled: new Set<number>() };
    expect(worthOf(hunter!, under!, foes, sight, T)).toBeLessThan(worthOf(hunter!, open!, foes, sight, T));
  });
});

describe('the Guardian\'s post (Tactical Position Selection; CoC Grand Warden: it seeks out groups of its side)', () => {
  type Place = [ShipType, number, number];
  function field(attack: readonly Place[], defence: readonly Place[]): FieldState {
    const fleet = (list: readonly Place[]) => list.map(([ship]) => ({ ship, level: 1, hpLost: 0 }));
    const places = (list: readonly Place[]) => list.map(([, x, y]) => ({ x, y }));
    const s = createField({ seed: 1, attack: { fleet: fleet(attack), places: places(attack) }, defence: { fleet: fleet(defence), formation: 'STANDARD', places: places(defence) } });
    for (const g of s.groups) g.engaged = true;
    return s;
  }
  /** What is at stake on a ship: the share of its hull its fire takes in the commander's 3 s (fades a tick, no striker). */
  const feel = (u: FieldShip, stake: number): void => { u.threat = (stake * u.hp) / 3 / THREAT_FADE; };
  const post = (g: FieldShip, s: FieldState): { x: number; sy: number } => {
    const w = s.ships[g.ward]!;
    return { x: w.x + g.postX, sy: w.sy + g.postSy };
  };

  it('three ships under fire side by side draw it before one under heavier fire alone: its post takes all three under the dome', () => {
    const s = field([['GUARDIAN', 24, 50], ['SNIPER', 14, 58], ['SNIPER', 16.2, 58], ['SNIPER', 15, 60], ['SNIPER', 34, 58]], [['HUNTER', 24, 6]]);
    const snipers = s.ships.filter((u) => u.ship === 'SNIPER');
    const group = snipers.slice(0, 3), alone = snipers[3]!;
    const g = s.ships.find((u) => u.ship === 'GUARDIAN')!;
    for (const u of group) feel(u, 0.2);
    feel(alone, 0.45);
    command(s, 'ATTACK', T);
    expect(group.map((u) => u.idx)).toContain(g.ward);
    const p = post(g, s);
    for (const u of group) expect(span(u.x - p.x, u.sy - p.sy)).toBeLessThanOrEqual(DOME.radius);
    for (const u of s.ships) if (u !== g && u.alive && u.team === g.team) expect(span(u.x - p.x, u.sy - p.sy)).toBeGreaterThanOrEqual(u.radius + g.radius - 1e-9);
  });

  it('it flies to its post and holds it: the three stay under its dome, no hull pressed into another', () => {
    const s = field([['GUARDIAN', 24, 50], ['SNIPER', 14, 58], ['SNIPER', 16.2, 58], ['SNIPER', 15, 60], ['SNIPER', 34, 58]], [['HUNTER', 24, 6]]);
    const snipers = s.ships.filter((u) => u.ship === 'SNIPER');
    const group = snipers.slice(0, 3);
    const g = s.ships.find((u) => u.ship === 'GUARDIAN')!;
    for (const u of snipers) u.speed = 0;
    for (const u of s.ships.filter((o) => o.team === 'DEFENSE')) u.speed = 0;
    let under = 0, ticks = 0;
    for (let t = 0; t < 10 * T; t++) {
      for (const u of group) feel(u, 0.2);
      feel(snipers[3]!, 0.45);
      stepField(s);
      if (t < 7 * T) continue;
      ticks++;
      if (group.every((u) => span(u.x - g.x, u.sy - g.sy) <= DOME.radius)) under++;
    }
    expect(under).toBe(ticks);
  });
});

describe('a Guardian left with menders only (owner 2026-12-22, docs/gemi-zekasi-incelemesi-2026-12-22.md)', () => {
  it.each(['SNIPER', 'SHREDDER', 'VORTEX', 'EMP'] as const)('fights on beside its Repair ship: a lone %s falls to it as it falls to the Guardian alone', (foe) => {
    const beside = (fleet: readonly ShipType[]): FieldState['winner'] => {
      const of = (list: readonly ShipType[]) => list.map((ship) => ({ ship, level: 3, hpLost: 0 }));
      const attack = of(fleet);
      const s = createField({ seed: 5, attack: { fleet: attack, places: formationPlaces(attack, 'STANDARD', 'ATTACK') }, defence: { fleet: of([foe]), formation: 'STANDARD' } });
      while (!s.finished) stepField(s);
      return s.winner;
    };
    expect(beside(['GUARDIAN'])).toBe('ATTACK');
    expect(beside(['GUARDIAN', 'REPAIR'])).toBe('ATTACK');
  });
});

describe('the dome in the siege (K1: one ship in both battles)', () => {
  const B = (id: string, x: number, y: number): SiegeLayoutItem => ({ id, kind: 'BUILDING', type: 'BASTION', level: 1, x, y });
  const still = (s: SiegeState): void => { for (const u of s.units) { u.speed = 0; u.hitDamage = 0; } };
  /** Steps until a barrier stops a round. */
  const stopped = (s: SiegeState) => {
    for (let i = 0; i < 60; i++) { stepSiege(s); const e = s.events.find((x) => x.kind === 'BLOCK'); if (e) return e; }
    throw new Error('nothing was stopped');
  };

  it('a tower\'s shot at a ship under the dome stops on the dome', () => {
    const s = createSiege({ layout: [B('c', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 21.5, y: 29.5 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 23.5, y: 29.5 });
    still(s);
    const [g, gun] = [s.units[0]!, s.units[1]!];
    expect(g.dome).toBe(DOME.radius);
    s.buildings[0]!.targetIdx = gun.idx;
    const stop = stopped(s);
    expect(gun.hp).toBe(gun.maxHp);
    expect(g.hp).toBe(g.maxHp);
    expect(g.barrier).toBeLessThan(g.barrierMax);
    expect(stop.by).toBe(g.idx);
    expect(span(stop.x - g.x, stop.y - g.y), 'the tower tells where: on the dome\'s edge').toBeCloseTo(DOME.radius, 6);
  });

  /** docs/gemi-zekasi-incelemesi-2026-12-22.md M11: the screen drew every stopped shot on through to the hull. */
  it('a round\'s barrier is told as it leaves, and none once nothing stands in its way', () => {
    const s = createSiege({ layout: [B('c', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 27.5 });
    deployShip(s, { ship: 'SNIPER', level: 1, x: 21.5, y: 29.5 });
    still(s);
    const [w, gun] = [s.units[0]!, s.units[1]!], tower = s.buildings[0]!;
    for (const u of s.units) u.turnRate = 0;
    w.face = -Math.PI / 2;
    tower.targetIdx = gun.idx;
    const shot = () => { for (let i = 0; i < 60; i++) { stepSiege(s); const e = s.events.find((x) => x.kind === 'SHOT'); if (e) return e; } return undefined; };
    expect(shot()).toMatchObject({ to: { kind: 'UNIT', idx: gun.idx }, stop: { by: w.idx } });
    expect(gun.hp).toBe(gun.maxHp);
    w.down = 1000; w.barrier = 0;
    expect(shot()).toMatchObject({ to: { kind: 'UNIT', idx: gun.idx }, stop: null });
    while (gun.hp === gun.maxHp) stepSiege(s);
  });

  it('a mortar\'s shell that meets the dome tells its edge', () => {
    const s = createSiege({ layout: [{ id: 'm', kind: 'BUILDING', type: 'MORTAR', level: 1, x: 20, y: 20 }], seed: 1 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 21.5, y: 29.5 });
    still(s);
    const g = s.units[0]!;
    const stop = stopped(s);
    expect(stop.by).toBe(g.idx);
    expect(span(stop.x - g.x, stop.y - g.y)).toBeCloseTo(DOME.radius, 6);
  });

  it('worn through, it is down for its overload and comes back at its raised share', () => {
    const s = createSiege({ layout: [B('c', 20, 20)], seed: 1 });
    deployShip(s, { ship: 'GUARDIAN', level: 1, x: 21.5, y: 29.5 });
    still(s);
    const g = s.units[0]!;
    g.barrier = 1;
    stopped(s);
    expect(g.barrier).toBe(0);
    expect(g.down).toBe(Math.round(DOME.downSeconds * 30));
    g.hp = g.maxHp = 1e6;
    for (let i = 0; i < Math.round(DOME.downSeconds * 30); i++) stepSiege(s);
    expect(g.down).toBe(0);
    expect(g.barrier).toBeCloseTo(g.barrierMax * DOME.raised, 0);
  });
});
