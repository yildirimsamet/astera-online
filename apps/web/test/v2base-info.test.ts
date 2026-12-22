import { describe, expect, it } from 'vitest';
import { CAPSULES, COC_BUILDINGS, LAB_CAPSULES, SHIPS, SHIP_TYPES, isBaseItemType, levelsOf, limitAt, nodeCost, researchStep } from '@astera/rules/base2d';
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
      expect(infoOf('CAPSULE_LAB', l).unlocks).toEqual(LAB_CAPSULES.filter((c) => CAPSULES[c].labLevel === l + 1).map((capsule) => ({ kind: 'CAPSULE', capsule })));
    }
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
