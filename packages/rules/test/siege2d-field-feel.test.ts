import { describe, expect, it } from 'vitest';
import { shipMaxHp } from '../src/base2d/army.js';
import type { ShipType } from '../src/base2d/ships.js';
import {
  FIELD_ROLE, FORMATIONS, MEYDAN, MIN_REACH, createField, fieldOutcome, formationPlaces, stepField,
  type FieldShip, type FieldState, type FleetShip, type Formation,
} from '../src/siege2d/index.js';
import { homeLine } from './homeLine.js';

/**
 * THE FIELD READS (owner 2026-12-07: "kim ne yapıyor görebiliyorum, anlayabiliyorum"). Notebook §9.1 K1–K4: the field has
 * its own numbers, every shot is aimed (a beat you can see) and flies (a time you can see), the lines march together,
 * the tanks take the brunt, each kind keeps to its band.
 */
const fleetOf = (comp: Partial<Record<ShipType, number>>, level = 3): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) => Array.from({ length: n }, () => ({ ship: ship as ShipType, level, hpLost: 0 })));
const MIXED = fleetOf({ SHIELD: 3, SWARM: 3, SNIPER: 6, BOMBER: 3, HUNTER: 3, REPAIR: 1, LANCER: 2, ASSASSIN: 2 });
const field = (attack: readonly FleetShip[], defence: readonly FleetShip[], seed = 1, a: Formation = 'STANDARD', d: Formation = 'STANDARD'): FieldState =>
  createField({ seed, attack: { fleet: attack, places: homeLine(attack, a) }, defence: { fleet: defence, formation: d } });
const seconds = (s: FieldState): number => s.tick / MEYDAN.tickRate;
const gap = (a: FieldShip, b: FieldShip): number => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)) - a.radius - b.radius;
const CLOSE: readonly ShipType[] = ['SWARM', 'SHIELD', 'GUARDIAN', 'HUNTER', 'ASSASSIN'];
// The Bomber flies in the mid band (owner 2026-12-15: "menzil mesafesi fazla, orta mesafeye çek").
const MID: readonly ShipType[] = ['VORTEX', 'EMP', 'REPAIR', 'BOMBER'];
const LONG: readonly ShipType[] = ['SNIPER', 'LANCER'];
const ALL: readonly ShipType[] = [...CLOSE, ...MID, ...LONG];
/** One of each kind on the attacking side, nobody against it: their numbers as the field gives them. */
const kinds = (): Map<ShipType, FieldShip> => {
  const s = field(fleetOf(Object.fromEntries(ALL.map((t) => [t, 1]))), []);
  return new Map(s.ships.map((u) => [u.ship, u]));
};
/** Two ships alone, set `apart` tiles hull to hull along y, the attacker below. */
const duel = (shooter: ShipType, mark: ShipType, apart: number, seed = 1): { s: FieldState; a: FieldShip; d: FieldShip } => {
  const s = field(fleetOf({ [shooter]: 1 }), fleetOf({ [mark]: 1 }), seed);
  const a = s.ships.find((u) => u.team === 'ATTACK')!, d = s.ships.find((u) => u.team === 'DEFENSE')!;
  d.x = a.x = MEYDAN.width / 2;
  d.y = 10;
  a.y = d.y + d.radius + a.radius + apart;
  return { s, a, d };
};

