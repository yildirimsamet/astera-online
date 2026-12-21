import { describe, expect, it } from 'vitest';
import { applyCommand, ccBlockers, settleDoc, speedUpGems, starterBase, type BaseDoc } from '@astera/rules/base2d';
import { commandRequest } from '../src/api/v2Commands.js';
import { cardOf, clearRow, rowCardOf, selectItem, selectedIds, toggleRowSelection, wallRow } from '../src/v2base/cardModel.js';
import { withStarterCollectors } from './starterCollectors';

/**
 * v2 STEP 4.4 (notebook §10.7). Tapping a thing opens its card: what it is, its level, what the
 * next level costs and takes, why it cannot start yet (the same rules the server runs), the gems
 * to finish a running upgrade, and what a collector holds.
 */
const T0 = Date.UTC(2026, 11, 2);
const base = (): BaseDoc => settleDoc(withStarterCollectors(starterBase(T0)), T0);
const rich = (): BaseDoc => ({ ...base(), econ: { ...base().econ, resources: { ALLOY: 5000, CRYSTAL: 5000, DEUTERIUM: 0 } } });
/** With the rest of what Command Center 1 allows built, so the Command Center may rise (owner 2026-12-15). */
function built(doc: BaseDoc): BaseDoc {
  const rest = ccBlockers(doc.econ).flatMap((b) => Array.from({ length: b.missing }, (_, i) => ({ id: `${b.type}${String(i)}`, type: b.type, level: 1 })));
  return { ...doc, econ: { ...doc.econ, buildings: [...doc.econ.buildings, ...rest] }, placed: { ...doc.placed, ...Object.fromEntries(rest.map((b, i) => [b.id, { x: 3 + i * 4, y: 34 }])) } };
}

