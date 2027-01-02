import { describe, expect, it } from 'vitest';
import {
  CAPSULES, COC_BUILDINGS, COC_TRAPS, COMMANDER_HULLS, COMMAND_PAD_SPEC, MODULES, MODULE_IDS, SHIPS, SHIP_TYPES, VISIBLE_LAB_CAPSULES, applyWideHold, capsuleCapacity, cargoHold, isBaseItemType, isTrap, levelsOf, limitAt, nodeCost, researchStep, siegeBoosts,
} from '@astera/rules/base2d';
import { SIEGE, createSiege, type SiegeLayoutItem } from '@astera/rules/siege2d';
import { infoOf, headlineOf } from '../src/v2base/infoModel.js';

/**
 * v2 STEP 5.6: a building's information panel. What it does now, what the next level changes, and
 * for the Command Center what the next level unlocks. Every number comes from the rules.
 */
const at = (type: Parameters<typeof levelsOf>[0], level: number) => levelsOf(type)[level - 1]!;
const stat = (info: ReturnType<typeof infoOf>, id: string) => info.stats.find((s) => s.id === id);

describe('v2 building info', () => {
  it('a collector: its health, what it makes an hour and what it holds, each with the next level', () => {
    const info = infoOf('ALLOY_REFINERY', 2);
    expect(stat(info, 'hp')).toMatchObject({ now: at('ALLOY_REFINERY', 2).hp, next: at('ALLOY_REFINERY', 3).hp });
    expect(stat(info, 'perHour')).toMatchObject({ now: at('ALLOY_REFINERY', 2).perHour, next: at('ALLOY_REFINERY', 3).perHour, resource: 'ALLOY' });
    expect(stat(info, 'holds')).toMatchObject({ now: at('ALLOY_REFINERY', 2).collectorMax, next: at('ALLOY_REFINERY', 3).collectorMax });
  });

  it('a defense: damage a second and reach; the Mortar its dead zone too', () => {
    const info = infoOf('BASTION', 1);
    expect(stat(info, 'dps')).toMatchObject({ now: at('BASTION', 1).dps, next: at('BASTION', 2).dps });
    expect(stat(info, 'range')).toMatchObject({ now: COC_BUILDINGS.BASTION.combat!.range / 100, next: null });
    expect(stat(info, 'deadZone')).toBeUndefined();
    expect(stat(infoOf('MORTAR', 1), 'deadZone')).toMatchObject({ now: COC_BUILDINGS.MORTAR.combat!.minRange / 100 });
  });

  it('each number knows the last level’s, so a bar can show how far it has come', () => {
    const info = infoOf('BASTION', 1);
    const last = levelsOf('BASTION').at(-1)!;
    expect(stat(info, 'hp')?.max).toBe(last.hp);
    expect(stat(info, 'dps')?.max).toBe(last.dps);
    // What no level changes is already at its most.
    expect(stat(info, 'range')?.max).toBe(stat(info, 'range')?.now);
  });

  it('the Repair Yard: how fast it works, the number it is raised for', () => {
    const info = infoOf('REPAIR_YARD', 1);
    expect(stat(info, 'mendSpeed')).toMatchObject({ now: 100, next: 114, max: 200 });
    expect(headlineOf('REPAIR_YARD', 1)?.id).toBe('mendSpeed');
  });

  it('a storage: one line for each resource it keeps', () => {
    const info = infoOf('ALLOY_STORAGE', 1);
    expect(stat(info, 'storage.ALLOY')).toMatchObject({ now: at('ALLOY_STORAGE', 1).storage!.ALLOY, resource: 'ALLOY' });
    expect(stat(info, 'storage.CRYSTAL')).toBeUndefined();
  });

  it('at its last level there is no next number, only what stays', () => {
    const last = levelsOf('ALLOY_REFINERY').length;
    const info = infoOf('ALLOY_REFINERY', last);
    expect(info.stats.length).toBeGreaterThan(0);
    expect(info.stats.every((s) => s.next === null)).toBe(true);
    expect(info.unlocks).toEqual([]);
  });

  it('a number the next level leaves alone shows no change', () => {
    for (const type of Object.keys(COC_BUILDINGS)) {
      if (!isBaseItemType(type)) continue;
      for (let l = 1; l <= levelsOf(type).length; l++) for (const s of infoOf(type, l).stats) expect(s.next, `${type} ${String(l)} ${s.id}`).not.toBe(s.now);
    }
  });

  it('the Command Center names what its next level adds: each building and how many more', () => {
    const { unlocks } = infoOf('COMMAND_CENTER', 1);
    expect(unlocks.length).toBeGreaterThan(0);
    for (const u of unlocks) {
      if (u.kind !== 'BUILDING') throw new Error(`the Command Center brings buildings, not a ${u.kind}`);
      expect(u.more).toBe(limitAt(u.type, 2) - limitAt(u.type, 1));
      expect(u.more).toBeGreaterThan(0);
    }
    expect(infoOf('BASTION', 1).unlocks).toEqual([]);
    // The three Commander Ships come together, with the runway they stand on (owner 2026-12-29).
    for (let km = 1; km < levelsOf('COMMAND_CENTER').length; km++) {
      expect(infoOf('COMMAND_CENTER', km).unlocks.filter((u) => u.kind === 'COMMANDER'), `KM ${String(km + 1)}`)
        .toEqual(km + 1 === COMMAND_PAD_SPEC.km ? COMMANDER_HULLS.map((hull) => ({ kind: 'COMMANDER', hull })) : []);
    }
  });

  /** Owner 2026-12-22 (D1-1): a level that costs hours says what it is for, before it is paid. */
  it('the Shipyard names the ships its next level trains, at every level', () => {
    for (let l = 1; l < levelsOf('SHIPYARD').length; l++) {
      const ships = SHIP_TYPES.filter((s) => SHIPS[s].shipyardLevel === l + 1);
      expect(ships.length).toBeGreaterThan(0);
      expect(infoOf('SHIPYARD', l).unlocks).toEqual(ships.map((ship) => ({ kind: 'SHIP', ship })));
    }
    expect(infoOf('SHIPYARD', levelsOf('SHIPYARD').length).unlocks).toEqual([]);
  });

  it('the Capsule Lab names the capsules its next level makes', () => {
    for (let l = 1; l < levelsOf('CAPSULE_LAB').length; l++) {
      expect(infoOf('CAPSULE_LAB', l).unlocks).toEqual(VISIBLE_LAB_CAPSULES.filter((c) => CAPSULES[c].labLevel === l + 1).map((capsule) => ({ kind: 'CAPSULE', capsule })));
    }
  });

  it('the Module Workshop names the parts its next level sells, and the slot it gives every ship type', () => {
    const top = levelsOf('MODULE_WORKSHOP').length;
    for (let l = 1; l < top; l++) {
      const parts = MODULE_IDS.filter((id) => MODULES[id].workshopLevel === l + 1);
      expect(parts.length).toBeGreaterThan(0);
      const info = infoOf('MODULE_WORKSHOP', l);
      expect(info.unlocks).toEqual(parts.map((part) => ({ kind: 'PART', part })));
      expect(stat(info, 'partSlots')).toMatchObject({ now: l, next: l + 1, max: top });
    }
    expect(infoOf('MODULE_WORKSHOP', top).unlocks).toEqual([]);
    expect(stat(infoOf('MODULE_WORKSHOP', top), 'partSlots')).toMatchObject({ now: top, next: null });
  });

  it('the Research Lab names each ship and each research its next level raises, once, at the highest level it opens', () => {
    for (let l = 1; l < levelsOf('RESEARCH_LAB').length; l++) {
      const { unlocks } = infoOf('RESEARCH_LAB', l);
      expect(unlocks.length, `Lab ${String(l + 1)}`).toBeGreaterThan(0);
      const seen = new Set<string>();
      for (const u of unlocks) {
        if (u.kind === 'SHIP') {
          expect(researchStep(u.ship, u.level! - 1)?.lab).toBe(l + 1);
          expect(researchStep(u.ship, u.level!)?.lab).not.toBe(l + 1);
          seen.add(u.ship);
        } else if (u.kind === 'NODE') {
          expect(nodeCost(u.node, u.level).lab).toBe(l + 1);
          seen.add(u.node);
        } else throw new Error(`the Research Lab brings no ${u.kind}`);
      }
      expect(seen.size).toBe(unlocks.length);
    }
    expect(infoOf('RESEARCH_LAB', 1).unlocks).toContainEqual({ kind: 'SHIP', ship: 'BULWARK', level: 2 });
    expect(infoOf('RESEARCH_LAB', 2).unlocks).toContainEqual({ kind: 'NODE', node: 'THRUSTERS', level: 1 });
  });
});