describe('the field has its own numbers: what a ship looks like is what it does (owner 2026-12-07)', () => {
  it('the tanks are the toughest; the guns at the back are the frailest', () => {
    const k = kinds();
    const hp = (t: ShipType) => k.get(t)!.maxHp;
    const pool = (t: ShipType) => k.get(t)!.maxHp + k.get(t)!.barrierMax;
    for (const t of ALL) if (t !== 'SHIELD') expect(pool('SHIELD'), t).toBeGreaterThan(pool(t));
    for (const t of ALL) if (t !== 'SHIELD' && t !== 'GUARDIAN') expect(pool('GUARDIAN'), t).toBeGreaterThan(pool(t));
    for (const t of [...MID, ...LONG]) expect(hp(t), t).toBeLessThan(pool('SHIELD') / 2);
    for (const t of LONG) expect(hp(t), t).toBeLessThan(hp('HUNTER'));
  });
  it('three bands of reach: close, mid, long, none overlapping', () => {
    const k = kinds();
    const reach = (t: ShipType) => k.get(t)!.range;
    const closeMax = Math.max(...CLOSE.map(reach));
    const midMin = Math.min(...MID.map(reach)), midMax = Math.max(...MID.map(reach));
    const longMin = Math.min(...LONG.map(reach));
    expect(closeMax).toBeLessThanOrEqual(6);
    expect(midMin).toBeGreaterThan(closeMax + 5);
    expect(longMin).toBeGreaterThan(midMax + 5);
    // The long guns reach across the open ground between the strips.
    expect(longMin).toBeGreaterThanOrEqual(MEYDAN.depth - 2 * MEYDAN.deploy);
  });
  it('a long gun hits hard and seldom; a drone hits light and often', () => {
    const k = kinds();
    const blow = (t: ShipType) => k.get(t)!.hitDamage;
    const every = (t: ShipType) => k.get(t)!.attackTicks;
    expect(blow('LANCER')).toBe(Math.max(...ALL.filter((t) => t !== 'REPAIR').map(blow)));
    expect(blow('SNIPER')).toBeGreaterThan(2 * blow('SWARM'));
    for (const t of LONG) expect(every(t), t).toBeGreaterThan(2 * every('SWARM'));
  });
  it('a ship half hurt in the field crosses into the siege half hurt, and back: wounds go as a share', () => {
    const lostHalf = shipMaxHp('SNIPER', 3) / 2;
    const s = field([{ ship: 'SNIPER', level: 3, hpLost: lostHalf }], []);
    const u = s.ships[0]!;
    expect(u.hp / u.maxHp).toBeCloseTo(0.5, 6);
    u.hp = u.maxHp / 4;
    expect(fieldOutcome(s, 'ATTACK')[0]!.hpLost).toBeCloseTo(shipMaxHp('SNIPER', 3) * 0.75, 6);
  });
});

describe('no ship fights nose to nose (owner 2026-12-07: "en yakın menzilde bile dip dibe girmesin")', () => {
  it('no ship reaches shorter than the least reach, two tiles hull to hull', () => {
    expect(MIN_REACH).toBeGreaterThanOrEqual(2);
    for (const ship of ALL) expect(FIELD_ROLE[ship].range, ship).toBeGreaterThanOrEqual(MIN_REACH);
  });
  it('a close ship takes its aim from a little way off, not from against the hull', () => {
    const s = field(MIXED, MIXED);
    const gaps: number[] = [];
    while (!s.finished && s.tick < MEYDAN.tickRate * 60) {
      stepField(s);
      for (const e of s.events) if (e.kind === 'AIM' && CLOSE.includes(s.ships[e.by]!.ship)) gaps.push(gap(s.ships[e.by]!, s.ships[e.to]!));
    }
    gaps.sort((x, y) => x - y);
    expect(gaps.length).toBeGreaterThan(20);
    expect(gaps[Math.floor(gaps.length * 0.1)]!).toBeGreaterThanOrEqual(MIN_REACH * 0.49);
  });
});

