import { describe, expect, it } from 'vitest';
import {
  ASTERA_BUILDINGS, MODULES, MODULE_IDS, MODULE_WORKSHOP_LEVELS, applyCommand, baseDueAt, equipFleet, isAsteraBuilding,
  landFleet, levelsOf, limitAt, moduleLevel, moduleSlots, settleDoc, spanOf, speedUpGems, starterBase, templateBase,
  withoutModules, wornModules, type BaseBuilding, type BaseDoc,
} from '../src/base2d/index.js';

/**
 * FAZ 3 — THE MODULE WORKSHOP AND ITS PARTS (docs/filo-savas-tasarim-ve-yol-haritasi-2026-12-14.md §4, K3/K7/C1).
 * One workshop per base from KM 3; parts are levelled there one at a time; each ship type wears its own loadout,
 * frozen onto the fleet when it leaves and stripped again when it lands.
 */
const T0 = 1_000_000;

function base(workshop: number, resources = { ALLOY: 1_000_000, CRYSTAL: 1_000_000, DEUTERIUM: 1_000 }, gems = 0): BaseDoc {
  const doc = starterBase(T0);
  const extra: BaseBuilding[] = workshop > 0 ? [{ id: 'mw', type: 'MODULE_WORKSHOP', level: workshop }] : [];
  return {
    ...doc,
    econ: {
      ...doc.econ, gems,
      buildings: [...doc.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: 3 } : b)), ...extra],
      resources,
    },
  };
}

/** What the stores of a Command Center level hold when all of them stand at its top level. */
const storeRoom = (type: 'ALLOY_STORAGE' | 'CRYSTAL_STORAGE', km: number): number =>
  limitAt(type, km) * Math.max(...levelsOf(type).filter((l) => l.km <= km).map((l) => Object.values(l.storage ?? {})[0] ?? 0));

const run = (doc: BaseDoc, cmd: Parameters<typeof applyCommand>[1], now = T0): BaseDoc => {
  const r = applyCommand(doc, cmd, now);
  if (!r.ok) throw new Error(`${cmd.kind} refused: ${r.code}`);
  return r.doc;
};

describe('the Module Workshop building', () => {
  it('is one 3x3 Astera building from KM 3: 6 000 Alloy, 10 min, 500 hp; standing in the KM 3 templates', () => {
    expect(isAsteraBuilding('MODULE_WORKSHOP')).toBe(true);
    expect(spanOf('MODULE_WORKSHOP')).toEqual({ w: 3, h: 3 });
    expect(ASTERA_BUILDINGS.MODULE_WORKSHOP.footprint).toBe(3);
    expect(MODULE_WORKSHOP_LEVELS).toEqual([
      { level: 1, km: 3, cost: 6_000, resource: 'ALLOY', seconds: 600, hp: 500 },
      { level: 2, km: 5, cost: 200_000, resource: 'ALLOY', seconds: 21_600, hp: 700 },
      { level: 3, km: 7, cost: 900_000, resource: 'ALLOY', seconds: 86_400, hp: 900 },
    ]);
    // each level opens parts of its own, at prices a store of its Command Center level can hold
    for (const l of MODULE_WORKSHOP_LEVELS) {
      const opens = MODULE_IDS.filter((id) => MODULES[id].workshopLevel === l.level);
      expect(opens.length, `level ${String(l.level)}`).toBeGreaterThanOrEqual(3);
      const room = { ALLOY: storeRoom('ALLOY_STORAGE', l.km), CRYSTAL: storeRoom('CRYSTAL_STORAGE', l.km) };
      expect(l.cost).toBeLessThan(room.ALLOY);
      for (const id of opens) for (const p of MODULES[id].prices) expect(p?.cost ?? 0, id).toBeLessThan(room[MODULES[id].resource as 'ALLOY' | 'CRYSTAL']);
    }
    expect(levelsOf('MODULE_WORKSHOP')).toBe(MODULE_WORKSHOP_LEVELS);
    expect([2, 3, 10].map((km) => limitAt('MODULE_WORKSHOP', km))).toEqual([0, 1, 1]);
    expect(templateBase(2, 7).filter((i) => i.type === 'MODULE_WORKSHOP')).toHaveLength(0);
    expect(templateBase(3, 7).filter((i) => i.type === 'MODULE_WORKSHOP')).toHaveLength(1);
  });

  it('gives one part slot per workshop level', () => {
    expect([0, 1, 2, 3].map(moduleSlots)).toEqual([0, 1, 2, 3]);
  });
});

