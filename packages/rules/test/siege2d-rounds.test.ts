import { describe, expect, it } from 'vitest';
import type { ModuleId } from '../src/base2d/modules.js';
import type { ShipType } from '../src/base2d/ships.js';
import { FIELD_ROLE, MIRROR, SIEGE, SWEEP, createSiege, deployShip, hashSiege, stepSiege, surrender, type SiegeEvent, type SiegeLayoutItem, type SiegeMark, type SiegeState } from '../src/siege2d/index.js';
import { fireGun, fireShip, landRounds } from '../src/siege2d/rounds.js';

/**
 * THE SIEGE STRIKES AS THE FIELD DOES (owner 2026-12-29, docs/kusatma-atis-plani-2026-12-29.md): a blow flies, and does
 * what it does as it lands; the rules tell every one of them. A target the blows in the air will finish draws no more.
 */
const at = (id: string, type: SiegeLayoutItem['type'], x: number, y: number, level = 3): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, x, y, level } as SiegeLayoutItem);
const wall = (x: number, y: number, level = 3): SiegeLayoutItem => ({ id: `w${String(x)}-${String(y)}`, kind: 'WALL', x, y, level } as SiegeLayoutItem);
const FAR = at('cc', 'COMMAND_CENTER', 36, 36);
function siege(layout: SiegeLayoutItem[], ships: { ship: ShipType; x: number; y: number; part?: ModuleId }[]): SiegeState {
  const s = createSiege({ layout, seed: 1 });
  for (const { ship, x, y, part } of ships) deployShip(s, { ship, level: 1, x, y, ...(part ? { modules: [{ id: part, level: 1 }] } : {}) });
  s.firstDropTick = 0;
  return s;
}
type Told = SiegeEvent & { tick: number };
/** Steps until `stop` (at most `seconds`), every event with the tick it was told on. */
function play(s: SiegeState, seconds: number, stop: (told: readonly Told[]) => boolean = () => false): Told[] {
  const told: Told[] = [];
  for (let i = 0; i < seconds * SIEGE.tickRate && !s.finished && !stop(told); i++) {
    const tick = s.tick;
    stepSiege(s);
    told.push(...s.events.map((e) => ({ ...e, tick })));
  }
  return told;
}
const of = <K extends SiegeEvent['kind']>(told: readonly Told[], kind: K) => told.filter((e): e is Extract<SiegeEvent, { kind: K }> & { tick: number } => e.kind === kind);
const building = (s: SiegeState, id: string) => s.buildings.find((b) => b.id === id)!;