describe('a shot you can see coming: aimed, then flying (owner 2026-12-07)', () => {
  it('a Sniper aims for a beat before it fires, and its shot lands a moment later', () => {
    const { s, a } = duel('SNIPER', 'BULWARK', 9); // Not a Shield or a Guardian: a barrier or a dome takes shots without a HIT (K1b, K2).
    let aimAt = -1, shotAt = -1, hitAt = -1;
    while (hitAt < 0 && seconds(s) < 10) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'AIM' && e.by === a.idx && aimAt < 0) aimAt = s.tick;
        if (e.kind === 'SHOT' && e.by === a.idx && shotAt < 0) shotAt = s.tick;
        if (e.kind === 'HIT' && e.by === a.idx && hitAt < 0) hitAt = s.tick;
      }
    }
    expect(aimAt).toBeGreaterThanOrEqual(0);
    expect(shotAt - aimAt).toBeGreaterThanOrEqual(0.3 * MEYDAN.tickRate);
    expect(hitAt - shotAt).toBeGreaterThanOrEqual(0.2 * MEYDAN.tickRate);
  });
  it('the aim is part of its beat, not added to it: a Sniper fires every `every` seconds (R2-F5)', () => {
    const { s, a, d } = duel('SNIPER', 'BULWARK', 9);
    d.hp = d.maxHp = 1e6;
    const shots: number[] = [];
    while (shots.length < 3 && seconds(s) < 20) {
      stepField(s);
      for (const e of s.events) if (e.kind === 'SHOT' && e.by === a.idx) shots.push(s.tick);
    }
    expect(shots[2]! - shots[1]!).toBe(a.attackTicks);
  });
  it('an aim let go (its mark out of reach) costs no beat: the next mark is aimed at once (R2-F5)', () => {
    const { s, a, d } = duel('SNIPER', 'BULWARK', 9);
    while (a.aiming === 0 && seconds(s) < 10) stepField(s);
    expect(a.aiming).toBeGreaterThan(0);
    d.y = a.y - a.range - 10;
    stepField(s);
    expect(a.aiming).toBe(0);
    expect(a.cooldown).toBe(0);
  });
  it('a gun at the back locked on a far mark turns on a foe that reaches it, and backs off (R2-F6)', () => {
    const s = field(fleetOf({ SNIPER: 1 }), fleetOf({ SHIELD: 1, ASSASSIN: 1 }));
    for (const g of s.groups) g.engaged = true;
    const sniper = s.ships.find((u) => u.ship === 'SNIPER')!, shield = s.ships.find((u) => u.ship === 'SHIELD')!;
    const assassin = s.ships.find((u) => u.ship === 'ASSASSIN')!;
    sniper.x = shield.x = MEYDAN.width / 2; sniper.y = 30;
    shield.y = 30 - sniper.radius - shield.radius - 10;
    shield.speed = assassin.speed = 0;
    assassin.x = sniper.x + sniper.radius + assassin.radius + 1.5; assassin.y = 30;
    assassin.stealth = 30;
    stepField(s);
    expect(sniper.target).toBe(shield.idx);
    assassin.stealth = 0;
    const before = gap(sniper, assassin);
    for (let t = 0; t < MEYDAN.tickRate; t++) stepField(s);
    expect(sniper.target).toBe(assassin.idx);
    expect(gap(sniper, assassin)).toBeGreaterThan(before);
  });
  it('the SHOT says how long it flies, and the HIT comes then', () => {
    const { s, a } = duel('SNIPER', 'BULWARK', 8); // Not a Shield or a Guardian (K1b, the dome); not a Lancer (its LANCE, K2).
    let flight = -1, shotAt = -1, hitAt = -1;
    while (hitAt < 0 && seconds(s) < 10) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'SHOT' && e.by === a.idx && shotAt < 0) { shotAt = s.tick; flight = e.flight; }
        if (e.kind === 'HIT' && e.by === a.idx && hitAt < 0) hitAt = s.tick;
      }
    }
    expect(flight).toBeGreaterThan(0);
    expect(Math.abs(hitAt - shotAt - flight)).toBeLessThanOrEqual(1);
  });
  // Plan Z5 (docs/savas-zekasi-plani-2026-12-16.md): the Bomber throws where its mark will be when the shell lands,
  // flying on as it flies; the shell does not follow it, so a ship that turns gets out. Owner 2026-12-17 (question 7):
  // a shell flies at least 0.7 s, even at a ship coming at the Bomber, so a ship that turns sometimes gets out.
  it('a Bomber’s shell falls where it was thrown, after a long flight: a ship that turns can get out', () => {
    const { s, a } = duel('BOMBER', 'HUNTER', 8);
    let shell: { x: number; y: number; flight: number; at: number } | null = null;
    let burst: { x: number; y: number; at: number } | null = null;
    while (!burst && seconds(s) < 12) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'SHELL' && e.by === a.idx && !shell) shell = { x: e.x, y: e.y, flight: e.flight, at: s.tick };
        if (e.kind === 'BURST' && e.by === a.idx && !burst) burst = { x: e.x, y: e.y, at: s.tick };
      }
    }
    expect(shell && burst).toBeTruthy();
    expect(burst!.x).toBeCloseTo(shell!.x, 6);
    expect(burst!.y).toBeCloseTo(shell!.y, 6);
    expect(shell!.flight).toBeGreaterThanOrEqual(0.7 * MEYDAN.tickRate);
    expect(Math.abs(burst!.at - shell!.at - shell!.flight)).toBeLessThanOrEqual(1);
  });
});

