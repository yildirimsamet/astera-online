import { describe, expect, it } from 'vitest';
import { MEYDAN, fieldToWorld, sampleKm5Base, sampleShips, type FleetShip } from '@astera/rules/siege2d';
import { gripShip, sideAt, tapBattle } from '../src/v2base/battleTouch.js';
import { advanceLive, beginBattle, commitPlan, scoutSession, selectCapsule, shipsAt, type LiveRaid } from '../src/v2base/liveRaid.js';

/**
 * A FINGER ON THE BATTLE (meydan plan 2026-12-06). Scouting: a tap on another side's field moves the attack there,
 * a ship is dragged to another place in its strip. Fighting: a tap on one of my ships chooses it, a tap on a
 * building sends the chosen ships at it, a chosen capsule goes where the finger lands.
 */
const FLEET: FleetShip[] = [...sampleShips('SWARM', 1, 1), ...sampleShips('SNIPER', 1, 2)];
const layout = sampleKm5Base();
const scouted = (): LiveRaid => scoutSession({ raidId: 'r', layout, fleet: FLEET, capsules: { PLASMA: 1 } });
function siege(): LiveRaid {
  const s = scouted();
  commitPlan(s);
  beginBattle(s, { seed: 2, layout, garrisons: [], formation: 'STANDARD' });
  for (let i = 0; i < 6000 && s.battle!.phase !== 'SIEGE'; i++) advanceLive(s, 1000 / 30);
  return s;
}

describe('v2 battle touch', () => {
  it('knows which side\'s field a point is on, and the base is none', () => {
    for (const side of ['N', 'E', 'S', 'W'] as const) {
      const mid = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth / 2);
      expect(sideAt(mid.x, mid.y)).toBe(side);
    }
    expect(sideAt(20, 20)).toBeNull();
  });
  it('scouting, a tap on another field takes the attack there', () => {
    const s = scouted();
    const west = fieldToWorld('W', 20, 15);
    expect(tapBattle(s, west.x, west.y)).toEqual({ did: 'SIDE' });
    expect(s.side).toBe('W');
  });
  it('scouting, the finger grips the ship under it on the chosen field, not empty ground', () => {
    const s = scouted();
    const p = s.places[1]!;
    const at = fieldToWorld('S', p.x, p.y);
    expect(gripShip(s, at.x + 0.2, at.y)).toBe(1);
    const empty = fieldToWorld('S', 20, 2);
    expect(gripShip(s, empty.x, empty.y)).toBeNull();
  });
  it('in the siege a tap on my ship chooses it, a tap on a building sends it there', () => {
    const s = siege();
    const at = shipsAt(s.battle!).get(0)!;
    expect(tapBattle(s, at.x, at.y)).toEqual({ did: 'CHOSEN' });
    expect(s.chosen).toEqual([0]);
    const cc = s.layout.find((i) => i.id === 'cc')!;
    expect(tapBattle(s, cc.x + 0.5, cc.y + 0.5)).toEqual({ did: 'ORDER' });
    expect(s.commands.at(-1)).toMatchObject({ ships: [0], building: 'cc' });
  });
  it('a tap on a building with no ship chosen says to choose first', () => {
    const s = siege();
    const cc = s.layout.find((i) => i.id === 'cc')!;
    expect(tapBattle(s, cc.x + 0.5, cc.y + 0.5)).toEqual({ did: 'NONE', why: 'CHOOSE_FIRST' });
  });
  it('a chosen capsule goes where the finger lands', () => {
    const s = siege();
    selectCapsule(s, 'PLASMA');
    expect(tapBattle(s, 20, 20)).toEqual({ did: 'CAPSULE' });
    expect(s.selectedCapsule).toBeNull();
  });
});

describe('v2 battle refusals have words', () => {
  it('every new refusal of the battle maps to its own line', async () => {
    const { refusalKey } = await import('../src/v2base/names.js');
    for (const code of ['BAD_COMMANDS', 'BAD_POSITION', 'NO_CAPSULE_CHOSEN', 'CHOOSE_FIRST']) expect(refusalKey(code)).toBe(code);
  });
});