describe('a blow over the base flies before it lands', () => {
  it.each<ShipType>(['SWARM', 'BULWARK', 'SNIPER', 'BOMBER', 'LANCER'])('%s: the building is whole while the round is in the air, and loses what the HIT says as it lands', (ship) => {
    const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12)], [{ ship, x: 13.5, y: 18 }]);
    const a = building(s, 'a');
    const shots = of(play(s, 20, (t) => of(t, 'SHOT').length > 0), 'SHOT');
    expect(shots[0]).toMatchObject({ to: { kind: 'BUILDING', idx: a.idx } });
    expect(shots[0]!.flight).toBeGreaterThanOrEqual(3);
    expect(a.hp).toBe(a.maxHp);
    const hit = of(play(s, 2, (t) => of(t, 'HIT').length > 0), 'HIT')[0]!;
    expect(hit.tick - shots[0]!.tick).toBe(shots[0]!.flight);
    expect(hit.to).toEqual({ kind: 'BUILDING', idx: a.idx });
    expect(hit.amount).toBeCloseTo(FIELD_ROLE[ship].blow, 6);
  });
  it('a farther mark is a longer flight, and a Bomber lobs longer than a Sniper shoots', () => {
    const flightOf = (ship: ShipType) => of(play(siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12)], [{ ship, x: 13.5, y: 22 }]), 20, (t) => of(t, 'SHOT').length > 0), 'SHOT')[0]!.flight;
    expect(flightOf('SNIPER')).toBeGreaterThan(flightOf('SWARM'));
    expect(flightOf('BOMBER')).toBeGreaterThan(flightOf('SNIPER'));
  });
  it('a gun\'s round flies too: the ship is hurt as it lands, by what the HIT says', () => {
    const s = siege([FAR, at('gun', 'BASTION', 14, 14)], [{ ship: 'HUNTER', x: 15.5, y: 21 }]);
    const u = s.units[0]!;
    const shot = of(play(s, 5, (t) => of(t, 'SHOT').some((e) => e.by.kind === 'BUILDING')), 'SHOT').find((e) => e.by.kind === 'BUILDING')!;
    expect(shot.to).toEqual({ kind: 'UNIT', idx: u.idx });
    expect(u.hp).toBe(u.maxHp);
    const hit = of(play(s, 2, (t) => of(t, 'HIT').some((e) => e.to.kind === 'UNIT')), 'HIT').find((e) => e.to.kind === 'UNIT')!;
    expect(hit.tick - shot.tick).toBe(shot.flight);
    expect(hit.amount).toBeCloseTo(u.maxHp - u.hp, 6);
  });
  it('a wall piece falls as the round lands on it, not as it leaves', () => {
    const ring = [10, 11, 12, 13, 14, 15, 16, 17].flatMap((x) => [wall(x, 10, 1), wall(x, 17, 1)]).concat([11, 12, 13, 14, 15, 16].flatMap((y) => [wall(10, y, 1), wall(17, y, 1)]));
    const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12), ...ring], [{ ship: 'BULWARK', x: 13.5, y: 21 }]);
    for (let i = 0; i < s.walls.length; i++) if (s.walls[i]! > 0) s.walls[i] = 30;
    const told = play(s, 60, () => s.walls.some((hp, i) => s.wallMaxHp[i]! > 0 && hp === 0));
    const last = told.at(-1)!;
    expect(last).toMatchObject({ kind: 'HIT', to: { kind: 'WALL' } });
    expect(s.walls[(last as Extract<SiegeEvent, { kind: 'HIT' }>).to.idx]).toBe(0);
  });
});

describe('nothing is fired at what the rounds in the air will finish', () => {
  it('one more round than it takes is never in the air at a building', () => {
    const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12, 1), at('b', 'CRYSTAL_STORAGE', 17, 12, 1)], Array.from({ length: 8 }, (_, i) => ({ ship: 'SNIPER' as const, x: 9 + i * 1.5, y: 19 })));
    const a = building(s, 'a'), blow = FIELD_ROLE.SNIPER.blow;
    a.hp = blow * 3 - 1;
    const told = play(s, 12, () => !a.alive);
    expect(a.alive).toBe(false);
    expect(of(told, 'SHOT').filter((e) => e.to.kind === 'BUILDING' && e.to.idx === a.idx)).toHaveLength(3);
  });
  it('a gun passes over a ship its neighbour\'s round will finish', () => {
    const s = siege([FAR, at('g1', 'BASTION', 12, 14), at('g2', 'BASTION', 16, 14)], [{ ship: 'HUNTER', x: 15.5, y: 20 }, { ship: 'HUNTER', x: 15.5, y: 21.5 }]);
    for (const u of s.units) u.hp = 1;
    const shots = of(play(s, 3, () => s.units.every((u) => !u.alive)), 'SHOT').filter((e) => e.by.kind === 'BUILDING');
    expect(shots.map((e) => e.to.idx).sort()).toEqual([0, 1]);
  });
});

