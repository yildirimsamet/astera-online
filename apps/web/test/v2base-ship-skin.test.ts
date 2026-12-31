import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cosmeticById } from '@astera/rules';
import { SHIP_TYPES } from '@astera/rules/base2d';
import { FLEET_V2_ASSET_MANIFEST } from '../src/ui/fleet-v2-assets.js';
import { KIT_SHIPS } from '../src/v2base/kitModels.js';
import { breathesFire, shipDress } from '../src/v2base/shipSkin.js';

/** Owner 2026-12-16: a commander's skin shows wherever their ships do — galaxy, battle, base and the ship cards. */
describe('a v2 ship dressed in its commander\'s skin', () => {
  it('wears its own hull, card and icon when no skin is worn', () => {
    for (const ship of SHIP_TYPES) {
      const asset = FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]];
      expect(shipDress(ship)).toEqual({ model: asset.model, lod: asset.lodModel, facing: asset.facing, pose: asset.pose, card: asset.card, icon: asset.icon, skin: null });
      expect(shipDress(ship, {})).toEqual(shipDress(ship));
    }
  });

  it('a Nişancı wearing the dragon flies the dragon, nose on -z, and its cards show the dragon', () => {
    const dragon = cosmeticById('ship-red-dragon')!;
    const dress = shipDress('SNIPER', { SNIPER: 'ship-red-dragon' });
    expect(dress).toMatchObject({ model: dragon.model, facing: '-z', skin: 'ship-red-dragon' });
    expect(dress.pose.rotation).toEqual([0, 0, 0]);
    // The battle flies the light copy of the same ship (owner 2026-12-31).
    expect(dress.lod).toBe(dragon.lodModel);
    for (const url of [dress.card, dress.icon]) {
      expect(url).toMatch(/^\/assets\/images\/ships\/(icons\/)?skins\/red-dragon\.webp\?v=[a-f0-9]{10}$/);
      expect(existsSync(resolve('public', url.split('?')[0]!.slice(1))), url).toBe(true);
    }
  });

  it('a Bombacı wearing the skull flies the skull, and its cards show it (owner 2026-12-24)', () => {
    const dress = shipDress('BOMBER', { BOMBER: 'ship-skull' });
    expect(dress).toMatchObject({ model: cosmeticById('ship-skull')!.model, facing: '-z', skin: 'ship-skull' });
    for (const url of [dress.card, dress.icon]) {
      expect(url).toMatch(/^\/assets\/images\/ships\/(icons\/)?skins\/skull\.webp\?v=[a-f0-9]{10}$/);
      expect(existsSync(resolve('public', url.split('?')[0]!.slice(1))), url).toBe(true);
    }
    expect(breathesFire('BOMBER', { BOMBER: 'ship-skull' })).toBe(false);
  });

  it('only the dragon-skinned Sniper breathes fire (owner 2026-12-16: "ışın değil alev")', () => {
    expect(breathesFire('SNIPER', { SNIPER: 'ship-red-dragon' })).toBe(true);
    expect(breathesFire('SNIPER')).toBe(false);
    expect(breathesFire('SNIPER', { CITADEL: 'ship-shark' })).toBe(false);
    expect(breathesFire('BOMBER', { BOMBER: 'ship-red-dragon' })).toBe(false);
  });

  it('never puts a skin on a type it was not made for', () => {
    expect(shipDress('BOMBER', { BOMBER: 'ship-red-dragon' })).toEqual(shipDress('BOMBER'));
    expect(shipDress('HUNTER', { CORSAIR: 'ship-red-dragon' })).toEqual(shipDress('HUNTER'));
    expect(shipDress('SNIPER', { CORSAIR: 'ship-red-dragon' })).toEqual(shipDress('SNIPER'));
  });
});
