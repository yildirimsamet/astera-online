import { describe, expect, it } from 'vitest';
import { collectorPerHour, collectorResource, settleDoc, starterBase, type BaseDoc, type StoredResource } from '@astera/rules/base2d';
import { baseViewSchema, type BaseViewWire } from '../src/api/v2Schemas.js';
import { baseStock, hudOf, layoutMoment, serverClock, busyIds, nextChange, timeLeft, treeNow } from '../src/v2base/hudModel.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * v2 STEP 4.3 (notebook §10.7, EN-21). The base HUD reads the base the server sent, settled on
 * the phone to the server's "now" each second: collectors fill, builders free up and the shield
 * runs down without a round trip; the next server answer replaces the guess.
 */
const T0 = Date.UTC(2026, 11, 2);
function view(doc: BaseDoc, extra: Partial<BaseViewWire> = {}): BaseViewWire {
  return baseViewSchema.parse({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'p1', version: 1, serverNow: T0, doc, ...extra });
}

describe('v2 base HUD', () => {
  // A new base holds fuel for its first flights (owner 2026-12-03: deuterium early), so all three stores show.
  it('shows the starter base: its stores with their caps, gems, one free builder, no shield', () => {
    const hud = hudOf(view(withStarterCollectors(starterBase(T0))), T0);
    expect(hud.resources.map((r) => r.id)).toEqual(['ALLOY', 'CRYSTAL', 'DEUTERIUM']);
    expect(hud.resources[0]).toMatchObject({ amount: 750 });
    expect(hud.resources[0]!.cap).toBeGreaterThan(0);
    expect(hud.gems).toBe(500);
    expect(hud.builders).toEqual({ idle: 1, total: 1 });
    expect(hud.shieldLeftMs).toBe(0);
    expect(hud.km).toBe(1);
  });

  it('counts a research from the moment it ends, as the server does, before the next answer (review 2026-12-24)', () => {
    const doc: BaseDoc = { ...starterBase(T0), tree: { WIDE_HOLD: 1 }, researching: { node: 'WIDE_HOLD', toLevel: 2, endsAt: T0 + 60_000 } };
    expect(treeNow(view(doc), T0 + 59_000)?.WIDE_HOLD).toBe(1);
    expect(treeNow(view(doc), T0 + 60_000)?.WIDE_HOLD).toBe(2);
  });

  it('gives the shell’s one top bar its stores: the same bar on the galaxy and on the base (K5)', () => {
    const stock = baseStock(hudOf(view(withStarterCollectors(starterBase(T0))), T0));
    expect(Object.keys(stock)).toEqual(['alloy', 'crystal', 'deuterium']);
    expect(stock.alloy.value).toBe(750);
    expect(stock.alloy.cap).toBeGreaterThan(0);
    expect(baseStock({ ...hudOf(view(withStarterCollectors(starterBase(T0))), T0), resources: [] }).deuterium).toEqual({ value: 0, cap: 0 });
  });

  it('reads each store\'s hourly rate from the collectors that are working, so the bar can show "+N" (owner 2026-12-06)', () => {
    const doc = withStarterCollectors(starterBase(T0));
    const hud = hudOf(view(doc), T0);
    const expected = (id: StoredResource) => doc.econ.buildings
      .filter((b) => collectorResource(b.type) === id && b.upgradeEndsAt === undefined)
      .reduce((sum, b) => sum + collectorPerHour(b.type, b.level, doc.econ.tech), 0);
    for (const r of hud.resources) expect(r.perHour, r.id).toBe(expected(r.id));
    expect(hud.resources.some((r) => r.perHour > 0)).toBe(true);
    expect(baseStock(hud).alloy.perHour).toBe(hud.resources.find((r) => r.id === 'ALLOY')!.perHour);
  });

  it('while the comeback boost lasts, the rate is the raised one the base really makes, and its time left runs down (audit 2026-12-24, B3)', () => {
    const doc = withStarterCollectors(starterBase(T0));
    const boosted: BaseDoc = { ...doc, econ: { ...doc.econ, boostUntil: T0 + 30 * 60_000 } };
    const rate = (d: BaseDoc, at: number) => hudOf(view(d), at).resources.find((r) => r.id === 'ALLOY')!.perHour;
    expect(rate(boosted, T0)).toBe(Math.round(rate(doc, T0) * 1.1));
    expect(rate(boosted, T0 + 30 * 60_000)).toBe(rate(doc, T0));
    expect(hudOf(view(boosted), T0 + 10 * 60_000).boostLeftMs).toBe(20 * 60_000);
    expect(hudOf(view(boosted), T0 + 31 * 60_000).boostLeftMs).toBe(0);
    expect(hudOf(view(doc), T0).boostLeftMs).toBe(0);
  });

  it('a collector being upgraded makes nothing, so it leaves the rate', () => {
    const doc = withStarterCollectors(starterBase(T0));
    const collector = doc.econ.buildings.find((b) => collectorResource(b.type) === 'ALLOY' && b.level > 0)!;
    const upgrading: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.id === collector.id ? { ...b, upgradeEndsAt: T0 + 60_000 } : b)) } };
    const before = hudOf(view(doc), T0).resources.find((r) => r.id === 'ALLOY')!.perHour;
    const during = hudOf(view(upgrading), T0).resources.find((r) => r.id === 'ALLOY')!.perHour;
    expect(during).toBe(before - collectorPerHour(collector.type, collector.level, doc.econ.tech));
  });

  it('a resource the base can neither hold nor has stays out of the bar until its storage stands', () => {
    const doc = withStarterCollectors(starterBase(T0));
    const tank: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, { id: 'dt', type: 'DEUTERIUM_STORAGE', level: 1 }] } };
    expect(hudOf(view(tank), T0).resources.map((r) => r.id)).toEqual(['ALLOY', 'CRYSTAL', 'DEUTERIUM']);
    const looted: BaseDoc = { ...doc, econ: { ...doc.econ, resources: { ...doc.econ.resources, DEUTERIUM: 3 } } };
    expect(hudOf(view(looted), T0).resources.map((r) => r.id)).toContain('DEUTERIUM');
  });

  it('counts a builder busy while an upgrade runs, and free again once its time has passed', () => {
    const doc = withStarterCollectors(starterBase(T0));
    const busy: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'ALLOY_REFINERY' ? { ...b, upgradeEndsAt: T0 + 60_000 } : b)) } };
    expect(hudOf(view(busy), T0).builders).toEqual({ idle: 0, total: 1 });
    expect(hudOf(view(busy), T0 + 61_000).builders).toEqual({ idle: 1, total: 1 });
  });

  it('runs the shield down to zero, never below', () => {
    const v = view(withStarterCollectors(starterBase(T0)), { shieldUntil: new Date(T0 + 3_600_000).toISOString() });
    expect(hudOf(v, T0).shieldLeftMs).toBe(3_600_000);
    expect(hudOf(v, T0 + 3_000_000).shieldLeftMs).toBe(600_000);
    expect(hudOf(v, T0 + 4_000_000).shieldLeftMs).toBe(0);
  });

  it('maps the phone clock onto the server clock from the moment the answer arrived', () => {
    const clock = serverClock(T0, 1_000);
    expect(clock(1_000)).toBe(T0);
    expect(clock(6_000)).toBe(T0 + 5_000);
  });

  it('moves the drawn base only when an upgrade or clearing finishes, not every second', () => {
    const doc = withStarterCollectors(starterBase(T0));
    const busy: BaseDoc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => (b.type === 'ALLOY_REFINERY' ? { ...b, upgradeEndsAt: T0 + 60_000 } : b)),
      otherJobs: [{ id: 'o1', endsAt: T0 + 30_000 }] } };
    expect(layoutMoment(busy, T0 + 10_000)).toBe(T0);
    expect(layoutMoment(busy, T0 + 20_000)).toBe(T0);
    expect(layoutMoment(busy, T0 + 31_000)).toBe(T0 + 30_000);
    expect(layoutMoment(busy, T0 + 90_000)).toBe(T0 + 60_000);
  });
});

