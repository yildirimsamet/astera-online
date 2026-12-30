import { describe, expect, it } from 'vitest';
import { applyCommand, autoAttacks, ccBlockers, fleetAttacksAlone, collectorResource, layoutOf, settleDoc, starterBase, type BaseDoc } from '../src/base2d/index.js';

/**
 * v2 STEP 4.4 (notebook §10.7, EN-21). One command table for the base: the server applies it
 * under its row lock and the phone applies the same to show the result at once, so the two never
 * disagree on what a press does. Refusals come back as the codes the server sends.
 */
const T0 = Date.UTC(2026, 11, 2);
const base = (): BaseDoc => {
  const s = settleDoc(starterBase(T0), T0);
  return {
    ...s,
    econ: {
      ...s.econ,
      buildings: [...s.econ.buildings, { id: 'ref1', type: 'ALLOY_REFINERY', level: 1 }],
    },
    placed: { ...s.placed, ref1: { x: 24, y: 16 } },
  };
};
/** Rich enough for the Command Center's next level (1,000 alloy). */
/** With the rest of what Command Center 1 allows built, so the Command Center may rise (owner 2026-12-15). */
function built(doc: BaseDoc): BaseDoc {
  const rest = ccBlockers(doc.econ).flatMap((b) => Array.from({ length: b.missing }, (_, i) => ({ id: `${b.type}${String(i)}`, type: b.type, level: 1 })));
  return { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, ...rest] }, placed: { ...doc.placed, ...Object.fromEntries(rest.map((b, i) => [b.id, { x: 3 + i * 4, y: 34 }])) } };
}
const rich = (): BaseDoc => ({ ...base(), econ: { ...base().econ, resources: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 0 } } });

