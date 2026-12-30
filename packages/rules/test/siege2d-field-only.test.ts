import { describe, expect, it } from 'vitest';
import {
  MEYDAN, battleResult, createBattle, fleetAfterBattle, formationPlaces, hashBattle, heldAfterBattle, runBattle, sampleKm5Base, sampleShips, stepBattle, type BattleCommand, type FleetShip,
} from '../src/siege2d/index.js';
import { BATTLE_SCENARIOS } from './fixtures/battleScenarios.js';

const plan = (fleet: readonly FleetShip[]): BattleCommand => ({ tick: 0, side: 'S', places: formationPlaces(fleet, 'STANDARD', 'ATTACK') });
const strong = (): FleetShip[] => [...sampleShips('SHIELD', 4, 6), ...sampleShips('SNIPER', 4, 12)];
const weak = (): FleetShip[] => sampleShips('SWARM', 1, 3);
const fight = (mine: FleetShip[], theirs: FleetShip[], endTick: number | null = null) =>
  runBattle({ layout: [], seed: 4, fleet: mine, held: [{ buildingId: 'PIRATES', ships: theirs }], formation: 'STANDARD', fieldOnly: true }, [plan(mine)], endTick);

/** A battle on the field alone (docs/v2-buyume/faz-10-korsan-filosu.md §2 "Savaş"): no base stands behind the fleet met there. */
describe('a battle that is the field alone', () => {
  it('ends the moment the field is won: no siege, no stars, no destruction, and the win is told', () => {
    const b = fight(strong(), weak());
    const r = battleResult(b);
    expect(b).toMatchObject({ phase: 'FIELD', finished: true, siegeAt: -1 });
    expect(b.field.winner).toBe('ATTACK');
    expect(r).toMatchObject({ won: true, stars: 0, percent: 0, commandCenterDestroyed: false, destroyed: {} });
    expect(r.ticks).toBe(b.field.tick);
    expect(heldAfterBattle(b.held, r)[0]!.ships).toEqual([]);
  });

  it('is lost when the fleet is beaten, and what lives of the other side is told', () => {
    const mine = weak(), b = fight(mine, strong()), r = battleResult(b);
    expect(r.won).toBe(false);
    expect(fleetAfterBattle(mine, r)).toEqual([]);
    expect(heldAfterBattle(b.held, r)[0]!.ships.length).toBeGreaterThan(0);
  });

  it('is lost when time runs out with both sides standing', () => {
    const mine = sampleShips('SHIELD', 4, 8), b = createBattle({ layout: [], seed: 4, fleet: mine, plan: { side: 'S', places: formationPlaces(mine, 'STANDARD', 'ATTACK') }, held: [{ buildingId: 'PIRATES', ships: sampleShips('SHIELD', 4, 8) }], formation: 'STANDARD', fieldOnly: true });
    b.field.tick = MEYDAN.maxSeconds * MEYDAN.tickRate - 1;
    stepBattle(b);
    expect(b).toMatchObject({ finished: true, phase: 'FIELD' });
    expect(battleResult(b).won).toBe(false);
  });

  it('is lost when the commander leaves early; the ships that live come home', () => {
    const mine = strong(), b = fight(mine, strong(), 60), r = battleResult(b);
    expect(b.surrendered).toBe(true);
    expect(r.won).toBe(false);
    expect(fleetAfterBattle(mine, r)).toHaveLength(mine.length);
  });

  it('is lost by both when nobody is left to fight', () => {
    const mine = weak(), b = createBattle({ layout: [], seed: 4, fleet: mine, plan: { side: 'S', places: formationPlaces(mine, 'STANDARD', 'ATTACK') }, held: [{ buildingId: 'PIRATES', ships: weak() }], formation: 'STANDARD', fieldOnly: true });
    for (const u of b.field.ships) { u.alive = false; u.hp = 0; }
    stepBattle(b);
    const r = battleResult(b);
    expect(b.finished).toBe(true);
    expect(r.won).toBe(false);
    expect(heldAfterBattle(b.held, r)[0]!.ships).toEqual([]);
  });

  it('changes no other battle: without it the siege follows, `won` is not told, and an explicit false is the same', () => {
    const input = BATTLE_SCENARIOS.fieldAndSiege!();
    const run = (extra: { fieldOnly?: boolean }) => { const b = createBattle({ ...input, ...extra }); while (!b.finished) stepBattle(b); return b; };
    const plain = run({});
    expect(plain.phase).toBe('SIEGE');
    expect(battleResult(plain)).not.toHaveProperty('won');
    expect(hashBattle(run({ fieldOnly: false }))).toBe(hashBattle(plain));
  });

  it('fights the field a base\'s battle fights, step for step', () => {
    const mine = strong(), held = [{ buildingId: 'PIRATES', ships: sampleShips('SNIPER', 3, 9) }];
    const at = { side: 'S' as const, places: formationPlaces(mine, 'STANDARD', 'ATTACK') };
    const alone = createBattle({ layout: [], seed: 8, fleet: mine, plan: at, held, formation: 'PINCER', fieldOnly: true });
    const before = createBattle({ layout: sampleKm5Base(), seed: 8, fleet: mine, plan: at, held, formation: 'PINCER' });
    while (!alone.finished) { stepBattle(alone); stepBattle(before); }
    expect(before.field.ships.map((u) => [u.x, u.y, u.hp])).toEqual(alone.field.ships.map((u) => [u.x, u.y, u.hp]));
  });
});