describe('v2 the card’s one line of what the next level brings (docs/v2-ux-karsilastirma row 16)', () => {
  it('names the number that matters most for the building, now and next', () => {
    const refinery = headlineOf('ALLOY_REFINERY', 1);
    expect(refinery).toMatchObject({ id: 'perHour', resource: 'ALLOY' });
    expect(refinery?.next).toBeGreaterThan(refinery?.now ?? 0);
    expect(headlineOf('BASTION', 1)?.id).toBe('dps');
    expect(headlineOf('ALLOY_STORAGE', 1)?.id).toBe('storage.ALLOY');
    expect(headlineOf('FLEET_HANGAR', 1)?.id).toBe('housing');
    expect(headlineOf('ENERGY_WALL', 1)?.id).toBe('hp');
  });

  it('none at the last level', () => {
    const last = levelsOf('ALLOY_REFINERY').length;
    expect(headlineOf('ALLOY_REFINERY', last)).toBeNull();
  });
});

/** Audit 2026-12-24 (P2): the card shows what the building does in the owner's own base, their research counted. */
describe('v2 building info with the commander\'s research', () => {
  const tree = { HARD_BUILDINGS: 4, BARRIER_POWER: 4, TURRET_FIRE: 4, TRAP_CHARGE: 4, WIDE_HOLD: 3, SIEGE_MASTER: 1 } as const;
  const T = { tree };
  const LAYOUT = (type: SiegeLayoutItem['type'], level: number): SiegeLayoutItem => ({ id: 'x', kind: type === 'ENERGY_WALL' ? 'WALL' : 'BUILDING', type, level, x: 10, y: 10 } as SiegeLayoutItem);

  it('hit points are the ones it fights with, on every building and on a wall', () => {
    for (const type of ['BASTION', 'ALLOY_STORAGE', 'COMMAND_CENTER', 'LAUNCH_PAD'] as const) {
      const inBattle = (level: number) => createSiege({ layout: [LAYOUT(type, level)], seed: 1, boosts: siegeBoosts(T) }).buildings[0]!.maxHp;
      expect(stat(infoOf(type, 1, tree), 'hp'), type).toMatchObject({ now: inBattle(1), next: inBattle(2), max: inBattle(levelsOf(type).length) });
      expect(stat(infoOf(type, 1), 'hp')?.now, type).toBeLessThan(inBattle(1));
    }
    expect(stat(infoOf('ENERGY_WALL', 1, tree), 'hp')?.now).toBe(createSiege({ layout: [LAYOUT('ENERGY_WALL', 1)], seed: 1, boosts: siegeBoosts(T) }).wallMaxHp[10 * SIEGE.size + 10]);
  });

  it('a turret\'s damage and a trap\'s blast are raised by what the tree says', () => {
    const base = at('BASTION', 1).dps!, next = at('BASTION', 2).dps!;
    expect(stat(infoOf('BASTION', 1, tree), 'dps')?.now).toBeCloseTo(base * 1.1, 9);
    expect(stat(infoOf('BASTION', 1, tree), 'dps')?.next).toBeCloseTo(next * 1.1, 9);
    const trap = Object.keys(COC_TRAPS).filter(isBaseItemType).filter(isTrap).find((x) => at(x, 1).trapDamage)!;
    expect(stat(infoOf(trap, 1, tree), 'damage')?.now).toBeCloseTo(at(trap, 1).trapDamage! * 1.2, 9);
  });

  it('the Capsule Lab counts Siege Master\'s slot, the Launch Pad what Wide Hold brings home', () => {
    const lab = capsuleCapacity([{ type: 'CAPSULE_LAB', level: 2 }], tree);
    expect(stat(infoOf('CAPSULE_LAB', 2, tree), 'capsuleSlots')?.now).toBe(lab);
    expect(stat(infoOf('CAPSULE_LAB', 2), 'capsuleSlots')?.now).toBe(lab - 1);
    for (const r of ['ALLOY', 'DEUTERIUM'] as const) {
      expect(stat(infoOf('LAUNCH_PAD', 3, tree), `cargo.${r}`)).toMatchObject({ now: applyWideHold(cargoHold(3), tree)[r], next: applyWideHold(cargoHold(4), tree)[r] });
    }
  });
});