describe('the fight has a shape: lines meet, tanks take it, each keeps its band (owner 2026-12-07)', () => {
  it('a mirror is a mirror: the same ship on each side, the same places, the same fate at every moment (R2-F9)', () => {
    for (const ship of ['SNIPER', 'BOMBER', 'LANCER', 'ASSASSIN', 'VORTEX', 'HUNTER', 'SWARM', 'SHIELD'] as const) {
      const one = fleetOf({ [ship]: 1 });
      const s = field(one, one);
      const [a, d] = [s.ships.find((u) => u.team === 'ATTACK')!, s.ships.find((u) => u.team === 'DEFENSE')!];
      while (!s.finished) {
        stepField(s);
        expect(a.hp, `${ship} at ${String(s.tick)}`).toBe(d.hp);
      }
      expect(s.winner, ship).toBeNull();
    }
  });
  it('a whole late fleet mirrored stays a mirror at every tick, with EMPs pulsing on both sides (R2-F9)', () => {
    // Both EMPs' shots landed on one tick: the first pulse jammed the other EMP, and its shot already in flight lost
    // 40 % (notebook 2026-12-17, F5 lab watch: mirror-late, seed 1, tick 653).
    const late = fleetOf({ BULWARK: 1, SHIELD: 2, ASSASSIN: 2, HUNTER: 2, LANCER: 2, VORTEX: 1, BOMBER: 1, GUARDIAN: 2, REPAIR: 2, EMP: 1, SHREDDER: 1 }, 1);
    const s = field(late, late);
    const twin = new Map(s.ships.filter((u) => u.team === 'ATTACK').map((a) => [a, s.ships.find((d) => d.team === 'DEFENSE' && d.localId === a.localId)!]));
    while (!s.finished && seconds(s) < 30) {
      stepField(s);
      for (const [a, d] of twin) {
        expect(a.hp, `${a.ship}#${String(a.localId)} hull at ${String(s.tick)}`).toBe(d.hp);
        expect(a.barrier, `${a.ship}#${String(a.localId)} barrier at ${String(s.tick)}`).toBe(d.barrier);
      }
    }
  });
  it('a shot lands for what it held as it left: a jam weakens what a ship looses while jammed, not a shot on its way', () => {
    for (const jamAt of ['in flight', 'as it leaves'] as const) {
      const { s, a } = duel('SNIPER', 'BULWARK', 10);
      let toll = -1;
      while (!s.finished && seconds(s) < 20) {
        const before = s.bolts.length;
        if (jamAt === 'as it leaves' && toll < 0) a.jammed = 5;
        stepField(s);
        const left = s.bolts.slice(before).find((b) => b.by === a.idx);
        if (left && toll < 0) { toll = left.toll; a.jammed = jamAt === 'in flight' ? 60 : 0; }
        const hit = s.events.find((e) => e.kind === 'HIT' && e.by === a.idx);
        if (hit?.kind === 'HIT') { expect(hit.amount, jamAt).toBeCloseTo(toll, 9); break; }
      }
      expect(toll, jamAt).toBeGreaterThan(0);
    }
  });
  it('every line-up stands across the middle of the field, not off to one side (R2-F7)', () => {
    const fleet = fleetOf({ SHIELD: 3, SWARM: 4, HUNTER: 2, BOMBER: 2, SNIPER: 3, LANCER: 2 });
    for (const f of FORMATIONS) {
      const xs = formationPlaces(fleet, f, 'DEFENSE').map((p) => p.x);
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      // 1.6 (owner 2026-12-25): a Swarm of three drones takes less room, and the Hook leans 1.52 to its side.
      expect(Math.abs(mid - MEYDAN.width / 2), f).toBeLessThanOrEqual(1.6);
    }
  });
  it('with no line to meet (a fleet all of Assassins), the home line does not march blind into the far wall (R2-F7)', () => {
    const atk = fleetOf({ ASSASSIN: 6 });
    const s = field(atk, fleetOf({ SHIELD: 3, HUNTER: 3, SNIPER: 4 }));
    const start = s.ships.filter((u) => u.team === 'DEFENSE').map((u) => u.y);
    stepField(s);
    // it sees no one: it holds where it stands
    s.ships.filter((u) => u.team === 'DEFENSE').forEach((u, i) => { expect(Math.abs(u.y - start[i]!)).toBeLessThan(0.05); });
    for (let t = 0; t < 30 * MEYDAN.tickRate && !s.finished; t++) stepField(s);
    expect(s.ships.filter((u) => u.alive && u.team === 'DEFENSE' && u.y >= MEYDAN.depth - u.radius - 2).length).toBe(0);
  });
  it('a line marches at the foe where it stands: a fleet down one wing is met, not walked past into the wall (R2-F7)', () => {
    const atk = fleetOf({ SNIPER: 8, LANCER: 2 });
    const wing = atk.map((_, i) => ({ x: 46.5 - (i % 2) * 1.9, y: 29 + Math.floor(i / 2) * 2.2 }));
    const def = fleetOf({ SHIELD: 4, SWARM: 4, HUNTER: 4, GUARDIAN: 2 });
    for (const f of FORMATIONS) {
      const s = createField({ seed: 1, attack: { fleet: atk, places: wing }, defence: { fleet: def, formation: f } });
      let met = -1;
      while (!s.finished && met < 0) { stepField(s); if (s.groups.some((g) => g.team === 'DEFENSE' && g.engaged)) met = s.tick; }
      expect(met, f).toBeGreaterThan(0);
      expect(met / MEYDAN.tickRate, f).toBeLessThan(20);
      expect(s.ships.filter((u) => u.alive && u.team === 'DEFENSE' && u.y >= MEYDAN.depth - u.radius - 2).length, f).toBe(0);
    }
  });
  const mirror = (seed: number) => field(MIXED, MIXED, seed);

  it('lasts long enough to watch: 25–60 s, and nothing but drones dies in the first 4 s', () => {
    for (const seed of [1, 2, 3]) {
      const s = mirror(seed);
      let early = 0;
      while (!s.finished && seconds(s) < MEYDAN.maxSeconds) {
        stepField(s);
        if (seconds(s) < 4) for (const e of s.events) if (e.kind === 'DOWN' && s.ships[e.to]!.ship !== 'SWARM') early++;
      }
      expect(seconds(s), `seed ${String(seed)}`).toBeGreaterThanOrEqual(25);
      expect(seconds(s), `seed ${String(seed)}`).toBeLessThanOrEqual(60);
      expect(early, `seed ${String(seed)}`).toBe(0);
    }
  });
  it('the lines march in together: before they meet, no drone or hunter runs ahead of its Shields', () => {
    for (const seed of [1, 2]) {
      const s = mirror(seed);
      while (seconds(s) < 3) stepField(s);
      const ours = s.ships.filter((u) => u.alive && u.team === 'ATTACK');
      const shieldFront = Math.min(...ours.filter((u) => u.ship === 'SHIELD').map((u) => u.y));
      for (const u of ours.filter((u) => u.ship === 'SWARM' || u.ship === 'HUNTER')) expect(u.y, `${u.ship} ${String(u.idx)}`).toBeGreaterThanOrEqual(shieldFront - 3);
    }
  });
  it('the tanks take the brunt: in the first 15 s the Shields take more of the gun fire than their share of the fleet', () => {
    for (const seed of [1, 2, 3]) {
      const s = mirror(seed);
      let onTanks = 0, all = 0;
      while (!s.finished && seconds(s) < 15) {
        stepField(s);
        for (const e of s.events) {
          if (e.kind !== 'HIT') continue;
          const by = s.ships[e.by]!, to = s.ships[e.to]!;
          if (by.ship === 'ASSASSIN' || by.ship === 'BOMBER') continue; // They pick their marks past the tanks by design.
          all += e.amount;
          if (to.ship === 'SHIELD') onTanks += e.amount;
        }
      }
      const share = MIXED.filter((f) => f.ship === 'SHIELD').length / MIXED.length;
      expect(onTanks / all, `seed ${String(seed)}`).toBeGreaterThan(2 * share);
    }
  });
  it('each keeps its band: close ships fight closer than mid, mid closer than long', () => {
    const fleet = fleetOf({ SHIELD: 2, HUNTER: 2, SNIPER: 3, LANCER: 2, VORTEX: 1, EMP: 1, REPAIR: 1 });
    for (const seed of [1, 2]) {
      const s = field(fleet, fleet, seed);
      const samples: Record<'CLOSE' | 'MID' | 'LONG', number[]> = { CLOSE: [], MID: [], LONG: [] };
      while (!s.finished && seconds(s) < 20) {
        stepField(s);
        if (seconds(s) < 8 || s.tick % 15 !== 0) continue;
        for (const u of s.ships) {
          if (!u.alive || u.ship === 'REPAIR') continue;
          const foes = s.ships.filter((o) => o.alive && o.team !== u.team);
          if (foes.length === 0) continue;
          const band = CLOSE.includes(u.ship) ? 'CLOSE' : MID.includes(u.ship) ? 'MID' : 'LONG';
          samples[band].push(Math.min(...foes.map((o) => gap(u, o))));
        }
      }
      const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
      expect(median(samples.CLOSE), `seed ${String(seed)}`).toBeLessThan(median(samples.MID));
      expect(median(samples.MID), `seed ${String(seed)}`).toBeLessThan(median(samples.LONG));
    }
  });
  it('a Sniper that a drone or an Assassin reaches turns on it and backs off', () => {
    const s = field(fleetOf({ SNIPER: 1 }), fleetOf({ SHIELD: 1, ASSASSIN: 1 }), 1);
    const sniper = s.ships.find((u) => u.ship === 'SNIPER')!;
    const shield = s.ships.find((u) => u.ship === 'SHIELD')!;
    const assassin = s.ships.find((u) => u.ship === 'ASSASSIN')!;
    sniper.x = shield.x = MEYDAN.width / 2; sniper.y = 30; shield.y = 30 - 11 - sniper.radius - shield.radius;
    assassin.x = sniper.x + 1.5 + sniper.radius + assassin.radius; assassin.y = 30; assassin.stealth = 0; assassin.struck = true;
    const x0 = sniper.x;
    for (let i = 0; i < 0.5 * MEYDAN.tickRate; i++) stepField(s);
    expect(sniper.target).toBe(assassin.idx);
    expect(sniper.x).toBeLessThan(x0);
  });
  it('a Guardian mitigates rapid light fire through observable flat armor (no invisible aura)', () => {
    const blowOn = (targetShip: 'GUARDIAN' | 'SNIPER'): number => {
      const s = field(fleetOf({ SWARM: 1 }), fleetOf({ [targetShip]: 1 }), 1);
      const drones = s.ships.filter((u) => u.team === 'ATTACK');
      const target = s.ships.find((u) => u.team === 'DEFENSE')!;
      target.x = MEYDAN.width / 2; target.y = 20; target.speed = 0; target.cooldown = 9999;
      drones.forEach((d, i) => {
        if (i > 0) { d.alive = false; d.hp = 0; }
        d.x = MEYDAN.width / 2; d.y = 20 + target.radius + d.radius + 1.2; d.speed = 0; d.cooldown = 0;
      });
      while (seconds(s) < 5) {
        stepField(s);
        const hit = s.events.find((e) => e.kind === 'HIT' && e.to === target.idx);
        if (hit?.kind === 'HIT') return hit.amount;
      }
      return Number.NaN;
    };
    expect(blowOn('GUARDIAN')).toBeLessThan(blowOn('SNIPER') * 0.5);
  });
});
