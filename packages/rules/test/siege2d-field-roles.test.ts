import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import { MEYDAN, createField, formationPlaces, stepField, type FieldShip, type FieldState, type FleetShip } from '../src/siege2d/index.js';

/**
 * FLEET AGAINST FLEET: EVERY SHIP HAS A JOB YOU CAN SEE (owner 2026-12-07: "anti dediğin: şu gemi bu gemiye daha fazla vurur
 * değil! … somut, pratikte işe yarayan, gözle görülür şeyler"). Notebook §11: each ship's job, its counter and its look.
 */
const one = (ship: ShipType): FleetShip => ({ ship, level: 1, hpLost: 0 });
/** The ships stand where they are put and do not move: each job is seen alone. */
function stage(attack: readonly ShipType[], defence: readonly ShipType[]): { s: FieldState; a: FieldShip[]; d: FieldShip[] } {
  const af = attack.map(one), df = defence.map(one);
  const s = createField({ seed: 1, attack: { fleet: af, places: formationPlaces(af, 'STANDARD', 'ATTACK') }, defence: { fleet: df, formation: 'STANDARD' } });
  for (const u of s.ships) u.speed = 0;
  for (const g of s.groups) g.engaged = true;
  return { s, a: s.ships.filter((u) => u.team === 'ATTACK'), d: s.ships.filter((u) => u.team === 'DEFENSE') };
}
const put = (u: FieldShip, x: number, y: number): void => { u.x = x; u.y = y; };
const hitsOn = (s: FieldState, seconds: number): Map<number, number> => {
  const n = new Map<number, number>();
  for (let t = 0; t < seconds * MEYDAN.tickRate; t++) {
    stepField(s);
    for (const e of s.events) if (e.kind === 'HIT') n.set(e.to, (n.get(e.to) ?? 0) + 1);
  }
  return n;
};
const X = MEYDAN.width / 2;

describe('K1 the Shield stops the shots that cross its front (owner 2026-12-07: "bazı gemiler önde tanklıyor")', () => {
  it('a shot seen stopped is stopped: a barrier broken while it flies still takes it, the hull does not (R2-F8)', () => {
    const { s, a: [s1, s2], d: [shield, back] } = stage(['SNIPER', 'SNIPER'], ['SHIELD', 'SNIPER']);
    for (const u of s.ships) u.speed = 0;
    for (const g of s.groups) g.engaged = true;
    put(back!, X, 8); put(shield!, X, 12); put(s1!, X, 18); put(s2!, X, 21.5);
    s1!.pick = s2!.pick = 'BACKLINE';
    s2!.cooldown = 20; // Stagger s2 so s1 fires first and s2 fires while s1's bolt is still in flight.
    let blocks = 0;
    const look = (): void => { for (const e of s.events) if (e.kind === 'BLOCK') blocks++; };
    while (blocks === 0 && s.tick < 120) { stepField(s); look(); }
    // A second shot leaves while the first flies; the first breaks the barrier (1 left) before the second lands.
    const second = blocks === 1 && s.events.some((e) => e.kind === 'BLOCK' && e.by === s1!.idx) ? s2! : s1!;
    shield!.barrier = 1;
    second.aiming = 1; second.aimAt = back!.idx; second.cooldown = second.attackTicks;
    for (let t = 0; t < 20; t++) { stepField(s); look(); }
    expect(blocks).toBe(2);
    expect(shield!.hp).toBe(shield!.maxHp);
    expect(back!.hp).toBe(back!.maxHp);
  });
  it('a shot at a ship behind a Shield lands on the Shield, and the field says it was stopped', () => {
    const { s, a: [sniper], d: [shield, mark] } = stage(['SNIPER'], ['SHIELD', 'SNIPER']);
    put(mark!, X, 8); put(shield!, X, 12); put(sniper!, X, 22);
    sniper!.pick = 'BACKLINE'; // It wants the gun behind the Shield, not the Shield.
    const blocks: number[] = [];
    const hits = new Map<number, number>();
    for (let t = 0; t < 8 * MEYDAN.tickRate; t++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'BLOCK') blocks.push(e.to);
        if (e.kind === 'HIT' && e.by === sniper!.idx) hits.set(e.to, (hits.get(e.to) ?? 0) + 1);
      }
    }
    expect(shield!.barrier).toBeLessThan(shield!.barrierMax); // It lands on the barrier (K1b), not on the hull.
    expect(hits.get(mark!.idx) ?? 0).toBe(0);
    expect(blocks).toContain(shield!.idx);
  });
  it('a shot from behind the Shield, while it faces another foe, goes past it', () => {
    const { s, a: [sniper, drone], d: [shield, mark] } = stage(['SNIPER', 'SWARM'], ['SHIELD', 'SNIPER']);
    put(drone!, X + 0.4, 18); put(mark!, X, 20.5); put(shield!, X, 14); put(sniper!, X, 2);
    sniper!.pick = 'BACKLINE';
    s.ships.filter((u) => u.team === 'ATTACK' && u.ship === 'SWARM').forEach((u, i) => { put(u, X + 0.4 + (i % 3) * 0.3, 17.4 + Math.floor(i / 3) * 0.3); });
    const hits = hitsOn(s, 8);
    expect(hits.get(mark!.idx) ?? 0).toBeGreaterThan(0);
  });
  it('a ship beside the line, not on it, does not stop the shot', () => {
    const { s, d: [shield, mark], a: [sniper] } = stage(['SNIPER'], ['SHIELD', 'SNIPER']);
    put(mark!, X, 8); put(shield!, X + 5, 12); put(sniper!, X, 22);
    sniper!.pick = 'BACKLINE';
    expect(hitsOn(s, 8).get(mark!.idx) ?? 0).toBeGreaterThan(0);
  });
});

