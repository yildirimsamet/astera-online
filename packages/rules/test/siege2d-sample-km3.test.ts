import { describe, expect, it } from 'vitest';
import { SHIPS, type ShipType } from '../src/base2d/index.js';
import { sampleKm3Fleets } from '../src/siege2d/index.js';

/** Faz 4: the practice field's KM 3 playtest — the six Early ships and the four parts on both sides, each side within KM 3 room. */
describe('sample KM 3 fleets', () => {
  const EARLY: ShipType[] = ['SWARM', 'BULWARK', 'SNIPER', 'SHIELD', 'REPAIR', 'SHREDDER'];
  const room = 90; // KM 3's whole hangar room (plan §5 Faz 2: 30/40/90)
  for (const side of ['attack', 'home'] as const) {
    it(`the ${side} fleet: six Early ships, all four parts, inside KM 3 room`, () => {
      const fleet = sampleKm3Fleets()[side];
      expect(new Set(fleet.map((s) => s.ship))).toEqual(new Set(EARLY));
      expect(new Set(fleet.flatMap((s) => (s.modules ?? []).map((m) => m.id)))).toEqual(new Set(['POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP', 'DEATH_SHRAPNEL']));
      expect(fleet.every((s) => (s.modules ?? []).length <= 1 && (s.modules ?? []).every((m) => m.level === 1))).toBe(true);
      expect(fleet.reduce((n, s) => n + SHIPS[s.ship].housing, 0)).toBeLessThanOrEqual(room);
      expect(fleet.some((s) => s.ship === 'REPAIR' && s.modules?.some((m) => m.id === 'FRACTURE_AMP'))).toBe(false);
    });
  }
});
