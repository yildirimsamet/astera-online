import { describe, expect, it } from 'vitest';
import type { BaseBuildingType } from '../src/base2d/grid.js';
import { COC_BUILDINGS, GUN_TUNE, levelsOf } from '../src/base2d/index.js';
import { SIEGE, createSiege, deployShip, flowField, stepSiege, type SiegeLayoutItem, type SiegeState } from '../src/siege2d/index.js';

/**
 * v2 STEP 2.5 (plan §10.5; CoC 18.350.7 weapons). A defense shoots the nearest attacking ship
 * inside its range (measured from its centre; the Mortar not inside 4 tiles), one blow of
 * DPS × reload per reload, splash for the Mortar and the Thorn. The Arc Pylon hides — no ship
 * goes for it and it does not fire — until a ship comes within 6 tiles.
 */
const B = (id: string, type: BaseBuildingType, x: number, y: number, level = 1): SiegeLayoutItem => ({ id, kind: 'BUILDING', type, level, x, y });
const run = (s: SiegeState, ticks: number): void => { for (let i = 0; i < ticks; i++) stepSiege(s); };

describe('siege2d defenses', () => {
  it('tunes defence buildings by GUN_TUNE in levelsOf without editing generated CoC data', () => {
    expect(GUN_TUNE).toEqual({ hp: 0.85, dps: 0.75 });
    const raw = COC_BUILDINGS.BASTION.levels[0]!;
    const tuned = levelsOf('BASTION')[0]!;
    expect(tuned.hp).toBe(Math.round(raw.hp! * GUN_TUNE.hp));
    expect(tuned.dps).toBe(Math.round(raw.dps! * GUN_TUNE.dps * 10) / 10);
    expect([tuned.hp, tuned.dps]).toEqual([255, 5.3]);
  });

  it('a Bastion (Cannon) hits the nearest ship in range for tuned DPS × reload every reload', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });      // centre 21.5; 9 tiles; 5.3 DPS, 0.8 s
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });               // 8 tiles: in range
    deployShip(s, { ship: 'SHIELD', level: 1, x: 31.5, y: 21.5 });               // 10 tiles: out of range
    stepSiege(s);
    const blow = 5.3 * 0.8;
    expect(s.units[0]!.hp).toBeCloseTo(400 - blow, 9);
    expect(s.units[1]!.hp).toBe(400);
    run(s, 24);
    expect(s.units[0]!.hp).toBeCloseTo(400 - 2 * blow, 9);
  });

  it('keeps shooting until the ship dies, and a fallen defense stops', () => {
    const s = createSiege({ layout: [B('c', 'BASTION', 20, 20, 2)], seed: 1 });
    deployShip(s, { ship: 'SWARM', level: 1, x: 21.5, y: 29.5 });
    run(s, 30 * 30);
    expect(s.units.every((u) => !u.alive || u.hp > 0)).toBe(true);
    expect(s.units.filter((u) => !u.alive).length).toBeGreaterThan(0);
    const t = createSiege({ layout: [B('c', 'BASTION', 20, 20)], seed: 1 });
    t.buildings[0]!.alive = false;
    deployShip(t, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });
    stepSiege(t);
    expect(t.units[0]!.hp).toBe(400);
  });

  it('the Mortar cannot hit inside 4 tiles and splashes 1.5 tiles round its mark', () => {
    const s = createSiege({ layout: [B('m', 'MORTAR', 20, 20)], seed: 1 });       // centre 21.5; 3 DPS × 5 s = 15
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 24.5 });               // 3 tiles: too close
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21.5, y: 29.5 });               // 8 tiles: the mark
    deployShip(s, { ship: 'SHIELD', level: 1, x: 22.5, y: 29.5 });               // 1 tile from the mark
    stepSiege(s);
    expect(s.units.map((u) => u.hp)).toEqual([400, 385, 385]);
  });

  it('the Arc Pylon hides until a ship comes within 6 tiles, then fires', () => {
    const s = createSiege({ layout: [B('a', 'ARC_PYLON', 20, 20), B('st', 'ALLOY_STORAGE', 4, 20)], seed: 1 });
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21, y: 30.5 });                // prefers defenses, sees none
    stepSiege(s);
    expect(s.buildings[0]!.revealed).toBe(false);
    expect(s.units[0]!.target).toEqual({ kind: 'BUILDING', idx: 1 });
    expect(s.units[0]!.hp).toBe(400);
    const t = createSiege({ layout: [B('a', 'ARC_PYLON', 20, 20)], seed: 1 });
    deployShip(t, { ship: 'SHIELD', level: 1, x: 21, y: 25.5 });                // 4.5 tiles from the centre
    stepSiege(t);
    expect(t.buildings[0]!.revealed).toBe(true);
    expect(t.units[0]!.hp).toBeCloseTo(400 - 25.5 * 0.6, 9);
  });

  it('a hidden Arc Pylon does not bend anyone’s path until it shows itself', () => {
    const s = createSiege({ layout: [B('st', 'ALLOY_STORAGE', 20, 10), B('a', 'ARC_PYLON', 20, 20)], seed: 1 });
    expect(flowField(s, 0, false)[20 * SIEGE.size + 20]).toBeLessThan(Number.POSITIVE_INFINITY);
    deployShip(s, { ship: 'SHIELD', level: 1, x: 21, y: 25.5 });
    stepSiege(s);
    expect(flowField(s, 0, false)[20 * SIEGE.size + 20]).toBe(Number.POSITIVE_INFINITY);
  });
});
