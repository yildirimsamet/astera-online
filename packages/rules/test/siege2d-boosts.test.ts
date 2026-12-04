import { describe, expect, it } from 'vitest';
import { createSiege, deployShip, hashSiege, stepSiege, TAKEOFF_TICKS, type SiegeLayoutItem } from '../src/siege2d/index.js';

const LAYOUT: SiegeLayoutItem[] = [
  { id: 'cc', kind: 'BUILDING', type: 'COMMAND_CENTER', x: 18, y: 18, level: 3 },
  { id: 'b1', kind: 'BUILDING', type: 'BASTION', x: 14, y: 18, level: 3 },
  { id: 'fh', kind: 'BUILDING', type: 'FLEET_HANGAR', x: 24, y: 18, level: 1 },
  { id: 'w1', kind: 'WALL', type: 'ENERGY_WALL', x: 13, y: 18, level: 3 },
  { id: 'g1', kind: 'WALL', type: 'ENERGY_WALL', x: 13, y: 19, level: 3, gate: true },
];

describe('siege2d defender tech boosts', () => {
  it('boosts defence building hp (gunHp), wall & gate hp (wallHp), and hangar takeoff cadence (takeoffTicks)', () => {
    const plain = createSiege({
      layout: LAYOUT,
      seed: 1,
      garrisons: [{ buildingId: 'fh', ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }] }],
    });
    const boosted = createSiege({
      layout: LAYOUT,
      seed: 1,
      garrisons: [{ buildingId: 'fh', ships: [{ ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }] }],
      boosts: { gunHp: 1.1, wallHp: 1.15, takeoffTicks: 21 },
    });

    // Non-defence building (Command Center) is unaffected by gunHp
    expect(boosted.buildings.find((b) => b.id === 'cc')!.maxHp).toBe(plain.buildings.find((b) => b.id === 'cc')!.maxHp);
    // Defence building (Bastion) gets +10 % hp
    const plainGun = plain.buildings.find((b) => b.id === 'b1')!.maxHp;
    expect(boosted.buildings.find((b) => b.id === 'b1')!.maxHp).toBe(Math.floor(plainGun * 1.1 + 0.5));
    expect(boosted.buildings.find((b) => b.id === 'b1')!.hp).toBe(Math.floor(plainGun * 1.1 + 0.5));

    // Both regular wall and gate get +15 % hp
    const wallTile = 18 * 42 + 13;
    const gateTile = 19 * 42 + 13;
    const expectedWall = Math.floor(plain.wallMaxHp[wallTile]! * 1.15 + 0.5);
    expect(boosted.walls[wallTile]).toBe(expectedWall);
    expect(boosted.wallMaxHp[wallTile]).toBe(expectedWall);
    expect(boosted.walls[gateTile]).toBe(expectedWall);
    expect(boosted.wallMaxHp[gateTile]).toBe(expectedWall);

    // SWIFT_TAKEOFF launches the second home ship after 21 ticks instead of 30
    deployShip(plain, { ship: 'SHIELD', level: 1, x: 25, y: 15 });
    deployShip(boosted, { ship: 'SHIELD', level: 1, x: 25, y: 15 });
    stepSiege(plain);
    stepSiege(boosted);
    expect(plain.garrisons[0]!.launched).toBe(1);
    expect(boosted.garrisons[0]!.launched).toBe(1);
    expect(plain.garrisons[0]!.nextTick).toBe(TAKEOFF_TICKS);
    expect(boosted.garrisons[0]!.nextTick).toBe(21);

    for (let i = 0; i < 21; i++) {
      stepSiege(plain);
      stepSiege(boosted);
    }
    expect(boosted.garrisons[0]!.launched).toBe(2);
    expect(plain.garrisons[0]!.launched).toBe(1);
  });

  it('a siege without boosts behaves identically to before', () => {
    const a = createSiege({ layout: LAYOUT, seed: 7 });
    const b = createSiege({ layout: LAYOUT, seed: 7, boosts: {} });
    expect(hashSiege(a)).toBe(hashSiege(b));
  });
});
