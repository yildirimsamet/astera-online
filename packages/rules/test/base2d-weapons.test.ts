import { describe, expect, it } from 'vitest';
import { BASE_EMP_MINUTES, BASE_INTERCEPTOR, BASE_WEAPONS, V2_HIDDEN_BUILDINGS, V2_STRATEGIC_WEAPONS_ENABLED, V2_WALLS_ENABLED, applyCommand, levelsOf, limitAt, needsFor, rampCharges, shipMaxHp, starterBase, storageCapacity, templateBase, weaponsOf, woundFleet, type BaseDoc } from '../src/base2d/index.js';
import { interceptionRange } from '../src/index.js';
import { createSiege, deployShip, stepSiege, type SiegeLayoutItem } from '../src/siege2d/index.js';

/**
 * v2 G7b (owner 2026-12-03). The Weapons Workshop holds the old game's two strategic weapons: the Death Star, which
 * on a base is an EMP (guns and barrier silent 15 min), and the radiation bomb, which wounds the fleet at home and
 * kills none of it. What it can make rises with its level.
 */
describe('the Weapons Workshop', () => {
  it('stands from KM 6, a level a Command Center level; hidden from ready bases while strategic weapons are off', () => {
    expect(limitAt('WEAPONS_WORKSHOP', 5)).toBe(0);
    expect(limitAt('WEAPONS_WORKSHOP', 6)).toBe(1);
    expect(levelsOf('WEAPONS_WORKSHOP').map((l) => l.km)).toEqual([6, 7, 8, 9]);
    expect(templateBase(9, 3).filter((i) => i.type === 'WEAPONS_WORKSHOP')).toHaveLength(V2_STRATEGIC_WEAPONS_ENABLED ? 1 : 0);
  });

  it('a level makes more: bombs of 1, then 2, then a Death Star, then bombs of 3 and a second Death Star', () => {
    expect([0, 1, 2, 3, 4].map(weaponsOf)).toEqual([
      { bomb: 0, deathStars: 0 }, { bomb: 1, deathStars: 0 }, { bomb: 2, deathStars: 0 }, { bomb: 2, deathStars: 1 }, { bomb: 3, deathStars: 2 },
    ]);
  });

  it('every weapon can be paid from what the base that first makes it holds, and a heavier one costs more and takes longer', () => {
    const order = ['RADIATION_BOMB_L1', 'RADIATION_BOMB_L2', 'DEATH_STAR', 'RADIATION_BOMB_L3'] as const;
    for (const [i, km] of [[0, 6], [1, 7], [2, 8], [3, 9]] as const) {
      const w = BASE_WEAPONS[order[i]];
      const base = templateBase(km, 5);
      const caps = storageCapacity({ ...starterBase(0).econ, buildings: base.flatMap((b) => (b.kind === 'BUILDING' ? [{ id: b.id, type: b.type, level: b.level }] : [])) });
      expect(w.cost.alloy, order[i]).toBeLessThanOrEqual(caps.ALLOY);
      expect(w.cost.crystal, order[i]).toBeLessThanOrEqual(caps.CRYSTAL);
      expect(w.cost.deuterium, order[i]).toBeLessThanOrEqual(caps.DEUTERIUM);
    }
    expect(BASE_WEAPONS.RADIATION_BOMB_L2.cost.alloy).toBeGreaterThan(BASE_WEAPONS.RADIATION_BOMB_L1.cost.alloy);
    expect(BASE_WEAPONS.RADIATION_BOMB_L3.seconds).toBeGreaterThan(BASE_WEAPONS.RADIATION_BOMB_L1.seconds);
    expect(BASE_EMP_MINUTES).toBe(15);
  });

  it('a bomb wounds every ship at home by its share, kills none, and leaves those away alone', () => {
    const max = shipMaxHp('SHIELD', 1);
    const doc: BaseDoc = { ...starterBase(0), army: [{ ship: 'SHIELD', level: 1, hpLost: 0 }, { ship: 'SHIELD', level: 1, hpLost: max - 1 }], away: { SHIELD: 2 } };
    const hit = woundFleet(doc, 2);
    expect(hit.wounded).toBe(2);
    expect(hit.doc.army[0]!.hpLost).toBe(Math.round(max * 0.35));
    expect(hit.doc.army[1]!.hpLost).toBe(max - 1);
    expect(hit.doc.away).toEqual({ SHIELD: 2 });
    // Whole hit points: a share lands within one point of 20 / 35 / 50 %.
    for (const [i, share] of [0.2, 0.35, 0.5].entries()) {
      expect(Math.abs(woundFleet(doc, (i + 1) as 1 | 2 | 3).doc.army[0]!.hpLost - share * max)).toBeLessThanOrEqual(1);
    }
  });
});

/**
 * v2 G7c (owner 2026-12-03). The Interception Ramp is a defence building of its own: its level is how many charges the
 * base may hold, each one shot at a Death Star or a bomb, over the radar that sees it come.
 */