describe('what else a blow does, it does as it lands', () => {
  it('an EMP jams the gun as its round lands', () => {
    const s = siege([FAR, at('gun', 'BASTION', 14, 14)], [{ ship: 'EMP', x: 15.5, y: 21 }]);
    const gun = building(s, 'gun');
    const shot = of(play(s, 20, (t) => of(t, 'SHOT').some((e) => e.by.kind === 'UNIT')), 'SHOT').find((e) => e.by.kind === 'UNIT')!;
    expect(gun.locked).toBe(0);
    for (let i = 0; i < shot.flight; i++) stepSiege(s);
    expect(gun.locked).toBeGreaterThan(0);
  });
  it('an Assassin is seen as its first blow lands, not as it leaves: a loaded gun gets no shot it never had', () => {
    const s = siege([FAR, at('gun', 'BASTION', 14, 14)], [{ ship: 'ASSASSIN', x: 15.5, y: 20 }]);
    const gun = building(s, 'gun');
    gun.hp = 1;
    const told = play(s, 20, () => !gun.alive);
    const shots = of(told, 'SHOT');
    expect(shots[0]!.by).toEqual({ kind: 'UNIT', idx: 0 });
    expect(shots.filter((e) => e.by.kind === 'BUILDING')).toEqual([]);
    expect(gun.alive).toBe(false);
    stepSiege(s);
    stepSiege(s);
    expect(s.units[0]!.stealth).toBe(0);
  });
  it('a mortar shell tells where it burst, as it lands: where its mark is by then, not where it was as it left', () => {
    const s = siege([FAR, at('m', 'MORTAR', 14, 10)], [{ ship: 'SWARM', x: 15.5, y: 20 }]);
    const u = s.units[0]!;
    u.speed = 0; u.hitDamage = 0; u.hp = u.maxHp = 5000;
    const told = play(s, 200, () => s.rounds.length > 0);
    expect(of(told, 'BURST')).toEqual([]);
    u.x += 0.7;
    const landed = play(s, 60, () => s.events.some((e) => e.kind === 'BURST'));
    expect(of(landed, 'BURST')[0]).toMatchObject({ by: { kind: 'BUILDING', idx: building(s, 'm').idx }, x: u.x, y: u.y, stopped: false });
    expect(of(landed, 'BURST')[0]!.radius).toBeGreaterThan(1);
  });
  it.each(['MORTAR', 'BOMBER'] as const)('a burst tells whose it was on every hull it hurts: %s', (by) => {
    const s = siege([FAR, at('m', 'MORTAR', 14, 10)], [{ ship: 'BOMBER', x: 10, y: 20 }, { ship: 'HUNTER', x: 15.5, y: 20 }, { ship: 'HUNTER', x: 16, y: 20 }]);
    const [bomber, ...marks] = s.units, to: SiegeMark = { kind: 'UNIT', idx: marks[0]!.idx };
    for (const u of marks) { u.team = 'DEFENSE'; u.hp = u.maxHp = 5000; }
    const whose: SiegeMark = by === 'MORTAR' ? { kind: 'BUILDING', idx: building(s, 'm').idx } : { kind: 'UNIT', idx: bomber!.idx };
    if (by === 'MORTAR') fireGun(s, building(s, 'm'), marks[0]!, 50, 1.5); else fireShip(s, bomber!, to, 50, 1.5);
    s.tick = s.rounds[0]!.land;
    s.events = [];
    landRounds(s);
    expect(s.events.flatMap((e) => (e.kind === 'HIT' && e.to.kind === 'UNIT' ? [[e.by, e.to.idx]] : []))).toEqual(marks.map((u) => [whose, u.idx]));
  });
  it('a ship\'s round that a barrier stops flies only as far as the barrier, as on the field', () => {
    const s = siege([FAR], [{ ship: 'SNIPER', x: 10, y: 20 }, { ship: 'SHIELD', x: 14, y: 20 }, { ship: 'HUNTER', x: 24, y: 20 }]);
    const [u, shield, mark] = s.units;
    shield!.team = mark!.team = 'DEFENSE';
    shield!.face = Math.PI;
    fireShip(s, u!, { kind: 'UNIT', idx: mark!.idx }, 50);
    expect(s.rounds[0]!.stop).toMatchObject({ by: shield!.idx });
    expect(s.rounds[0]!.land - s.tick).toBe(Math.max(3, Math.round((4 / FIELD_ROLE.SNIPER.fly) * SIEGE.tickRate)));
  });
  it('a Ricochet hops from the building it struck, a flight of its own', () => {
    const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12), at('b', 'CRYSTAL_STORAGE', 16, 12)], [{ ship: 'SNIPER', x: 13.5, y: 20, part: 'RICOCHET' }]);
    s.units[0]!.order = building(s, 'a').idx;
    const hop = of(play(s, 20, (t) => of(t, 'RICOCHET').length > 0), 'RICOCHET')[0]!;
    expect(hop).toMatchObject({ from: building(s, 'a').idx, to: building(s, 'b').idx });
    expect(building(s, 'b').hp).toBe(building(s, 'b').maxHp);
    for (let i = 0; i < hop.flight; i++) stepSiege(s);
    expect(building(s, 'b').hp).toBeLessThan(building(s, 'b').maxHp);
  });
  it('a Shield\'s front stops a gun\'s round where it stands: the rules say so, and its hull is whole', () => {
    const s = siege([FAR, at('gun', 'BASTION', 14, 14)], [{ ship: 'SHIELD', x: 15.5, y: 20 }]);
    const u = s.units[0]!;
    u.face = -Math.PI / 2;
    const stop = of(play(s, 4, (t) => of(t, 'BLOCK').length > 0), 'BLOCK')[0]!;
    expect(stop.by).toBe(u.idx);
    expect(u.hp).toBe(u.maxHp);
    expect(u.barrier).toBeLessThan(u.barrierMax);
  });
  it('a Mirror\'s round back is a flight, and lands on the gun with its share', () => {
    const s = siege([FAR, at('gun', 'BASTION', 14, 14)], [{ ship: 'MIRROR', x: 15.5, y: 20 }]);
    const gun = building(s, 'gun');
    s.units[0]!.face = -Math.PI / 2;
    s.units[0]!.hitDamage = 0;
    const back = of(play(s, 4, (t) => of(t, 'REFLECT').length > 0), 'REFLECT')[0]!;
    expect(back.to).toBe(gun.idx);
    expect(gun.hp).toBe(gun.maxHp);
    const hit = of(play(s, 2, (t) => of(t, 'HIT').some((e) => e.to.kind === 'BUILDING')), 'HIT').find((e) => e.to.kind === 'BUILDING')!;
    expect(hit.tick - back.tick).toBe(back.flight);
    expect(MIRROR.share).toBe(1);
  });
  it('a Colossus\'s beam comes on the buildings of its arc one after another, within its sweep', () => {
    const s = siege([FAR, at('a', 'ALLOY_STORAGE', 11, 12), at('b', 'CRYSTAL_STORAGE', 14, 12)], [{ ship: 'COLOSSUS', x: 14, y: 20 }]);
    const told = play(s, 30, (t) => of(t, 'HIT').length >= 2);
    const [sweep] = of(told, 'SWEEP'), [first, second] = of(told, 'HIT');
    expect(first!.to.idx).not.toBe(second!.to.idx);
    expect(second!.tick).toBeGreaterThan(first!.tick);
    expect(second!.tick - sweep!.tick).toBeLessThanOrEqual(SWEEP.seconds * SIEGE.tickRate + 1);
  });
});

