import { describe, expect, it } from 'vitest';
import { SHIPS, type ShipType } from '@astera/rules/base2d';
import type { SceneItem } from '../src/v2base/baseView.js';
import { PAD_SLOTS, parkedShips } from '../src/v2base/parkedModel.js';

/**
 * IS MY ARMY READY? (comparison row 10; CoC's army camps show their troops). The trained army
 * stands on the Fleet Hangars' landing circles: as many circles filled as the room is full, the
 * biggest ships first, spread over every hangar.
 */
const hangar = (id: string, x: number, level = 1): SceneItem => ({
  id, kind: 'BUILDING', type: 'FLEET_HANGAR', node: 'n', level, x, y: 10, size: 4, wx: x + 2 - 22, wz: 12 - 22, yaw: 0,
});
const army = (ships: readonly ShipType[]) => ships.map((ship) => ({ ship }));
const roomOf = (ships: readonly ShipType[], cap: number) => ({ used: ships.reduce((n, s) => n + SHIPS[s].housing, 0), cap });

describe('the army parked on its hangars', () => {
  it('parks nothing without a hangar or an army', () => {
    expect(parkedShips([], army(['SWARM']), { used: 5, cap: 20 })).toEqual([]);
    expect(parkedShips([hangar('a', 0)], [], { used: 0, cap: 20 })).toEqual([]);
  });

  it('fills as many circles as the room is full', () => {
    const ten: ShipType[] = Array.from({ length: 10 }, () => 'SNIPER');
    expect(parkedShips([hangar('a', 0)], army(ten), { used: 20, cap: 40 })).toHaveLength(PAD_SLOTS / 2);
    expect(parkedShips([hangar('a', 0)], army(ten), { used: 40, cap: 40 })).toHaveLength(PAD_SLOTS);
  });

  it('shows one ship however little of the room is used', () => {
    expect(parkedShips([hangar('a', 0)], army(['SNIPER']), { used: 2, cap: 200 })).toHaveLength(1);
  });

  it('puts the biggest ships out first', () => {
    const ships: ShipType[] = ['SNIPER', 'SNIPER', 'REPAIR', 'SNIPER', 'BOMBER', 'SNIPER'];
    const parked = parkedShips([hangar('a', 0)], army(ships), roomOf(ships, roomOf(ships, 0).used));
    expect(parked.map((p) => p.ship)).toEqual(['REPAIR', 'BOMBER', 'SNIPER', 'SNIPER']);
  });

  it('spreads the army over every hangar, each ship inside its hangar', () => {
    const ships: ShipType[] = ['SWARM', 'SWARM', 'SWARM', 'SWARM'];
    const pads = [hangar('a', 0), hangar('b', 10)];
    const parked = parkedShips(pads, army(ships), roomOf(ships, roomOf(ships, 0).used * 2));
    expect(parked.filter((p) => p.hangar === 'a')).toHaveLength(2);
    expect(parked.filter((p) => p.hangar === 'b')).toHaveLength(2);
    for (const p of parked) {
      const h = pads.find((pad) => pad.id === p.hangar);
      if (!h) throw new Error('no hangar');
      expect(Math.abs(p.wx - h.wx)).toBeLessThan(h.size / 2);
      expect(Math.abs(p.wz - h.wz)).toBeLessThan(h.size / 2);
    }
    expect(new Set(parked.map((p) => `${String(p.wx)}:${String(p.wz)}`)).size).toBe(parked.length);
  });

  it('ignores a hangar still being built and anything that is not a hangar', () => {
    const ships: ShipType[] = ['SWARM'];
    const other: SceneItem = { ...hangar('c', 20), type: 'SHIPYARD' };
    expect(parkedShips([hangar('a', 0, 0), other], army(ships), { used: 5, cap: 20 })).toEqual([]);
  });
});
