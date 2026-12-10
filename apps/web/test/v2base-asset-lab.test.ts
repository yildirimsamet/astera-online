import { describe, expect, it } from 'vitest';
import { spanOf } from '@astera/rules/base2d';
import { labItems, labTypes } from '../src/v2base/assetLab.js';
import { BUILDING_MODELS } from '../src/v2base/buildingModels.generated.js';

/**
 * Owner 2026-12-09, the asset pipeline: every new model is judged in the game's own light and camera, at phone size,
 * one alone or the whole set side by side (do the groups read apart?). The gallery's Asset Lab stands them up.
 */
describe('the asset lab', () => {
  it('stands one building on the middle of the field', () => {
    const [cc] = labItems(['COMMAND_CENTER']);
    expect(cc).toMatchObject({ kind: 'BUILDING', type: 'COMMAND_CENTER', w: spanOf('COMMAND_CENTER').w, h: spanOf('COMMAND_CENTER').h, wx: 0, wz: 0, yaw: 0 });
  });

  it('lines many up in rows with a free tile between, traps as traps', () => {
    const items = labItems(['COMMAND_CENTER', 'BASTION', 'PLASMA_MINE', 'ALLOY_STORAGE', 'MORTAR'], 3);
    expect(items.map((i) => i.kind)).toEqual(['BUILDING', 'BUILDING', 'TRAP', 'BUILDING', 'BUILDING']);
    for (const a of items) {
      for (const b of items) {
        if (a === b) continue;
        const apart = Math.abs(a.wx - b.wx) >= (a.w + b.w) / 2 + 1 || Math.abs(a.wz - b.wz) >= (a.h + b.h) / 2 + 1;
        expect(apart, `${a.type} / ${b.type}`).toBe(true);
      }
    }
    expect(new Set(items.slice(0, 3).map((i) => i.wz)).size).toBe(1);
    expect(items[3]!.wz).toBeGreaterThan(items[0]!.wz);
  });

  it('reads which buildings from the address: all, a list, nothing unknown', () => {
    expect(labTypes('all')).toEqual(Object.keys(BUILDING_MODELS));
    expect(labTypes('command_center,BASTION,nope')).toEqual(['COMMAND_CENTER', 'BASTION']);
    expect(labTypes(null)).toEqual(['COMMAND_CENTER']);
  });
});