describe('base2d commands', () => {
  it('keeps the onboarding marks on the base so every device knows them: a mark only ever turns on', () => {
    const a = applyCommand(base(), { kind: 'TUTORIAL', marks: { collected: true } }, T0);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(a.doc.tutorial).toEqual({ collected: true });
    expect(a.doc.econ).toEqual(base().econ);
    const b = applyCommand(a.doc, { kind: 'TUTORIAL', marks: { practiced: true, collected: false } }, T0);
    expect(b.ok && b.doc.tutorial).toEqual({ collected: true, practiced: true });
  });

  /** Owner 2026-12-26: a fleet nobody commands within its ten minutes attacks on its own, unless its commander turned that off. */
  it('auto attack is on until it is turned off, and only that changes on the base', () => {
    expect(base()).not.toHaveProperty('autoAttack');
    expect(autoAttacks(base())).toBe(true);
    const off = applyCommand(base(), { kind: 'AUTO_ATTACK', on: false }, T0);
    if (!off.ok) throw new Error('refused');
    expect(autoAttacks(off.doc)).toBe(false);
    expect(off.doc).toEqual({ ...base(), autoAttack: false });
    expect(autoAttacks(settleDoc(off.doc, T0 + 86_400_000)), 'it stays as set').toBe(false);
    const on = applyCommand(off.doc, { kind: 'AUTO_ATTACK', on: true }, T0);
    expect(on.ok && autoAttacks(on.doc)).toBe(true);
  });

  /** Release rehearsal 2026-12-29: a launch writes the setting down, so a fleet out without one left before there was a switch. */
  it('a fleet already out attacks on its own only where the setting is written down', () => {
    expect(fleetAttacksAlone(base())).toBe(false);
    expect(fleetAttacksAlone({ autoAttack: false })).toBe(false);
    expect(fleetAttacksAlone({ autoAttack: true })).toBe(true);
  });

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
    const up = applyCommand(built(rich()), { kind: 'UPGRADE', id: 'cc' }, T0);
    if (!up.ok) throw new Error(up.code);
    expect(up.doc.econ.buildings.find((b) => b.id === 'cc')?.upgradeEndsAt).toBeGreaterThan(T0);
    const done = applyCommand(up.doc, { kind: 'FINISH', id: 'cc' }, T0);
    expect(done.ok && done.doc.econ.buildings.find((b) => b.id === 'cc')?.level).toBe(2);
    const later = settleDoc(base(), T0 + 3_600_000);
    const got = applyCommand(later, { kind: 'COLLECT', id: 'ref1' }, T0 + 3_600_000);
    expect(got.ok && got.doc.econ.resources.ALLOY).toBeGreaterThan(later.econ.resources.ALLOY);
  });

  // Owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum": a rectangle is put up, moved and laid out turned or not.
  it('places, moves and lays out a rectangle turned a quarter; a square one never keeps a turn', () => {
    const put = applyCommand(rich(), { kind: 'PLACE', type: 'FLEET_HANGAR', x: 9, y: 4, turned: true }, T0);
    if (!put.ok) throw new Error(put.code);
    const id = put.doc.econ.buildings.find((b) => b.type === 'FLEET_HANGAR')?.id ?? '';
    expect(put.doc.placed[id]).toEqual({ x: 9, y: 4, turned: true });
    expect(layoutOf(put.doc).find((i) => i.id === id)).toMatchObject({ kind: 'BUILDING', x: 9, y: 4, turned: true });
    const back = applyCommand(put.doc, { kind: 'MOVE', id, x: 9, y: 4 }, T0);
    expect(back.ok && back.doc.placed[id]).toEqual({ x: 9, y: 4 });
    expect(back.ok && layoutOf(back.doc).find((i) => i.id === id)).not.toHaveProperty('turned');
    const laid = applyCommand(back.ok ? back.doc : put.doc, { kind: 'LAYOUT', moves: [{ id, x: 9, y: 4, turned: true }] }, T0);
    expect(laid.ok && laid.doc.placed[id]).toEqual({ x: 9, y: 4, turned: true });
    expect(applyCommand(put.doc, { kind: 'MOVE', id, x: 9, y: 35 }, T0).ok).toBe(true);
    expect(applyCommand(put.doc, { kind: 'MOVE', id, x: 9, y: 36, turned: true }, T0))
      .toMatchObject({ ok: false, code: 'BAD_PLACE', params: { reason: 'OUT_OF_BOUNDS' } });
    const square = applyCommand(base(), { kind: 'MOVE', id: 'ref1', x: 9, y: 4, turned: true }, T0);
    expect(square.ok && square.doc.placed.ref1).toEqual({ x: 9, y: 4 });
  });

  it('refuses with the rules codes: a busy builder, a missing item, too few gems', () => {
    const up = applyCommand(built(rich()), { kind: 'UPGRADE', id: 'cc' }, T0);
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

  it('runs the army commands through the same table: train, cancel, and their refusals', () => {
    const r = rich();
    const doc: BaseDoc = { ...r, econ: { ...r.econ, buildings: [...r.econ.buildings,
      { id: 'sy', type: 'SHIPYARD', level: 1 }, { id: 'fh', type: 'FLEET_HANGAR', level: 1 }] } };
    const trained = applyCommand(doc, { kind: 'TRAIN', ship: 'SWARM', count: 2 }, T0);
    if (!trained.ok) throw new Error(trained.code);
    expect(trained.doc.training).toHaveLength(2);
    const cancelled = applyCommand(trained.doc, { kind: 'CANCEL_TRAIN', index: 1 }, T0);
    expect(cancelled.ok && cancelled.doc.training).toHaveLength(1);
    expect(applyCommand(doc, { kind: 'TRAIN', ship: 'EMP', count: 1 }, T0)).toMatchObject({ ok: false, code: 'LOCKED' });
    expect(applyCommand(doc, { kind: 'RESEARCH', ship: 'SWARM' }, T0)).toMatchObject({ ok: false, code: 'NO_LAB' });
    expect(applyCommand(doc, { kind: 'REPAIR' }, T0)).toMatchObject({ ok: false, code: 'NO_YARD' });
  });
});