describe('v2 building card', () => {
  it('names the next level of the Command Center, its price and time, and the refusal the rules give', () => {
    const card = cardOf(base(), 'cc', T0);
    expect(card).toMatchObject({ type: 'COMMAND_CENTER', kind: 'BUILDING', level: 1, upgrading: null });
    expect(card?.next).toMatchObject({ level: 2, cost: 1000, resource: 'ALLOY', seconds: 10, refusal: 'BUILD_FIRST' });
    expect(cardOf(built(base()), 'cc', T0)?.next?.refusal).toBe('NOT_ENOUGH');
    expect(cardOf(built(rich()), 'cc', T0)?.next?.refusal).toBeNull();
  });

  it('names what the Command Center waits for: every building its level allows, built (owner 2026-12-15)', () => {
    expect(cardOf(base(), 'cc', T0)?.next?.blockers).toEqual(ccBlockers(base().econ));
    expect(cardOf(base(), 'cc', T0)?.next?.blockers?.length).toBeGreaterThan(0);
    expect(cardOf(built(rich()), 'cc', T0)?.next?.blockers).toBeUndefined();
    expect(cardOf(base(), 'ref1', T0)?.next?.blockers).toBeUndefined();
  });

  it('tells a level the Command Center has not unlocked yet', () => {
    expect(cardOf(base(), 'ref1', T0)?.next).toMatchObject({ refusal: 'KM_TOO_LOW', km: 2 });
  });

  it('while upgrading: the end, the whole time, and the gems to finish now', () => {
    const up = applyCommand(built(rich()), { kind: 'UPGRADE', id: 'cc' }, T0);
    if (!up.ok) throw new Error(up.code);
    const card = cardOf(up.doc, 'cc', T0 + 4_000);
    expect(card?.upgrading).toEqual({ endsAt: T0 + 10_000, totalMs: 10_000, finishGems: speedUpGems(6) });
  });

  it('shows what a collector holds once it has made some', () => {
    const later = settleDoc(base(), T0 + 3_600_000);
    expect(cardOf(later, 'ref1', T0 + 3_600_000)?.collect).toMatchObject({ resource: 'ALLOY' });
    expect(cardOf(later, 'ref1', T0 + 3_600_000)?.collect?.amount).toBeGreaterThan(0);
    expect(cardOf(base(), 'cc', T0)?.collect).toBeNull();
  });

  it('a debris card gives the clearing price and time, and no level', () => {
    const doc = base();
    const card = cardOf(doc, doc.obstacles[0]!.id, T0);
    expect(card).toMatchObject({ kind: 'OBSTACLE', next: null });
    expect(card?.clear?.cost).toBeGreaterThan(0);
    expect(card?.clear?.refusal).toBeNull();
  });

  it('nothing for an id the base does not hold', () => {
    expect(cardOf(base(), 'nope', T0)).toBeNull();
  });

  it('turns each command into its method, route and body', () => {
    expect(commandRequest({ kind: 'PLACE', type: 'BASTION', x: 4, y: 5 })).toEqual({ method: 'POST', path: '/api/v2/base/place', body: { type: 'BASTION', x: 4, y: 5 } });
    expect(commandRequest({ kind: 'UPGRADE', id: 'cc' })).toEqual({ method: 'POST', path: '/api/v2/base/upgrade', body: { id: 'cc' } });
    expect(commandRequest({ kind: 'START_PRODUCTION' })).toEqual({ method: 'POST', path: '/api/v2/base/start-production', body: {} });
    expect(commandRequest({ kind: 'LAYOUT', moves: [{ id: 'a', x: 1, y: 2 }] })).toEqual({ method: 'POST', path: '/api/v2/base/layout', body: { moves: [{ id: 'a', x: 1, y: 2 }] } });
    expect(commandRequest({ kind: 'UPGRADE_ROW', ids: ['w1', 'w2'] })).toEqual({ method: 'POST', path: '/api/v2/base/upgrade-row', body: { ids: ['w1', 'w2'] } });
    expect(commandRequest({ kind: 'UPGRADE_ROW', ids: ['w1', 'w2'], pay: 'CRYSTAL' })).toEqual({ method: 'POST', path: '/api/v2/base/upgrade-row', body: { ids: ['w1', 'w2'], pay: 'CRYSTAL' } });
    expect(commandRequest({ kind: 'GATE', id: 'w1', on: true })).toEqual({ method: 'POST', path: '/api/v2/base/gate', body: { id: 'w1', on: true } });
    expect(commandRequest({ kind: 'FINISH', id: 'cc' })).toEqual({ method: 'POST', path: '/api/v2/base/finish', body: { id: 'cc' } });
    expect(commandRequest({ kind: 'BUY_DOCK', x: 1, y: 2 })).toEqual({ method: 'POST', path: '/api/v2/base/builders/buy', body: { x: 1, y: 2 } });
    expect(commandRequest({ kind: 'CLEAR', id: 'o/1' })).toEqual({ method: 'POST', path: '/api/v2/base/obstacles/o%2F1/clear', body: {} });
    expect(commandRequest({ kind: 'TRAIN', ship: 'SWARM', count: 3 })).toEqual({ method: 'POST', path: '/api/v2/shipyard/train', body: { ship: 'SWARM', count: 3 } });
    expect(commandRequest({ kind: 'CANCEL_TRAIN', index: 2 })).toEqual({ method: 'DELETE', path: '/api/v2/shipyard/queue/2' });
    expect(commandRequest({ kind: 'RESEARCH', ship: 'SNIPER' })).toEqual({ method: 'POST', path: '/api/v2/lab/research', body: { ship: 'SNIPER' } });
    expect(commandRequest({ kind: 'REPAIR' })).toEqual({ method: 'POST', path: '/api/v2/dock/repair', body: {} });
  });
});

