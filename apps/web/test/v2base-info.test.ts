import { describe, expect, it } from 'vitest';
import { COC_BUILDINGS, isBaseItemType, levelsOf, limitAt } from '@astera/rules/base2d';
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
    for (const u of unlocks) expect(u.more).toBe(limitAt(u.type, 2) - limitAt(u.type, 1));
    expect(unlocks.every((u) => u.more > 0)).toBe(true);
    expect(infoOf('BASTION', 1).unlocks).toEqual([]);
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