describe('base2d wall row (comparison row 21)', () => {
  /** Command Center 2 and a row of three level-1 walls along x. */
  const walled = (alloy = 5000): BaseDoc => {
    const d = base();
    const walls = [0, 1, 2].map((i) => ({ id: `w${String(i)}`, type: 'ENERGY_WALL' as const, level: 1 }));
    return { ...d,
      econ: { ...d.econ, resources: { ALLOY: alloy, CRYSTAL: 5000, DEUTERIUM: 0 }, buildings: [...d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 2 } : b)), ...walls] },
      placed: { ...d.placed, w0: { x: 2, y: 2 }, w1: { x: 3, y: 2 }, w2: { x: 4, y: 2 } } };
  };
  const levels = (d: BaseDoc) => d.econ.buildings.filter((b) => b.type === 'ENERGY_WALL').map((b) => b.level);

  it('raises a whole row at once for the sum of its prices', () => {
    const r = applyCommand(walled(), { kind: 'UPGRADE_ROW', ids: ['w0', 'w1', 'w2'] }, T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(levels(r.doc)).toEqual([2, 2, 2]);
    expect(r.doc.econ.resources.ALLOY).toBe(5000 - 3 * 1000);
  });

  it('raises none when the purse cannot pay for every wall in it', () => {
    expect(applyCommand(walled(2500), { kind: 'UPGRADE_ROW', ids: ['w0', 'w1', 'w2'] }, T0)).toMatchObject({ ok: false, code: 'NOT_ENOUGH' });
  });

  it('raises a row paid in crystal when asked, all or none, and refuses a wrong resource (G6)', () => {
    const zeroAlloy = walled(0);
    const r = applyCommand(zeroAlloy, { kind: 'UPGRADE_ROW', ids: ['w0', 'w1', 'w2'], pay: 'CRYSTAL' }, T0);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(levels(r.doc)).toEqual([2, 2, 2]);
    expect(r.doc.econ.resources.CRYSTAL).toBe(5000 - 3 * 1000);
    expect(r.doc.econ.resources.ALLOY).toBe(0);

    const shortCrystal: BaseDoc = { ...zeroAlloy, econ: { ...zeroAlloy.econ, resources: { ALLOY: 5000, CRYSTAL: 2500, DEUTERIUM: 0 } } };
    expect(applyCommand(shortCrystal, { kind: 'UPGRADE_ROW', ids: ['w0', 'w1', 'w2'], pay: 'CRYSTAL' }, T0)).toMatchObject({ ok: false, code: 'NOT_ENOUGH' });
    expect(applyCommand(walled(), { kind: 'UPGRADE_ROW', ids: ['w0', 'w1'], pay: 'DEUTERIUM' }, T0)).toMatchObject({ ok: false, code: 'WRONG_RESOURCE' });
  });

  it('takes walls only, each once, and at least one', () => {
    expect(applyCommand(walled(), { kind: 'UPGRADE_ROW', ids: ['w0', 'cc'] }, T0)).toMatchObject({ ok: false, code: 'NOT_A_WALL' });
    expect(applyCommand(walled(), { kind: 'UPGRADE_ROW', ids: ['w0', 'w0'] }, T0)).toMatchObject({ ok: false, code: 'BAD_ROW' });
    expect(applyCommand(walled(), { kind: 'UPGRADE_ROW', ids: [] }, T0)).toMatchObject({ ok: false, code: 'BAD_ROW' });
    expect(applyCommand(walled(), { kind: 'UPGRADE_ROW', ids: ['w0', 'nope'] }, T0)).toMatchObject({ ok: false, code: 'NO_SUCH_BUILDING' });
  });
});

describe('base2d layout edit (comparison row 20)', () => {
  /** Two 3×3 things side by side: ref1 and a storage at its right. */
  const twin = (): BaseDoc => {
    const d = base();
    const r = applyCommand(rich(), { kind: 'PLACE', type: 'ALLOY_STORAGE', x: 9, y: 4 }, T0);
    if (!r.ok) throw new Error(r.code);
    return { ...r.doc, placed: { ...r.doc.placed, ref1: { x: 12, y: 4 } }, econ: { ...r.doc.econ, resources: d.econ.resources } };
  };
  const storage = (d: BaseDoc) => d.econ.buildings.find((b) => b.type === 'ALLOY_STORAGE')!.id;

  it('moves many things at once and checks the layout only at the end, so two can trade places', () => {
    const d = twin();
    const s = storage(d);
    expect(applyCommand(d, { kind: 'MOVE', id: s, x: 12, y: 4 }, T0)).toMatchObject({ ok: false, code: 'BAD_PLACE' });
    const r = applyCommand(d, { kind: 'LAYOUT', moves: [{ id: s, x: 12, y: 4 }, { id: 'ref1', x: 9, y: 4 }] }, T0);
    expect(r.ok).toBe(true);
    if (r.ok) expect([r.doc.placed[s], r.doc.placed.ref1]).toEqual([{ x: 12, y: 4 }, { x: 9, y: 4 }]);
  });

  it('refuses a layout that ends overlapping, naming the first problem; nothing moves', () => {
    const d = twin();
    expect(applyCommand(d, { kind: 'LAYOUT', moves: [{ id: storage(d), x: 12, y: 4 }] }, T0)).toMatchObject({ ok: false, code: 'BAD_PLACE', params: { reason: 'OVERLAP' } });
  });

  it('takes only things on the base, each once, and at least one', () => {
    const d = twin();
    expect(applyCommand(d, { kind: 'LAYOUT', moves: [{ id: 'nope', x: 20, y: 20 }] }, T0)).toMatchObject({ ok: false, code: 'NO_SUCH_ITEM' });
    expect(applyCommand(d, { kind: 'LAYOUT', moves: [{ id: 'ref1', x: 20, y: 20 }, { id: 'ref1', x: 25, y: 25 }] }, T0)).toMatchObject({ ok: false, code: 'BAD_LAYOUT' });
    expect(applyCommand(d, { kind: 'LAYOUT', moves: [] }, T0)).toMatchObject({ ok: false, code: 'BAD_LAYOUT' });
  });
});

