import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import {
  FIELD_ROLE,
  bodiesOf,
  AIM_SLACK,
  ARMOR_FLOOR,
  BATTLE_ENGINE,
  desiredFace,
  FORMATIONS,
  MEYDAN,
  SWARM_LOCK_CAP,
  createBattle,
  createField,
  formationPlaces,
  sampleKm5Base,
  sampleKm5Garrisons,
  stepBattle,
  stepField,
  type FieldShip,
  type FieldState,
  type FleetShip,
  type Formation,
} from '../src/siege2d/index.js';
import { homeLine } from './homeLine.js';

const fleetOf = (comp: Partial<Record<ShipType, number>>, level = 1): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) =>
    Array.from({ length: n }, () => ({ ship: ship as ShipType, level, hpLost: 0 })),
  );

function runMatch(attack: FleetShip[], defence: FleetShip[], aForm: Formation, dForm: Formation, seed: number): FieldState {
  const s = createField({
    seed,
    attack: { fleet: attack, places: homeLine(attack, aForm) },
    defence: { fleet: defence, formation: dForm },
  });
  for (let i = 0; i < MEYDAN.maxSeconds * MEYDAN.tickRate && !s.finished; i++) stepField(s);
  return s;
}

describe('Meydan v4.0 core engine (Faz 1)', () => {
  it('names the engine in play (v5.4: EMP Trap 0.7 s telegraph fuse, 2027-01-02) and exposes physical constants', () => {
    expect(BATTLE_ENGINE).toBe('v5.4');
    expect(ARMOR_FLOOR).toBeCloseTo(0.2, 5);
    expect(SWARM_LOCK_CAP).toBe(5);
    // three drones, a touch weaker together than the four before (owner 2026-12-25)
    expect([bodiesOf('SWARM'), FIELD_ROLE.SWARM.hp, FIELD_ROLE.SWARM.blow, FIELD_ROLE.SWARM.every]).toEqual([3, 78, 11.5, 0.75]);
  });

  it('produces 10/10 bit-exact mirror draws across all 4 formations', () => {
    const mir = fleetOf({ SHIELD: 3, SWARM: 4, SNIPER: 5, REPAIR: 1 });
    for (const form of FORMATIONS) {
      for (let seed = 1; seed <= 5; seed++) {
        const s = runMatch(mir, mir, form, form, seed);
        expect(s.winner, `${form} seed ${String(seed)}`).toBeNull();
        const atkHp = s.ships.filter((u) => u.team === 'ATTACK' && u.alive).reduce((n, u) => n + u.hp, 0);
        const defHp = s.ships.filter((u) => u.team === 'DEFENSE' && u.alive).reduce((n, u) => n + u.hp, 0);
        expect(Math.abs(atkHp - defHp), `${form} seed ${String(seed)} HP delta`).toBeLessThan(1e-6);
      }
    }
  });

  it('applies flat armor with 20% floor, emits DEFLECT, and responds physically to armor shred', () => {
    const atk = fleetOf({ SWARM: 1 });
    const def = fleetOf({ SHIELD: 1 });
    const s = createField({
      seed: 1,
      attack: { fleet: atk, places: [{ x: 24, y: 40 }] },
      defence: { fleet: def, formation: 'STANDARD' },
    });
    for (const g of s.groups) g.engaged = true;
    const tank = s.ships.find((u) => u.team === 'DEFENSE')!;
    tank.speed = 0;
    tank.barrier = 0;
    tank.barrierMax = 0;
    tank.armor = 9;
    tank.hp = 500;
    tank.maxHp = 500;
    tank.cooldown = 9999;
    tank.x = 24;
    tank.y = 30;

    const drones = s.ships.filter((u) => u.team === 'ATTACK');
    // Keep only 1 drone firing 11 raw damage so we can measure exact single-hit armor math.
    for (let i = 1; i < drones.length; i++) { drones[i]!.alive = false; drones[i]!.hp = 0; }
    const drone = drones[0]!;
    drone.speed = 0;
    drone.x = 24;
    drone.y = 33;
    drone.hitDamage = 11;
    drone.cooldown = 0;

    let deflected = 0;
    let firstHit = 0;
    for (let t = 0; t < 40 && firstHit === 0; t++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'DEFLECT' && e.to === tank.idx) deflected++;
        if (e.kind === 'HIT' && e.to === tank.idx) firstHit = e.amount;
      }
    }
    // 11 - 9 = 2.0, floored to 11 * 0.20 = 2.2
    expect(firstHit).toBeCloseTo(2.2, 2);
    expect(deflected).toBeGreaterThanOrEqual(1);

    // Shredding 8 armor reduces effective armor to 1 -> 11 - 1 = 10 damage!
    tank.shredded = 8;
    tank.shredTicks = 150;
    let shreddedHit = 0;
    for (let t = 0; t < 50 && shreddedHit === 0; t++) {
      stepField(s);
      for (const e of s.events) {
        if (e.kind === 'HIT' && e.to === tank.idx) shreddedHit = e.amount;
      }
    }
    expect(shreddedHit).toBeCloseTo(10, 2);
  });

  it('uses true nose heading (u.face) for barrier blocking instead of teleporting to u.target', () => {
    const atk = fleetOf({ SNIPER: 1 });
    const def = fleetOf({ SHIELD: 1 });
    const s = createField({
      seed: 1,
      attack: { fleet: atk, places: [{ x: 24, y: 40 }] },
      defence: { fleet: def, formation: 'STANDARD' },
    });
    for (const g of s.groups) g.engaged = true;
    const sniper = s.ships.find((u) => u.team === 'ATTACK')!;
    const shield = s.ships.find((u) => u.team === 'DEFENSE')!;
    sniper.speed = 0;
    shield.speed = 0;
    // Shield sits at y=30 facing NORTH (-PI/2, away from Sniper at y=40), even though target is Sniper.
    shield.x = 24;
    shield.y = 30;
    shield.face = -Math.PI / 2;
    shield.target = sniper.idx;
    shield.barrier = 300;
    shield.barrierMax = 300;
    const startHp = shield.hp;
    const startBarrier = shield.barrier;

    sniper.x = 24;
    sniper.y = 39;
    sniper.aiming = 1;
    sniper.aimAt = shield.idx;
    sniper.cooldown = 0;

    // Step just enough for that immediate rear shot to fire and land (~12 ticks = 0.4s);
    // shield cannot rotate 180 deg in 0.03s, so the shot hits HULL, not barrier!
    for (let t = 0; t < 18; t++) stepField(s);
    expect(shield.hp).toBeLessThan(startHp);
    expect(shield.barrier).toBe(startBarrier);
  });

  it('caps Swarm drones locked onto a single front tank at SWARM_LOCK_CAP so excess drones overflow to backline', () => {
    const atk = fleetOf({ SWARM: 3 }); // 12 drones
    const def = fleetOf({ SHIELD: 1, SNIPER: 2 });
    const s = createField({
      seed: 1,
      attack: { fleet: atk, places: formationPlaces(atk, 'STANDARD', 'ATTACK') },
      defence: { fleet: def, formation: 'STANDARD' },
    });
    for (const g of s.groups) g.engaged = true;
    const shield = s.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'SHIELD')!;
    const snipers = s.ships.filter((u) => u.team === 'DEFENSE' && u.ship === 'SNIPER');
    shield.x = 24; shield.y = 26;
    snipers[0]!.x = 20; snipers[0]!.y = 18;
    snipers[1]!.x = 28; snipers[1]!.y = 18;

    stepField(s);
    const drones = s.ships.filter((u) => u.team === 'ATTACK' && u.alive);
    const onShield = drones.filter((d) => d.target === shield.idx).length;
    const onBackline = drones.filter((d) => snipers.some((sn) => sn.idx === d.target)).length;
    expect(onShield).toBeLessThanOrEqual(SWARM_LOCK_CAP);
    expect(onBackline).toBeGreaterThanOrEqual(drones.length - SWARM_LOCK_CAP);
  });

  it('holds the cap the tick a tank’s jam runs out: every drone reads the field after the clocks run, whatever its place in the order', () => {
    const atk = fleetOf({ SWARM: 3 }); // 12 drones, all thinking before the tank's own turn in the order
    const def = fleetOf({ SHIELD: 1, SNIPER: 2 });
    const s = createField({
      seed: 1,
      attack: { fleet: atk, places: formationPlaces(atk, 'STANDARD', 'ATTACK') },
      defence: { fleet: def, formation: 'STANDARD' },
    });
    for (const g of s.groups) g.engaged = true;
    const shield = s.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'SHIELD')!;
    shield.x = 24; shield.y = 26;
    shield.jammed = 1;
    const drones = s.ships.filter((u) => u.team === 'ATTACK');
    for (const d of drones) { d.target = shield.idx; d.aiming = 0; d.cooldown = 10; }

    stepField(s);
    expect(shield.jammed).toBe(0);
    expect(drones.filter((d) => d.alive && d.target === shield.idx).length).toBeLessThanOrEqual(SWARM_LOCK_CAP);
  });

  it('a drone its commander sends at the tank it is locked on keeps its lock: no other drone takes its place only to be turned out again', () => {
    const atk = fleetOf({ SWARM: 3 }); // 12 drones
    const def = fleetOf({ SHIELD: 1, SNIPER: 2 });
    const s = createField({
      seed: 1,
      attack: { fleet: atk, places: formationPlaces(atk, 'STANDARD', 'ATTACK') },
      defence: { fleet: def, formation: 'STANDARD' },
    });
    for (const g of s.groups) g.engaged = true;
    s.tick = 1; // between two commands: the orders below stand this tick
    const shield = s.ships.find((u) => u.team === 'DEFENSE' && u.ship === 'SHIELD')!;
    const snipers = s.ships.filter((u) => u.team === 'DEFENSE' && u.ship === 'SNIPER');
    shield.x = 24; shield.y = 26;
    snipers[0]!.x = 20; snipers[0]!.y = 18;
    snipers[1]!.x = 28; snipers[1]!.y = 18;
    const drones = s.ships.filter((u) => u.team === 'ATTACK');
    drones.forEach((d, i) => { d.target = i < SWARM_LOCK_CAP ? shield.idx : snipers[i % 2]!.idx; d.aiming = 0; d.cooldown = 10; });
    for (const d of drones.slice(0, 3)) d.peel = shield.idx;

    stepField(s);
    expect(drones.filter((d) => d.alive && d.target === shield.idx).length).toBeLessThanOrEqual(SWARM_LOCK_CAP);
  });

  it('of two foes in reach a ship turns on the one before its nose, not the one a little nearer beside it (Endless Sky: foes ranged by when it meets them)', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleetOf({ BULWARK: 1 }), places: [{ x: 24, y: 40 }] },
      defence: { fleet: fleetOf({ HUNTER: 2 }), formation: 'STANDARD', places: [{ x: 24, y: 10 }, { x: 30, y: 10 }] },
    });
    for (const g of s.groups) g.engaged = true;
    const bulwark = s.ships.find((u) => u.team === 'ATTACK')!;
    const [ahead, beside] = s.ships.filter((u) => u.team === 'DEFENSE');
    const put = (u: FieldState['ships'][number], x: number, y: number): void => { u.x = x; u.y = y; u.sy = y - MEYDAN.depth / 2; };
    put(bulwark, 24, 40);
    bulwark.face = -Math.PI / 2;
    const reach = bulwark.radius + bulwark.range;
    put(ahead!, 24, 40 - reach - ahead!.radius + 0.6);
    put(beside!, 24 + reach + beside!.radius - 1.2, 40);
    stepField(s);
    expect(bulwark.target).toBe(ahead!.idx);
  });

  it('spreads Sniper shots across multiple targets via overkill tracking (incomingDmg)', () => {
    const atk = fleetOf({ SNIPER: 8 });
    const def = fleetOf({ SWARM: 3 }); // 9 low-HP drones
    const s = createField({
      seed: 1,
      attack: { fleet: atk, places: formationPlaces(atk, 'STANDARD', 'ATTACK') },
      defence: { fleet: def, formation: 'STANDARD' },
    });
    for (const g of s.groups) g.engaged = true;
    const snipers = s.ships.filter((u) => u.team === 'ATTACK');
    const drones = s.ships.filter((u) => u.team === 'DEFENSE');
    snipers.forEach((sn, i) => { sn.x = 16 + i * 2; sn.y = 38; sn.speed = 0; sn.cooldown = 0; });
    drones.forEach((d, i) => { d.x = 18 + (i % 5) * 2.5; d.y = 29 + Math.floor(i / 5) * 2; d.speed = 0; d.hp = 40; d.maxHp = 40; });

    for (let t = 0; t < 45; t++) stepField(s);
    const deadDrones = drones.filter((d) => !d.alive).length;
    // Without overkill prevention, 8 snipers would waste all 8 shots on 1-2 drones; with tracking >= 4 drones fall in first volley!
    expect(deadDrones).toBeGreaterThanOrEqual(4);
  });

  // A server process is warm: it compiles the engine once (JIT) and fights every later battle on the compiled code.
  // The budget is for those battles, so the engine warms up on one before the timed one (owner 2026-12-17: 300 ms,
  // ~350 ms at a stretch).
  it('keeps a 100-drone Swarm vs Sniper battle under 300 ms CPU via spatial grid, once the engine is warm', () => {
    const atk = fleetOf({ SWARM: 34 }); // 102 drones
    const def = fleetOf({ SNIPER: 50 }); // 50 snipers
    runMatch(atk, def, 'STANDARD', 'STANDARD', 1);
    // Measured 2026-12-23: ~170 ms, as on v4.2; the better of two runs, as for the heavy battle below.
    let best = Infinity;
    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();
      const s = runMatch(atk, def, 'STANDARD', 'STANDARD', 1);
      best = Math.min(best, performance.now() - t0);
      expect(s.finished).toBe(true);
    }
    expect(best).toBeLessThan(300);
  });

  // The fleets the mind works hardest for — Guardians posting, menders sharing out, Shields screening, divers peeling —
  // cost more than the drones above: a second gate of their own (owner 2026-12-18), so that the heavy case does not
  // quietly grow. Measured 2026-12-18: ~560 ms; the best of two runs, as a busy machine slows one now and then.
  it('keeps a heavy battle of the mind\'s every job, field and siege, under 1000 ms CPU once warm (owner 2026-12-18)', () => {
    const fleet = fleetOf({ GUARDIAN: 6, REPAIR: 8, SHIELD: 6, HUNTER: 4, ASSASSIN: 4, SNIPER: 6, BOMBER: 2, BULWARK: 2 }, 3);
    const fight = (): void => {
      const b = createBattle({ layout: sampleKm5Base(), seed: 1, fleet, plan: { side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, held: sampleKm5Garrisons(), formation: 'FORTRESS' });
      while (!b.finished) stepBattle(b);
      expect(b.phase).toBe('SIEGE');
    };
    fight();
    let best = Infinity;
    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();
      fight();
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(1000);
  });
});

