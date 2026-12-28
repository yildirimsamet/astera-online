import { describe, expect, it } from 'vitest';
import { SHIPS } from '../src/base2d/ships.js';
import { applyCommand } from '../src/base2d/ops.js';
import { armyCapacity, defenders, afterDefence, baseDueAt, settleDoc, shipMaxHp, starterBase, type ArmyShip, type BaseDoc } from '../src/base2d/index.js';

/**
 * THE HOME FLEET DEFENDS (owner 2026-12-03: "evdeki filo savunur… yoksa istihbarat, gözlem yapmanın bir anlamı
 * kalmıyor"; "savunma yapan filo tamirhanede yarı fiyata, 2x hızda onarılsın"). Every ship that can fight takes off
 * from the Fleet Hangars; a defender shot down leaves a wreck the dock rebuilds for half the price in half the time.
 */
const T0 = 1_000_000_000_000;
const ship = (type: ArmyShip['ship'], hpLost = 0): ArmyShip => ({ ship: type, level: 1, hpLost });
const base = (over: Partial<BaseDoc> = {}, hangars: number[] = [1]): BaseDoc => {
  const start = starterBase(T0);
  return { ...start, ...over, econ: { ...start.econ, resources: { ALLOY: 1_000_000, CRYSTAL: 1_000_000, DEUTERIUM: 1000 }, buildings: [...start.econ.buildings,
    { id: 'yard', type: 'SHIPYARD', level: 8 },
    ...hangars.map((level, i) => ({ id: `h${String(i + 1)}`, type: 'FLEET_HANGAR' as const, level })),
    { id: 'ry', type: 'REPAIR_YARD', level: 1 }, { id: 'clan', type: 'CLAN_HANGAR', level: 1 }] } };
};

