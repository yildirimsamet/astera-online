import { describe, expect, it } from 'vitest';
import {
  MIND_SCENARIOS, createField, inDeployZone, mindScenarioField, stepField,
  type FieldState, type FleetShip,
} from '../src/siege2d/index.js';

/**
 * THE AI LAB'S GROUND (docs/savas-zekasi-plani-2026-12-16.md §6 F0b): a field can be laid out by hand on both sides,
 * it can keep a trace of why each ship picked what it picked, and the scenario library builds fields the lab and the
 * gates share. Tracing never changes the battle.
 */
const fleet = (...ships: FleetShip['ship'][]): FleetShip[] => ships.map((ship) => ({ ship, level: 1, hpLost: 0 }));

const run = (s: FieldState, ticks: number): FieldState => { for (let i = 0; i < ticks && !s.finished; i++) stepField(s); return s; };

describe('field AI lab ground', () => {
  it('lays the home fleet where it is told, when told', () => {
    const s = createField({
      seed: 1,
      attack: { fleet: fleet('SNIPER'), places: [{ x: 24, y: 60 }] },
      defence: { fleet: fleet('BULWARK', 'REPAIR'), formation: 'STANDARD', places: [{ x: 10, y: 20 }, { x: 30, y: 5 }] },
    });
    const home = s.ships.filter((u) => u.team === 'DEFENSE');
    expect(home.map((u) => [u.x, u.y])).toEqual([[10, 20], [30, 5]]);
  });

  it('a trace is off unless asked for, and tracing never changes the battle', () => {
    const make = (trace: boolean): FieldState => createField({
      seed: 3,
      attack: { fleet: fleet('SWARM', 'BULWARK', 'SNIPER', 'REPAIR', 'GUARDIAN'), places: [{ x: 18, y: 40 }, { x: 24, y: 40 }, { x: 24, y: 52 }, { x: 28, y: 50 }, { x: 30, y: 42 }] },
      defence: { fleet: fleet('SHIELD', 'HUNTER', 'LANCER', 'REPAIR'), formation: 'STANDARD' },
      ...(trace ? { trace: true } : {}),
    });
    const plain = run(make(false), 900);
    const traced = run(make(true), 900);
    expect(plain.trace).toBeUndefined();
    expect(traced.ships.map((u) => [u.x, u.y, u.hp, u.face, u.target])).toEqual(plain.ships.map((u) => [u.x, u.y, u.hp, u.face, u.target]));
    expect(traced.trace!.length).toBeGreaterThan(0);
  });

  it('a trace says why: every note names its ship, the tick, what it chose and a reason', () => {
    const s = run(createField({
      seed: 1,
      attack: { fleet: fleet('SNIPER', 'REPAIR', 'GUARDIAN', 'BULWARK'), places: [{ x: 20, y: 56 }, { x: 26, y: 54 }, { x: 22, y: 50 }, { x: 24, y: 44 }] },
      defence: { fleet: fleet('SWARM', 'SWARM'), formation: 'STANDARD' },
      trace: true,
    }), 600);
    const kinds = new Set(s.trace!.map((n) => n.kind));
    expect(kinds).toEqual(new Set(['TARGET', 'MEND', 'GUARD']));
    for (const n of s.trace!) {
      expect(n.tick).toBeGreaterThanOrEqual(0);
      expect(s.ships[n.ship]).toBeDefined();
      expect(n.why.length).toBeGreaterThan(0);
    }
  });

  it('every scenario builds a fair field (both sides in their deploy zones) and plays out the same twice', () => {
    expect(MIND_SCENARIOS.length).toBeGreaterThanOrEqual(15);
    const ids = new Set<string>();
    for (const sc of MIND_SCENARIOS) {
      expect(ids.has(sc.id), sc.id).toBe(false);
      ids.add(sc.id);
      const a = mindScenarioField(sc, 1);
      for (const u of a.ships) expect(inDeployZone(u.team, u.x, u.y), `${sc.id} ${u.ship}`).toBe(true);
      const b = mindScenarioField(sc, 1);
      run(a, 1200); run(b, 1200);
      expect(a.ships.map((u) => [u.x, u.y, u.hp])).toEqual(b.ships.map((u) => [u.x, u.y, u.hp]));
    }
  });
});
