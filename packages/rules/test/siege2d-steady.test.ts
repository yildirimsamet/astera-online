import { describe, expect, it } from 'vitest';
import type { ShipType } from '../src/base2d/ships.js';
import {
  createBattle, createSiege, deployShip, formationPlaces, orderShips, sampleKm3Fleets, sampleKm5Base, sampleKm5Garrisons, sampleShips, stepBattle, stepSiege,
  type FleetShip, type SiegeLayoutItem, type SiegeState, type SiegeUnit,
} from '../src/siege2d/index.js';
import { placed, roomOf } from '../src/siege2d/ways.js';

/**
 * Owner 2026-12-15: "Bir suru kırmaya çalışırken hepsi bir noktaya toplanmaya çalışıyor, hepsi iç içe girmeye çalışıyor
 * ve hafif dışarıda kalan gemiler o an ne yapacağını bilmiyormuş gibi deli gibi titriyor (bir sağ bir sol hızlı hızlı)".
 * A shake is a ship turning back on itself three times inside a third of a second; no ship of an attacking fleet ever
 * shakes, at a wall, at a breach or by the ship it mends. Ships breaking one wall piece take their own places round it.
 */
const SHAKE_TURNS = 3;
const SHAKE_TICKS = 10;
/** A move under this (tiles a tick) is under a pixel on the phone and cannot be seen to shake: a mender held between
 *  two pushes trembles by 0.01 (owner 2026-12-16 review); a ship turning back at a corner moves 0.07–0.1. */
const MOVED = 0.02;

/** Watches every attacking ship tick by tick and counts its shakes. */
class ShakeWatch {
  private last = new Map<number, { x: number; y: number; dx: number; dy: number }>();
  private turns = new Map<number, number[]>();
  readonly shakes = new Map<number, number>();
  look(state: SiegeState): void {
    for (const u of state.units) {
      if (!u.alive || u.team !== 'ATTACK') { this.last.delete(u.idx); continue; }
      const p = this.last.get(u.idx);
      const dx = p ? u.x - p.x : 0, dy = p ? u.y - p.y : 0;
      const now = Math.hypot(dx, dy), was = p ? Math.hypot(p.dx, p.dy) : 0;
      if (p && now > MOVED && was > MOVED && dx * p.dx + dy * p.dy < -0.3 * now * was) {
        const recent = [...(this.turns.get(u.idx) ?? []), state.tick].filter((t) => state.tick - t < SHAKE_TICKS);
        this.turns.set(u.idx, recent);
        if (recent.length >= SHAKE_TURNS) { this.shakes.set(u.idx, (this.shakes.get(u.idx) ?? 0) + 1); this.turns.set(u.idx, []); }
      }
      this.last.set(u.idx, { x: u.x, y: u.y, dx, dy });
    }
  }
  /** "SHIP#idx×shakes" for every ship that shook. */
  shaken(state: SiegeState): string[] {
    return [...this.shakes].map(([idx, n]) => `${state.units[idx]!.ship}#${String(idx)}×${String(n)}`);
  }
}

