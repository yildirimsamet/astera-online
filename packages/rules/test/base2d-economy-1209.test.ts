import { describe, expect, it } from 'vitest';
import {
  COC_BUILDINGS, PRODUCTION_STOP_MS, SHIPS, SHIP_TYPES, applyCommand, cancelTraining, collect, levelsOf, limitAt, productionStopsAt,
  rebuildShips, settleBaseAt, starterBase, stockOf, trainShips, type BaseBuilding, type BaseDoc, type BaseState,
} from '../src/base2d/index.js';

/**
 * v2 ECONOMY PASS (owner 2026-12-09). Ships take half as long again to train; from KM 4 on the crystal ships also
 * ask a little deuterium (half their size); a refinery or extractor holds twelve hours of its own output; every
 * collector stops when nothing was collected for 24 hours and starts again on a collect or "start production"; the
 * Deuterium Storage opens at KM 4 (3 000), KM 5 (6 000), KM 6 (10 000), then climbs as before.
 */
const H = 3_600_000;
const T0 = 1_000_000_000_000;
const isOk = <T extends { ok: boolean }>(r: T): r is Extract<T, { ok: true }> => r.ok;
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (isOk(r)) return r;
  throw new Error(JSON.stringify(r));
}

function army(extra: BaseBuilding[] = []): BaseDoc {
  const doc = starterBase(T0);
  return {
    ...doc,
    econ: {
      ...doc.econ,
      buildings: [...doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 5 } : b),
        { id: 'sy', type: 'SHIPYARD', level: 7 }, { id: 'fh', type: 'FLEET_HANGAR', level: 6 }, ...extra],
      resources: { ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 1000 },
    },
  };
}

const econ = (over: Partial<BaseState> = {}): BaseState => ({
  buildings: [
    { id: 'cc', type: 'COMMAND_CENTER', level: 1 },
    { id: 'gs', type: 'ALLOY_STORAGE', level: 1 },
    { id: 'm1', type: 'ALLOY_REFINERY', level: 1 },
  ],
  resources: { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 },
  gems: 0,
  boostUntil: 0,
  settledAt: T0,
  collectedAt: T0,
  ...over,
});
const stock = (s: BaseState): number => stockOf(s.buildings.find((b) => b.id === 'm1')!);

describe('ship training time and deuterium (owner 2026-12-09)', () => {
  it('every ship trains in three times the plan’s seconds: ×1.5 (2026-12-09), then twice that (owner 2026-12-22)', () => {
    expect(SHIP_TYPES.map((t) => SHIPS[t].trainSeconds)).toEqual([60, 84, 66, 96, 105, 108, 90, 90, 135, 105, 135, 150, 150, 150, 165, 270]);
  });

  it('training pays crystal, alloy and deuterium up front and refuses when any one is short (owner 2026-12-27)', () => {
    const r = ok(trainShips(army(), 'GUARDIAN', 2, T0));
    expect(r.doc.econ.resources).toEqual({ ALLOY: 1e6 - 4800, CRYSTAL: 1e6 - 4800, DEUTERIUM: 1000 - 12 });
    expect(r.doc.training[0]).toMatchObject({ paid: 2400, paidAlloy: 2400, paidDeuterium: 6 });
    for (const [short, left] of [['ALLOY', 4799], ['CRYSTAL', 4799], ['DEUTERIUM', 11]] as const) {
      const dry = army();
      expect(trainShips({ ...dry, econ: { ...dry.econ, resources: { ...dry.econ.resources, [short]: left } } }, 'GUARDIAN', 2, T0), short)
        .toEqual({ ok: false, code: 'NOT_ENOUGH' });
    }
  });

  it('a ship with no deuterium price still trains on an empty deuterium store', () => {
    const dry = army();
    const r = ok(trainShips({ ...dry, econ: { ...dry.econ, resources: { ...dry.econ.resources, DEUTERIUM: 0 } } }, 'SWARM', 1, T0));
    expect(r.doc.econ.resources.DEUTERIUM).toBe(0);
    expect(r.doc.training[0]?.paidDeuterium).toBeUndefined();
  });

  it('cancelling gives back half of all three, rounded down', () => {
    const r = ok(trainShips(army(), 'SHREDDER', 1, T0));
    const c = ok(cancelTraining(r.doc, 0, T0));
    expect(c.doc.econ.resources).toEqual({ ALLOY: 1e6 - 300, CRYSTAL: 1e6 - 425, DEUTERIUM: 1000 - 3 + 1 });
  });

  it('a queued ship paid before alloy was asked cancels with what it paid', () => {
    const doc: BaseDoc = { ...army(), training: [{ ship: 'BOMBER', paid: 850, seconds: 30, readyAt: T0 + 30_000 }] };
    const c = ok(cancelTraining(doc, 0, T0));
    expect(c.doc.econ.resources).toEqual({ ALLOY: 1e6, CRYSTAL: 1e6 + 425, DEUTERIUM: 1000 });
  });

  it('a ship that was paid in deuterium alone, queued before 2026-12-27, cancels in deuterium', () => {
    const doc: BaseDoc = { ...army(), training: [{ ship: 'ASSASSIN', paid: 35, seconds: 105, readyAt: T0 + 105_000 }] };
    const c = ok(cancelTraining(doc, 0, T0));
    expect(c.doc.econ.resources).toEqual({ ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 1017 });
  });

  it('rebuilding a wreck costs half of all three, rounded up', () => {
    const doc: BaseDoc = { ...army([{ id: 'ry', type: 'REPAIR_YARD', level: 1 }]), wrecks: { GUARDIAN: 2 } };
    const r = ok(rebuildShips(doc, 'GUARDIAN', 2, T0));
    expect(r.doc.econ.resources).toEqual({ ALLOY: 1e6 - 2400, CRYSTAL: 1e6 - 2400, DEUTERIUM: 1000 - 2 * 3 });
  });
});

