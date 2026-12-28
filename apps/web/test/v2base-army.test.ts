import { describe, expect, it } from 'vitest';
import { SHIPS, applyCommand, levelsOf, rebuildCost, settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { baseDocSchema } from '../src/api/v2Schemas.js';
import { armyView, hangarFleet, partEffect, partSlots, queueCards, readyArmy, refit } from '../src/v2base/armyModel.js';

/**
 * v2 STEP 4.5 (notebook §10.7). One army screen with three shelves — Shipyard, Lab and the
 * Repair Yard (owner 2026-12-02: wounds persist; 2026-12-04: a building of its own). Each row says what a press
 * costs and, by the same rules the server runs, why it cannot start yet.
 */
const T0 = Date.UTC(2026, 11, 2);
function armed(): BaseDoc {
  const d = settleDoc(starterBase(T0), T0);
  return { ...d, econ: { ...d.econ, resources: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 0 },
    buildings: [...d.econ.buildings, { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }, { id: 'ry', type: 'REPAIR_YARD', level: 1 }] } };
}

describe('v2 army view', () => {
  it('a queued ship keeps all it was paid for on its way from the server, so a cancel is predicted right', () => {
    const doc: BaseDoc = { ...armed(), training: [{ ship: 'GUARDIAN', paid: 2400, paidAlloy: 2400, paidDeuterium: 6, seconds: 135, readyAt: T0 + 135_000 }] };
    expect(baseDocSchema.parse(JSON.parse(JSON.stringify(doc))).training).toEqual(doc.training);
  });

  it('lists every ship: the ones the Shipyard trains with their price, the rest with the level that unlocks them', () => {
    const v = armyView(armed(), T0);
    expect(v.ships).toHaveLength(16);
    const swarm = v.ships.find((s) => s.ship === 'SWARM');
    expect(swarm).toMatchObject({ locked: null, refusal: null, cost: { ALLOY: 0, CRYSTAL: 200, DEUTERIUM: 0 }, housing: SHIPS.SWARM.housing });   // the onboarding's first three ask no alloy
    expect(v.ships.find((s) => s.ship === 'GUARDIAN')?.cost).toEqual(SHIPS.GUARDIAN.trainCost[0]);
    for (const ship of ['HUNTER', 'GUARDIAN', 'LANCER', 'EMP'] as const) {
      const row = v.ships.find((s) => s.ship === ship);
      expect(row?.locked).toBe(SHIPS[ship].shipyardLevel);
      expect(row?.refusal).toBe('LOCKED');
    }
  });

  // Owner 2026-12-21: the Sniper opens at KM 2, early only for the onboarding's one ship, as the rules train it.
  it('shows the onboarding Sniper open at KM 1 until it is trained, then locked again', () => {
    expect(armyView(armed(), T0).ships.find((s) => s.ship === 'SNIPER')).toMatchObject({ locked: null, refusal: null, seconds: 2 });
    const r = applyCommand(armed(), { kind: 'TRAIN', ship: 'SNIPER', count: 1 }, T0);
    if (!r.ok) throw new Error(r.code);
    expect(armyView(r.doc, T0).ships.find((s) => s.ship === 'SNIPER')).toMatchObject({ locked: SHIPS.SNIPER.shipyardLevel, refusal: 'LOCKED' });
  });

  it('counts the hangar room against trained and queued ships, and lists the queue', () => {
    const r = applyCommand(armed(), { kind: 'TRAIN', ship: 'SWARM', count: 3 }, T0);
    if (!r.ok) throw new Error(r.code);
    const v = armyView(r.doc, T0);
    expect(v.room.used).toBe(3 * SHIPS.SWARM.housing);
    expect(v.room.cap).toBeGreaterThan(0);
    expect(v.queue.map((q) => q.ship)).toEqual(['SWARM', 'SWARM', 'SWARM']);
    expect(v.queue[0]?.paid).toEqual({ ALLOY: 0, CRYSTAL: 200, DEUTERIUM: 0 });
  });

  it('says the Lab is missing, and nothing to repair while no ship is wounded', () => {
    const v = armyView(armed(), T0);
    expect(v.lab.rows.find((r) => r.ship === 'SWARM')?.refusal).toBe('NO_LAB');
    expect(v.repair).toMatchObject({ wounded: 0, endsAt: null, refusal: 'NOTHING_TO_REPAIR' });
  });

  it('counts wounded ships for the Repair Yard', () => {
    const d = armed();
    const hurt: BaseDoc = { ...d, army: [{ ship: 'SWARM', level: 1, hpLost: 10 }, { ship: 'SWARM', level: 1, hpLost: 0 }] };
    const v = armyView(hurt, T0);
    expect(v.repair.wounded).toBe(1);
    expect(v.repair.refusal).toBeNull();
    expect(v.ships.find((s) => s.ship === 'SWARM')).toMatchObject({ inArmy: 2, wounded: 1 });
  });
});

