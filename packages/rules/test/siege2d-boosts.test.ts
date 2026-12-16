import { describe, expect, it } from 'vitest';
import { FORTRESS_SHIELD_TICKS, type SiegeBoosts } from '../src/base2d/tech.js';
import { createField, createSiege, deployShip, hashSiege, stepSiege, TAKEOFF_TICKS, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

const LAYOUT: SiegeLayoutItem[] = [
  { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 18, y: 18, level: 3 },
  { id: 'b1', kind: 'BUILDING', type: 'BASTION', x: 14, y: 18, level: 3 },
  { id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 24, y: 18, level: 1 },
  { id: 'w1', kind: 'WALL', type: 'ENERGY_WALL', x: 13, y: 18, level: 3 },
  { id: 'g1', kind: 'WALL', type: 'ENERGY_WALL', x: 13, y: 19, level: 3, gate: true },
];

/** A bare hull: this test is about the gun, trap or capsule, not the ship's armour or barrier (siege2d-one-ship). */
const bare = (s: SiegeState): void => { for (const u of s.units) Object.assign(u, { armor: 0, barrier: 0, barrierMax: 0 }); };

describe('siege2d research tree boosts', () => {
  it('boosts every building hp (buildingHp), wall & gate hp (wallHp), and hangar takeoff cadence (takeoffTicks)', () => {
    const plain = createSiege({
      layout: LAYOUT,
      seed: 1,
      garrisons: [{ buildingId: 'fh', ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }] }],
    });
    const boosted = createSiege({
      layout: LAYOUT,
      seed: 1,
      garrisons: [{ buildingId: 'fh', ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }] }],
      boosts: { buildingHp: 10, wallHp: 15, takeoffTicks: 21 },
    });

    // Every building (Command Center too) gets +10 % hp
    const plainCc = plain.buildings.find((b) => b.id === 'cc')!.maxHp;
    expect(boosted.buildings.find((b) => b.id === 'cc')!.maxHp).toBe(Math.floor((plainCc * 110 + 50) / 100));
    const plainGun = plain.buildings.find((b) => b.id === 'b1')!.maxHp;
    expect(boosted.buildings.find((b) => b.id === 'b1')!.maxHp).toBe(Math.floor((plainGun * 110 + 50) / 100));
    expect(boosted.buildings.find((b) => b.id === 'b1')!.hp).toBe(Math.floor((plainGun * 110 + 50) / 100));

    // Both regular wall and gate get +15 % hp
    const wallTile = 18 * 42 + 13;
    const gateTile = 19 * 42 + 13;
    const expectedWall = Math.floor((plain.wallMaxHp[wallTile]! * 115 + 50) / 100);
    expect(boosted.walls[wallTile]).toBe(expectedWall);
    expect(boosted.wallMaxHp[wallTile]).toBe(expectedWall);
    expect(boosted.walls[gateTile]).toBe(expectedWall);
    expect(boosted.wallMaxHp[gateTile]).toBe(expectedWall);

    // A faster hangar launches the second home ship after 21 ticks instead of 30
    deployShip(plain, { ship: 'SHIELD', level: 1, x: 25, y: 15 });
    deployShip(boosted, { ship: 'SHIELD', level: 1, x: 25, y: 15 });
    stepSiege(plain);
    stepSiege(boosted);
    expect(plain.garrisons[0]!.launched).toBe(1);
    expect(boosted.garrisons[0]!.launched).toBe(1);
    expect(plain.garrisons[0]!.nextTick).toBe(TAKEOFF_TICKS);
    expect(boosted.garrisons[0]!.nextTick).toBe(21);

    for (let i = 0; i < 21; i++) {
      stepSiege(plain);
      stepSiege(boosted);
    }
    expect(boosted.garrisons[0]!.launched).toBe(2);
    expect(plain.garrisons[0]!.launched).toBe(1);
  });

  it('SCRAMBLE: the hangar sounds its alarm 8 tiles (one second of the raider\'s advance) farther out per level', () => {
    const launchedWith = (scrambleSecs: number | undefined, dist: number) => {
      const s = createSiege({
        layout: LAYOUT, seed: 1,
        garrisons: [{ buildingId: 'fh', ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }] }],
        ...(scrambleSecs === undefined ? {} : { boosts: { scrambleSecs } }),
      });
      const fh = s.buildings.find((b) => b.id === 'fh')!;
      deployShip(s, { ship: 'SHIELD', level: 1, x: fh.cx + dist, y: fh.cy });
      stepSiege(s);
      return s.garrisons[0]!.launched;
    };
    expect(launchedWith(undefined, 12)).toBe(0);
    expect(launchedWith(1, 12)).toBe(1);
    expect(launchedWith(1, 20)).toBe(0);
    expect(launchedWith(2, 20)).toBe(1);
    expect(launchedWith(3, 30)).toBe(1);
    expect(launchedWith(undefined, 9)).toBe(1);
    expect(launchedWith(2, 30)).toBe(0);
  });

  it('a siege without boosts behaves identically to before', () => {
    const a = createSiege({ layout: LAYOUT, seed: 7 });
    const b = createSiege({ layout: LAYOUT, seed: 7, boosts: {} });
    expect(hashSiege(a)).toBe(hashSiege(b));
  });

  it('TURRET_FIRE raises turret blows, TRAP_CHARGE trap blows; ships and walls stay as they were', () => {
    const run = (boosts: SiegeBoosts | undefined) => {
      const s = createSiege({ layout: LAYOUT, seed: 3, ...(boosts ? { boosts } : {}) });
      deployShip(s, { ship: 'SHIELD', level: 1, x: 15, y: 20 });
      bare(s);
      const shield = s.units[0]!;
      for (let i = 0; i < 90; i++) stepSiege(s);
      return shield.maxHp - shield.hp;
    };
    const plain = run(undefined);
    expect(plain).toBeGreaterThan(0);
    expect(run({ turretDmg: 10 })).toBeCloseTo(plain * 1.1, 6);
    expect(run({ shipDmg: 10, buildingHp: 10, wallHp: 10 })).toBe(plain);
  });

  it('TRAP_CHARGE raises what a trap deals', () => {
    const layout: SiegeLayoutItem[] = [{ id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 18, y: 18, level: 3 }, { id: 't1', kind: 'TRAP', type: 'PLASMA_MINE', x: 14, y: 20, level: 2 }];
    const hit = (boosts: SiegeBoosts | undefined) => {
      const s = createSiege({ layout, seed: 3, ...(boosts ? { boosts } : {}) });
      deployShip(s, { ship: 'SHIELD', level: 1, x: 15, y: 21 });
      bare(s);
      for (let i = 0; i < 20; i++) stepSiege(s);
      return s.units[0]!.maxHp - s.units[0]!.hp;
    };
    const plain = hit(undefined);
    expect(plain).toBeGreaterThan(0);
    expect(hit({ trapDmg: 20 })).toBeCloseTo(plain * 1.2, 6);
  });

  it('SHIP_GUNS raises raider blows, HULL_PLATE raises raider hit points (rounded half up); the home fleet is not boosted', () => {
    const fresh = (boosts: SiegeBoosts | undefined) => {
      const s = createSiege({ layout: LAYOUT, seed: 5, ...(boosts ? { boosts } : {}) });
      deployShip(s, { ship: 'SNIPER', level: 1, x: 10, y: 10 });
      deployShip(s, { ship: 'SNIPER', level: 1, x: 12, y: 10, team: 'DEFENSE' });
      return s;
    };
    const plain = fresh(undefined), boosted = fresh({ shipDmg: 7, shipHp: 9 });
    expect(boosted.units[0]!.hitDamage).toBeCloseTo(plain.units[0]!.hitDamage * 1.07, 9);
    expect(boosted.units[0]!.maxHp).toBe(Math.floor((plain.units[0]!.maxHp * 109 + 50) / 100));
    expect(boosted.units[0]!.hp).toBe(boosted.units[0]!.maxHp);
    expect(boosted.units[1]!.hitDamage).toBe(plain.units[1]!.hitDamage);
    expect(boosted.units[1]!.maxHp).toBe(plain.units[1]!.maxHp);
    // a wound is kept in hit points
    const hurt = createSiege({ layout: LAYOUT, seed: 5, boosts: { shipHp: 10 } });
    deployShip(hurt, { ship: 'SNIPER', level: 1, x: 10, y: 10, hpLost: 5 });
    expect(hurt.units[0]!.hp).toBe(hurt.units[0]!.maxHp - 5);
  });

  it('FORTRESS_SHIELD: buildings take 20 % less damage for the first 30 s, full damage after', () => {
    const dealt = (boosts: SiegeBoosts | undefined, startTick: number) => {
      const s = createSiege({ layout: LAYOUT, seed: 9, ...(boosts ? { boosts } : {}) });
      s.tick = startTick;
      deployShip(s, { ship: 'SHIELD', level: 1, x: 20, y: 20 });
      const cc = s.buildings.find((b) => b.id === 'cc')!;
      for (let i = 0; i < 60; i++) stepSiege(s);
      return cc.maxHp - cc.hp;
    };
    const early = dealt(undefined, 0);
    expect(early).toBeGreaterThan(0);
    expect(dealt({ shieldPct: 20 }, 0)).toBeCloseTo(early * 0.8, 6);
    expect(dealt({ shieldPct: 20 }, FORTRESS_SHIELD_TICKS)).toBe(dealt(undefined, FORTRESS_SHIELD_TICKS));
  });

  it('the field phase raises the raiding fleet only: SHIP_GUNS blows and HULL_PLATE hit points', () => {
    const fleet = [{ ship: 'SNIPER' as const, level: 1, hpLost: 0 }];
    const make = (boosts: SiegeBoosts | undefined) => createField({
      seed: 1, attack: { fleet, places: [{ x: 20, y: 70 }] }, defence: { fleet, formation: 'STANDARD' }, ...(boosts ? { boosts } : {}),
    });
    const plain = make(undefined), boosted = make({ shipDmg: 10, shipHp: 10 });
    const a = (f: ReturnType<typeof make>, team: 'ATTACK' | 'DEFENSE') => f.ships.find((u) => u.team === team)!;
    expect(a(boosted, 'ATTACK').hitDamage).toBeCloseTo(a(plain, 'ATTACK').hitDamage * 1.1, 9);
    expect(a(boosted, 'ATTACK').maxHp).toBe(Math.floor((a(plain, 'ATTACK').maxHp * 110 + 50) / 100));
    expect(a(boosted, 'DEFENSE').hitDamage).toBe(a(plain, 'DEFENSE').hitDamage);
    expect(a(boosted, 'DEFENSE').maxHp).toBe(a(plain, 'DEFENSE').maxHp);
  });
});
