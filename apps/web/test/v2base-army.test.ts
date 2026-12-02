import { describe, expect, it } from 'vitest';
import { SHIPS, applyCommand, settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { armyView, readyArmy } from '../src/v2base/armyModel.js';

/**
 * v2 STEP 4.5 (notebook §10.7). One army screen with four shelves — Shipyard, Lab, Garrison,
 * repair dock (owner 2026-12-02: wounds persist, the dock stays). Each row says what a press
 * costs and, by the same rules the server runs, why it cannot start yet.
 */
const T0 = Date.UTC(2026, 11, 2);
function armed(): BaseDoc {
  const d = settleDoc(starterBase(T0), T0);
  return { ...d, econ: { ...d.econ, resources: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 0 },
    buildings: [...d.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }] } };
}

describe('v2 army view', () => {
  it('lists every ship: the ones the Shipyard trains with their price, the rest with the level that unlocks them', () => {
    const v = armyView(armed(), T0);
    expect(v.ships).toHaveLength(8);
    const swarm = v.ships.find((s) => s.ship === 'SWARM');
    expect(swarm).toMatchObject({ locked: null, refusal: null, cost: SHIPS.SWARM.trainCost[0], resource: SHIPS.SWARM.trainResource, housing: SHIPS.SWARM.housing });
    const emp = v.ships.find((s) => s.ship === 'EMP');
    expect(emp?.locked).toBe(SHIPS.EMP.shipyardLevel);
    expect(emp?.refusal).toBe('LOCKED');
  });

  it('counts the hangar room against trained and queued ships, and lists the queue', () => {
    const r = applyCommand(armed(), { kind: 'TRAIN', ship: 'SWARM', count: 3 }, T0);
    if (!r.ok) throw new Error(r.code);
    const v = armyView(r.doc, T0);
    expect(v.room.used).toBe(3 * SHIPS.SWARM.housing);
    expect(v.room.cap).toBeGreaterThan(0);
    expect(v.queue.map((q) => q.ship)).toEqual(['SWARM', 'SWARM', 'SWARM']);
  });

  it('says the Lab is missing, and nothing to repair while no ship is wounded', () => {
    const v = armyView(armed(), T0);
    expect(v.lab.rows.find((r) => r.ship === 'SWARM')?.refusal).toBe('NO_LAB');
    expect(v.repair).toMatchObject({ wounded: 0, endsAt: null, refusal: 'NOTHING_TO_REPAIR' });
  });

  it('counts wounded ships for the dock and what stands in the garrison', () => {
    const d = armed();
    const hurt: BaseDoc = { ...d, army: [{ ship: 'SWARM', level: 1, hpLost: 10 }, { ship: 'SWARM', level: 1, hpLost: 0 }], garrison: [{ ship: 'SNIPER', level: 1, hpLost: 0 }] };
    const v = armyView(hurt, T0);
    expect(v.repair.wounded).toBe(1);
    expect(v.repair.refusal).toBeNull();
    expect(v.ships.find((s) => s.ship === 'SWARM')).toMatchObject({ inArmy: 2, wounded: 1 });
    expect(v.ships.find((s) => s.ship === 'SNIPER')?.inGarrison).toBe(1);
    expect(v.garrison.posture).toBe('DEFEND');
  });
});

describe('v2 army ready to fly (comparison row 10)', () => {
  it('counts only trained ships against the hangar room: queued and wounded ones cannot fly yet', () => {
    const r = applyCommand(armed(), { kind: 'TRAIN', ship: 'SWARM', count: 3 }, T0);
    if (!r.ok) throw new Error(r.code);
    const queued = readyArmy(r.doc);
    expect(queued.used).toBe(0);
    expect(queued.cap).toBe(armyView(r.doc, T0).room.cap);
    const trained: BaseDoc = { ...r.doc, army: [...r.doc.army, ...r.doc.training.map((q) => ({ ship: q.ship, level: 1, hpLost: 0 }))], training: [] };
    expect(readyArmy(trained).used).toBe(3 * SHIPS.SWARM.housing);
  });
});