/** v2 G4/G5 (owner 2026-12-03): ships shot down defending the base come back from the Repair Yard at half price, twice as fast. */
describe('v2 army wrecks', () => {
  const wrecked = (): BaseDoc => ({ ...armed(), wrecks: { SWARM: 3, SNIPER: 0 } });

  it('lists each kind of wreck with its rebuild price, and nothing for a kind with none', () => {
    const v = armyView(wrecked(), T0);
    expect(v.rebuild.wrecks).toEqual([{ ship: 'SWARM', count: 3, cost: rebuildCost(wrecked(), 'SWARM'), refusal: null }]);
    expect(v.rebuild.queue).toEqual([]);
  });

  it('a rebuild under way stands in its line and takes hangar room; a flying fleet takes room too', () => {
    const r = applyCommand(wrecked(), { kind: 'REBUILD', ship: 'SWARM', count: 2 }, T0);
    if (!r.ok) throw new Error(r.code);
    const v = armyView({ ...r.doc, away: { SNIPER: 2 } }, T0);
    expect(v.rebuild.queue.map((q) => q.ship)).toEqual(['SWARM', 'SWARM']);
    expect(v.rebuild.wrecks[0]?.count).toBe(1);
    expect(v.room.used).toBe(2 * SHIPS.SWARM.housing + 2 * SHIPS.SNIPER.housing);
  });

  it('says why a rebuild cannot start: no room, or not enough to pay', () => {
    const poor = wrecked();
    const v = armyView({ ...poor, econ: { ...poor.econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } }, T0);
    expect(v.rebuild.wrecks[0]?.refusal).toBe('NOT_ENOUGH');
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

/** Owner 2026-12-05 (U5): the queue reads as CoC's — one card per run of the same ship, only the first one's clock runs. */
describe('the fleet in the hangars (owner 2026-12-15: the hangar sheet shows the fleet at hand)', () => {
  it('one card a ship type, in the army\'s order, with how many, its level, how many are hurt and the room they take', () => {
    const fleet = hangarFleet([
      { ship: 'SNIPER', level: 2, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SNIPER', level: 2, hpLost: 5 },
      { ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SWARM', level: 1, hpLost: 3 },
    ]);
    expect(fleet).toEqual([
      { ship: 'SWARM', level: 1, count: 3, hurt: 1, room: 3 * SHIPS.SWARM.housing },
      { ship: 'SNIPER', level: 2, count: 2, hurt: 1, room: 2 * SHIPS.SNIPER.housing },
    ]);
  });

  it('is empty with no ships', () => {
    expect(hangarFleet([])).toEqual([]);
  });
});

describe('v2 army queue cards', () => {
  const item = (ship: 'SWARM' | 'SNIPER', at: number) => ({ ship, paid: ship === 'SWARM' ? 200 : 180, seconds: 20, readyAt: T0 + at * 1000 });
  const queue = [item('SWARM', 20), item('SWARM', 40), item('SNIPER', 60), item('SWARM', 80)];

  it('groups consecutive orders of the same ship into one card with its count and the index of its last order', () => {
    const cards = queueCards(queue, (a, b) => a.ship === b.ship, T0 + 5000);
    expect(cards.map((c) => [c.item.ship, c.count, c.last])).toEqual([['SWARM', 2, 1], ['SNIPER', 1, 2], ['SWARM', 1, 3]]);
  });

  it('only the first card has a running clock: the time left of the ship in the works and how far it is built', () => {
    const cards = queueCards(queue, (a, b) => a.ship === b.ship, T0 + 5000);
    expect(cards[0]).toMatchObject({ left: 15_000, progress: 0.25 });
    expect(cards.slice(1).map((c) => c.left)).toEqual([null, null]);
  });

  it('an empty queue has no cards', () => {
    expect(queueCards([], () => true, T0)).toEqual([]);
  });
});

/** Faz 4 (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4): the Module Workshop shelf. */
describe('v2 module workshop view', () => {
  const shop = (over: Partial<BaseDoc> = {}): BaseDoc => {
    const d = armed();
    return { ...d, econ: { ...d.econ, resources: { ALLOY: 50_000, CRYSTAL: 50_000, DEUTERIUM: 0 }, buildings: [...d.econ.buildings, { id: 'mw', type: 'MODULE_WORKSHOP', level: 1 }] }, ...over };
  };

  it('without a workshop: level 0, no slot, every part refused for the missing workshop', () => {
    const v = armyView(armed(), T0).workshop;
    expect(v).toMatchObject({ level: 0, slots: 0, running: null });
    expect(v.rows.every((r) => r.refusal === 'NO_WORKSHOP' && r.level === 0)).toBe(true);
  });

  it('lists each part with its level, its effect now and next, and the next level’s price', () => {
    const v = armyView(shop({ modules: { FRACTURE_AMP: 1 } }), T0).workshop;
    expect(v).toMatchObject({ level: 1, slots: 1 });
    expect(v.rows.map((r) => r.module)).toEqual(['POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP', 'DEATH_SHRAPNEL', 'RICOCHET', 'REACTIVE_PLATES', 'RUN_UP', 'TETHER', 'EVADE', 'AVENGER']);
    expect(v.rows.find((r) => r.module === 'RICOCHET')).toMatchObject({ level: 0, opensAt: 2, refusal: 'WORKSHOP_TOO_LOW' });
    expect(v.rows.find((r) => r.module === 'POWER_CORE')).toMatchObject({ level: 1, effect: 8, nextEffect: 11, next: { cost: 12_000, resource: 'CRYSTAL', seconds: 1_800 }, refusal: null });
    expect(v.rows.find((r) => r.module === 'DEATH_SHRAPNEL')).toMatchObject({ level: 0, effect: 0, nextEffect: 12, next: { cost: 8_000, resource: 'ALLOY', seconds: 900 } });
    const top = armyView(shop({ modules: { POWER_CORE: 3 } }), T0).workshop.rows.find((r) => r.module === 'POWER_CORE');
    expect(top).toMatchObject({ level: 3, effect: 14, nextEffect: null, next: null, refusal: 'MAX_LEVEL' });
  });

  it('a part in work shows its clock and gem price, and the others say the workshop is busy', () => {
    const v = armyView(shop({ moduleQueue: { module: 'FRACTURE_AMP', toLevel: 1, endsAt: T0 + 60_000 } }), T0).workshop;
    expect(v.running).toMatchObject({ module: 'FRACTURE_AMP', toLevel: 1, endsAt: T0 + 60_000 });
    expect(v.running!.finishGems).toBeGreaterThan(0);
    expect(v.rows.find((r) => r.module === 'POWER_CORE')?.refusal).toBe('BUSY');
  });

  it('each ship type shows what it wears and the owned parts it could wear', () => {
    const v = armyView(shop({ modules: { FRACTURE_AMP: 2 }, loadouts: { SNIPER: ['FRACTURE_AMP'] } }), T0).workshop;
    expect(v.loadouts.find((l) => l.ship === 'SNIPER')).toEqual({ ship: 'SNIPER', worn: ['FRACTURE_AMP'], options: ['POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP'], missing: ['DEATH_SHRAPNEL', 'RICOCHET', 'REACTIVE_PLATES', 'TETHER', 'EVADE', 'AVENGER'] });
    expect(v.loadouts.find((l) => l.ship === 'REPAIR')).toEqual({ ship: 'REPAIR', worn: [], options: ['POWER_CORE', 'REINFORCED_HULL'], missing: ['DEATH_SHRAPNEL', 'REACTIVE_PLATES', 'TETHER', 'EVADE'] });
  });

  /** Owner 2026-12-15: "attachment sistemi gibi" — every ship card shows its part slots, what is worn in each. */
  it('a ship type’s slots: only those a workshop level opens; none is shown that no level brings (owner 2026-12-22, D4-1)', () => {
    const most = levelsOf('MODULE_WORKSHOP').length;
    const at = (level: number, over: Partial<BaseDoc> = {}) => {
      const d = shop(over);
      return armyView({ ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.type === 'MODULE_WORKSHOP' ? { ...b, level } : b)) } }, T0).workshop;
    };
    const worn = partSlots(at(1, { modules: { FRACTURE_AMP: 2 }, loadouts: { SNIPER: ['FRACTURE_AMP'] } }), 'SNIPER');
    expect(worn[0]).toEqual({ kind: 'PART', module: 'FRACTURE_AMP', level: 2 });
    expect(worn).toHaveLength(most);
    expect(partSlots(at(most), 'SWARM')).toEqual(Array.from({ length: most }, () => ({ kind: 'EMPTY' })));
    expect(partSlots(armyView(armed(), T0).workshop, 'SNIPER')).toEqual([]);
  });

  it('fitting one slot keeps the others in order; emptying one closes the gap; a part already worn elsewhere moves', () => {
    expect(refit(['POWER_CORE'], 1, 'FRACTURE_AMP')).toEqual(['POWER_CORE', 'FRACTURE_AMP']);
    expect(refit(['POWER_CORE', 'FRACTURE_AMP'], 0, 'REINFORCED_HULL')).toEqual(['REINFORCED_HULL', 'FRACTURE_AMP']);
    expect(refit(['POWER_CORE', 'FRACTURE_AMP'], 0, null)).toEqual(['FRACTURE_AMP']);
    expect(refit(['POWER_CORE', 'FRACTURE_AMP'], 1, 'POWER_CORE')).toEqual(['POWER_CORE']);
    expect(refit([], 2, 'POWER_CORE')).toEqual(['POWER_CORE']);
  });

  it('names a part’s one effect at a level, 0 below level 1', () => {
    expect(partEffect('POWER_CORE', 2)).toBe(11);
    expect(partEffect('DEATH_SHRAPNEL', 3)).toBe(18);
    expect(partEffect('FRACTURE_AMP', 0)).toBe(0);
    // The mid and end game parts: one figure each, the one their line quotes.
    expect((['RICOCHET', 'REACTIVE_PLATES', 'RUN_UP', 'TETHER', 'EVADE', 'AVENGER'] as const).map((id) => partEffect(id, 1))).toEqual([25, 1, 80, 30, 35, 100]);
  });
});