describe('the nose (plan §5.7): along its flight, at its mark, or between the two by weight', () => {
  /** A Hunter at (24, 10) looking east, and a foe due north of it `over` past its reach (its look there: −π/2). */
  const pair = (): { s: FieldState; u: FieldShip; t: FieldShip; north: (over: number) => void } => {
    const s = createField({ seed: 1, attack: { fleet: fleetOf({ HUNTER: 1 }), places: [{ x: 24, y: 50 }] }, defence: { fleet: fleetOf({ BULWARK: 1 }), formation: 'STANDARD' } });
    const u = s.ships.find((o) => o.team === 'ATTACK')!, t = s.ships.find((o) => o.team === 'DEFENSE')!;
    u.x = 24; u.sy = 10; u.y = MEYDAN.depth / 2 + u.sy; u.face = 0; u.vx = 0; u.vy = 0; u.onWay = false;
    t.x = 24;
    return { s, u, t, north: (over) => { t.sy = u.sy - (u.radius + t.radius + u.range + over); t.y = MEYDAN.depth / 2 + t.sy; } };
  };
  const band = (u: FieldShip): number => (u.speed * Math.PI) / u.turnRate;

  it('with no mark it looks along its flight on a way of its own, and keeps its look when it holds', () => {
    const { u } = pair();
    u.onWay = true; u.vx = u.speed;
    expect(desiredFace(u, undefined)).toBeCloseTo(0, 9);
    u.vx = 0; u.vy = u.speed;
    expect(desiredFace(u, undefined)).toBeCloseTo(Math.PI / 2, 9);
    u.onWay = false; u.face = 1;
    expect(desiredFace(u, undefined)).toBeCloseTo(1, 9);
  });

  it('looks at its mark from reach out to AIM_SLACK past it, whatever its flight', () => {
    const { u, t, north } = pair();
    u.onWay = true; u.vx = u.speed;
    for (const over of [-1, 0, AIM_SLACK - 0.01]) {
      north(over);
      expect(desiredFace(u, t)).toBeCloseTo(-Math.PI / 2, 9);
    }
  });

  it('on its way past the slack, it turns from its flight to its mark over as far as it flies while its nose turns half round: halfway in, halfway round', () => {
    const { u, t, north } = pair();
    u.onWay = true; u.vx = u.speed;
    north(AIM_SLACK + band(u) / 2);
    expect(desiredFace(u, t)).toBeCloseTo(-Math.PI / 4, 6);
    north(AIM_SLACK + band(u) + 0.1);
    expect(desiredFace(u, t)).toBeCloseTo(0, 9);
  });

  it('holding or keeping station, it looks at its mark from afar, though it drifts, is pushed or is carried along', () => {
    const { u, t, north } = pair();
    north(20);
    u.vx = u.speed;
    expect(desiredFace(u, t)).toBeCloseTo(-Math.PI / 2, 9);
  });

  it('never flips: a hair more distance moves its look by a hair', () => {
    const { u, t, north } = pair();
    u.onWay = true; u.vx = u.speed;
    const look = (over: number): number => { north(over); return desiredFace(u, t); };
    for (const over of [0, AIM_SLACK, AIM_SLACK + 1, AIM_SLACK + band(u)]) {
      expect(Math.abs(look(over + 0.01) - look(over)), `over ${String(over)}`).toBeLessThan(0.05);
    }
  });

  it('a way of its own: none while it holds where it is, one while it goes for its mark', () => {
    const { s, u, north } = pair();
    for (const g of s.groups) g.engaged = true;
    north(-1); // in reach: it holds where it is
    stepField(s);
    expect(u.onWay).toBe(false);
    north(20); // far out of reach: it goes for its mark
    stepField(s);
    expect(u.onWay).toBe(true);
  });
});
