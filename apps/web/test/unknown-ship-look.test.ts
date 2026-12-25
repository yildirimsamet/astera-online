import { describe, expect, it } from 'vitest';
import { shipCosmeticEquipmentSchema } from '../src/api/schemas.js';

/**
 * Review 2026-12-24: the galaxy's contacts are one plain list and a raid is one object, so one stranger in a look sold after
 * this build would have blanked everybody's traffic and kept the raid shut. The ship is drawn in its own hull instead.
 */
describe('a ship look this build does not know', () => {
  it('is left off its ship, and the known ones stay', () => {
    expect(shipCosmeticEquipmentSchema.parse({ SNIPER: 'ship-red-dragon', BOMBER: 'ship-of-next-year' })).toEqual({ SNIPER: 'ship-red-dragon' });
  });
  it('still refuses what is not a look at all', () => {
    expect(shipCosmeticEquipmentSchema.safeParse({ SNIPER: 7 }).success).toBe(false);
    expect(shipCosmeticEquipmentSchema.safeParse('ship-skull').success).toBe(false);
  });
});