describe('base2d home defence', () => {
  it('sends up every ship that can fight, dealt over the hangars in turn, the biggest first', () => {
    const doc = base({ army: [...Array.from({ length: 4 }, () => ship('SHIELD')), ...Array.from({ length: 4 }, () => ship('SNIPER'))] }, [1, 1]);
    const out = defenders(doc);
    expect(out.map((g) => g.buildingId)).toEqual(['h1', 'h2']);
    expect(out.flatMap((g) => g.ships)).toHaveLength(8);
    expect(out[0]!.ships).toHaveLength(4);
    expect(out.map((g) => g.ships.filter((s) => s.ship === 'SHIELD').length)).toEqual([2, 2]);
  });

  it('leaves down a ship too hurt to fight, and a hangar still being built', () => {
    const doc = base({ army: [ship('SHIELD', shipMaxHp('SHIELD', 1)), ship('SNIPER')] }, [0, 1]);
    expect(defenders(doc)).toEqual([{ buildingId: 'h2', ships: [ship('SNIPER')] }]);
  });

  it('a base with no fleet at home sends up nothing; ships in the repair dock stay in it', () => {
    expect(defenders(base())).toEqual([]);
    expect(defenders(base({ repair: { endsAt: T0 + 1, ships: [ship('SHIELD', 10)] } }))).toEqual([]);
  });

  it('the clan’s ships come out of their own building', () => {
    const doc = base({ army: [ship('SNIPER')], clanHangar: [ship('SWARM')] });
    expect(defenders(doc).map((g) => g.buildingId)).toEqual(['h1', 'clan']);
  });

  it('after the battle the dead are gone and wrecked, light wounds mend, heavy ones stay', () => {
    const doc = base({ army: [ship('SHIELD'), ship('SHIELD'), ship('SNIPER'), ship('SNIPER'), ship('SNIPER')] });
    const sent = defenders(doc);
    const max = shipMaxHp('SNIPER', 1);
    const heavy = Math.ceil(max * 0.6);
    const lived = [{ buildingId: 'h1', ships: [ship('SNIPER', 1), ship('SNIPER', heavy)] }];
    const after = afterDefence(doc, sent, lived);
    expect(after.army).toEqual([ship('SNIPER'), ship('SNIPER', heavy)]);
    expect(after.wrecks).toEqual({ SHIELD: 2, SNIPER: 1 });
  });

  it('keeps what joined the army during the battle, a research finished in it, and the wrecks of battles before', () => {
    const doc = base({ army: [ship('SNIPER'), ship('SNIPER', 20)], wrecks: { SNIPER: 2 } });
    const sent = defenders(doc);
    const later: BaseDoc = { ...doc, research: { SNIPER: 2 }, army: [{ ship: 'SNIPER', level: 2, hpLost: 0 }, { ship: 'SNIPER', level: 2, hpLost: 20 }, { ship: 'SNIPER', level: 2, hpLost: 0 }, ship('SWARM')] };
    const after = afterDefence(later, sent, [{ buildingId: 'h1', ships: [] }]);
    expect(after.army).toEqual([{ ship: 'SNIPER', level: 2, hpLost: 0 }, ship('SWARM')]);
    expect(after.wrecks).toEqual({ SNIPER: 4 });
  });

  it('the clan’s dead are the clan’s loss: they leave no wreck', () => {
    const doc = base({ clanHangar: [ship('SWARM')] });
    const after = afterDefence(doc, defenders(doc), [{ buildingId: 'clan', ships: [] }]);
    expect(after.clanHangar).toEqual([]);
    expect(after.wrecks ?? {}).toEqual({});
  });

  it('a wreck is rebuilt for half the price in half the time, on the dock’s own line, beside the Shipyard’s', () => {
    const spec = SHIPS.SNIPER;
    const doc = base({ wrecks: { SNIPER: 3 } });
    const r = applyCommand(doc, { kind: 'REBUILD', ship: 'SNIPER', count: 2 }, T0);
    if (!r.ok) throw new Error(r.code);
    for (const res of ['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const) expect(doc.econ.resources[res] - r.doc.econ.resources[res], res).toBe(Math.ceil(spec.trainCost[0]![res] / 2) * 2);
    expect(r.doc.wrecks).toEqual({ SNIPER: 1 });
    const half = (spec.trainSeconds * 1000) / 2;
    expect(r.doc.rebuild?.map((q) => q.readyAt)).toEqual([T0 + half, T0 + half * 2]);
    expect(baseDueAt(r.doc)).toBe(T0 + half);
    const trained = applyCommand(r.doc, { kind: 'TRAIN', ship: 'SNIPER', count: 1 }, T0);
    if (!trained.ok) throw new Error(trained.code);
    expect(trained.doc.training[0]?.readyAt).toBe(T0 + spec.trainSeconds * 1000);
    const done = settleDoc(trained.doc, T0 + half * 2);
    expect(done.army).toHaveLength(spec.trainSeconds * 1000 <= half * 2 ? 3 : 2);
    expect(done.rebuild).toEqual([]);
  });

  it('a wreck is rebuilt in the Repair Yard alone, sooner in a higher one', () => {
    const spec = SHIPS.SNIPER;
    const doc = base({ wrecks: { SNIPER: 2 } });
    const without: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => b.type !== 'REPAIR_YARD') } };
    expect(applyCommand(without, { kind: 'REBUILD', ship: 'SNIPER', count: 1 }, T0)).toMatchObject({ ok: false, code: 'NO_YARD' });
    const fast: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'REPAIR_YARD' ? { ...b, level: 8 } : b)) } };
    const r = applyCommand(fast, { kind: 'REBUILD', ship: 'SNIPER', count: 1 }, T0);
    if (!r.ok) throw new Error(r.code);
    expect(r.doc.rebuild?.[0]?.readyAt).toBe(T0 + (spec.trainSeconds * 1000) / 4);
  });

  it('refuses more than is wrecked, more than there is room or money for, and nothing at all', () => {
    const code = (doc: BaseDoc, count: number) => { const r = applyCommand(doc, { kind: 'REBUILD', ship: 'SHIELD', count }, T0); return r.ok ? 'OK' : r.code; };
    const doc = base({ wrecks: { SHIELD: 100 } });
    expect(code(doc, 0)).toBe('BAD_COUNT');
    expect(code(doc, 101)).toBe('NO_WRECK');
    expect(code(base(), 1)).toBe('NO_WRECK');
    const room = Math.floor(armyCapacity(doc.econ.buildings) / SHIPS.SHIELD.housing);
    expect(code(doc, room + 1)).toBe('NO_ROOM');
    expect(code(doc, room)).toBe('OK');
    expect(code({ ...doc, econ: { ...doc.econ, resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 } } }, 1)).toBe('NOT_ENOUGH');
  });

  it('a wreck takes no room; a ship on the dock’s line does', () => {
    const doc = base({ wrecks: { SHIELD: 1 } });
    const room = Math.floor(armyCapacity(doc.econ.buildings) / SHIPS.SHIELD.housing);
    const full = applyCommand(doc, { kind: 'TRAIN', ship: 'SHIELD', count: room }, T0);
    expect(full.ok).toBe(true);
    const one = applyCommand(doc, { kind: 'REBUILD', ship: 'SHIELD', count: 1 }, T0);
    if (!one.ok) throw new Error(one.code);
    expect(applyCommand(one.doc, { kind: 'TRAIN', ship: 'SHIELD', count: room }, T0)).toMatchObject({ ok: false, code: 'NO_ROOM' });
  });
});

describe('the home fleet defends in its parts (Faz 3, C1)', () => {
  const fitted = (over: Partial<BaseDoc> = {}): BaseDoc => {
    const doc = base({ army: [ship('SNIPER'), ship('SWARM')], clanHangar: [ship('SHIELD')], ...over });
    return { ...doc, modules: { FRACTURE_AMP: 2, POWER_CORE: 1 }, loadouts: { SNIPER: ['FRACTURE_AMP'] },
      econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'mw', type: 'MODULE_WORKSHOP', level: 1 }] } };
  };

  it('its own ships wear the loadout of their type; the clan’s lent ships wear none', () => {
    const out = defenders(fitted());
    // The biggest first: a Swarm (4 housing) before a Sniper (3).
    expect(out.find((g) => g.buildingId === 'h1')!.ships).toEqual([
      { ship: 'SWARM', level: 1, hpLost: 0 },
      { ship: 'SNIPER', level: 1, hpLost: 0, modules: [{ id: 'FRACTURE_AMP', level: 2 }] },
    ]);
    expect(out.find((g) => g.buildingId === 'clan')!.ships).toEqual([ship('SHIELD')]);
  });

  it('the ships that live come back down bare: no part sticks to the army', () => {
    const doc = fitted();
    const sent = defenders(doc);
    const after = afterDefence(doc, sent, sent);
    expect(after.army).toEqual([ship('SWARM'), ship('SNIPER')]);
    expect(after.clanHangar).toEqual([ship('SHIELD')]);
  });
});