describe('K1b the Shield barrier holds, breaks under focused fire, and comes back (Starsector overload; notebook §11.5)', () => {
  it('a shot on the front of the barrier wears the barrier, not the hull', () => {
    const { s, a: [sniper], d: [shield] } = stage(['SNIPER'], ['SHIELD']);
    put(shield!, X, 12); put(sniper!, X, 22);
    const hull = shield!.hp, barrier = shield!.barrier;
    expect(barrier).toBeGreaterThan(0);
    hitsOn(s, 4);
    expect(shield!.hp).toBe(hull);
    expect(shield!.barrier).toBeLessThan(barrier);
  });
  it('a shot from behind goes to the hull', () => {
    const { s, a: [sniper, drone], d: [shield] } = stage(['SNIPER', 'SWARM'], ['SHIELD']);
    put(drone!, X, 4); put(shield!, X, 8); put(sniper!, X, 20);
    s.ships.filter((u) => u.team === 'ATTACK' && u.ship === 'SWARM').forEach((u, i) => { put(u, X + (i % 3) * 0.3, 4 + Math.floor(i / 3) * 0.3); u.hitDamage = 0; });
    shield!.face = -Math.PI / 2;
    shield!.target = drone!.idx;
    const hull = shield!.hp;
    hitsOn(s, 4);
    expect(shield!.hp).toBeLessThan(hull);
  });
  it('worn through, it breaks: for a while shots pass to the ship behind; then it comes back at half', () => {
    const { s, a: [sniper], d: [shield, mark] } = stage(['SNIPER'], ['SHIELD', 'SNIPER']);
    put(mark!, X, 8); put(shield!, X, 12); put(sniper!, X, 22);
    sniper!.pick = 'BACKLINE';
    sniper!.hp = sniper!.maxHp = 500;
    mark!.hp = mark!.maxHp = 500;
    shield!.barrier = 1;
    const seen: string[] = [];
    let markHit = -1, raisedAt = -1, brokeAt = -1;
    for (let t = 0; t < 12 * MEYDAN.tickRate; t++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'OVERLOAD' && e.to === shield!.idx) { seen.push('OVERLOAD'); brokeAt = s.tick; }
        if (e.kind === 'RAISE' && e.to === shield!.idx) { seen.push('RAISE'); raisedAt = s.tick; }
        if (e.kind === 'HIT' && e.to === mark!.idx && markHit < 0) markHit = s.tick;
      }
    }
    expect(seen.slice(0, 2)).toEqual(['OVERLOAD', 'RAISE']);
    expect(markHit).toBeGreaterThan(brokeAt);
    expect(markHit).toBeLessThan(raisedAt);
    expect(raisedAt - brokeAt).toBeGreaterThanOrEqual(3 * MEYDAN.tickRate);
  });
  it('unhurt for a while, it mends itself', () => {
    const { s, a: [far], d: [shield] } = stage(['SNIPER'], ['SHIELD']);
    put(far!, X, 45); put(shield!, X, 2); // Out of reach of each other: the field goes on, nobody fires.
    shield!.barrier = shield!.barrierMax * 0.2;
    for (let t = 0; t < 6 * MEYDAN.tickRate; t++) stepField(s);
    expect(shield!.barrier).toBeGreaterThan(shield!.barrierMax * 0.5);
  });
});