describe('v2 busy sites', () => {
  it('names the buildings being upgraded and the debris being cleared, until their clocks run out', () => {
    const d = settleDoc(withStarterCollectors(starterBase(Date.UTC(2026, 11, 2))), Date.UTC(2026, 11, 2));
    const now = d.econ.settledAt;
    const doc = { ...d,
      econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, upgradeEndsAt: now + 10_000 } : b)) },
      obstacles: d.obstacles.map((o, i) => (i === 0 ? { ...o, clearEndsAt: now + 5_000 } : o)) };
    expect([...busyIds(doc, now)].sort()).toEqual(['cc', d.obstacles[0]!.id].sort());
    expect([...busyIds(doc, now + 6_000)]).toEqual(['cc']);
    expect(busyIds(doc, now + 20_000).size).toBe(0);
  });
});


describe('v2 timers end on time', () => {
  it('a running timer never reads zero: the last part-second still counts as a second', () => {
    expect(timeLeft(800)).toBe(1000);
    expect(timeLeft(1000)).toBe(1000);
    expect(timeLeft(1001)).toBe(2000);
    expect(timeLeft(0)).toBe(0);
    expect(timeLeft(-50)).toBe(0);
  });

  it('wakes the clock at the next job end (upgrade, other job or clearing), not at the next whole second', () => {
    const d = settleDoc(withStarterCollectors(starterBase(T0)), T0);
    const now = d.econ.settledAt;
    expect(nextChange(d, now)).toBeNull();
    const doc: BaseDoc = { ...d,
      econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, upgradeEndsAt: now + 10_400 } : b)), otherJobs: [{ id: 'o1', endsAt: now + 30_000 }] },
      obstacles: d.obstacles.map((o, i) => (i === 0 ? { ...o, clearEndsAt: now + 5_250 } : o)) };
    expect(nextChange(doc, now)).toBe(now + 5_250);
    expect(nextChange(doc, now + 5_250)).toBe(now + 10_400);
    expect(nextChange(doc, now + 10_400)).toBe(now + 30_000);
    expect(nextChange(doc, now + 30_000)).toBeNull();
  });
});
