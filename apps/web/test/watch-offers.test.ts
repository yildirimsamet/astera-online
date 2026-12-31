import { describe, expect, it } from 'vitest';
import { AD_QUEUE_SPEEDUP_MIN_REMAINING_MS, AD_QUEUE_SPEEDUP_MS } from '@astera/rules';
import { settleDoc, starterBase, storageCapacity, type BaseDoc } from '@astera/rules/base2d';
import type { AdStatus } from '../src/api/adSchemas.js';
import { adJob, watchOffers } from '../src/ui/watchOffers.js';
import { withStarterCollectors } from './starterCollectors';

/** WHAT AN AD WOULD PAY RIGHT NOW (owner 2026-12-31), read once for the shelf on the rewards page and for its key on the HUD. */
const T0 = Date.parse('2026-12-31T12:00:00.000Z');
const MIN = 60_000;
type Entry = AdStatus['placements'][number];
const entry = (id: string, over: Partial<Entry> = {}): Entry => ({ id, available: true, reason: null, retryAt: null, remainingToday: 2, lastWatchedAt: null, ...over });
const ads = (...placements: Entry[]): AdStatus => ({ enabled: true, adUnitId: 'x', limits: { perHour: 3, perDay: 10, minGapSeconds: 30 }, account: null, placements });
const ALL = [entry('v2.shop_gems'), entry('v2.collector_boost'), entry('v2.queue_speedup')];
/** Two hours in: the collectors have made something, the stores have room. */
const base = (): BaseDoc => { const doc = settleDoc(withStarterCollectors(starterBase(T0 - 120 * MIN)), T0); return { ...doc, econ: { ...doc.econ, resources: { ALLOY: 100, CRYSTAL: 100, DEUTERIUM: 0 } } }; };
const building = (doc: BaseDoc, id: string, endsAt: number): BaseDoc => ({ ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => b.id === id ? { ...b, upgradeEndsAt: endsAt } : b) } });

describe('the job an ad takes half an hour off', () => {
  it('is none while nothing is being worked on, or while a job is in its last minute', () => {
    expect(adJob(base(), T0)).toBeNull();
    expect(adJob(building(base(), 'ref1', T0 + AD_QUEUE_SPEEDUP_MIN_REMAINING_MS), T0)).toBeNull();
  });
  it('is the one that ends soonest among those the whole half hour comes off', () => {
    const doc = { ...building(building(base(), 'ref1', T0 + 10 * MIN), 'ext1', T0 + 300 * MIN), researching: { ship: 'SNIPER', toLevel: 2, endsAt: T0 + 45 * MIN } } as const satisfies BaseDoc;
    expect(adJob(doc, T0)).toMatchObject({ target: { targetKind: 'research' }, endsAt: T0 + 45 * MIN });
  });
  it('is the longest when none has the whole half hour left', () => {
    expect(AD_QUEUE_SPEEDUP_MS).toBe(30 * MIN);
    const doc = building(building(base(), 'ref1', T0 + 10 * MIN), 'ext1', T0 + 20 * MIN);
    expect(adJob(doc, T0)).toMatchObject({ target: { targetKind: 'building', buildingId: 'ext1' }, type: 'CRYSTAL_EXTRACTOR' });
  });
});

describe('what the ads offer', () => {
  it('counts what can be watched now and pays something: gems always, an hour of output, a running job', () => {
    expect(watchOffers(ads(...ALL), base(), T0)).toMatchObject({ gems: true, job: null, open: 2, spent: false });
    const busy = watchOffers(ads(...ALL), building(base(), 'ref1', T0 + 60 * MIN), T0);
    expect(busy.open).toBe(3);
    expect(busy.hour!.CRYSTAL).toBeGreaterThan(0);
  });
  it('offers no hour of output into full stores, and only the gems before the base is read', () => {
    const doc = base();
    const cap = storageCapacity(doc.econ);
    const full = { ...doc, econ: { ...doc.econ, resources: { ALLOY: cap.ALLOY, CRYSTAL: cap.CRYSTAL, DEUTERIUM: cap.DEUTERIUM } } };
    expect(watchOffers(ads(...ALL), full, T0)).toMatchObject({ gems: true, hour: null, open: 1 });
    expect(watchOffers(ads(...ALL), null, T0)).toMatchObject({ gems: true, hour: null, job: null, open: 1 });
  });
  it('keeps its place through a short wait with nothing counted, and is spent only when the day is', () => {
    const wait = { available: false, reason: 'HOURLY_CAP', retryAt: '2026-12-31T12:40:00.000Z' } as const;
    expect(watchOffers(ads(...ALL.map((e) => ({ ...e, ...wait }))), base(), T0)).toMatchObject({ gems: true, open: 0, spent: false });
    const gone = { available: false, reason: 'PLACEMENT_DAILY_CAP', remainingToday: 0, retryAt: '2027-01-01T12:00:00.000Z' } as const;
    expect(watchOffers(ads(...ALL.map((e) => ({ ...e, ...gone }))), base(), T0)).toMatchObject({ gems: true, open: 0, spent: true });
    // The gems are spent and an hour of output is not: there is still something to come for.
    expect(watchOffers(ads({ ...ALL[0]!, ...gone }, ALL[1]!, ALL[2]!), base(), T0)).toMatchObject({ open: 1, spent: false });
  });
  it('is nothing where the server offers no ads', () => {
    for (const status of [undefined, { ...ads(...ALL), enabled: false }, ads()]) {
      expect(watchOffers(status, base(), T0)).toEqual({ gems: false, hour: null, job: null, open: 0, spent: true });
    }
  });
});
