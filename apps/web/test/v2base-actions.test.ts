import { describe, expect, it } from 'vitest';
import { applyCommand, settleDoc, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { actionsOf } from '../src/v2base/actionModel.js';
import { cardOf } from '../src/v2base/cardModel.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * WHICH PRESSES A CHOSEN THING HAS (owner 2026-12-03, item 10: "ne durumda hangi binalarda neler gösteriliyor").
 * Only what can be done to it now: information always, its upgrade or the end of the one running, the screen it
 * runs, a wall's row. Debris can only be cleared; a site not built yet has nothing to tell.
 */
const T0 = Date.UTC(2026, 11, 3);
const base = (): BaseDoc => settleDoc(withStarterCollectors(starterBase(T0)), T0);
const rich = (): BaseDoc => { const d = base(); return { ...d, econ: { ...d.econ, resources: { ALLOY: 1e6, CRYSTAL: 1e6, DEUTERIUM: 1e6 }, gems: 5000 } }; };
const of = (doc: BaseDoc, id: string, can: Partial<Parameters<typeof actionsOf>[1]> = {}, now = T0) => actionsOf(cardOf(doc, id, now)!, { open: false, row: false, ...can });

describe('v2 a chosen thing’s presses', () => {
  it('a building at rest: information, then its upgrade', () => {
    expect(of(base(), 'ref1')).toEqual(['info', 'upgrade']);
  });

  /** Owner 2026-12-04 (L7): CoC's "Topla" — a collector hands over even a little, without waiting for its bubble. */
  it('a collector holding anything offers to collect it, last; an empty one does not', () => {
    expect(of(base(), 'ref1')).not.toContain('collect');
    const later = T0 + 10 * 60_000;
    const card = cardOf(settleDoc(base(), later), 'ref1', later)!;
    expect(card.collect?.amount ?? 0).toBeGreaterThan(0);
    expect(actionsOf(card, { open: false, row: false }).at(-1)).toBe('collect');
  });

  it('a building that runs a screen opens it', () => {
    expect(of(base(), 'cc', { open: true })).toEqual(['info', 'upgrade', 'open']);
  });

  it('while it is raised: information and finishing it now, never a second upgrade', () => {
    // A refinery at Command Center 2 (the Command Center itself waits for its base, owner 2026-12-15).
    const km2: BaseDoc = { ...rich(), econ: { ...rich().econ, buildings: rich().econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 2 } : b)) } };
    const r = applyCommand(km2, { kind: 'UPGRADE', id: 'ref1' }, T0);
    if (!r.ok) throw new Error(r.code);
    expect(of(r.doc, 'ref1')).toEqual(['info', 'finish']);
  });

  it('debris can only be cleared, and while it is cleared there is nothing to press', () => {
    expect(of(base(), 'ob1')).toEqual(['clear']);
    const clearing = { ...cardOf(base(), 'ob1', T0)!, clear: null };
    expect(actionsOf(clearing, { open: false, row: false })).toEqual([]);
  });

  it('a wall in a line offers the whole line and gate toggle; a chosen row omits gate', () => {
    const wall = { ...cardOf(base(), 'ref1', T0)!, kind: 'WALL' as const, type: 'ENERGY_WALL' };
    expect(actionsOf(wall, { open: false, row: true })).toEqual(['info', 'upgrade', 'row', 'gate']);
    expect(actionsOf({ ...wall, row: ['w1', 'w2'] }, { open: false, row: true })).toEqual(['info', 'upgrade', 'row']);
    expect(actionsOf(cardOf(base(), 'cc', T0)!, { open: false, row: false })).not.toContain('gate');
  });

  it('a site not built yet tells nothing and runs nothing: only its end', () => {
    const site = { ...cardOf(base(), 'ref1', T0)!, level: 0, next: null, upgrading: { endsAt: T0 + 1000, totalMs: 1000, finishGems: 1 } };
    expect(actionsOf(site, { open: true, row: false })).toEqual(['finish']);
  });

  it('at the last level there is no upgrade', () => {
    expect(actionsOf({ ...cardOf(base(), 'ref1', T0)!, next: null }, { open: false, row: false })).toEqual(['info']);
  });

  // Owner 2026-12-11, "Dikdörtgen yerleşim … istiyorum": a chosen rectangle can be turned a quarter; a square one cannot.
  it('a rectangle offers to turn, even while it is built; a square building and a wall row do not', () => {
    const put = applyCommand(rich(), { kind: 'PLACE', type: 'FLEET_HANGAR', x: 9, y: 4 }, T0);
    if (!put.ok) throw new Error(put.code);
    const id = put.doc.econ.buildings.find((b) => b.type === 'FLEET_HANGAR')!.id;
    expect(of(put.doc, id)).toContain('turn');
    expect(of(base(), 'ref1')).not.toContain('turn');
    expect(of(put.doc, id, { row: true })).not.toContain('turn');
  });
});
