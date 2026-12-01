import { describe, expect, it } from 'vitest';
import { commandCenterLevel, layoutOf, moveItem, placeNew, starterBase, validateLayout, type BaseDoc } from '../src/base2d/index.js';
import { createSiege } from '../src/siege2d/index.js';

/**
 * v2 STEP 3.1 (plan §3, §10.2f). The whole base is one document: the economy (`BaseState`), where
 * each thing stands, the obstacles, the army. The server keeps it as one row and runs these same
 * functions on it; the client runs them to predict (EN-21).
 */
const T0 = 1_000_000;
const NOW = T0 + 60_000;

describe('base2d document', () => {
  it('a new base is CoC\'s start: KM 1, one builder dock, a refinery and an extractor, 750/750, 500 gems, some debris', () => {
    const doc = starterBase(T0);
    expect(commandCenterLevel(doc.econ)).toBe(1);
    expect(doc.econ.buildings.map((b) => [b.type, b.level]).sort()).toEqual([
      ['ALLOY_REFINERY', 1], ['BUILDER_DOCK', 1], ['COMMAND_CENTER', 1], ['CRYSTAL_EXTRACTOR', 1]]);
    expect(doc.econ.resources).toEqual({ ALLOY: 750, CRYSTAL: 750, DEUTERIUM: 0 });
    expect(doc.econ.gems).toBe(500);
    expect(doc.econ.settledAt).toBe(T0);
    expect(doc.obstacles.length).toBeGreaterThanOrEqual(6);
    expect(doc.army).toEqual([]);
    expect(validateLayout(layoutOf(doc), 1)).toEqual({ ok: true });
  });

  it('its layout feeds the siege: buildings with their level, obstacles left out by the siege', () => {
    const doc = starterBase(T0);
    const layout = layoutOf(doc);
    expect(layout.find((i) => i.kind === 'BUILDING' && i.type === 'COMMAND_CENTER')).toMatchObject({ level: 1, x: 19, y: 19 });
    expect(layout.filter((i) => i.kind === 'OBSTACLE')).toHaveLength(doc.obstacles.length);
    expect(createSiege({ layout, seed: 1 }).buildings).toHaveLength(4);
  });

  it('places a new building where the layout allows, starting its construction with a builder', () => {
    const r = placeNew(starterBase(T0), 'BASTION', 10, 10, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const b = r.doc.econ.buildings.find((x) => x.type === 'BASTION')!;
    expect(b).toMatchObject({ level: 0, upgradeEndsAt: NOW + 5_000 });
    expect(r.doc.placed[b.id]).toEqual({ x: 10, y: 10 });
    expect(r.doc.econ.resources.ALLOY).toBe(500);
    expect(r.id).toBe(b.id);
  });

  it('refuses a place that breaks the layout, the KM limit, or the builder rule — and changes nothing', () => {
    const doc = starterBase(T0);
    expect(placeNew(doc, 'BASTION', 19, 19, NOW)).toMatchObject({ ok: false, code: 'BAD_PLACE' });
    expect(placeNew(doc, 'BASTION', 1, 1, NOW)).toMatchObject({ ok: false, code: 'BAD_PLACE' });
    expect(placeNew(doc, 'MORTAR', 10, 10, NOW)).toMatchObject({ ok: false, code: 'BAD_PLACE' });     // unlocks at KM 3
    expect(placeNew(doc, 'BUILDER_DOCK', 10, 10, NOW)).toMatchObject({ ok: false, code: 'BUY_WITH_GEMS' });
    const first = placeNew(doc, 'BASTION', 10, 10, NOW);
    if (!first.ok) throw new Error(first.code);
    expect(placeNew(first.doc, 'ALLOY_STORAGE', 30, 30, NOW)).toMatchObject({ ok: false, code: 'NO_BUILDER' });
    expect(doc).toEqual(starterBase(T0));
  });

  it('places a trap like a building: it costs, takes a builder slot only while it builds', () => {
    let doc: BaseDoc = starterBase(T0);
    doc = { ...doc, econ: { ...doc.econ, buildings: doc.econ.buildings.map((b) => b.type === 'COMMAND_CENTER' ? { ...b, level: 3 } : b), resources: { ALLOY: 5000, CRYSTAL: 750, DEUTERIUM: 0 } } };
    const r = placeNew(doc, 'PLASMA_MINE', 8, 30, NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const mine = r.doc.econ.buildings.find((b) => b.type === 'PLASMA_MINE')!;
    expect(mine.level).toBe(1);          // CoC level 1 bomb builds instantly
    expect(r.doc.econ.resources.ALLOY).toBe(4600);
    expect(layoutOf(r.doc).find((i) => i.id === mine.id)).toMatchObject({ kind: 'TRAP', type: 'PLASMA_MINE', level: 1, x: 8, y: 30 });
  });

  it('moves a placed thing when the new spot is free, refuses otherwise', () => {
    const doc = starterBase(T0);
    const refinery = doc.econ.buildings.find((b) => b.type === 'ALLOY_REFINERY')!;
    const moved = moveItem(doc, refinery.id, 9, 4);
    expect(moved.ok).toBe(true);
    if (moved.ok) expect(moved.doc.placed[refinery.id]).toEqual({ x: 9, y: 4 });
    expect(moveItem(doc, refinery.id, 5, 5)).toMatchObject({ ok: false, code: 'BAD_PLACE' });   // debris at 5,6
    expect(moveItem(doc, refinery.id, 19, 19)).toMatchObject({ ok: false, code: 'BAD_PLACE' });
    expect(moveItem(doc, 'nope', 5, 5)).toEqual({ ok: false, code: 'NO_SUCH_ITEM' });
  });

  it('gives every new thing its own id', () => {
    let doc: BaseDoc = starterBase(T0);
    doc = { ...doc, econ: { ...doc.econ, resources: { ALLOY: 100_000, CRYSTAL: 100_000, DEUTERIUM: 0 } } };
    const a = placeNew(doc, 'BASTION', 10, 10, NOW);
    if (!a.ok) throw new Error(a.code);
    const done = { ...a.doc, econ: { ...a.doc.econ } };
    const b = placeNew(done, 'ALLOY_STORAGE', 30, 30, NOW + 10_000);
    if (!b.ok) throw new Error(b.code);
    const ids = b.doc.econ.buildings.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