describe('a heavy gun is seen aiming, and fires no later for it', () => {
  it('a Lancer\'s aim is told its aiming time before its round leaves', () => {
    const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12, 5)], [{ ship: 'LANCER', x: 13.5, y: 20 }]);
    const told = play(s, 25, (t) => of(t, 'SHOT').length >= 2);
    const aims = of(told, 'AIM'), shots = of(told, 'SHOT');
    const ticks = Math.round(FIELD_ROLE.LANCER.aim * SIEGE.tickRate);
    expect(aims.at(-1)).toMatchObject({ by: 0, ticks });
    expect(shots[1]!.tick - aims.at(-1)!.tick).toBe(ticks);
    expect(shots[1]!.tick - shots[0]!.tick).toBe(s.units[0]!.attackTicks);
  });
});

it('the battle waits for the last rounds of a fleet that is gone', () => {
  const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12)], [{ ship: 'SNIPER', x: 13.5, y: 18 }]);
  play(s, 20, (t) => of(t, 'SHOT').length > 0);
  s.units[0]!.hp = 0;
  s.units[0]!.alive = false;
  const told = play(s, 5);
  expect(of(told, 'HIT')).toHaveLength(1);
  expect(s.finished).toBe(true);
});

it('the events are the picture\'s: the fingerprint does not read them', () => {
  const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12)], [{ ship: 'SNIPER', x: 13.5, y: 18 }]);
  play(s, 20, (t) => of(t, 'SHOT').length > 0);
  const seen = hashSiege(s);
  s.events = [];
  expect(hashSiege(s)).toBe(seen);
});