describe('a refinery and an extractor hold twelve hours of output (owner 2026-12-09)', () => {
  it('every level holds exactly twelve hours of its own output', () => {
    for (const type of ['ALLOY_REFINERY', 'CRYSTAL_EXTRACTOR'] as const) {
      expect(levelsOf(type)).toHaveLength(COC_BUILDINGS[type].levels.length);
      for (const l of levelsOf(type)) expect(l.collectorMax, `${type} ${String(l.level)}`).toBe(l.perHour! * 12);
    }
    expect(levelsOf('ALLOY_REFINERY')[0]?.collectorMax).toBe(2400);
  });

  it('a level-1 refinery is full at twelve hours and makes nothing more', () => {
    expect(stock(settleBaseAt(econ(), T0 + 12 * H))).toBe(2400);
    expect(stock(settleBaseAt(econ(), T0 + 13 * H))).toBe(2400);
  });
});

describe('collectors stop after 24 hours without a collect (owner 2026-12-09)', () => {
  it('starts the clock on a new base', () => {
    expect(starterBase(T0).econ.collectedAt).toBe(T0);
    expect(PRODUCTION_STOP_MS).toBe(24 * H);
  });

  // A raid at hour 20 emptied the refinery; nobody has collected since hour 0.
  const raided = econ({ settledAt: T0 + 20 * H, collectedAt: T0 });

  it('production stops 24 hours after the last collect and the stock stays', () => {
    expect(stock(settleBaseAt(raided, T0 + 22 * H))).toBe(400);
    expect(stock(settleBaseAt(raided, T0 + 30 * H))).toBe(800);
    expect(productionStopsAt(raided)).toBe(T0 + 24 * H);
  });

  it('settling in steps across the stop gives the same base as settling once', () => {
    const big = raided;
    let s = big;
    for (let i = 21; i <= 40; i++) s = settleBaseAt(s, T0 + i * H);
    expect(s).toEqual(settleBaseAt(big, T0 + 40 * H));
  });

  it('a collect restarts the clock from that moment, even when storage is full', () => {
    const full = settleBaseAt(econ({ resources: { ALLOY: 1e9, CRYSTAL: 0, DEUTERIUM: 0 } }), T0 + 30 * H);
    const after = collect(full, 'm1');
    expect(after.collectedAt).toBe(T0 + 30 * H);
    expect(productionStopsAt(after)).toBe(T0 + 54 * H);
  });

  it('collecting something that is not a collector does not restart the clock', () => {
    const s = settleBaseAt(econ(), T0 + 30 * H);
    expect(collect(s, 'gs').collectedAt).toBe(T0);
  });

  it('an upgrade that lands after the stop makes nothing', () => {
    const s = settleBaseAt(econ({ buildings: [...econ().buildings, { id: 'm2', type: 'ALLOY_REFINERY', level: 1, upgradeEndsAt: T0 + 25 * H }] }), T0 + 30 * H);
    expect(stockOf(s.buildings.find((b) => b.id === 'm2')!)).toBe(0);
  });

  it('START_PRODUCTION restarts every collector without collecting', () => {
    const doc = starterBase(T0);
    const later = T0 + 30 * H;
    const settled: BaseDoc = { ...doc, econ: settleBaseAt(doc.econ, later) };
    const r = applyCommand(settled, { kind: 'START_PRODUCTION' }, later);
    if (!r.ok) throw new Error(r.code);
    expect(r.doc.econ.collectedAt).toBe(later);
    expect(r.doc.econ.resources).toEqual(settled.econ.resources);
    expect(r.doc.econ.buildings).toEqual(settled.econ.buildings);
  });

  it('a base saved before the clock existed counts from its last settle', () => {
    const { collectedAt: _, ...legacy } = raided;
    expect(productionStopsAt(legacy)).toBe(T0 + 44 * H);
    const s = settleBaseAt(legacy, T0 + 30 * H);
    expect(s.collectedAt).toBe(T0 + 20 * H);
    expect(stock(s)).toBe(2000);
  });
});

describe('the Deuterium Storage opens at KM 4 (owner 2026-12-09)', () => {
  it('KM 4 holds 3 000, KM 5 6 000, KM 6 10 000, then the old ladder from 17 500', () => {
    const ladder = levelsOf('DEUTERIUM_STORAGE');
    expect(ladder.map((l) => [l.level, l.km, l.storage?.DEUTERIUM])).toEqual([
      [1, 4, 3000], [2, 5, 6000], [3, 6, 10_000], [4, 7, 17_500], [5, 8, 40_000], [6, 8, 75_000], [7, 9, 140_000], [8, 9, 180_000],
    ]);
    for (let i = 1; i < ladder.length; i++) {
      expect(ladder[i]!.cost).toBeGreaterThan(ladder[i - 1]!.cost);
      expect(ladder[i]!.seconds).toBeGreaterThan(ladder[i - 1]!.seconds);
      expect(ladder[i]!.hp).toBeGreaterThanOrEqual(ladder[i - 1]!.hp ?? 0);
    }
    for (const l of ladder) expect(l.resource).toBe('CRYSTAL');
  });

  it('one may be built from KM 4', () => {
    expect([3, 4, 5, 6, 7, 10].map((km) => limitAt('DEUTERIUM_STORAGE', km))).toEqual([0, 1, 1, 1, 1, 1]);
  });
});
