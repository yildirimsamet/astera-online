import { isBaseItemType, isTrap } from '@astera/rules/base2d';
import { sheetOf, tierOf } from './spriteModel.js';

/** A thing's picture for the shop, the cards and the lists, at the look it wears at `level`. */
export function itemArt(type: string, level: number): string {
  const tiered = isBaseItemType(type) && !isTrap(type) && sheetOf(type) !== null;
  return `/assets/v2base/icons/${tiered ? `${type}_${String(tierOf(type, level))}` : type}.webp`;
}
