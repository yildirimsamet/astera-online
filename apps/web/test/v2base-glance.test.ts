import { describe, expect, it } from 'vitest';
import { armyCapacity, collectorResource, levelsOf, settleDoc, starterBase, storageCapacity, type BaseDoc } from '@astera/rules/base2d';
import { jobsOf, suggestionsOf } from '../src/v2base/buildersModel.js';
import { machinesOf } from '../src/v2base/machines.js';
import { collectableIds, resourceView } from '../src/v2base/resourceModel.js';
import { boostedIds, marksOf, type SiteMark } from '../src/v2base/siteModel.js';
import { shopNews } from '../src/v2base/shopModel.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * THE BASE AT A GLANCE (docs/v2-ux-karsilastirma-2026-12-03.md, rows 2–13; owner 2026-12-03: "üs'üm bir
 * bakışta ne durumda"). One mark a building, by what matters most there now; the builders' list; a
 * resource's whole story.
 */
const T0 = Date.UTC(2026, 11, 3);
const HOUR = 3_600_000;
const base = (): BaseDoc => settleDoc(withStarterCollectors(starterBase(T0)), T0);
const max = levelsOf('ALLOY_REFINERY')[0]!.collectorMax!;
const withBuilding = (d: BaseDoc, id: string, over: Record<string, unknown>): BaseDoc => ({ ...d, econ: { ...d.econ, buildings: d.econ.buildings.map((b) => (b.id === id ? { ...b, ...over } : b)) } });
const markOf = (d: BaseDoc, id: string, now = T0): SiteMark | undefined => marksOf(d, machinesOf(d, now), now).find((m) => m.id === id)?.mark;

describe('v2 marks over the roofs', () => {
  it('a collector offers its stock with how full it is, and says when it is full', () => {
    const d = base();
    expect(markOf(withBuilding(d, 'ref1', { stockUnits: 0 }), 'ref1')).toBeUndefined();
    expect(markOf(withBuilding(d, 'ref1', { stockUnits: max * 0.5 * HOUR }), 'ref1')).toMatchObject({ kind: 'collect', resource: 'ALLOY', full: false });
    expect(markOf(withBuilding(d, 'ref1', { stockUnits: max * HOUR }), 'ref1')).toMatchObject({ kind: 'collect', full: true, fill: 1 });
  });

  it('with no room in the stores a collector with stock is blocked, not silent', () => {
    const d = withBuilding(base(), 'ref1', { stockUnits: max * 0.5 * HOUR });
    const full: BaseDoc = { ...d, econ: { ...d.econ, resources: { ...d.econ.resources, ALLOY: storageCapacity(d.econ).ALLOY } } };
    expect(markOf(full, 'ref1')).toEqual({ kind: 'blocked', resource: 'ALLOY' });
    expect(markOf({ ...full, econ: { ...full.econ, buildings: full.econ.buildings.map((b) => (b.id === 'ref1' ? { ...b, stockUnits: 0 } : b)) } }, 'ref1')).toBeUndefined();
  });

  it('a full storage says so', () => {
    const d = base();
    const st: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'st', type: 'ALLOY_STORAGE', level: 1 }] } };
    expect(markOf(st, 'st')).toBeUndefined();
    const cap = storageCapacity(st.econ).ALLOY;
    expect(markOf({ ...st, econ: { ...st.econ, resources: { ...st.econ.resources, ALLOY: cap } } }, 'st')).toEqual({ kind: 'full', resource: 'ALLOY' });
  });

  it('a site being raised and one being cleared show their clock', () => {
    const d = base();
    expect(markOf(withBuilding(d, 'ref1', { upgradeEndsAt: T0 + 30_000 }), 'ref1')).toMatchObject({ kind: 'job', what: 'UPGRADE', endsAt: T0 + 30_000 });
    const ob = d.obstacles[0]!;
    const clearing: BaseDoc = { ...d, obstacles: d.obstacles.map((o) => (o.id === ob.id ? { ...o, clearEndsAt: T0 + 9_000 } : o)) };
    expect(markOf(clearing, ob.id)).toMatchObject({ kind: 'job', what: 'CLEAR', endsAt: T0 + 9_000 });
  });

  it('an empty yard with room in the hangar is idle; a busy one shows its ship; a full hangar leaves it alone', () => {
    const empty = base();
    const start: BaseDoc = { ...empty, econ: { ...empty.econ, buildings: [...empty.econ.buildings, { id: 'yard', type: 'SHIPYARD', level: 1 }, { id: 'pad', type: 'FLEET_HANGAR', level: 1 }] } };
    const yard = 'yard';
    expect(armyCapacity(start.econ.buildings)).toBeGreaterThan(0);
    expect(markOf(start, yard)).toEqual({ kind: 'idle', what: 'SHIPYARD' });
    const training: BaseDoc = { ...start, training: [{ ship: 'SWARM', readyAt: T0 + 20_000, seconds: 20, paid: 0 }] };
    expect(markOf(training, yard)).toMatchObject({ kind: 'job', what: 'TRAIN', ship: 'SWARM', endsAt: T0 + 20_000 });
    const housed: BaseDoc = { ...start, army: Array.from({ length: 400 }, () => ({ ship: 'SWARM' as const, level: 1, hpLost: 0 })) };
    expect(markOf(housed, yard)).toBeUndefined();
  });

  it('a finished runway with no Commander Ship asks for one; one still rising, or one with its ship, does not (owner 2026-12-30)', () => {
    const d = base();
    const pad = (level: number, more = {}): BaseDoc => ({ ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'runway', type: 'COMMAND_PAD', level, ...more }] } });
    expect(markOf(pad(1), 'runway')).toEqual({ kind: 'choose' });
    expect(markOf(pad(0, { upgradeEndsAt: T0 + 30_000 }), 'runway')).toMatchObject({ kind: 'job' });
    expect(markOf({ ...pad(1), commander: { hull: 'HISAR', level: 1, xp: 0 } }, 'runway')).toBeUndefined();
  });
});

