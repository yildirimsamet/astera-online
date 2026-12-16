import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import {
  ARMOR_FLOOR,
  BATTLE_ENGINE,
  FORMATIONS,
  MEYDAN,
  SWARM_LOCK_CAP,
  createField,
  formationPlaces,
  stepField,
  type FieldState,
  type FleetShip,
  type Formation,
} from '../src/siege2d/index.js';

const fleetOf = (comp: Partial<Record<ShipType, number>>, level = 1): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) =>
    Array.from({ length: n }, () => ({ ship: ship as ShipType, level, hpLost: 0 })),
  );

function runMatch(attack: FleetShip[], defence: FleetShip[], aForm: Formation, dForm: Formation, seed: number): FieldState {
  const s = createField({
    seed,
    attack: { fleet: attack, places: formationPlaces(attack, aForm, 'ATTACK') },
    defence: { fleet: defence, formation: dForm },
  });
  for (let i = 0; i < MEYDAN.maxSeconds * MEYDAN.tickRate && !s.finished; i++) stepField(s);
  return s;
}

describe('Meydan v4.0 core engine (Faz 1)', () => {
  it('bumps BATTLE_ENGINE to v4.0.4 (siege: softer walls and buildings, ships keep their aim and their way) and exposes physical constants', () => {
    expect(BATTLE_ENGINE).toBe('v4.0.4');
    expect(ARMOR_FLOOR).toBeCloseTo(0.2, 5);
    expect(SWARM_LOCK_CAP).toBe(5);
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
    const atk = fleetOf({ SWARM: 3 }); // 15 drones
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

  it('spreads Sniper shots across multiple targets via overkill tracking (incomingDmg)', () => {
    const atk = fleetOf({ SNIPER: 8 });
    const def = fleetOf({ SWARM: 2 }); // 10 low-HP drones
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

  it('keeps 200-housing Swarm vs Sniper battle under 300 ms CPU via spatial grid', () => {
    const atk = fleetOf({ SWARM: 20 }); // 100 drones (100h)
    const def = fleetOf({ SNIPER: 50 }); // 50 snipers (100h)
    const t0 = performance.now();
    const s = runMatch(atk, def, 'STANDARD', 'STANDARD', 1);
    const elapsed = performance.now() - t0;
    expect(s.finished).toBe(true);
    expect(elapsed).toBeLessThan(300);
  });
});