describe('v2 wall row (comparison row 21)', () => {
  /**
   * An L of level-1 walls: four along x at y=2 (x 2..5) and three more down from (2,2) at x=2
   * (y 3..5); a level-2 wall at (6,2) ends the x run; Command Center 2, alloy for three walls.
   */
  const walled = (): BaseDoc => {
    const d = rich();
    const spots: [string, number, number, number][] = [['a', 2, 2, 1], ['b', 3, 2, 1], ['c', 4, 2, 1], ['d', 5, 2, 1], ['e', 6, 2, 2], ['f', 2, 3, 1], ['g', 2, 4, 1], ['h', 2, 5, 1]];
    return { ...d,
      econ: { ...d.econ, resources: { ALLOY: 3000, CRYSTAL: 0, DEUTERIUM: 0 },
        buildings: [...d.econ.buildings.map((b) => (b.id === 'cc' ? { ...b, level: 3 } : b)), ...spots.map(([id, , , level]) => ({ id, type: 'ENERGY_WALL' as const, level }))] },
      placed: { ...d.placed, ...Object.fromEntries(spots.map(([id, x, y]) => [id, { x, y }])) } };
  };

  it('picks the longer line of same-level walls through the tapped one; a different level ends it', () => {
    expect(wallRow(walled(), 'a', null)).toEqual({ ids: ['a', 'b', 'c', 'd'], axis: 'x' });
    expect(wallRow(walled(), 'c', null)).toEqual({ ids: ['a', 'b', 'c', 'd'], axis: 'x' });
    expect(wallRow(walled(), 'g', null)).toEqual({ ids: ['a', 'f', 'g', 'h'], axis: 'y' });
  });

  it('turns to the other line on the next press', () => {
    expect(wallRow(walled(), 'a', 'y')).toEqual({ ids: ['a', 'f', 'g', 'h'], axis: 'y' });
    expect(wallRow(walled(), 'b', 'y')).toEqual({ ids: ['b'], axis: 'y' });
  });

  it('is no row for anything but a wall', () => {
    expect(wallRow(walled(), 'cc', null)).toBeNull();
    expect(wallRow(walled(), 'nope', null)).toBeNull();
  });

  it('prices the whole row and asks the rules about all of it at once', () => {
    const row = rowCardOf(walled(), 'b', ['a', 'b', 'c'], T0);
    // The card stays the tapped wall's (its name stands over it), priced for the row.
    expect(row).toMatchObject({ id: 'b', kind: 'WALL', level: 1, row: ['a', 'b', 'c'], next: { level: 2, cost: 3000, resource: 'ALLOY', altResource: 'CRYSTAL', pay: 'ALLOY', refusal: null } });
    expect(rowCardOf(walled(), 'a', ['a', 'b', 'c', 'd'], T0)?.next).toMatchObject({ cost: 4000, pay: 'ALLOY', refusal: 'NOT_ENOUGH' });
  });

  it('picks wall payment by fuller store relative to price (alloy if both suffice), for one wall and a row (G6)', () => {
    const w = walled();
    const withRes = (ALLOY: number, CRYSTAL: number): BaseDoc => ({ ...w, econ: { ...w.econ, resources: { ALLOY, CRYSTAL, DEUTERIUM: 0 } } });
    // Both suffice for one wall (cost 1000) -> alloy; for 3-wall row (cost 3000) only crystal suffices -> crystal.
    const mixed = withRes(1500, 4000);
    expect(cardOf(mixed, 'a', T0)?.next).toMatchObject({ resource: 'ALLOY', altResource: 'CRYSTAL', pay: 'ALLOY', refusal: null });
    expect(rowCardOf(mixed, 'a', ['a', 'b', 'c'], T0)?.next).toMatchObject({ cost: 3000, resource: 'ALLOY', altResource: 'CRYSTAL', pay: 'CRYSTAL', refusal: null });
    // Neither suffices for 1 wall (cost 1000): crystal covers more -> crystal.
    expect(cardOf(withRes(200, 800), 'a', T0)?.next).toMatchObject({ pay: 'CRYSTAL', refusal: 'NOT_ENOUGH' });
    // Equal shortfall -> alloy.
    expect(cardOf(withRes(500, 500), 'a', T0)?.next).toMatchObject({ pay: 'ALLOY', refusal: 'NOT_ENOUGH' });
    // Gun: crystal only, no altResource.
    const withGun: BaseDoc = { ...mixed, econ: { ...mixed.econ, buildings: [...mixed.econ.buildings, { id: 'g1', type: 'BASTION', level: 1 }] }, placed: { ...mixed.placed, g1: { x: 10, y: 10 } } };
    expect(cardOf(withGun, 'g1', T0)?.next).toMatchObject({ resource: 'CRYSTAL', pay: 'CRYSTAL' });
    expect(cardOf(withGun, 'g1', T0)?.next?.altResource).toBeUndefined();
  });

  describe('wall selection state (no row leaks)', () => {
    it('starts single, toggles row on and cancels cleanly on a 1D wall row', () => {
      const doc = walled();
      let sel = selectItem('c');
      expect(sel).toEqual({ kind: 'single', id: 'c' });
      expect(selectedIds(sel)).toEqual(['c']);

      sel = toggleRowSelection(doc, sel);
      expect(sel).toEqual({ kind: 'row', id: 'c', ids: ['a', 'b', 'c', 'd'], axis: 'x' });
      expect(selectedIds(sel)).toEqual(['a', 'b', 'c', 'd']);

      // Tapping "Sırayı seç" again on a 1D row cancels back to single wall so moving it moves ONLY one wall.
      sel = toggleRowSelection(doc, sel);
      expect(sel).toEqual({ kind: 'single', id: 'c' });
      expect(selectedIds(sel)).toEqual(['c']);
    });

    it('clears row state on cancel and move end so moving one wall never drags the old row', () => {
      const doc = walled();
      const row = toggleRowSelection(doc, selectItem('b'));
      expect(row?.kind).toBe('row');

      // Cancelling a carry or finishing a move drops the row back to single.
      const afterCancel = clearRow(row);
      expect(afterCancel).toEqual({ kind: 'single', id: 'b' });
      expect(selectedIds(afterCancel)).toEqual(['b']);

      // After moving one wall, tapping another wall of that row selects only that single wall.
      const other = selectItem('c');
      expect(other).toEqual({ kind: 'single', id: 'c' });
      expect(selectedIds(other)).toEqual(['c']);
    });

    it('clears row when tapping another wall of that row, and re-tapping the original stays single', () => {
      const doc = walled();
      let sel = toggleRowSelection(doc, selectItem('b'));
      expect(sel?.kind).toBe('row');

      sel = selectItem('c');
      expect(sel).toEqual({ kind: 'single', id: 'c' });

      sel = selectItem('b');
      expect(sel).toEqual({ kind: 'single', id: 'b' });
      expect(selectedIds(sel)).toEqual(['b']);
    });

    it('supports two row selections in a row: corner axis switch and switching to another row', () => {
      const doc = walled();
      // Corner wall 'a' has both x-row [a,b,c,d] and y-row [a,f,g,h].
      let sel = toggleRowSelection(doc, selectItem('a'));
      expect(sel).toEqual({ kind: 'row', id: 'a', ids: ['a', 'b', 'c', 'd'], axis: 'x' });
      sel = toggleRowSelection(doc, sel);
      expect(sel).toEqual({ kind: 'row', id: 'a', ids: ['a', 'f', 'g', 'h'], axis: 'y' });

      // Tapping a wall on another line starts single and selects its own line cleanly.
      sel = selectItem('g');
      expect(sel).toEqual({ kind: 'single', id: 'g' });
      sel = toggleRowSelection(doc, sel);
      expect(sel).toEqual({ kind: 'row', id: 'g', ids: ['a', 'f', 'g', 'h'], axis: 'y' });
    });

    it('clears row when selecting a building or tapping empty ground', () => {
      const doc = walled();
      let sel = toggleRowSelection(doc, selectItem('b'));
      expect(sel?.kind).toBe('row');

      // Row then building: no row leaks.
      sel = selectItem('cc');
      expect(sel).toEqual({ kind: 'single', id: 'cc' });
      expect(selectedIds(sel)).toEqual(['cc']);
      expect(selectItem('b')).toEqual({ kind: 'single', id: 'b' });

      // Row then deselect by tapping ground: no row leaks.
      sel = toggleRowSelection(doc, selectItem('b'));
      expect(sel?.kind).toBe('row');
      sel = selectItem(null);
      expect(sel).toBeNull();
      expect(selectedIds(sel)).toEqual([]);
      expect(selectItem('b')).toEqual({ kind: 'single', id: 'b' });
    });
  });
});

describe('the refusal of a Command Center that waits for its base', () => {
  it('maps to its own line', async () => {
    const { refusalKey } = await import('../src/v2base/names.js');
    expect(refusalKey('BUILD_FIRST')).toBe('BUILD_FIRST');
  });
});