describe('v2 builders at a glance', () => {
  it('lists what is being worked on, the soonest done first, with its price to finish', () => {
    const d = withBuilding(withBuilding(base(), 'ref1', { upgradeEndsAt: T0 + 90_000 }), 'cc', { upgradeEndsAt: T0 + 30_000 });
    expect(jobsOf(d, T0).map((j) => [j.id, j.toLevel])).toEqual([['cc', 2], ['ref1', 2]]);
    expect(jobsOf(d, T0)[0]!.finishGems).toBeGreaterThan(0);
    expect(jobsOf(d, T0 + 60_000).map((j) => j.id)).toEqual(['ref1']);
  });

  it('suggests what can be raised, what the stores can pay for first, the same thing at the same level once', () => {
    // At Command Center 2, so the starter's collectors may rise (the Command Center itself waits for its base, 2026-12-15).
    const km2 = withBuilding(base(), 'cc', { level: 2 });
    const d: BaseDoc = { ...km2, econ: { ...km2.econ, resources: { ALLOY: 1_000, CRYSTAL: 1_000, DEUTERIUM: 0 } } };
    const list = suggestionsOf(d, T0);
    expect(list.length).toBeGreaterThan(0);
    const ready = list.map((s) => s.ready);
    expect(ready.lastIndexOf(true) === -1 || !ready.slice(0, ready.lastIndexOf(true)).includes(false)).toBe(true);
    const seen = list.map((s) => `${s.type}:${String(s.level)}`);
    expect(new Set(seen).size).toBe(seen.length);
    for (const s of list) expect(d.econ.buildings.filter((b) => b.type === s.type && b.level === s.level).length).toBe(s.count);
  });

  it('never suggests what the Command Center does not allow or what is already being raised', () => {
    const d = withBuilding(base(), 'ref1', { upgradeEndsAt: T0 + 90_000 });
    expect(suggestionsOf(d, T0).some((s) => s.id === 'ref1')).toBe(false);
  });

  it('suggests the Mortar in crystal and walls in crystal when alloy is short but crystal suffices (G6)', () => {
    const d = base();
    const withBoth: BaseDoc = {
      ...d,
      econ: {
        ...d.econ,
        resources: { ALLOY: 0, CRYSTAL: 30_000, DEUTERIUM: 0 },
        buildings: [
          ...d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 4 } : b)),
          { id: 'g1', type: 'MORTAR', level: 1 },
          { id: 'w1', type: 'ENERGY_WALL', level: 1 },
        ],
      },
      placed: { ...d.placed, g1: { x: 10, y: 10 }, w1: { x: 4, y: 4 } },
    };
    const list = suggestionsOf(withBoth, T0);
    expect(list.find((s) => s.type === 'MORTAR')).toMatchObject({ resource: 'CRYSTAL', ready: true });
    expect(list.find((s) => s.type === 'ENERGY_WALL')).toMatchObject({ resource: 'CRYSTAL', ready: true });
  });
});

