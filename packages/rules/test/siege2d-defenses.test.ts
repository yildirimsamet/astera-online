import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { BUILDING_HP_TUNE, COC_BUILDINGS, GUN_HP_TUNE, levelsOf } from '../src/base2d/index.js';
import { FIELD_ROLE, SIEGE, createSiege, deployShip, flowField, stepSiege, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';
import { untilHit } from './fixtures/landed.js';

/**
 * v2 STEP 2.5 (plan §10.5; CoC 18.350.7 weapons). A defense shoots the nearest attacking ship
 * inside its range (measured from its centre; the Mortar not inside 4 tiles), one blow of
 * DPS × reload per reload, splash for the Mortar and the Thorn. The Arc Pylon hides — no ship
 * goes for it and it does not fire — until a ship comes within 6 tiles.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const run = (s: SiegeState, ticks: number): void => { for (let i = 0; i < ticks; i++) stepSiege(s); };

/** A Shield's level-1 hull: the field's (Faz 5, one ship). */
const SHIELD_HP = FIELD_ROLE.SHIELD.hp;

/** A bare hull: this test is about the gun, trap or capsule, not the ship's armour or barrier (siege2d-one-ship). */
const bare = (s: SiegeState): void => { for (const u of s.units) Object.assign(u, { armor: 0, barrier: 0, barrierMax: 0 }); };

describe('siege2d defenses', () => {
  it('a gun stands GUN_HP_TUNE of its hp, a tenth more than a building, without editing generated CoC data; its damage is base2d-defence-curve', () => {
    const raw = COC_BUILDINGS.BASTION.levels[0]!;
    expect(GUN_HP_TUNE).toBeCloseTo(BUILDING_HP_TUNE * 1.1, 9);
    expect(levelsOf('BASTION')[0]!.hp).toBe(Math.round(raw.hp! * GUN_HP_TUNE));
    expect(levelsOf('BASTION')[0]!.hp).toBe(281);
  });

  it('a wall piece stands as long as its sheet says, in the siege (its curve: base2d-defence-curve)', () => {
    expect(levelsOf('ENERGY_WALL').map((l) => l.hp)).toHaveLength(COC_BUILDINGS.ENERGY_WALL.levels.length);
    const s = createSiege({ layout: [{ id: 'w', kind: 'WALL', type: 'ENERGY_WALL', level: 8, x: 20, y: 20 }], seed: 1 });
    expect(s.walls[20 * SIEGE.size + 20]).toBe(levelsOf('ENERGY_WALL')[7]!.hp);
  });

  it('every CoC building but a wall and a gun stands BUILDING_HP_TUNE of its hp (owner 2026-12-16: "Üs çok kuvvetli")', () => {
    expect(BUILDING_HP_TUNE).toBe(0.85);
    expect(levelsOf('ALLOY_STORAGE')[5]!.hp).toBe(Math.round(COC_BUILDINGS.ALLOY_STORAGE.levels[5]!.hp! * BUILDING_HP_TUNE));
    expect(levelsOf('RESEARCH_LAB')[0]!.hp).toBe(Math.round(COC_BUILDINGS.RESEARCH_LAB.levels[0]!.hp! * BUILDING_HP_TUNE));
    expect(levelsOf('COMMAND_CENTER')[0]!.hp).toBe(Math.round(COC_BUILDINGS.COMMAND_CENTER.levels[0]!.hp! * BUILDING_HP_TUNE));
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 20, 20, 6)], seed: 1 });
    expect(s.buildings[0]!.maxHp).toBe(levelsOf('ALLOY_STORAGE')[5]!.hp);
  });

  it('a Bastion (Cannon) hits the nearest ship in range for tuned DPS × reload every reload', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });      // centre 21.5; 9 tiles; 0.8 s
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });               // 8 tiles: in range
    deployShip(s, { ship: 'SHIELD', level: 1, x: 31.5, y: 21.5 });               // 10 tiles: out of range
    bare(s);
    untilHit(s);
    const blow = levelsOf('BASTION')[0]!.dps! * 0.8;
    expect(s.units[0]!.hp).toBeCloseTo(SHIELD_HP - blow, 9);
    expect(s.units[1]!.hp).toBe(SHIELD_HP);
    run(s, 24);
    expect(s.units[0]!.hp).toBeCloseTo(SHIELD_HP - 2 * blow, 9);
  });

  it('keeps shooting until the ship dies, and a fallen defense stops', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20, 2)], seed: 1 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 21.5, y: 29.5 });
    for (const u of s.units) u.hitDamage = 0; // it must not bring the gun down first
    run(s, 30 * 30);
    expect(s.units.every((u) => !u.alive || u.hp > 0)).toBe(true);
    expect(s.units.filter((u) => !u.alive).length).toBeGreaterThan(0);
    const t = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    t.buildings[0]!.alive = false;
    deployShip(t, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    stepSiege(t);
    expect(t.units[0]!.hp).toBe(SHIELD_HP);
  });

  it('the Mortar cannot hit inside 4 tiles and splashes 1.5 tiles round its mark', () => {
    const s = createSiege({ layout: [B('m', 'MORTAR', 20, 20)], seed: 1 });       // centre 21.5; a shell every 5 s
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 24.5 });               // 3 tiles: too close
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });               // 8 tiles: the mark
    deployShip(s, { ship: 'SHIELD', level: 1, x: 22.5, y: 29.5 });               // 1 tile from the mark
    bare(s);
    untilHit(s);
    const shell = levelsOf('MORTAR')[0]!.dps! * 5;
    expect(s.units.map((u) => u.hp)).toEqual([SHIELD_HP, SHIELD_HP - shell, SHIELD_HP - shell]);
  });

  it('the Arc Pylon hides until a ship comes within 6 tiles, then fires', () => {
    const s = createSiege({ layout: [B('a', 'ARC_PYLON', 20, 20), B('st', 'ALLOY_STORAGE', 4, 20)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21, y: 30.5 });                // prefers defenses, sees none
    bare(s);
    stepSiege(s);
    expect(s.buildings[0]!.revealed).toBe(false);
    expect(s.units[0]!.target).toEqual({ kind: 'BUILDING', idx: 1 });
    expect(s.units[0]!.hp).toBe(SHIELD_HP);
    const t = createSiege({ layout: [B('a', 'ARC_PYLON', 20, 20)], seed: 1 });
    deployShip(t, { ship: 'SHIELD', level: 1, x: 21, y: 25.5 });                // 4.5 tiles from the centre
    bare(t);
    stepSiege(t);
    expect(t.buildings[0]!.revealed).toBe(true);
    untilHit(t);
    expect(t.units[0]!.hp).toBeCloseTo(SHIELD_HP - levelsOf('ARC_PYLON')[0]!.dps! * 0.6, 9);
  });

  it('a hidden Arc Pylon does not bend anyone’s path until it shows itself', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 20, 10), B('a', 'ARC_PYLON', 20, 20)], seed: 1 });
    expect(flowField(s, 0, false)[20 * SIEGE.size + 20]).toBeLessThan(Number.POSITIVE_INFINITY);
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21, y: 25.5 });
    stepSiege(s);
    expect(flowField(s, 0, false)[20 * SIEGE.size + 20]).toBe(Number.POSITIVE_INFINITY);
  });
});