describe('the first four parts', () => {
  it('lists the locked table: prices, times, effects and prerequisites', () => {
    expect(MODULE_IDS.filter((m) => MODULES[m].workshopLevel === 1)).toEqual(['POWER_CORE', 'REINFORCED_HULL', 'FRACTURE_AMP', 'DEATH_SHRAPNEL']);
    expect(MODULES.POWER_CORE).toMatchObject({
      workshopLevel: 1, resource: 'CRYSTAL', prices: [null, { cost: 12_000, seconds: 1_800 }, { cost: 32_000, seconds: 7_200 }],
      effect: { dmgPct: [8, 11, 14] },
    });
    expect(MODULES.REINFORCED_HULL).toMatchObject({
      workshopLevel: 1, resource: 'ALLOY', prices: [null, { cost: 12_000, seconds: 1_800 }, { cost: 32_000, seconds: 7_200 }],
      effect: { hpPct: [10, 14, 18] },
    });
    expect(MODULES.FRACTURE_AMP).toMatchObject({
      workshopLevel: 1, resource: 'CRYSTAL', requires: 'HAS_WEAPON',
      prices: [{ cost: 8_000, seconds: 900 }, { cost: 18_000, seconds: 2_700 }, { cost: 40_000, seconds: 10_800 }],
      effect: { vsBrokenPct: [18, 23, 28] },
    });
    expect(MODULES.DEATH_SHRAPNEL).toMatchObject({
      workshopLevel: 1, resource: 'ALLOY',
      prices: [{ cost: 8_000, seconds: 900 }, { cost: 18_000, seconds: 2_700 }, { cost: 40_000, seconds: 10_800 }],
      effect: { deathBlastPct: [12, 15, 18] },
    });
    expect(MODULES.DEATH_SHRAPNEL.requires).toBeUndefined();
  });

  it('owns nothing without a workshop; a workshop brings Power Core and Reinforced Hull at level 1', () => {
    const none = base(0);
    expect(MODULE_IDS.every((m) => moduleLevel(none, m) === 0)).toBe(true);
    const shop = base(1);
    expect(MODULE_IDS.filter((m) => moduleLevel(shop, m) > 0)).toEqual(['POWER_CORE', 'REINFORCED_HULL']);
    expect(moduleLevel({ ...shop, modules: { POWER_CORE: 3, FRACTURE_AMP: 2 } }, 'POWER_CORE')).toBe(3);
    expect(moduleLevel({ ...shop, modules: { POWER_CORE: 3, FRACTURE_AMP: 2 } }, 'FRACTURE_AMP')).toBe(2);
  });
});

