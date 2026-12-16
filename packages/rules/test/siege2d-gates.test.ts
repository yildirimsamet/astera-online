import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { createSiege, deployShip, hashSiege, stepSiege, wallAt, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * G1 §2: Wall gates in siege2d. Attackers treat a gate like a wall of the same level; non-jumper,
 * non-healer defenders cannot cross standing non-gate walls and route through gates, gaps, or
 * breached wall holes. Jumpers (Assassin, Swarm) and Repair ships fly straight over walls.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const W = (x: number, y: number, opts?: { level?: number; gate?: true }): SiegeLayoutItem => ({
  id: `w${String(x)}_${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', level: opts?.level ?? 1, x, y,
  ...(opts?.gate ? { gate: true as const } : {}),
});
const run = (s: SiegeState, ticks: number): void => { for (let i = 0; i < ticks && !s.finished; i++) stepSiege(s); };

/** A wall ring on x ∈ 15..25, y ∈ 15..25 around a hangar at (18, 18) (4×4 -> 18..21). */
function walledRing(opts?: { gate?: [number, number]; gap?: [number, number]; level?: number }): SiegeLayoutItem[] {
  const out: SiegeLayoutItem[] = [B('bay', 'FLEET_HANGAR', 18, 18), B('st', 'ALLOY_STORAGE', 4, 4)];
  for (let i = 15; i <= 25; i++) {
    for (const [x, y] of [[i, 15], [i, 25], ...(i > 15 && i < 25 ? [[15, i], [25, i]] as const : [])] as const) {
      if (opts?.gap?.[0] === x && opts.gap[1] === y) continue;
      const isGate = opts?.gate?.[0] === x && opts.gate[1] === y;
      out.push(W(x, y, { level: opts?.level ?? 4, ...(isGate ? { gate: true as const } : {}) }));
    }
  }
  return out;
}

/** A bare hull: this test is about the gun, trap or capsule, not the ship's armour or barrier (siege2d-one-ship). */
const bare = (s: SiegeState): void => { for (const u of s.units) Object.assign(u, { armor: 0, barrier: 0, barrierMax: 0 }); };

describe('siege2d wall gates (G1)', () => {
  it('holds a non-jumper melee defender inside a closed ring without hitting an attacker outside', () => {
    const layout = [...walledRing(), B('south', 'ALLOY_STORAGE', 19, 35, 6)];
    const s = createSiege({ layout, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 23.5, team: 'DEFENSE' });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 32.5, team: 'ATTACK' });
    const def = s.units[0]!;
    const atk = s.units[1]!;
    const startHp = atk.hp;
    run(s, 300);
    expect(def.x).toBeGreaterThan(16);
    expect(def.x).toBeLessThan(25);
    expect(def.y).toBeGreaterThan(16);
    expect(def.y).toBeLessThan(25);
    expect(atk.hp).toBe(startHp);
  });

  it('still lets a ranged defender fire over a closed wall at an attacker within its range', () => {
    const layout = [...walledRing(), B('south', 'ALLOY_STORAGE', 19, 36, 6)];
    const s = createSiege({ layout, seed: 1 });
    // SNIPER has range 3.5 (+0.5 body = 4.0). At y=24.5 inside, attacker at y=27.5 is 3 tiles away (in range across wall y=25).
    deployShip(s, { ship: 'SNIPER', level: 1, x: 20.5, y: 24.5, team: 'DEFENSE' });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 27.5, team: 'ATTACK' });
    bare(s);
    const def = s.units[0]!;
    const atk = s.units[1]!;
    const startHp = atk.hp;
    run(s, 90);
    expect(def.y).toBeLessThan(25);
    expect(atk.hp).toBeLessThan(startHp);
  });

  it('routes a defender out through a gate tile and never crosses any non-gate wall tile', () => {
    const gate: [number, number] = [20, 15]; // north side of the ring, opposite the attacker to the south
    const layout = [...walledRing({ gate }), B('south', 'ALLOY_STORAGE', 19, 32, 6)];
    const wallSet = new Set(layout.filter((i) => i.kind === 'WALL').map((i) => `${String(i.x)},${String(i.y)}`));
    const s = createSiege({
      layout,
      garrisons: [{ buildingId: 'bay', ships: [{ ship: 'SHIELD', level: 1, hpLost: 0 }] }],
      seed: 1,
    });
    expect(s.gates[15 * 42 + 20]).toBe(1);
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 28.5, team: 'ATTACK' });
    const visited = new Set<string>();
    for (let t = 0; t < 45 * 30 && !s.finished; t++) {
      stepSiege(s);
      const def = s.units.find((u) => u.team === 'DEFENSE');
      if (def?.alive) visited.add(`${String(Math.floor(def.x))},${String(Math.floor(def.y))}`);
    }
    const wallTilesVisited = [...visited].filter((k) => wallSet.has(k));
    expect(wallTilesVisited).toEqual(['20,15']);
    expect([...visited].some((k) => Number(k.split(',')[1]) < 15)).toBe(true);
  });

  it('routes a defender out through a gap in the wall ring', () => {
    const gap: [number, number] = [25, 20];
    const layout = [...walledRing({ gap }), B('south', 'ALLOY_STORAGE', 19, 32, 6)];
    const wallSet = new Set(layout.filter((i) => i.kind === 'WALL').map((i) => `${String(i.x)},${String(i.y)}`));
    const s = createSiege({
      layout,
      garrisons: [{ buildingId: 'bay', ships: [{ ship: 'SHIELD', level: 1, hpLost: 0 }] }],
      seed: 2,
    });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 28.5, team: 'ATTACK' });
    const visited = new Set<string>();
    for (let t = 0; t < 40 * 30 && !s.finished; t++) {
      stepSiege(s);
      const def = s.units.find((u) => u.team === 'DEFENSE');
      if (def?.alive) visited.add(`${String(Math.floor(def.x))},${String(Math.floor(def.y))}`);
    }
    expect([...visited].filter((k) => wallSet.has(k))).toEqual([]);
    expect(visited.has('25,20')).toBe(true);
    expect([...visited].some((k) => Number(k.split(',')[0]) > 25)).toBe(true);
  });

  it('lets ASSASSIN (jumper) and REPAIR defenders fly straight over walls', () => {
    const layout = [...walledRing(), B('south', 'ALLOY_STORAGE', 19, 35, 6)];
    const s = createSiege({ layout, seed: 3 });
    deployShip(s, { ship: 'ASSASSIN', level: 1, x: 20.5, y: 23.5, team: 'DEFENSE' });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 32.5, team: 'ATTACK' });
    bare(s);
    const atk = s.units[1]!;
    const hp0 = atk.hp;
    run(s, 10 * 30);
    expect(atk.hp).toBeLessThan(hp0);

    const r = createSiege({ layout, seed: 3 });
    deployShip(r, { ship: 'REPAIR', level: 1, x: 20.5, y: 23.5, team: 'DEFENSE' });
    deployShip(r, { ship: 'SHIELD', level: 1, x: 20.5, y: 31.5, hpLost: 150, team: 'DEFENSE' });
    const hurt = r.units[1]!;
    run(r, 10 * 30);
    expect(hurt.hp).toBeGreaterThan(250);
  });

  it('makes attackers still break a gate like a normal wall of the same level', () => {
    const layout: SiegeLayoutItem[] = [B('st', 'ALLOY_STORAGE', 20, 20)];
    for (let i = 19; i <= 23; i++) {
      layout.push(W(i, 19, { level: 1 }), W(i, 23, { level: 1, gate: true }));
    }
    for (let i = 20; i <= 22; i++) layout.push(W(19, i, { level: 1 }), W(23, i, { level: 1 }));
    const s = createSiege({ layout, seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 30.5, team: 'ATTACK' });
    run(s, 150);
    expect(s.units[0]!.target?.kind).toBe('WALL');
    run(s, 120 * 30);
    expect(wallAt(s, 21, 23)).toBe(0);
    expect(s.buildings[0]!.alive).toBe(false);
  });

  it('lets a trapped defender use a hole once a wall tile falls', () => {
    // The bay is a store here: the hangar is 4 × 3 since 2026-12-11, and this test is about the hole, not the bay.
    const ring = walledRing({ level: 1 }).map((i): SiegeLayoutItem => (i.id === 'bay' && i.kind === 'BUILDING' ? { ...i, type: 'ALLOY_STORAGE', x: 19, y: 19 } : i));
    const layout = [...ring, B('south', 'ALLOY_STORAGE', 19, 36, 10)];
    const s = createSiege({ layout, seed: 4 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 17.5, team: 'DEFENSE' });
    // Bomber at y=28.5 targets bay inside the ring and breaks a level-1 wall on y=25; Shield stays south at y=35.5.
    deployShip(s, { ship: 'BOMBER', level: 1, x: 20.5, y: 28.5, team: 'ATTACK' });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 35.5, team: 'ATTACK' });
    const def = s.units[0]!;
    // While wall is intact, defender stays inside y < 25.
    run(s, 15);
    expect(def.y).toBeLessThan(25);
    const visited = new Set<string>();
    for (let t = 0; t < 40 * 30 && !s.finished; t++) {
      stepSiege(s);
      if (def.alive) visited.add(`${String(Math.floor(def.x))},${String(Math.floor(def.y))}`);
    }
    const breached = Array.from({ length: 11 }, (_, k) => wallAt(s, 15 + k, 25)).some((hp) => hp === 0);
    expect(breached).toBe(true);
    // Defender stepped out through the breached wall (y >= 26).
    expect([...visited].some((k) => Number(k.split(',')[1]) >= 26)).toBe(true);
  });

  it('is deterministic: same seed twice produces the same hash', () => {
    const layout = [...walledRing({ gate: [20, 15] }), B('south', 'ALLOY_STORAGE', 19, 32, 6)];
    const runOnce = (): string => {
      const s = createSiege({
        layout,
        garrisons: [{ buildingId: 'bay', ships: [{ ship: 'SHIELD', level: 1, hpLost: 0 }, { ship: 'SNIPER', level: 1, hpLost: 0 }] }],
        seed: 42,
      });
      deployShip(s, { ship: 'SHIELD', level: 1, x: 20.5, y: 28.5, team: 'ATTACK' });
      run(s, 20 * 30);
      return hashSiege(s);
    };
    expect(runOnce()).toBe(runOnce());
  });
});
