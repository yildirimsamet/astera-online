import { describe, expect, it } from 'vitest';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { KIT_SHIPS } from '../src/v2base/kitModels.js';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';

/**
 * ONE HULL PER SHIP, EVERYWHERE (owner 2026-12-06): the galaxy draws a v2 ship type through `FLEET_V2_ASSET_MANIFEST[type]`;
 * the base and the battle draw it as `KIT_SHIPS[type]`. They must be the same hull, so a fleet looks the same in flight.
 */
describe('the galaxy flies the hulls the base and the battle draw', () => {
  for (const ship of SHIP_TYPES) {
    it(`${ship} flies as ${KIT_SHIPS[ship]}`, () => {
      expect(FLEET_V2_ASSET_MANIFEST[ship].model).toBe(FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]].model);
      expect(FLEET_V2_ASSET_MANIFEST[ship].lodModel).toBe(FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]].lodModel);
      expect(FLEET_V2_ASSET_MANIFEST[ship].light.color).toBe(FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]].light.color);
    });
  }
});