describe('what changes while a round is in the air', () => {
  const guarded = () => {
    const s = siege([FAR, at('gun', 'BASTION', 14, 14)], [{ ship: 'SHIELD', x: 15.5, y: 20 }]);
    s.units[0]!.face = -Math.PI / 2;
    s.units[0]!.hitDamage = 0;
    play(s, 4, (t) => of(t, 'SHOT').some((e) => e.stop !== null));
    expect(s.rounds).toHaveLength(1);
    return { s, u: s.units[0]! };
  };
  it('a barrier that breaks meanwhile still stops the round seen stopped as it left: the hull is whole', () => {
    const { s, u } = guarded();
    u.barrier = 0;
    u.down = 60;
    expect(of(play(s, 1, (t) => of(t, 'BLOCK').length > 0), 'BLOCK')).toHaveLength(1);
    expect(u.hp).toBe(u.maxHp);
  });
  it('a ship lost meanwhile takes nothing more, and its ledger is clear', () => {
    const s = siege([FAR, at('gun', 'BASTION', 14, 14)], [{ ship: 'HUNTER', x: 15.5, y: 20 }, { ship: 'HUNTER', x: 2, y: 2 }]);
    const u = s.units[0]!;
    play(s, 4, (t) => of(t, 'SHOT').some((e) => e.by.kind === 'BUILDING'));
    expect(u.incoming).toBeGreaterThan(0);
    u.hp = 0;
    u.alive = false;
    const told = play(s, 1, () => !s.rounds.some((r) => r.to.kind === 'UNIT' && r.to.idx === u.idx));
    expect(of(told, 'HIT').some((e) => e.to.kind === 'UNIT' && e.to.idx === u.idx)).toBe(false);
    expect(u.incoming).toBe(0);
  });
  it('the last ship\'s last round lands before the siege ends', () => {
    const s = siege([FAR, at('a', 'ALLOY_STORAGE', 12, 12)], [{ ship: 'SNIPER', x: 13.5, y: 18 }]);
    const a = building(s, 'a'), u = s.units[0]!;
    play(s, 20, (t) => of(t, 'SHOT').length > 0);
    u.hp = 0;
    u.alive = false;
    play(s, 2);
    expect(s.finished).toBe(true);
    expect(s.rounds).toEqual([]);
    expect(a.hp).toBeLessThan(a.maxHp);
  });
  it('two sieges that differ only by a round in the air do not hash alike', () => {
    const { s } = guarded(), whole = hashSiege(s);
    s.rounds = [];
    expect(hashSiege(s)).not.toBe(whole);
  });
});

describe('a siege called off', () => {
  it('tells nothing twice: the step that ends it has no news', () => {
    const s = siege([at('a', 'ALLOY_REFINERY', 20, 20), FAR], [{ ship: 'SNIPER', x: 16, y: 21 }]);
    play(s, 10, (t) => of(t, 'SHOT').length > 0);
    expect(s.events.some((e) => e.kind === 'SHOT')).toBe(true);
    surrender(s);
    stepSiege(s);
    expect(s.finished).toBe(true);
    expect(s.events).toEqual([]);
  });
});