describe('K2 the Lancer pierces: its lance goes through every ship on its line (notebook §11.3)', () => {
  it('ships lined up behind its mark are struck too, the farther ones as the lance reaches them', () => {
    const { s, a: [lancer], d: [front, back] } = stage(['LANCER'], ['BULWARK', 'SNIPER']); // no barrier, no dome
    put(lancer!, X, 22); put(front!, X, 14); put(back!, X + 0.3, 11.5);
    lancer!.pick = 'NEAREST';
    const at = new Map<number, number>();
    let lance: { through: readonly number[] } | undefined;
    for (let t = 0; t < 6 * MEYDAN.tickRate && at.size < 2; t++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'LANCE' && e.by === lancer!.idx) lance ??= e;
        if (e.kind === 'HIT' && e.by === lancer!.idx && !at.has(e.to)) at.set(e.to, s.tick);
      }
    }
    expect(lance?.through).toEqual([front!.idx, back!.idx]);
    expect(at.get(front!.idx)).toBeDefined();
    expect(at.get(back!.idx)!).toBeGreaterThan(at.get(front!.idx)!);
  });
  it('a ship beside the line is not struck', () => {
    const { s, a: [lancer], d: [front, aside] } = stage(['LANCER'], ['BULWARK', 'SNIPER']);
    put(lancer!, X, 22); put(front!, X, 14); put(aside!, X + 4, 11.5);
    lancer!.pick = 'NEAREST';
    expect(hitsOn(s, 4).get(aside!.idx) ?? 0).toBe(0);
  });
  /** R2-F1 (notebook §11.3 "kalkanı geçer"): a Sniper round stops on a Shield's front; the lance wears it and runs on. */
  it('a Shield with its barrier up does not stop the lance: the lance wears it twice as hard as a Sniper round and strikes the ship behind', () => {
    const shoot = (gun: ShipType): { worn: number; behind: boolean; hull: boolean } => {
      const { s, a: [shooter], d: [shield, behind] } = stage([gun], ['SHIELD', 'SNIPER']);
      put(shooter!, X, 22); put(shield!, X, 14); put(behind!, X, 11);
      shooter!.pick = 'NEAREST';
      const struck = new Set<number>();
      const look = (): void => { for (const e of s.events) if (e.kind === 'HIT' && e.by === shooter!.idx) struck.add(e.to); };
      for (let t = 0; t < 6 * MEYDAN.tickRate && shield!.barrier === shield!.barrierMax; t++) { stepField(s); look(); }
      for (let t = 0; t < MEYDAN.tickRate; t++) { stepField(s); look(); }
      return { worn: shield!.barrierMax - shield!.barrier, behind: struck.has(behind!.idx), hull: shield!.hp === shield!.maxHp };
    };
    const lance = shoot('LANCER'), round = shoot('SNIPER');
    expect(round.behind, 'a Sniper round stops on the barrier').toBe(false);
    expect(lance.behind, 'the lance runs on').toBe(true);
    expect(lance.hull, 'the barrier takes it, not the hull').toBe(true);
    expect(lance.worn).toBeGreaterThan(round.worn * 1.5);
  });
  it('a ship standing in front of a Shield is struck by a lance aimed at the Shield (R2 P10)', () => {
    const { s, a: [lancer], d: [guard, shield] } = stage(['LANCER'], ['BULWARK', 'SHIELD']); // a Guardian's dome would take it
    put(lancer!, X, 26); put(guard!, X, 21); put(shield!, X, 16);
    lancer!.pick = 'HEAVIEST';
    const lances: { to: number; through: readonly number[] }[] = [];
    for (let t = 0; t < 4 * MEYDAN.tickRate; t++) {
      stepField(s);
      for (const e of s.events) if (e.kind === 'LANCE' && e.by === lancer!.idx) lances.push(e);
    }
    expect(lances[0]?.through).toEqual([guard!.idx, shield!.idx]);
    expect(guard!.hp).toBeLessThan(guard!.maxHp);
  });
});
