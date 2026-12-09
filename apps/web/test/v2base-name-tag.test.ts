import { describe, expect, it } from 'vitest';
import { settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { armyView } from '../src/v2base/armyModel.js';
import { nameTagOf } from '../src/v2base/nameTag.js';

/**
 * Owner 2026-12-09 S1: "Binalara tıklanınca CoC'deki gibi adı seviyesi yazmalı. Hangarda da ve varsa büyü üretim
 * binamızda adının yanında durumu da yazmalı. "(55/90)" gibi." Over the chosen building: its level, and for the Fleet
 * Hangar the hangar room (as the Army sheet's gauge counts it) and for the Capsule Lab its capsule slots.
 */
const T0 = Date.UTC(2026, 11, 9);
function doc(): BaseDoc {
  const d = starterBase(T0);
  return settleDoc({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'fh', type: 'FLEET_HANGAR', level: 3 }, { id: 'cl', type: 'CAPSULE_LAB', level: 2 }] },
    army: [0, 1, 2].map(() => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })) }, T0);
}

describe('the name tag over a chosen building', () => {
  it('says its level, and no count on a building that holds nothing', () => {
    expect(nameTagOf({ kind: 'BUILDING', type: 'COMMAND_CENTER', level: 4 }, doc(), T0)).toEqual({ level: 4, count: null });
  });
  it('gives the Fleet Hangar the hangar room and the Capsule Lab its slots, as the Army sheet counts them', () => {
    const d = doc();
    const army = armyView(d, T0);
    expect(nameTagOf({ kind: 'BUILDING', type: 'FLEET_HANGAR', level: 3 }, d, T0)).toEqual({ level: 3, count: army.room });
    expect(nameTagOf({ kind: 'BUILDING', type: 'CAPSULE_LAB', level: 2 }, d, T0)).toEqual({ level: 2, count: army.capsules.slots });
    expect(army.room.cap).toBeGreaterThan(0);
  });
  it('gives no level to a rock or to a building still going up for the first time', () => {
    expect(nameTagOf({ kind: 'OBSTACLE', type: 'ROCK_S', level: 0 }, doc(), T0)).toEqual({ level: null, count: null });
    expect(nameTagOf({ kind: 'BUILDING', type: 'MORTAR', level: 0 }, doc(), T0)).toEqual({ level: null, count: null });
  });
});
