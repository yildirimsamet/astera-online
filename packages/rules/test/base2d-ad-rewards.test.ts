import { describe, expect, it } from 'vitest';
import { AD_COMEBACK_SHARE, AD_LOOT_SHARE, AD_PLACEMENTS } from '../src/ads.js';
import {
  collectorHour,
  collectorPerHour,
  comebackBonus,
  extraLoot,
  settleDoc,
  starterBase,
  storageCapacity,
  type BaseDoc,
} from '../src/base2d/index.js';
import { withStarterCollectors } from './fixtures/starterCollectors.js';

const T0 = Date.UTC(2026, 11, 19, 0, 0, 0);
const zero = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: 0 };

/** Owner 2026-12-19: the two new watch-to-earn placements and their daily caps. */
describe('the new rewarded placements', () => {
  it('collector boost twice a day, a raid\'s extra loot five times a day', () => {
    expect(AD_PLACEMENTS['v2.collector_boost']).toMatchObject({ perDay: 2, testOnly: false });
    expect(AD_PLACEMENTS['v2.comeback_bonus']).toMatchObject({ perDay: 5, testOnly: false });
    expect(AD_COMEBACK_SHARE).toBe(0.25);
    expect(AD_LOOT_SHARE).toBe(0.15);
  });
});

/** Owner 2026-12-19: "1 saatlik üretim şimdi" — each collector's hour of output, into storage. */
describe('collector hour', () => {
  it('adds one hour of every working collector to storage', () => {
    const start = withStarterCollectors(starterBase(T0));
    const doc: BaseDoc = { ...start, econ: { ...start.econ, resources: zero } };   // the 2 500 starting crystal fills CC 1's store
    const out = collectorHour(doc, T0);
    const perHour = (type: 'ALLOY_REFINERY' | 'CRYSTAL_EXTRACTOR') => doc.econ.buildings
      .filter((b) => b.type === type).reduce((sum, b) => sum + collectorPerHour(b.type, b.level), 0);
    expect(out.gained.ALLOY).toBe(perHour('ALLOY_REFINERY'));
    expect(out.gained.CRYSTAL).toBe(perHour('CRYSTAL_EXTRACTOR'));
    expect(out.gained.ALLOY).toBeGreaterThan(0);
    expect(out.doc.econ.resources.ALLOY).toBe(doc.econ.resources.ALLOY + out.gained.ALLOY);
    expect(out.doc.econ.resources.CRYSTAL).toBe(doc.econ.resources.CRYSTAL + out.gained.CRYSTAL);
  });

  it('stops at what storage holds', () => {
    const base = withStarterCollectors(starterBase(T0));
    const cap = storageCapacity(base.econ);
    const doc: BaseDoc = { ...base, econ: { ...base.econ, resources: { ...base.econ.resources, ALLOY: cap.ALLOY - 3 } } };
    const out = collectorHour(doc, T0);
    expect(out.gained.ALLOY).toBe(3);
    expect(out.doc.econ.resources.ALLOY).toBe(cap.ALLOY);
  });

  it('a collector being upgraded makes nothing', () => {
    const base = withStarterCollectors(starterBase(T0));
    const doc: BaseDoc = { ...base, econ: { ...base.econ, buildings: base.econ.buildings.map((b) => b.type === 'ALLOY_REFINERY' ? { ...b, upgradeEndsAt: T0 + 3_600_000 } : b) } };
    expect(collectorHour(doc, T0).gained.ALLOY).toBe(0);
  });

  it('leaves the collectors, their stock and the production clock as they were', () => {
    const doc = settleDoc(withStarterCollectors(starterBase(T0)), T0 + 600_000);
    const out = collectorHour(doc, T0 + 600_000);
    expect(out.doc.econ.buildings).toEqual(doc.econ.buildings);
    expect(out.doc.econ.collectedAt).toBe(doc.econ.collectedAt);
  });
});

/**
 * Owner 2026-12-19: a commander robbed of more than they won in the last day gets +25 % of a won
 * raid's loot from the system, never past that net loss (bonuses already paid count as won).
 */
describe('comeback bonus', () => {
  it('pays a quarter of the loot while the net loss allows', () => {
    expect(comebackBonus({ loot: { ALLOY: 4000, CRYSTAL: 2000, DEUTERIUM: 0 }, stolen: { ALLOY: 20000, CRYSTAL: 20000, DEUTERIUM: 0 }, won: zero, paid: zero }))
      .toEqual({ ALLOY: 1000, CRYSTAL: 500, DEUTERIUM: 0 });
  });

  it('never pays past the net loss, the loot just won and earlier bonuses included', () => {
    expect(comebackBonus({ loot: { ALLOY: 8000, CRYSTAL: 0, DEUTERIUM: 0 }, stolen: { ALLOY: 10000, CRYSTAL: 0, DEUTERIUM: 0 }, won: { ALLOY: 9000, CRYSTAL: 0, DEUTERIUM: 0 }, paid: { ALLOY: 400, CRYSTAL: 0, DEUTERIUM: 0 } }))
      .toEqual({ ALLOY: 600, CRYSTAL: 0, DEUTERIUM: 0 });
  });

  it('pays nothing to a commander who won as much as they lost', () => {
    expect(comebackBonus({ loot: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 50 }, stolen: { ALLOY: 3000, CRYSTAL: 0, DEUTERIUM: 0 }, won: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 50 }, paid: zero }))
      .toEqual(zero);
  });

  it('rounds down', () => {
    expect(comebackBonus({ loot: { ALLOY: 7, CRYSTAL: 0, DEUTERIUM: 0 }, stolen: { ALLOY: 100, CRYSTAL: 0, DEUTERIUM: 0 }, won: zero, paid: zero }).ALLOY).toBe(1);
  });
});

/** Owner 2026-12-31: every raid that brings loot home may earn 15 % more of it for a watched ad; the robbed keep their larger bonus. */
describe('extra loot', () => {
  const rich = { ALLOY: 1e9, CRYSTAL: 1e9, DEUTERIUM: 1e9 };
  it('is 15 % of what was won, rounded down', () => {
    expect(extraLoot({ loot: { ALLOY: 4000, CRYSTAL: 2005, DEUTERIUM: 7 }, comeback: zero, room: rich })).toEqual({ ALLOY: 600, CRYSTAL: 300, DEUTERIUM: 1 });
  });

  it('is the comeback bonus wherever that one is larger', () => {
    expect(extraLoot({ loot: { ALLOY: 4000, CRYSTAL: 4000, DEUTERIUM: 0 }, comeback: { ALLOY: 1000, CRYSTAL: 100, DEUTERIUM: 0 }, room: rich })).toEqual({ ALLOY: 1000, CRYSTAL: 600, DEUTERIUM: 0 });
  });

  it('never promises more than the stores can take', () => {
    expect(extraLoot({ loot: { ALLOY: 4000, CRYSTAL: 4000, DEUTERIUM: 0 }, comeback: zero, room: { ALLOY: 50, CRYSTAL: -200, DEUTERIUM: 0 } })).toEqual({ ALLOY: 50, CRYSTAL: 0, DEUTERIUM: 0 });
  });
});