describe('levelling a part (START_MODULE / FINISH_MODULE)', () => {
  it('refuses without a workshop, at max level, while busy, and when the base cannot pay', () => {
    expect(applyCommand(base(0), { kind: 'START_MODULE', module: 'FRACTURE_AMP' }, T0)).toMatchObject({ ok: false, code: 'NO_WORKSHOP' });
    expect(applyCommand({ ...base(1), modules: { POWER_CORE: 3 } }, { kind: 'START_MODULE', module: 'POWER_CORE' }, T0)).toMatchObject({ ok: false, code: 'MAX_LEVEL' });
    const busy = run(base(1), { kind: 'START_MODULE', module: 'FRACTURE_AMP' });
    expect(applyCommand(busy, { kind: 'START_MODULE', module: 'DEATH_SHRAPNEL' }, T0)).toMatchObject({ ok: false, code: 'BUSY' });
    const poor = base(1, { ALLOY: 1_000_000, CRYSTAL: 7_999, DEUTERIUM: 0 });
    expect(applyCommand(poor, { kind: 'START_MODULE', module: 'FRACTURE_AMP' }, T0)).toMatchObject({ ok: false, code: 'NOT_ENOUGH' });
  });

  it('unlocks a tactical part: pays its price, queues it, lands it when the time is up', () => {
    const started = run(base(1), { kind: 'START_MODULE', module: 'FRACTURE_AMP' });
    expect(started.econ.resources.CRYSTAL).toBe(1_000_000 - 8_000);
    expect(started.moduleQueue).toEqual({ module: 'FRACTURE_AMP', toLevel: 1, endsAt: T0 + 900_000 });
    expect(moduleLevel(started, 'FRACTURE_AMP')).toBe(0);
    expect(baseDueAt(started)).toBe(T0 + 900_000);
    expect(moduleLevel(settleDoc(started, T0 + 899_999), 'FRACTURE_AMP')).toBe(0);
    const done = settleDoc(started, T0 + 900_000);
    expect(moduleLevel(done, 'FRACTURE_AMP')).toBe(1);
    expect(done.moduleQueue ?? null).toBeNull();
  });

  it('upgrades a starting part from level 1 to 2 with its own resource', () => {
    const started = run(base(1), { kind: 'START_MODULE', module: 'REINFORCED_HULL' });
    expect(started.econ.resources.ALLOY).toBe(1_000_000 - 12_000);
    expect(started.moduleQueue).toEqual({ module: 'REINFORCED_HULL', toLevel: 2, endsAt: T0 + 1_800_000 });
    expect(moduleLevel(settleDoc(started, T0 + 1_800_000), 'REINFORCED_HULL')).toBe(2);
  });

  it('finishes now for gems at the usual speed-up price, and refuses when short or idle', () => {
    expect(applyCommand(base(1, undefined, 10_000), { kind: 'FINISH_MODULE' }, T0)).toMatchObject({ ok: false, code: 'NOT_WORKING' });
    const started = run(base(1, undefined, 10_000), { kind: 'START_MODULE', module: 'FRACTURE_AMP' });
    const now = T0 + 100_000;
    const price = speedUpGems(800);
    const done = run(started, { kind: 'FINISH_MODULE' }, now);
    expect(done.econ.gems).toBe(10_000 - price);
    expect(moduleLevel(done, 'FRACTURE_AMP')).toBe(1);
    expect(done.moduleQueue ?? null).toBeNull();
    const broke = { ...started, econ: { ...started.econ, gems: price - 1 } };
    expect(applyCommand(broke, { kind: 'FINISH_MODULE' }, now)).toMatchObject({ ok: false, code: 'NOT_ENOUGH_GEMS', params: { price } });
  });
});