describe('v2 a resource’s whole story', () => {
  it('held, room, made in an hour, waiting in the collectors, and when the stores will be full', () => {
    const d = withBuilding(base(), 'ref1', { stockUnits: 100 * HOUR });
    const v = resourceView(d, machinesOf(d, T0), 'ALLOY');
    expect(v.held).toBe(d.econ.resources.ALLOY);
    expect(v.cap).toBe(storageCapacity(d.econ).ALLOY);
    expect(v.perHour).toBe(levelsOf('ALLOY_REFINERY')[0]!.perHour! * d.econ.buildings.filter((b) => b.type === 'ALLOY_REFINERY').length);
    expect(v.waiting).toBeGreaterThanOrEqual(100);
    expect(v.fullInMs).toBeCloseTo(((v.cap - v.held) / v.perHour) * HOUR, -3);
    const raised = withBuilding(d, 'ref1', { upgradeEndsAt: T0 + 60_000 });
    expect(resourceView(raised, machinesOf(raised, T0), 'ALLOY').perHour).toBeLessThan(v.perHour);
  });

  it('while the comeback boost lasts, the rate is a tenth higher and the stores fill sooner, by as much as the boost really makes (audit 2026-12-24, B3)', () => {
    const d = base();
    const plain = resourceView(d, machinesOf(d, T0), 'ALLOY');
    const during = (left: number) => { const b = { ...d, econ: { ...d.econ, boostUntil: T0 + left } }; return resourceView(b, machinesOf(b, T0), 'ALLOY'); };
    expect(during(8 * HOUR).perHour).toBe(Math.round(1.1 * plain.perHour));
    // the boost outlasts the filling: a tenth faster; it ends first: the time it saved, off the plain time
    expect(during(1_000 * HOUR).fullInMs).toBeCloseTo(plain.fullInMs! / 1.1, 3);
    expect(plain.fullInMs!).toBeGreaterThan(HOUR);
    expect(during(HOUR / 2).fullInMs).toBeCloseTo(plain.fullInMs! - HOUR / 20, 3);
    expect(during(0)).toEqual(plain);
  });

  it('one press brings in every collector of that resource with something worth bringing', () => {
    const d = withBuilding(base(), 'ref1', { stockUnits: max * HOUR });
    expect(collectableIds(machinesOf(d, T0), 'ALLOY')).toContain('ref1');
    expect(collectableIds(machinesOf(d, T0), 'DEUTERIUM')).toEqual([]);
  });
});

describe('v2 the shop’s news', () => {
  it('counts what the Command Center lets the commander still put up, walls and docks aside', () => {
    const d = base();
    const n = shopNews(d);
    expect(n).toBeGreaterThan(0);
    const more: BaseDoc = { ...d, econ: { ...d.econ, buildings: [...d.econ.buildings, { id: 'x', type: 'BASTION', level: 1 }] } };
    expect(shopNews(more)).toBeLessThanOrEqual(n);
  });
});

describe('v2 the gears over a boosted collector (owner 2026-12-29)', () => {
  const start = settleDoc(withStarterCollectors(starterBase(T0)), T0);
  const boosted = (doc: BaseDoc, until: number): BaseDoc => ({ ...doc, econ: { ...doc.econ, boostUntil: until } });
  const collectors = start.econ.buildings.filter((b) => collectorResource(b.type)).map((b) => b.id);
  const idsAt = (doc: BaseDoc, now: number) => [...boostedIds(doc, machinesOf(doc, now), now)];

  it('turn over every working collector while the boost lasts, and over nothing else', () => {
    expect(collectors.length).toBeGreaterThan(0);
    expect(idsAt(boosted(start, T0 + HOUR), T0)).toEqual(collectors);
    expect(idsAt(boosted(start, T0), T0)).toEqual([]);
    expect(idsAt(start, T0)).toEqual([]);
  });

  it('never over a collector that makes nothing: one being upgraded, or all of them after a day with no collect', () => {
    const [first, ...rest] = collectors;
    const upgrading = { ...start, econ: { ...start.econ, buildings: start.econ.buildings.map((b) => (b.id === first ? { ...b, upgradeEndsAt: T0 + HOUR } : b)) } };
    expect(idsAt(boosted(upgrading, T0 + HOUR), T0)).toEqual(rest);
    const late = T0 + 25 * HOUR;
    expect(idsAt(settleDoc(boosted(start, late + HOUR), late), late)).toEqual([]);
  });
});
