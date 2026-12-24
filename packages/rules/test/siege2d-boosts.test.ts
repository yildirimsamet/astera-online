import { describe, expect, it } from 'vitest';
import { shipMaxHp } from '../src/base2d/army.js';
import { SHIP_TYPES } from '../src/base2d/ships.js';
import { FORTRESS_SHIELD_TICKS, type SiegeBoosts } from '../src/base2d/tech.js';
import { battleResult, createBattle, createField, createSiege, deployShip, formationPlaces, hashSiege, heldAfterBattle, stepBattle, stepSiege, type FleetShip, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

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
  it('boosts every building hp (buildingHp) and wall & gate hp (wallHp)', () => {
    const plain = createSiege({ layout: LAYOUT, seed: 1 });
    const boosted = createSiege({ layout: LAYOUT, seed: 1, boosts: { buildingHp: 10, wallHp: 15 } });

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

  it('SHIP_GUNS raises raider blows, HULL_PLATE raises raider hit points (rounded half up)', () => {
    const fresh = (boosts: SiegeBoosts | undefined) => {
      const s = createSiege({ layout: LAYOUT, seed: 5, ...(boosts ? { boosts } : {}) });
      deployShip(s, { ship: 'SNIPER', level: 1, x: 10, y: 10 });
      return s;
    };
    const plain = fresh(undefined), boosted = fresh({ shipDmg: 7, shipHp: 9 });
    expect(boosted.units[0]!.hitDamage).toBeCloseTo(plain.units[0]!.hitDamage * 1.07, 9);
    expect(boosted.units[0]!.maxHp).toBe(Math.floor((plain.units[0]!.maxHp * 109 + 50) / 100));
    expect(boosted.units[0]!.hp).toBe(boosted.units[0]!.maxHp);
    // a wound is kept in hit points
    const hurt = createSiege({ layout: LAYOUT, seed: 5, boosts: { shipHp: 10 } });
    deployShip(hurt, { ship: 'SNIPER', level: 1, x: 10, y: 10, hpLost: 5 });
    expect(hurt.units[0]!.hp).toBe(hurt.units[0]!.maxHp - 5);
  });

  it('FORTRESS_SHIELD: buildings take 20 % less damage for 30 s from the first hit on one, whenever it lands; full damage after', () => {
    const dealt = (boosts: SiegeBoosts | undefined, startTick: number, shieldFrom: number | null = null) => {
      const s = createSiege({ layout: LAYOUT, seed: 9, ...(boosts ? { boosts } : {}) });
      s.tick = startTick;
      s.shieldFrom = shieldFrom;
      deployShip(s, { ship: 'SHIELD', level: 1, x: 20, y: 20 });
      const cc = s.buildings.find((b) => b.id === 'cc')!;
      for (let i = 0; i < 60; i++) stepSiege(s);
      return { hp: cc.maxHp - cc.hp, from: s.shieldFrom };
    };
    const plain = dealt(undefined, 0);
    expect(plain.hp).toBeGreaterThan(0);
    expect(plain.from).toBeNull();
    // The clock starts at the first hit: a raid that reaches the base after 30 s or after 100 s meets the same shield.
    for (const start of [0, FORTRESS_SHIELD_TICKS, 3000]) {
      const shielded = dealt({ shieldPct: 20 }, start);
      expect(shielded.hp).toBeCloseTo(plain.hp * 0.8, 6);
      expect(shielded.from).toBeGreaterThanOrEqual(start);
      expect(shielded.from).toBeLessThan(start + 60);
    }
    // First hit at tick 0, thirty seconds gone: full damage, and the clock never starts again.
    expect(dealt({ shieldPct: 20 }, FORTRESS_SHIELD_TICKS, 0)).toEqual({ hp: plain.hp, from: 0 });
  });

  it('FORTRESS_SHIELD: the first hit is part of the fingerprint, so two sides that disagree on it are found out', () => {
    const at = (from: number | null) => { const s = createSiege({ layout: LAYOUT, seed: 9, boosts: { shieldPct: 20 } }); s.shieldFrom = from; return hashSiege(s); };
    expect(new Set([at(null), at(0), at(40)]).size).toBe(3);
  });

  it('FORTRESS_SHIELD holds a slow fleet up too: the field and the flight to the base no longer use it up (audit 2026-12-24, B2)', () => {
    const fleet: FleetShip[] = (['BULWARK', 'LANCER', 'SNIPER'] as const).flatMap((ship) => Array.from({ length: 4 }, () => ({ ship, level: 3, hpLost: 0 })));
    const raid = (boosts: SiegeBoosts | undefined) => {
      const b = createBattle({ layout: LAYOUT.map((i) => ({ ...i })), seed: 4, fleet, held: [{ buildingId: 'fh', ships: [{ ship: 'SNIPER', level: 3, hpLost: 0 }] }], formation: 'STANDARD',
        plan: { side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, ...(boosts ? { boosts } : {}) });
      let firstHit = -1;
      while (!b.finished) { stepBattle(b); if (firstHit < 0 && b.siege.buildings.some((x) => x.hp < x.maxHp)) firstHit = b.tick; }
      return { firstHit, ends: b.tick, from: b.siege.shieldFrom };
    };
    const plain = raid(undefined), shielded = raid({ shieldPct: 20 });
    expect(plain.firstHit).toBeGreaterThan(FORTRESS_SHIELD_TICKS);
    expect(shielded.firstHit).toBe(plain.firstHit);
    expect(shielded.ends).toBeGreaterThan(plain.ends);
  });

  /** One of every ship on each side, all wounded, with parts, at the same places: any difference is the boosts'. */
  const FLEET: FleetShip[] = SHIP_TYPES.map((ship) => ({ ship, level: 3, hpLost: shipMaxHp(ship, 3) * 0.3, modules: [{ id: 'REINFORCED_HULL', level: 2 }, { id: 'POWER_CORE', level: 1 }] }));
  const lined = (boosts?: SiegeBoosts) => {
    const f = createField({ seed: 1, attack: { fleet: FLEET, places: formationPlaces(FLEET, 'STANDARD', 'ATTACK') }, defence: { fleet: FLEET, formation: 'STANDARD' }, ...(boosts ? { boosts } : {}) });
    const of = (team: 'ATTACK' | 'DEFENSE') => f.ships.filter((u) => u.team === team).map((u) => ({ ship: u.ship, hp: u.hp, maxHp: u.maxHp, hitDamage: u.hitDamage, heal: u.heal, barrier: u.barrierMax }));
    return { raiders: of('ATTACK'), home: of('DEFENSE') };
  };

  // Owner 2026-12-24 (audit P1): the base owner's Ship Guns and Hull Plate raise the home fleet, as a raider's raise a raid.
  it('each fleet fights with its own commander\'s SHIP_GUNS and HULL_PLATE, by the same sum on both sides', () => {
    const plain = lined(), both = lined({ shipDmg: 10, shipHp: 7, homeDmg: 10, homeHp: 7 });
    expect(both.home).toEqual(both.raiders);
    both.home.forEach((u, i) => {
      expect(u.maxHp, u.ship).toBeGreaterThan(plain.home[i]!.maxHp);
      if (u.hitDamage > 0) expect(u.hitDamage, u.ship).toBeGreaterThan(plain.home[i]!.hitDamage);
      // a wound stays the share it was; guns do not raise a heal, nor plate a barrier
      expect(u.hp / u.maxHp).toBeCloseTo(0.7, 9);
      expect([u.heal, u.barrier]).toEqual([plain.home[i]!.heal, plain.home[i]!.barrier]);
    });
  });

  it('neither fleet gets the other\'s research, and the home fleet\'s never reaches the raiders in the siege', () => {
    const plain = lined(), raid = lined({ shipDmg: 10, shipHp: 10 }), home = lined({ homeDmg: 10, homeHp: 10 });
    expect(raid.home).toEqual(plain.home);
    expect(home.raiders).toEqual(plain.raiders);
    expect(home.home).toEqual(raid.raiders);
    const dropped = (boosts?: SiegeBoosts) => { const s = createSiege({ layout: LAYOUT, seed: 1, ...(boosts ? { boosts } : {}) }); deployShip(s, { ship: 'LANCER', level: 3, x: 5, y: 5 }); return [s.units[0]!.maxHp, s.units[0]!.hitDamage]; };
    expect(dropped({ homeDmg: 10, homeHp: 10 })).toEqual(dropped());
  });

  it('a home ship\'s wound is saved as a share: untouched, it goes back to its hangar as it came', () => {
    const b = createBattle({ layout: LAYOUT, seed: 1, fleet: FLEET, held: [{ buildingId: 'fh', ships: FLEET }], formation: 'STANDARD', plan: { side: 'S', places: formationPlaces(FLEET, 'STANDARD', 'ATTACK') }, boosts: { homeDmg: 10, homeHp: 10 } });
    const [held] = heldAfterBattle(b.held, battleResult(b));
    held!.ships.forEach((s, i) => { expect(s.hpLost, s.ship).toBeCloseTo(FLEET[i]!.hpLost, 6); });
  });
});
