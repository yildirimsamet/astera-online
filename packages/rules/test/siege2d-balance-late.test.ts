import { describe, expect, it } from 'vitest';
import { SHIPS, type ModuleId, type ShipType } from '../src/base2d/index.js';
import { MEYDAN, bodiesOf, createField, formationPlaces, stepField, type FleetShip } from '../src/siege2d/index.js';

/**
 * THE LATE GAME'S BALANCE GATE (docs/orta-son-oyun-savas-plani-2026-12-24.md §3): every ship and part has a fight it wins
 * and one it loses, and no ship beats every other. Fleets of equal room, fought from both sides; measured whole with
 * `tools/battle-balance.ts`, of which these are the fights that carry the design.
 */
type Mix = Partial<Record<ShipType, number>>;
const ROOM = 180;
function fleet(mix: Mix, part?: { id: ModuleId; on: readonly ShipType[] }, room = ROOM): FleetShip[] {
  const out: FleetShip[] = [];
  let left = room;
  const want = Object.entries(mix) as [ShipType, number][];
  const add = (ship: ShipType): void => {
    out.push({ ship, level: Math.min(3, SHIPS[ship].maxLevel), hpLost: 0, ...(part?.on.includes(ship) ? { modules: [{ id: part.id, level: 2 }] } : {}) });
    left -= SHIPS[ship].housing;
  };
  for (const [ship, share] of want) for (let i = Math.floor((room * share) / SHIPS[ship].housing); i > 0; i--) add(ship);
  for (const [ship] of want) while (left >= SHIPS[ship].housing) add(ship);
  return out;
}
/** What `a` has left less what `b` has, as a share of the room, over both sides: +1 wins whole, −1 loses whole. */
function duel(a: FleetShip[], b: FleetShip[], room = ROOM): number {
  const one = (x: FleetShip[], y: FleetShip[], seed: number): number => {
    const s = createField({ seed, attack: { fleet: x, places: formationPlaces(x, 'STANDARD', 'ATTACK') }, defence: { fleet: y, formation: 'STANDARD' } });
    while (!s.finished && s.tick < MEYDAN.maxSeconds * MEYDAN.tickRate) stepField(s);
    const left = (team: 'ATTACK' | 'DEFENSE'): number => s.ships.filter((u) => u.alive && u.team === team).reduce((n, u) => n + (SHIPS[u.ship].housing * u.hp) / u.maxHp / bodiesOf(u.ship), 0);
    return (left('ATTACK') - left('DEFENSE')) / room;
  };
  return (one(a, b, 1) - one(b, a, 2)) / 2;
}
const mono = (ship: ShipType): Mix => ({ SHIELD: 0.2, REPAIR: 0.1, [ship]: 0.7 });
const MIXED: Mix = { SHIELD: 0.2, BULWARK: 0.15, SNIPER: 0.3, REPAIR: 0.1, BOMBER: 0.1, HUNTER: 0.15 };
const FRONT: Mix = { BULWARK: 0.35, SHIELD: 0.15, HUNTER: 0.3, REPAIR: 0.2 };
const DOME: Mix = { GUARDIAN: 0.35, SNIPER: 0.45, REPAIR: 0.2 };
const DIVE: Mix = { ASSASSIN: 0.6, HUNTER: 0.3, REPAIR: 0.1 };
const SWEEP: Mix = { COLOSSUS: 0.5, SHIELD: 0.3, REPAIR: 0.2 };
/** What giving a fifth of the room to `ship` adds to `own` against `foe`. */
const gain = (own: Mix, ship: ShipType, foe: Mix, room = ROOM): number => {
  const some = Object.fromEntries(Object.entries(own).map(([t, s]) => [t, s * 0.8])) as Mix;
  const of = (mix: Mix): FleetShip[] => fleet(mix, undefined, room);
  return duel(of({ [ship]: 0.2, ...some }), of(foe), room) - duel(of(own), of(foe), room);
};

describe('no ship beats every other', () => {
  it('a Lancer fleet loses to Snipers that outshoot it, to a dome and to divers', () => {
    for (const foe of ['SNIPER', 'GUARDIAN', 'ASSASSIN'] as const) expect(duel(fleet(mono('LANCER')), fleet(mono(foe))), foe).toBeLessThan(0);
  });
  it('a Colossus fleet loses to a dome and to Lancers, and beats what comes in a crowd', () => {
    for (const foe of ['GUARDIAN', 'LANCER'] as const) expect(duel(fleet(mono('COLOSSUS')), fleet(mono(foe))), foe).toBeLessThan(0);
    for (const foe of ['SWARM', 'BULWARK', 'HUNTER'] as const) expect(duel(fleet(mono('COLOSSUS')), fleet(mono(foe))), foe).toBeGreaterThan(0.3);
  });
});

describe('each late ship has the fight it is for, and one it is wrong for', () => {
  it('a few Hooks turn a front line’s fight against a dome', () => { expect(gain(FRONT, 'HOOK', DOME)).toBeGreaterThan(0.3); });
  it('a few Mirrors turn the fight against Lancers and against a Colossus', () => {
    expect(gain(MIXED, 'MIRROR', mono('LANCER'))).toBeGreaterThan(0.2);
    expect(gain(MIXED, 'MIRROR', SWEEP)).toBeGreaterThan(0.3);
  });
  it('a few Mirrors are a waste against divers', () => { expect(gain(FRONT, 'MIRROR', DIVE)).toBeLessThan(-0.2); });
  it('a few Hooks are a waste in a gunfight already won', () => { expect(gain(MIXED, 'HOOK', mono('SNIPER'))).toBeLessThan(-0.2); });
  // One battle a side swings by ±0.3 here (the mixed fleet wins this fight by 0.6 without them), so the front line's gain is
  // taken over five fleet sizes: +0.13 ± 0.03 each when measured, 2026-12-26.
  it('a Vortex and an EMP each earn their room against divers', () => {
    for (const ship of ['VORTEX', 'EMP'] as const) {
      const gains = [140, 160, 180, 200, 220].map((room) => gain(FRONT, ship, DIVE, room));
      expect(gains.reduce((n, g) => n + g, 0) / gains.length, ship).toBeGreaterThan(0.05);
    }
  });
});