describe('a ship type’s loadout (SET_LOADOUT)', () => {
  const owned: BaseDoc = { ...base(1), modules: { FRACTURE_AMP: 1 } };

  it('stores owned parts within the slots, and clears with an empty list', () => {
    const set = run(owned, { kind: 'SET_LOADOUT', ship: 'SNIPER', modules: ['FRACTURE_AMP'] });
    expect(set.loadouts).toEqual({ SNIPER: ['FRACTURE_AMP'] });
    const cleared = run(set, { kind: 'SET_LOADOUT', ship: 'SNIPER', modules: [] });
    expect(cleared.loadouts?.SNIPER).toBeUndefined();
  });

  it('refuses more parts than slots, a part twice, a part not owned, and a weapon part on a ship without a weapon', () => {
    const at = (doc: BaseDoc, ship: 'SNIPER' | 'REPAIR', modules: string[]) =>
      applyCommand(doc, { kind: 'SET_LOADOUT', ship, modules: modules as never }, T0);
    expect(at(owned, 'SNIPER', ['POWER_CORE', 'FRACTURE_AMP'])).toMatchObject({ ok: false, code: 'TOO_MANY', params: { slots: 1 } });
    expect(at({ ...owned, econ: { ...owned.econ, buildings: owned.econ.buildings.map((b) => (b.type === 'MODULE_WORKSHOP' ? { ...b, level: 2 } : b)) } }, 'SNIPER', ['POWER_CORE', 'POWER_CORE']))
      .toMatchObject({ ok: false, code: 'DUPLICATE' });
    expect(at(owned, 'SNIPER', ['DEATH_SHRAPNEL'])).toMatchObject({ ok: false, code: 'NOT_OWNED' });
    expect(at(base(0), 'SNIPER', ['POWER_CORE'])).toMatchObject({ ok: false, code: 'TOO_MANY', params: { slots: 0 } });
    expect(at(owned, 'REPAIR', ['FRACTURE_AMP'])).toMatchObject({ ok: false, code: 'REQUIRES' });
    expect(at(owned, 'REPAIR', ['POWER_CORE'])).toMatchObject({ ok: true });
  });
});

describe('the fleet wears its loadout while away (C1)', () => {
  const doc: BaseDoc = { ...base(1), modules: { POWER_CORE: 2, FRACTURE_AMP: 1 }, loadouts: { SNIPER: ['FRACTURE_AMP'], SWARM: ['POWER_CORE'] } };

  it('freezes each ship’s parts and their levels onto the leaving fleet; types without a loadout wear none', () => {
    const fleet = equipFleet(doc, [{ ship: 'SNIPER', level: 2, hpLost: 5 }, { ship: 'SWARM', level: 1, hpLost: 0 }, { ship: 'SHIELD', level: 1, hpLost: 0 }]);
    expect(fleet).toEqual([
      { ship: 'SNIPER', level: 2, hpLost: 5, modules: [{ id: 'FRACTURE_AMP', level: 1 }] },
      { ship: 'SWARM', level: 1, hpLost: 0, modules: [{ id: 'POWER_CORE', level: 2 }] },
      { ship: 'SHIELD', level: 1, hpLost: 0 },
    ]);
  });

  it('drops parts it no longer owns or has no slot for (a loadout saved before is never trusted blindly)', () => {
    const noShop: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.filter((b) => b.type !== 'MODULE_WORKSHOP') } };
    expect(equipFleet(noShop, [{ ship: 'SNIPER', level: 1, hpLost: 0 }])).toEqual([{ ship: 'SNIPER', level: 1, hpLost: 0 }]);
  });

  it('lands home without its parts, and a scout never sees them', () => {
    const fleet = equipFleet(doc, [{ ship: 'SNIPER', level: 1, hpLost: 0 }]);
    expect(landFleet({ ...doc, army: [] }, fleet).army).toEqual([{ ship: 'SNIPER', level: 1, hpLost: 0 }]);
    expect(withoutModules(fleet)).toEqual([{ ship: 'SNIPER', level: 1, hpLost: 0 }]);
  });
});

describe('wornModules: one rule for what a ship wears', () => {
  it('keeps owned parts the ship can use, once each, up to the slots, at most level 3', () => {
    const level = (id: string): number => ({ POWER_CORE: 2, FRACTURE_AMP: 5, DEATH_SHRAPNEL: 0 } as Record<string, number>)[id] ?? 0;
    expect(wornModules('SNIPER', ['FRACTURE_AMP', 'FRACTURE_AMP', 'DEATH_SHRAPNEL', 'POWER_CORE'], level, 2))
      .toEqual([{ id: 'FRACTURE_AMP', level: 3 }, { id: 'POWER_CORE', level: 2 }]);
    expect(wornModules('REPAIR', ['FRACTURE_AMP', 'POWER_CORE'], level, 1)).toEqual([{ id: 'POWER_CORE', level: 2 }]);
    expect(wornModules('SNIPER', ['POWER_CORE'], level, 0)).toEqual([]);
  });
});
