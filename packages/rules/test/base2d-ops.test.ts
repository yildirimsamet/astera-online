import { describe, expect, it } from 'vitest';
import { applyCommand, collectorResource, settleDoc, starterBase, type BaseDoc } from '../src/base2d/index.js';

/**
 * v2 STEP 4.4 (notebook §10.7, EN-21). One command table for the base: the server applies it
 * under its row lock and the phone applies the same to show the result at once, so the two never
 * disagree on what a press does. Refusals come back as the codes the server sends.
 */
const T0 = Date.UTC(2026, 11, 2);
const base = (): BaseDoc => settleDoc(starterBase(T0), T0);
/** Rich enough for the Command Center's next level (1,000 alloy). */
const rich = (): BaseDoc => ({ ...base(), econ: { ...base().econ, resources: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 0 } } });

describe('base2d commands', () => {
  it('places a new thing and starts its first level', () => {
    const r = applyCommand(base(), { kind: 'PLACE', type: 'ALLOY_STORAGE', x: 9, y: 4 }, T0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      const placed = r.doc.econ.buildings.find((b) => b.type === 'ALLOY_STORAGE');
      expect(placed && r.doc.placed[placed.id]).toEqual({ x: 9, y: 4 });
    }
  });

  it('names the first layout problem of a bad place', () => {
    const r = applyCommand(base(), { kind: 'PLACE', type: 'ALLOY_STORAGE', x: 19, y: 19 }, T0);
    expect(r).toMatchObject({ ok: false, code: 'BAD_PLACE', params: { reason: 'OVERLAP' } });
  });

  it('moves, upgrades, finishes with gems and collects', () => {
    const moved = applyCommand(base(), { kind: 'MOVE', id: 'ref1', x: 9, y: 4 }, T0);
    expect(moved.ok && moved.doc.placed.ref1).toEqual({ x: 9, y: 4 });
    const up = applyCommand(rich(), { kind: 'UPGRADE', id: 'cc' }, T0);
    if (!up.ok) throw new Error(up.code);
    expect(up.doc.econ.buildings.find((b) => b.id === 'cc')?.upgradeEndsAt).toBeGreaterThan(T0);
    const done = applyCommand(up.doc, { kind: 'FINISH', id: 'cc' }, T0);
    expect(done.ok && done.doc.econ.buildings.find((b) => b.id === 'cc')?.level).toBe(2);
    const later = settleDoc(base(), T0 + 3_600_000);
    const got = applyCommand(later, { kind: 'COLLECT', id: 'ref1' }, T0 + 3_600_000);
    expect(got.ok && got.doc.econ.resources.ALLOY).toBeGreaterThan(later.econ.resources.ALLOY);
  });

  it('refuses with the rules codes: a busy builder, a missing item, too few gems', () => {
    const up = applyCommand(rich(), { kind: 'UPGRADE', id: 'cc' }, T0);
    if (!up.ok) throw new Error(up.code);
    expect(applyCommand(up.doc, { kind: 'CLEAR', id: up.doc.obstacles[0]!.id }, T0)).toMatchObject({ ok: false, code: 'NO_BUILDER' });
    expect(applyCommand(base(), { kind: 'UPGRADE', id: 'ref1' }, T0)).toMatchObject({ ok: false, code: 'KM_TOO_LOW' });
    expect(applyCommand(base(), { kind: 'CLEAR', id: 'nope' }, T0)).toMatchObject({ ok: false, code: 'NO_SUCH_ITEM' });
    const poor: BaseDoc = { ...base(), econ: { ...base().econ, gems: 0 } };
    expect(applyCommand(poor, { kind: 'BUY_DOCK', x: 9, y: 4 }, T0)).toMatchObject({ ok: false, code: 'NOT_ENOUGH_GEMS', params: { price: 250 } });
  });

  it('clears debris with a builder', () => {
    const doc = base();
    const target = doc.obstacles[0]!;
    const r = applyCommand(doc, { kind: 'CLEAR', id: target.id }, T0);
    expect(r.ok && r.doc.obstacles.find((o) => o.id === target.id)?.clearEndsAt).toBeGreaterThan(T0);
  });

  it('says what a collector makes, and nothing for any other building', () => {
    expect(collectorResource('ALLOY_REFINERY')).toBe('ALLOY');
    expect(collectorResource('CRYSTAL_EXTRACTOR')).toBe('CRYSTAL');
    expect(collectorResource('DEUTERIUM_DRILL')).toBe('DEUTERIUM');
    expect(collectorResource('ALLOY_STORAGE')).toBeUndefined();
  });
});
