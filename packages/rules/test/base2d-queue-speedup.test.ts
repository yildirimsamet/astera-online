import { describe, expect, it } from 'vitest';
import {
  buyDock,
  finishModuleNow,
  finishNow,
  finishResearchNow,
  queueRemainingMs,
  reduceQueueTime,
  starterBase,
  type BaseDoc,
} from '../src/base2d/index.js';

const T0 = Date.UTC(2026, 11, 18, 0, 0, 0);
const MIN = 60_000;

function docWithRunningBuilding(): BaseDoc {
  const base = starterBase(T0);
  const cc = base.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!;
  return {
    ...base,
    econ: {
      ...base.econ,
      buildings: base.econ.buildings.map((b) => (b.id === cc.id ? { ...b, upgradeEndsAt: T0 + 45 * MIN } : b)),
    },
  };
}

describe('v2 queue speedup (AdMob rewarded reduction)', () => {
  it('reduces a running building upgrade by 30 min without finishing when > 30 min remain', () => {
    const doc = docWithRunningBuilding();
    const ccId = doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!.id;
    expect(queueRemainingMs(doc, { kind: 'building', buildingId: ccId }, T0)).toBe(45 * MIN);

    const res = reduceQueueTime(doc, { kind: 'building', buildingId: ccId }, 30 * MIN, T0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.finished).toBe(false);
    expect(res.reducedMs).toBe(30 * MIN);
    const after = res.doc.econ.buildings.find((b) => b.id === ccId)!;
    expect(after.upgradeEndsAt).toBe(T0 + 15 * MIN);
  });

  it('finishes a running building upgrade immediately when <= 30 min remain', () => {
    const doc = docWithRunningBuilding();
    const ccId = doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!.id;
    const beforeLevel = doc.econ.buildings.find((b) => b.id === ccId)!.level;

    const res = reduceQueueTime(doc, { kind: 'building', buildingId: ccId }, 30 * MIN, T0 + 25 * MIN);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.finished).toBe(true);
    expect(res.reducedMs).toBe(20 * MIN);
    const after = res.doc.econ.buildings.find((b) => b.id === ccId)!;
    expect(after.level).toBe(beforeLevel + 1);
    expect(after.upgradeEndsAt).toBeUndefined();
  });

  it('returns NOT_ACTIVE if a building upgrade already finished before the ad settled', () => {
    const doc = docWithRunningBuilding();
    const ccId = doc.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!.id;
    expect(queueRemainingMs(doc, { kind: 'building', buildingId: ccId }, T0 + 50 * MIN)).toBe(0);
    expect(reduceQueueTime(doc, { kind: 'building', buildingId: ccId }, 30 * MIN, T0 + 50 * MIN)).toEqual({
      ok: false, code: 'NOT_ACTIVE',
    });
  });

  it('reduces and finishes active research (ship or tree node)', () => {
    const base = starterBase(T0);
    const doc: BaseDoc = {
      ...base,
      researching: { node: 'HULL_ARMOR', toLevel: 1, endsAt: T0 + 40 * MIN },
    };
    const r1 = reduceQueueTime(doc, { kind: 'research' }, 30 * MIN, T0);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.finished).toBe(false);
    expect(r1.doc.researching?.endsAt).toBe(T0 + 10 * MIN);

    const r2 = reduceQueueTime(r1.doc, { kind: 'research' }, 30 * MIN, T0);
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.finished).toBe(true);
    expect(r2.doc.researching).toBeNull();
    expect(r2.doc.tree?.HULL_ARMOR).toBe(1);
    expect(r2.doc.econ.tech?.HULL_ARMOR).toBe(1);
  });

  it('reduces and finishes active module workshop upgrades', () => {
    const base = starterBase(T0);
    const doc: BaseDoc = {
      ...base,
      econ: {
        ...base.econ,
        buildings: [...base.econ.buildings, { id: 'mw1', type: 'MODULE_WORKSHOP', level: 1 }],
      },
      moduleQueue: { module: 'POWER_CORE', toLevel: 2, endsAt: T0 + 20 * MIN },
    };
    const res = reduceQueueTime(doc, { kind: 'module' }, 30 * MIN, T0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.finished).toBe(true);
    expect(res.doc.moduleQueue).toBeNull();
    expect(res.doc.modules?.POWER_CORE).toBe(2);
  });

  it('blocks every gem spend when the account is in negative gem debt after a refund', () => {
    const base = docWithRunningBuilding();
    const indebted: BaseDoc = {
      ...base,
      econ: { ...base.econ, gems: -300 },
      researching: { node: 'HULL_ARMOR', toLevel: 1, endsAt: T0 + 40 * MIN },
      moduleQueue: { module: 'POWER_CORE', toLevel: 2, endsAt: T0 + 20 * MIN },
    };
    const ccId = indebted.econ.buildings.find((b) => b.type === 'COMMAND_CENTER')!.id;
    expect(finishNow(indebted.econ, ccId, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH_GEMS' });
    expect(buyDock(indebted, 9, 4, T0)).toMatchObject({ ok: false, code: 'NOT_ENOUGH_GEMS' });
    expect(finishResearchNow(indebted, T0)).toMatchObject({ ok: false, code: 'NOT_ENOUGH_GEMS' });
    expect(finishModuleNow(indebted, T0)).toMatchObject({ ok: false, code: 'NOT_ENOUGH_GEMS' });
  });
});