describe('the Interception Ramp', () => {
  it('stands from KM 5, a level a Command Center level, each over a radar that can fire it; hidden from ready bases while off', () => {
    expect(limitAt('INTERCEPT_RAMP', 4)).toBe(0);
    expect(limitAt('INTERCEPT_RAMP', 5)).toBe(1);
    expect(levelsOf('INTERCEPT_RAMP').map((l) => l.km)).toEqual([5, 6, 7, 8]);
    expect([1, 2, 3, 4].map((l) => needsFor('INTERCEPT_RAMP', l))).toEqual([3, 4, 5, 6].map((level) => ({ type: 'RADAR_STATION', level })));
    for (const l of levelsOf('INTERCEPT_RAMP')) {
      const radar = needsFor('INTERCEPT_RAMP', l.level)!;
      expect(levelsOf('RADAR_STATION')[radar.level - 1]!.km).toBeLessThanOrEqual(l.km);
      expect(interceptionRange(radar.level)).toBeGreaterThan(0);
    }
    expect(templateBase(9, 3).filter((i) => i.type === 'INTERCEPT_RAMP')).toHaveLength(V2_STRATEGIC_WEAPONS_ENABLED ? 1 : 0);
  });

  it('keeps Weapons Workshop and Interception Ramp hidden from placement while strategic weapons are off, leaving Probe Battery open (walls: `base2d-walls-hidden.test.ts`)', () => {
    expect(V2_STRATEGIC_WEAPONS_ENABLED).toBe(false);
    expect(V2_HIDDEN_BUILDINGS.has('WEAPONS_WORKSHOP')).toBe(true);
    expect(V2_HIDDEN_BUILDINGS.has('INTERCEPT_RAMP')).toBe(true);
    expect(V2_HIDDEN_BUILDINGS.has('PROBE_BATTERY')).toBe(false);
    expect(V2_HIDDEN_BUILDINGS.has('ENERGY_WALL')).toBe(!V2_WALLS_ENABLED);
    const rich: BaseDoc = {
      ...starterBase(0),
      econ: {
        ...starterBase(0).econ,
        resources: { ALLOY: 10_000_000, CRYSTAL: 10_000_000, DEUTERIUM: 100_000 },
        buildings: [
          ...starterBase(0).econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 9 } : b)),
          { id: 'rs', type: 'RADAR_STATION', level: 6 },
        ],
      },
      placed: { ...starterBase(0).placed, rs: { x: 4, y: 4 } },
    };
    expect(applyCommand(rich, { kind: 'PLACE', type: 'WEAPONS_WORKSHOP', x: 30, y: 4 }, 1000)).toMatchObject({ ok: false, code: 'LOCKED' });
    expect(applyCommand(rich, { kind: 'PLACE', type: 'INTERCEPT_RAMP', x: 30, y: 10 }, 1000)).toMatchObject({ ok: false, code: 'LOCKED' });
    expect(templateBase(9, 3).some((i) => i.type === 'PROBE_BATTERY')).toBe(true);
    expect(templateBase(9, 3).some((i) => i.type === 'ENERGY_WALL')).toBe(V2_WALLS_ENABLED);
  });

  it('a level holds a charge more', () => {
    expect([0, 1, 2, 3, 4].map(rampCharges)).toEqual([0, 1, 2, 3, 4]);
  });

  it('the first base that loads a charge can pay it, and it costs less than any weapon it stops', () => {
    const base = templateBase(5, 5);
    const caps = storageCapacity({ ...starterBase(0).econ, buildings: base.flatMap((b) => (b.kind === 'BUILDING' ? [{ id: b.id, type: b.type, level: b.level }] : [])) });
    expect(BASE_INTERCEPTOR.cost.alloy).toBeLessThanOrEqual(caps.ALLOY);
    expect(BASE_INTERCEPTOR.cost.crystal).toBeLessThanOrEqual(caps.CRYSTAL);
    expect(BASE_INTERCEPTOR.cost.deuterium).toBeLessThanOrEqual(caps.DEUTERIUM);
    for (const w of Object.values(BASE_WEAPONS)) {
      expect(BASE_INTERCEPTOR.cost.alloy + BASE_INTERCEPTOR.cost.crystal).toBeLessThan(w.cost.alloy + w.cost.crystal);
      expect(BASE_INTERCEPTOR.seconds).toBeLessThan(w.seconds);
    }
  });
});

describe('a battle over a base an EMP has silenced', () => {
  const layout: SiegeLayoutItem[] = [
    { id: 'c', kind: 'BUILDING', type: 'BASTION', level: 5, x: 20, y: 20 },
    ...Array.from({ length: 9 }, (_, i): SiegeLayoutItem => ({ id: `w${String(i)}`, kind: 'WALL', type: 'ENERGY_WALL', level: 3, x: 17 + i, y: 25 })),
  ];
  it('its guns never fire and its barrier stands open; nothing else changes', () => {
    const s = createSiege({ layout, seed: 1, silenced: true });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    for (let i = 0; i < 900; i++) stepSiege(s);
    expect(s.units[0]!.hp).toBe(s.units[0]!.maxHp);
    expect(s.walls.every((hp) => hp === 0)).toBe(true);
    expect(s.buildings[0]!.hp).toBeLessThan(s.buildings[0]!.maxHp);
    const loud = createSiege({ layout, seed: 1 });
    deployShip(loud, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    for (let i = 0; i < 900; i++) stepSiege(loud);
    expect(loud.units[0]!.hp).toBeLessThan(loud.units[0]!.maxHp);
  });
});
