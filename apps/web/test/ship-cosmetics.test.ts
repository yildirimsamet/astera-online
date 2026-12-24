import { describe, expect, it } from 'vitest';
import { cosmeticById } from '@astera/rules';
import { HULL_MODEL, HULL_LOD_MODEL, MODEL_FACING } from '../src/ui/assets.js';
import { shipHullModels } from '../src/galaxy/shipCosmetics.js';

describe('equipped model selection in mixed formations', () => {
  it('replaces only each matching ship, with separate full and distant models', () => {
    const skins = { SNIPER: 'ship-red-dragon', CITADEL: 'ship-shark' } as const;
    const dragon = cosmeticById('ship-red-dragon')!;
    expect(shipHullModels('SNIPER', skins)).toEqual({ model: dragon.model, lodModel: dragon.lodModel });
    expect(shipHullModels('CITADEL', skins)).toEqual({ model: '/assets/models/ships/skins/shark/model.glb', lodModel: '/assets/models/ships/skins/shark/model_lod.glb' });
    for (const hull of ['DART', 'PROSPECTOR', 'NULLIFIER', 'CORSAIR'] as const) {
      expect(shipHullModels(hull, skins)).toEqual({ model: HULL_MODEL[hull], lodModel: HULL_LOD_MODEL[hull] });
    }
  });
  it('uses the base model without equipment and rejects a skin mapped to the wrong hull', () => {
    expect(shipHullModels('VIPER')).toEqual({ model: HULL_MODEL.VIPER, lodModel: HULL_LOD_MODEL.VIPER });
    expect(shipHullModels('VIPER', { VIPER: 'ship-red-dragon' })).toEqual(shipHullModels('VIPER'));
  });
  it('declares the measured nose for flight, LOD and inspection, including wide wings', () => {
    // 2026-12-16: the renewed dragon is polished nose on -z, like the renewed hulls.
    for (const [id, facing] of [['ship-red-dragon', '-z'], ['ship-scorpion', '+z'], ['ship-shark', '-x'], ['ship-stingray', '+z'], ['ship-skull', '-z']] as const) {
      const item = cosmeticById(id)!;
      for (const url of [item.model, item.lodModel, item.previewModel]) expect(MODEL_FACING[url!], url).toBe(facing);
    }
  });
});