describe('base2d wall gates (G1)', () => {
  const walled = (): BaseDoc => {
    const d = base();
    const walls = [0, 1, 2].map((i) => ({ id: `w${String(i)}`, type: 'ENERGY_WALL' as const, level: 1 }));
    return { ...d,
      econ: { ...d.econ, resources: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 0 }, buildings: [...d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 2 } : b)), ...walls] },
      placed: { ...d.placed, w0: { x: 4, y: 4 }, w1: { x: 5, y: 4 }, w2: { x: 6, y: 4 } } };
  };

  it('toggles a wall into a gate and back, idempotently, and marks it in layoutOf', () => {
    const d = walled();
    const on = applyCommand(d, { kind: 'GATE', id: 'w0', on: true }, T0);
    expect(on.ok).toBe(true);
    if (!on.ok) return;
    expect(on.doc.gates).toEqual(['w0']);
    expect(layoutOf(on.doc).find((i) => i.id === 'w0')).toMatchObject({ kind: 'WALL', gate: true });
    expect(layoutOf(on.doc).find((i) => i.id === 'w1')).not.toHaveProperty('gate');
    const again = applyCommand(on.doc, { kind: 'GATE', id: 'w0', on: true }, T0);
    expect(again.ok && again.doc).toBe(on.doc);
    const off = applyCommand(on.doc, { kind: 'GATE', id: 'w0', on: false }, T0);
    expect(off.ok).toBe(true);
    if (!off.ok) return;
    expect(off.doc.gates ?? []).toEqual([]);
    expect(layoutOf(off.doc).find((i) => i.id === 'w0')).not.toHaveProperty('gate');
    const offAgain = applyCommand(off.doc, { kind: 'GATE', id: 'w0', on: false }, T0);
    expect(offAgain.ok && offAgain.doc).toBe(off.doc);
  });

  it('refuses beyond gateLimit, non-walls, and missing buildings', () => {
    const d = walled(); // KM 2 => gateLimit = 2
    const r1 = applyCommand(d, { kind: 'GATE', id: 'w0', on: true }, T0);
    if (!r1.ok) throw new Error(r1.code);
    const r2 = applyCommand(r1.doc, { kind: 'GATE', id: 'w1', on: true }, T0);
    if (!r2.ok) throw new Error(r2.code);
    expect(applyCommand(r2.doc, { kind: 'GATE', id: 'w2', on: true }, T0)).toEqual({ ok: false, code: 'GATE_LIMIT', params: { limit: 2 } });
    expect(applyCommand(d, { kind: 'GATE', id: 'cc', on: true }, T0)).toEqual({ ok: false, code: 'NOT_A_WALL' });
    expect(applyCommand(d, { kind: 'GATE', id: 'nope', on: true }, T0)).toEqual({ ok: false, code: 'NO_SUCH_BUILDING' });
  });

  it('keeps a gate a gate when moved or upgraded', () => {
    const d = walled();
    const g = applyCommand(d, { kind: 'GATE', id: 'w0', on: true }, T0);
    if (!g.ok) throw new Error(g.code);
    const moved = applyCommand(g.doc, { kind: 'MOVE', id: 'w0', x: 10, y: 10 }, T0);
    if (!moved.ok) throw new Error(moved.code);
    expect(layoutOf(moved.doc).find((i) => i.id === 'w0')).toMatchObject({ x: 10, y: 10, gate: true });
    const up = applyCommand(moved.doc, { kind: 'UPGRADE', id: 'w0' }, T0);
    if (!up.ok) throw new Error(up.code);
    expect(layoutOf(up.doc).find((i) => i.id === 'w0')).toMatchObject({ level: 2, gate: true });
  });
});
