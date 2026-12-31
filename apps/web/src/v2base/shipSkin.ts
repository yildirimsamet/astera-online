import { createContext, useCallback, useContext } from 'react';
import { shipCosmeticForHull, type ShipCosmeticEquipment, type ShipSkinId } from '@astera/rules';
import type { ShipType } from '@astera/rules/base2d';
import type { CraftPose, Facing } from '../galaxy/model.js';
import { MODEL_FACING } from '../ui/assets.js';
import { FLEET_V2_ASSET_MANIFEST, picture } from '../ui/fleet-v2-assets.js';
import { KIT_SHIPS } from './kitModels.js';

/** How a ship of one type is drawn for one commander: its own hull, or the skin they wear on that type. */
/** `lod`: the same ship in fewer triangles, as a battle flies it (owner 2026-12-31). */
export interface ShipDress { model: string; lod: string; facing: Facing; pose: CraftPose; card: string; icon: string; skin: ShipSkinId | null }

/**
 * A COMMANDER'S SKIN WHEREVER THEIR SHIPS ARE (owner 2026-12-16: galaxy, battle, base and the ship cards, and the
 * opponent sees it too). A skin is worn on a v2 type by that type's own slot (`SHIP.SNIPER`); its cards are drawn by
 * `tools/v2-ship-cards.py` beside the hulls'.
 */
export function shipDress(ship: ShipType, skins?: ShipCosmeticEquipment): ShipDress {
  const asset = FLEET_V2_ASSET_MANIFEST[KIT_SHIPS[ship]];
  const plain: ShipDress = { model: asset.model, lod: asset.lodModel, facing: asset.facing, pose: asset.pose, card: asset.card, icon: asset.icon, skin: null };
  const id = skins?.[ship];
  const item = shipCosmeticForHull(ship, id);
  const facing = item?.model ? MODEL_FACING[item.model] : undefined;
  if (!id || !item?.model || !facing) return plain;
  const name = id.replace(/^ship-/, '');
  return {
    model: item.model, lod: item.lodModel ?? item.model, facing, pose: { rotation: [0, 0, 0], height: asset.pose.height },
    card: picture(`images/ships/skins/${name}.webp`), icon: picture(`images/ships/icons/skins/${name}.webp`), skin: id,
  };
}

/** Skins whose ship breathes fire instead of its own gun (owner 2026-12-16: the dragon, "ışın değil alev"). */
const FIRE_BREATHERS: ReadonlySet<ShipSkinId> = new Set(['ship-red-dragon']);
export function breathesFire(ship: ShipType, skins?: ShipCosmeticEquipment): boolean {
  const skin = shipDress(ship, skins).skin;
  return skin !== null && FIRE_BREATHERS.has(skin);
}

const NO_SKINS: ShipCosmeticEquipment = {};
/** The skins the commander wears on their own ships (`BaseGameHost`); none outside the game, so a bare screen draws plain hulls. */
export const OwnSkins = createContext<ShipCosmeticEquipment>(NO_SKINS);
/** The commander's own ship as its cards show it: the skin they wear on that type, or its own hull. */
export function useShipArt(): (ship: ShipType) => string {
  const skins = useContext(OwnSkins);
  return useCallback((ship: ShipType) => shipDress(ship, skins).icon, [skins]);
}