function battleShakes(fleet: FleetShip[], side: 'S' | 'E' | 'N' | 'W', seed: number, order?: { ship: ShipType; building: string }): string[] {
  const b = createBattle({ layout: sampleKm5Base(), seed, fleet, plan: { side, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, held: sampleKm5Garrisons(), formation: 'FORTRESS' });
  if (order) orderShips(b, { tick: 0, ships: fleet.flatMap((f, i) => (f.ship === order.ship ? [i] : [])), building: order.building });
  const watch = new ShakeWatch();
  while (!b.finished) {
    stepBattle(b);
    if (b.phase === 'SIEGE') watch.look(b.siege);
  }
  return watch.shaken(b.siege);
}

/** Owner 2026-12-16 (screenshot): twelve Snipers told to strike a building inside the walls. */
const ownerFleet = (): FleetShip[] => [...sampleShips('SHIELD', 3, 3), ...sampleShips('SNIPER', 3, 12), ...sampleShips('REPAIR', 3, 2), ...sampleShips('BOMBER', 3, 2), ...sampleShips('HUNTER', 3, 1)];

const wall = (x: number, y: number): SiegeLayoutItem => ({ id: `w${String(x)}-${String(y)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 6, x, y });

/** A store behind a closed ring of strong walls, and a crowd of short-reach ships dropped on one spot before it. */
function walledIn(): SiegeState {
  const layout: SiegeLayoutItem[] = [{ id: 'st', kind: 'BUILDING', type: 'ALLOY_STORAGE', level: 1, x: 21, y: 21 }];
  for (let i = 16; i <= 28; i++) layout.push(wall(i, 16), wall(i, 28), wall(16, i), wall(28, i));
  const s = createSiege({ layout, seed: 5 });
  const crowd: ShipType[] = ['BULWARK', 'BULWARK', 'BULWARK', 'SHREDDER', 'SHREDDER', 'BOMBER', 'BULWARK', 'SHREDDER'];
  for (const ship of crowd) deployShip(s, { ship, level: 1, x: 22.5, y: 11 });
  return s;
}

describe('siege2d: no ship shakes (owner 2026-12-15)', () => {
  it('the KM 3 fleet takes the sample base from the south without a shake', () => {
    expect(battleShakes(sampleKm3Fleets().attack, 'S', 7)).toEqual([]);
  });

  it('the KM 3 fleet takes it from the east without a shake', () => {
    expect(battleShakes(sampleKm3Fleets().attack, 'E', 9)).toEqual([]);
  });

  it('a level-1 crowd of close ships takes it from the north without a shake', () => {
    const fleet = [...sampleShips('SWARM', 1, 8), ...sampleShips('BULWARK', 1, 4), ...sampleShips('SNIPER', 1, 4), ...sampleShips('SHREDDER', 1, 3), ...sampleShips('BOMBER', 1, 2)];
    expect(battleShakes(fleet, 'N', 5)).toEqual([]);
  });

  it('ships told to strike a building behind the walls break through to it without a shake (owner 2026-12-16)', () => {
    expect(battleShakes(ownerFleet(), 'N', 1, { ship: 'SNIPER', building: 'cc' })).toEqual([]);
    expect(battleShakes(ownerFleet(), 'W', 1, { ship: 'SNIPER', building: 'cc' })).toEqual([]);
  });

  it('no ship takes its place in a breach: a broken wall piece stays the way through (owner 2026-12-16)', () => {
    for (const side of ['N', 'S'] as const) {
      const fleet = ownerFleet();
      const b = createBattle({ layout: sampleKm5Base(), seed: 2, fleet, plan: { side, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, held: sampleKm5Garrisons(), formation: 'FORTRESS' });
      orderShips(b, { tick: 0, ships: fleet.flatMap((f, i) => (f.ship === 'SNIPER' ? [i] : [])), building: 'cc' });
      const blocking = new Set<string>();
      while (!b.finished) {
        stepBattle(b);
        if (b.phase !== 'SIEGE') continue;
        const s = b.siege;
        for (const u of s.units) {
          if (!u.alive || u.team !== 'ATTACK' || !placed(u) || !Number.isFinite(u.placeX)) continue;
          const tile = Math.floor(u.placeY) * 42 + Math.floor(u.placeX);
          if (s.wallMaxHp[tile]! > 0 && s.walls[tile]! <= 0) blocking.add(`${u.ship}#${String(u.idx)}`);
        }
      }
      expect([...blocking], side).toEqual([]);
    }
  });

  it('ships standing at the building they strike never stand inside one another (owner 2026-12-16: "iç içe yığılıyor")', () => {
    for (const side of ['N', 'S'] as const) {
      const fleet = ownerFleet();
      const b = createBattle({ layout: sampleKm5Base(), seed: 1, fleet, plan: { side, places: formationPlaces(fleet, 'STANDARD', 'ATTACK') }, held: sampleKm5Garrisons(), formation: 'FORTRESS' });
      orderShips(b, { tick: 0, ships: fleet.flatMap((f, i) => (f.ship === 'SNIPER' ? [i] : [])), building: 'cc' });
      const piled = new Set<string>();
      const standing = (u: SiegeUnit): boolean => u.alive && u.team === 'ATTACK' && u.target?.kind === 'BUILDING' && placed(u)
        && (!Number.isFinite(u.placeX) || Math.hypot(u.placeX - u.x, u.placeY - u.y) <= 0.05);
      while (!b.finished) {
        stepBattle(b);
        if (b.phase !== 'SIEGE') continue;
        const here = b.siege.units.filter(standing);
        for (let i = 0; i < here.length; i++) for (let j = i + 1; j < here.length; j++) {
          const a = here[i]!, o = here[j]!;
          if (Math.hypot(a.x - o.x, a.y - o.y) < 0.5 * (roomOf(a.ship) + roomOf(o.ship))) piled.add(`${a.ship}#${String(a.idx)}+${o.ship}#${String(o.idx)}`);
        }
      }
      expect([...piled], side).toEqual([]);
    }
  });

  it('a crowd at a wall does not shake while it breaks through', () => {
    const s = walledIn();
    const watch = new ShakeWatch();
    for (let i = 0; i < 30 * 40 && !s.finished; i++) { stepSiege(s); watch.look(s); }
    expect(watch.shaken(s)).toEqual([]);
  });
});

describe('siege2d: ships breaking a wall each take their own place (owner 2026-12-15)', () => {
  it('those striking the wall stand apart round the pieces they strike, never on one another', () => {
    const s = walledIn();
    let at: SiegeUnit[] = [];
    for (let i = 0; i < 30 * 20 && at.length < 5; i++) {
      stepSiege(s);
      at = s.units.filter((u) => u.alive && u.target?.kind === 'WALL' && u.cooldown > 0);
    }
    expect(at.length).toBeGreaterThanOrEqual(5);
    for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.ship}#${String(a.idx)} on ${b.ship}#${String(b.idx)}`).toBeGreaterThan(0.6);
  });
});
