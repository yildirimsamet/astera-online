import { describe, expect, it } from 'vitest';
import {
  V2_HIDDEN_BUILDINGS, V2_HIDDEN_TREE_NODES, V2_WALLS_ENABLED, applyCommand, ccBlockers, starterBase, templateBase,
  type BaseBuilding, type BaseDoc,
} from '../src/base2d/index.js';

/**
 * WALLS ARE HIDDEN FOR THE FIRST RELEASE (owner 2026-12-17: "Sur'u silmek istemiyorum ama önce sur olmadan yayınlamak
 * istiyorum. Yani silmeden gizleyelim. Begenmezsem geri açarız."). One switch, `V2_WALLS_ENABLED`; every wall rule stays.
 */
const T0 = 1_000_000_000_000;
const rich = (km: number, extra: BaseBuilding[] = []): BaseDoc => {
  const start = starterBase(T0);
  return {
    ...start,
    econ: {
      ...start.econ,
      resources: { ALLOY: 10_000_000, CRYSTAL: 10_000_000, DEUTERIUM: 100_000 },
      buildings: [...start.econ.buildings.map((b) => (b.type === 'COMMAND_CENTER' ? { ...b, level: km } : b)), ...extra],
    },
  };
};

describe('walls are hidden, nothing deleted (owner 2026-12-17)', () => {
  it('the switch is off, and the wall is a hidden building', () => {
    expect(V2_WALLS_ENABLED).toBe(false);
    expect(V2_HIDDEN_BUILDINGS.has('ENERGY_WALL')).toBe(true);
  });

  it('no wall is put up: the command is refused, at a Command Center that allows dozens', () => {
    expect(applyCommand(rich(6), { kind: 'PLACE', type: 'ENERGY_WALL', x: 30, y: 4 }, T0)).toMatchObject({ ok: false, code: 'LOCKED' });
  });

  it('a template base has no walls, at any Command Center level', () => {
    for (let km = 1; km <= 10; km++) for (const seed of [1, 2, 3]) expect(templateBase(km, seed).filter((i) => i.kind === 'WALL'), `KM ${String(km)}`).toEqual([]);
  });

  it('the Command Center never waits for a wall', () => {
    for (let km = 1; km <= 10; km++) expect(ccBlockers(rich(km).econ).map((b) => b.type)).not.toContain('ENERGY_WALL');
  });

  it('the research that only hardens walls is closed: it is not offered and cannot be started', () => {
    expect(V2_HIDDEN_TREE_NODES.has('BARRIER_POWER')).toBe(true);
    const doc = rich(8, [{ id: 'lab', type: 'RESEARCH_LAB', level: 8 }]);
    const ready: BaseDoc = { ...doc, tree: { ORE_YIELD: 4, HARD_BUILDINGS: 2 } };
    expect(applyCommand(ready, { kind: 'RESEARCH_NODE', node: 'BARRIER_POWER' }, T0)).toMatchObject({ ok: false, code: 'LOCKED' });
    expect(applyCommand(ready, { kind: 'RESEARCH_NODE', node: 'TURRET_FIRE' }, T0).ok).toBe(true);
  });
});
