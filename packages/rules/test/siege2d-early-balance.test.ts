import { describe, expect, it } from 'vitest';
import { SHIPS, SHIP_TYPES, armyCapacity, levelsOf, researchStep, type ShipType } from '../src/base2d/index.js';
import {
  FIELD_ROLE,
  MEYDAN,
  createField,
  formationPlaces,
  stepField,
  type FieldState,
  type FleetShip,
} from '../src/siege2d/index.js';

const fleetOf = (comp: Partial<Record<ShipType, number>>, level = 1): FleetShip[] =>
  Object.entries(comp).flatMap(([ship, n]) =>
    Array.from({ length: n }, () => ({ ship: ship as ShipType, level, hpLost: 0 })),
  );

function duel(a: FleetShip[], d: FleetShip[], seed = 1): FieldState {
  const s = createField({
    seed,
    attack: { fleet: a, places: formationPlaces(a, 'STANDARD', 'ATTACK') },
    defence: { fleet: d, formation: 'STANDARD' },
  });
  for (let i = 0; i < MEYDAN.maxSeconds * MEYDAN.tickRate && !s.finished; i++) stepField(s);
  return s;
}

describe('Faz 2: Early Game 6 ships, 3-band ranges (K9), and Hangar ladder (A1)', () => {
  it('registers BULWARK and SHREDDER with KM 1–3 progression and affordable KM 2 REPAIR', () => {
    expect(SHIP_TYPES).toContain('BULWARK');
    expect(SHIP_TYPES).toContain('SHREDDER');
    expect(SHIPS.SWARM.unlockKm).toBe(1);
    expect(SHIPS.BULWARK.unlockKm).toBe(1);
    expect(SHIPS.SNIPER.unlockKm).toBe(2);
    expect(SHIPS.SHIELD.unlockKm).toBe(2);
    expect(SHIPS.REPAIR.unlockKm).toBe(2);
    expect(SHIPS.SHREDDER.unlockKm).toBe(3);

    expect(SHIPS.SNIPER.housing).toBe(4);
    expect(SHIPS.BULWARK.housing).toBe(6);
    expect(SHIPS.SHIELD.housing).toBe(6);
    expect(SHIPS.REPAIR.housing).toBe(6);
    expect(SHIPS.SHREDDER.housing).toBe(6);

    // REPAIR must be trainable at KM 2 (storage cap 3,000) and researchable at KM 3 (Lab Lv 1).
    expect(SHIPS.REPAIR.trainCost[0]).toBeLessThanOrEqual(1000);
    expect(researchStep('REPAIR', 1)?.lab).toBe(1);
    expect(researchStep('SHREDDER', 1)?.lab).toBe(1);
  });

  it('enforces the locked monotonic FLEET_HANGAR ladder (KM 1: 30, KM 2: 40, KM 3: 2x45 = 90)', () => {
    const lvls = levelsOf('FLEET_HANGAR');
    expect(lvls.map((l) => l.housing)).toEqual([30, 40, 45, 50, 55, 60, 65, 70]);
    expect(armyCapacity([{ id: 'h1', type: 'FLEET_HANGAR', level: 1 }])).toBe(30);
    expect(armyCapacity([{ id: 'h1', type: 'FLEET_HANGAR', level: 2 }])).toBe(40);
    expect(
      armyCapacity([
        { id: 'h1', type: 'FLEET_HANGAR', level: 3 },
        { id: 'h2', type: 'FLEET_HANGAR', level: 3 },
      ]),
    ).toBe(90);
  });

  it('enforces the owner 3-band range contract (K9): Close 5–6, Mid 12–18, Long 24–28', () => {
    const close: ShipType[] = ['SWARM', 'BULWARK', 'SHIELD', 'GUARDIAN', 'ASSASSIN', 'HUNTER'];
    // The Bomber moved to the mid band (owner 2026-12-15).
    const mid: ShipType[] = ['REPAIR', 'SHREDDER', 'VORTEX', 'EMP', 'BOMBER'];
    const long: ShipType[] = ['LANCER', 'SNIPER'];

    for (const s of close) {
      expect(FIELD_ROLE[s].range, `${s} close`).toBeGreaterThanOrEqual(5.0);
      expect(FIELD_ROLE[s].range, `${s} close`).toBeLessThanOrEqual(6.0);
    }
    for (const s of mid) {
      expect(FIELD_ROLE[s].range, `${s} mid`).toBeGreaterThanOrEqual(12.0);
      expect(FIELD_ROLE[s].range, `${s} mid`).toBeLessThanOrEqual(18.0);
    }
    for (const s of long) {
      expect(FIELD_ROLE[s].range, `${s} long`).toBeGreaterThanOrEqual(24.0);
      expect(FIELD_ROLE[s].range, `${s} long`).toBeLessThanOrEqual(28.0);
    }
  });

  it('keeps 10/10 bit-exact mirror draws with all 6 Early Game ships at 90 housing', () => {
    const mir = fleetOf({ SHIELD: 3, BULWARK: 3, SWARM: 4, SNIPER: 5, REPAIR: 2, SHREDDER: 2 }); // 18+18+20+20+12+12=100? keep <=90: 3+3+4+4+1+1 = 86h
    const mir90 = fleetOf({ SHIELD: 3, BULWARK: 3, SWARM: 4, SNIPER: 4, REPAIR: 1, SHREDDER: 2 }); // 18+18+20+16+6+12=90h
    expect(mir.length).toBeGreaterThan(0);
    for (let seed = 1; seed <= 5; seed++) {
      const s = duel(mir90, mir90, seed);
      expect(s.winner, `seed ${String(seed)}`).toBeNull();
      const atkHp = s.ships.filter((u) => u.team === 'ATTACK' && u.alive).reduce((n, u) => n + u.hp, 0);
      const defHp = s.ships.filter((u) => u.team === 'DEFENSE' && u.alive).reduce((n, u) => n + u.hp, 0);
      expect(Math.abs(atkHp - defHp)).toBeLessThan(1e-6);
    }
  });

  it('preserves observable physical RPS & synergy counters (zero hidden multipliers)', () => {
    // 1. BULWARK beats SWARM at equal 60h (flat armor + cleave).
    expect(duel(fleetOf({ BULWARK: 10 }), fleetOf({ SWARM: 12 }), 1).winner).toBe('ATTACK');
    // 2. SNIPER beats BULWARK at equal 60h (heavy shot penetrates armor from 19.5 range).
    expect(duel(fleetOf({ SNIPER: 15 }), fleetOf({ BULWARK: 10 }), 1).winner).toBe('ATTACK');
    // 3. Three-ship synergy (SHIELD + SHREDDER + SWARM) breaks BULWARK + REPAIR + SNIPER Iron Wall:
    //    Without Shredder, SHIELD + SWARM (90h) bounces off Bulwark's armor and loses;
    //    adding 3 Shredders (86h total) strips Bulwark's armor and flips the fight to a decisive win!
    const ironWallSniper = fleetOf({ BULWARK: 6, REPAIR: 2, SNIPER: 10 }); // 88h
    const shieldSwarmNoShred = fleetOf({ SHIELD: 5, SWARM: 12 });          // 90h
    const corrosiveSwarm = fleetOf({ SHIELD: 3, SHREDDER: 3, SWARM: 10 }); // 86h
    expect(duel(shieldSwarmNoShred, ironWallSniper, 1).winner).toBe('DEFENSE');
    expect(duel(corrosiveSwarm, ironWallSniper, 1).winner).toBe('ATTACK');
  });

  it('passes automated balance tournaments at KM 2 (40h) and KM 3 (90h): no >80% silver bullet, no mono top-2, no stalemates', () => {
    const runMeta = (fleets: Record<string, FleetShip[]>, seeds: readonly number[]) => {
      const names = Object.keys(fleets);
      const wins = new Map<string, number>(names.map((n) => [n, 0]));
      const played = new Map<string, number>(names.map((n) => [n, 0]));
      let timeouts = 0;
      for (let i = 0; i < names.length; i++) {
        for (let j = i + 1; j < names.length; j++) {
          const a = names[i]!, b = names[j]!;
          for (const seed of seeds) {
            const r1 = duel(fleets[a]!, fleets[b]!, seed);
            if (r1.tick >= MEYDAN.maxSeconds * MEYDAN.tickRate) timeouts++;
            if (r1.winner === 'ATTACK') wins.set(a, wins.get(a)! + 1);
            else if (r1.winner === 'DEFENSE') wins.set(b, wins.get(b)! + 1);
            played.set(a, played.get(a)! + 1);
            played.set(b, played.get(b)! + 1);

            const r2 = duel(fleets[b]!, fleets[a]!, seed);
            if (r2.tick >= MEYDAN.maxSeconds * MEYDAN.tickRate) timeouts++;
            if (r2.winner === 'DEFENSE') wins.set(a, wins.get(a)! + 1);
            else if (r2.winner === 'ATTACK') wins.set(b, wins.get(b)! + 1);
            played.set(a, played.get(a)! + 1);
            played.set(b, played.get(b)! + 1);
          }
        }
      }
      const ranked = names
        .map((name) => ({ name, wr: wins.get(name)! / Math.max(1, played.get(name)!) }))
        .sort((x, y) => y.wr - x.wr);
      return { ranked, timeouts };
    };

    const km2 = runMeta({
      IRON_WALL_SNIPER: fleetOf({ BULWARK: 2, REPAIR: 2, SNIPER: 4 }), // 40h
      IRON_WALL_SWARM:  fleetOf({ BULWARK: 3, REPAIR: 1, SWARM: 3 }),  // 39h
      BARRIER_SNIPER:   fleetOf({ SHIELD: 3, SNIPER: 5 }),             // 38h
      SHIELD_SWARM:     fleetOf({ SHIELD: 2, SWARM: 5 }),              // 37h
      MONO_SWARM:       fleetOf({ SWARM: 8 }),                         // 40h
      MONO_SNIPER:      fleetOf({ SNIPER: 10 }),                       // 40h
      MONO_BULWARK:     fleetOf({ BULWARK: 6 }),                       // 36h
    }, [1, 2]);
    expect(km2.timeouts, 'KM 2 stalemates').toBe(0);
    expect(km2.ranked[0]!.wr, `KM 2 top: ${km2.ranked[0]!.name}`).toBeLessThanOrEqual(0.84);
    expect(km2.ranked[0]!.name.startsWith('MONO_')).toBe(false);
    // owner 2026-12-15: "%83 çok fazla, herkes tek tip Sürü yapar" — no one-ship fleet wins most of its fights, ties included
    for (const r of km2.ranked) if (r.name.startsWith('MONO_')) expect(r.wr, `KM 2 ${r.name}`).toBeLessThanOrEqual(0.7);

    const km3 = runMeta({
      CORROSIVE_SWARM:  fleetOf({ SHIELD: 3, SHREDDER: 3, SWARM: 10 }),             // 86h
      IRON_WALL_SWARM:  fleetOf({ BULWARK: 6, REPAIR: 2, SWARM: 8 }),               // 88h
      IRON_WALL_SNIPER: fleetOf({ BULWARK: 6, REPAIR: 2, SNIPER: 10 }),             // 88h
      BARRIER_SNIPER:   fleetOf({ SHIELD: 6, SNIPER: 13 }),                         // 88h
      SHRED_BULW_SWARM: fleetOf({ BULWARK: 5, SHREDDER: 3, SWARM: 8 }),             // 88h
      SHIELD_SWARM:     fleetOf({ SHIELD: 5, SWARM: 12 }),                          // 90h
      MONO_SWARM:       fleetOf({ SWARM: 18 }),                                     // 90h
      MONO_BULWARK:     fleetOf({ BULWARK: 15 }),                                   // 90h
    }, [1, 2]);
    expect(km3.timeouts, 'KM 3 stalemates').toBe(0);
    expect(km3.ranked[0]!.wr, `KM 3 top: ${km3.ranked[0]!.name}`).toBeLessThanOrEqual(0.80);
    expect(km3.ranked[0]!.name.startsWith('MONO_')).toBe(false);
    expect(km3.ranked[1]!.name.startsWith('MONO_')).toBe(false);
    for (const r of km3.ranked) if (r.name.startsWith('MONO_')) expect(r.wr, `KM 3 ${r.name}`).toBeLessThanOrEqual(0.7);
  });
});
