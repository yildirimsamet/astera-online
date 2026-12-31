import { describe, expect, it } from 'vitest';
import { galaxySchema } from '../src/api/schemas.js';
import { circlingShips, observedParkedShips } from '../src/galaxy/parkedShip.js';

const base = { id: 'other', position: { x: 0, y: 0, z: 0 }, isSelf: false, isCapital: true,
  commanderShip: { ship: 'muhafiz', level: 4, docked: true } };
const parse = (over = {}) => galaxySchema.shape.planets.parse([{ ...base, ...over }]);
describe('other commanders parked at visible worlds', () => {
  it('keeps the server appearance and selects the world rather than the owner hangar', () => {
    expect(observedParkedShips(parse())).toEqual([{ planetId: 'other', ship: 'muhafiz', level: 4, docked: true, reason: null, until: null }]);
  });
  it('does not duplicate the owner ship or render remembered or unknown appearances', () => {
    for (const over of [{ isSelf: true }, { isOwned: true }, { intel: 'REMEMBERED' }, { intel: 'UNKNOWN' }, { commanderShip: undefined }]) {
      expect(observedParkedShips(parse(over))).toEqual([]);
    }
  });
});

/** Owner 2026-12-31: "artık ÜS ekranımız var ve komutan gemisi zaten orada. Aynı anda iki yerde oluyor gibi." */
it('in the base game no Commander Ship circles its world, mine or another\'s: it stands on its own pad', () => {
  const mine = { planetId: 'home', ship: 'akinci', level: 3, docked: false, reason: null, until: null } as const;
  const theirs = parse();
  expect(circlingShips(theirs, mine, false).map(({ park, own }) => [park.planetId, own])).toEqual([['other', false], ['home', true]]);
  expect(circlingShips(theirs, mine, true)).toEqual([]);
});
