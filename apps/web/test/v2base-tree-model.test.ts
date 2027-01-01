import { describe, expect, it } from 'vitest';
import {
  TREE_NODES, TREE_NODE_IDS, V2_HIDDEN_TREE_NODES, V2_WALLS_ENABLED, applyCommand, nodeCost, settleDoc, speedUpGems, starterBase, treeNodeSpec,
  type BaseDoc, type TreeLevels, type TreeNodeId,
} from '@astera/rules/base2d';
import {
  TREE_HUB, TREE_POSITIONS, TREE_WORLD, edgeRoute, effectParts, keepSignedPercent, nodeCard, treeBox, treeView, type TreeBox, type TreeSlot,
} from '../src/v2base/treeModel.js';

const T0 = Date.UTC(2026, 11, 7);

function base(tree: TreeLevels = {}, over: { lab?: number | null; ALLOY?: number; CRYSTAL?: number; gems?: number; researching?: BaseDoc['researching'] } = {}): BaseDoc {
  const start = starterBase(T0);
  const lab = over.lab === undefined ? 8 : over.lab;
  return settleDoc({
    ...start,
    tree,
    researching: over.researching ?? null,
    econ: {
      ...start.econ,
      buildings: [...start.econ.buildings, ...(lab === null ? [] : [{ id: 'lab', type: 'RESEARCH_LAB' as const, level: lab }])],
      resources: { ALLOY: over.ALLOY ?? 9_000_000, CRYSTAL: over.CRYSTAL ?? 9_000_000, DEUTERIUM: 500 },
      gems: over.gems ?? 500,
    },
  }, T0);
}
const TRUNK: TreeLevels = { ORE_YIELD: 2, WIDE_STORES: 2 };
const node = (doc: BaseDoc, id: TreeNodeId) => treeView(doc, T0).nodes.find((n) => n.id === id)!;

describe('treeView: layout', () => {
  it('places every node and the two branch roots inside the canvas, with the trunk at the bottom centre and the tips on top', () => {
    for (const id of [...TREE_NODE_IDS, 'BRANCH_ATTACK', 'BRANCH_DEFENCE'] as const) {
      const p = TREE_POSITIONS[id];
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(TREE_WORLD.width);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(TREE_WORLD.height);
    }
    const trunk = TREE_NODES.filter((n) => n.branch === 'TRUNK').map((n) => TREE_POSITIONS[n.id]);
    expect(Math.min(...trunk.map((p) => p.y))).toBeGreaterThan(Math.max(...TREE_NODES.filter((n) => n.branch !== 'TRUNK' && !n.tip).map((n) => TREE_POSITIONS[n.id].y)));
    expect(trunk.reduce((n, p) => n + p.x, 0) / trunk.length).toBe(TREE_WORLD.width / 2);
    expect(TREE_HUB.x).toBe(TREE_WORLD.width / 2);
    for (const tip of ['SIEGE_MASTER', 'FORTRESS_SHIELD'] as const) {
      expect(TREE_POSITIONS[tip].y).toBeLessThan(Math.min(...TREE_NODES.filter((n) => !n.tip).map((n) => TREE_POSITIONS[n.id].y)));
    }
  });

  it('puts Attack up-left and Defence up-right of the trunk', () => {
    const centre = TREE_WORLD.width / 2;
    for (const n of TREE_NODES) {
      if (n.branch === 'ATTACK') expect(TREE_POSITIONS[n.id].x).toBeLessThan(centre);
      if (n.branch === 'DEFENCE') expect(TREE_POSITIONS[n.id].x).toBeGreaterThan(centre);
    }
    expect(TREE_POSITIONS.BRANCH_ATTACK.x).toBeLessThan(centre);
    expect(TREE_POSITIONS.BRANCH_DEFENCE.x).toBeGreaterThan(centre);
  });

  it('keeps every chain in a column, one row above the node before it, and no two nodes closer than a node is wide', () => {
    for (const n of TREE_NODES) {
      if (n.prereq === null) continue;
      expect(TREE_POSITIONS[n.id].x).toBe(TREE_POSITIONS[n.prereq].x);
      expect(TREE_POSITIONS[n.id].y).toBeLessThan(TREE_POSITIONS[n.prereq].y);
    }
    const all = [...TREE_NODE_IDS, 'BRANCH_ATTACK', 'BRANCH_DEFENCE'] as const;
    for (const a of all) for (const b of all) {
      if (a < b) expect(Math.hypot(TREE_POSITIONS[a].x - TREE_POSITIONS[b].x, TREE_POSITIONS[a].y - TREE_POSITIONS[b].y)).toBeGreaterThanOrEqual(96);
    }
  });
});

describe('treeView: edges', () => {
  const edgeOf = (doc: BaseDoc, from: TreeSlot, to: TreeSlot) => treeView(doc, T0).edges.find((e) => e.from === from && e.to === to);

  it('has an edge from every chain node to the one before it, from the trunk to the hub, the hub to both roots, the roots to every chain head and the chain ends to their tip', () => {
    const doc = base();
    // A node closed while walls are hidden (owner 2026-12-17) has no edges: the chain before it ends the branch.
    for (const n of TREE_NODES.filter((m) => !V2_HIDDEN_TREE_NODES.has(m.id))) {
      if (n.prereq !== null) expect(edgeOf(doc, n.prereq, n.id)).toBeDefined();
      if (n.branch === 'TRUNK') expect(edgeOf(doc, n.id, 'HUB')).toBeDefined();
      if (n.branch !== 'TRUNK' && !n.tip && n.prereq === null) expect(edgeOf(doc, n.branch === 'ATTACK' ? 'BRANCH_ATTACK' : 'BRANCH_DEFENCE', n.id)).toBeDefined();
    }
    expect(edgeOf(doc, 'HUB', 'BRANCH_ATTACK')).toBeDefined();
    expect(edgeOf(doc, 'HUB', 'BRANCH_DEFENCE')).toBeDefined();
    for (const end of ['FAST_PROBE', 'HULL_PLATE', 'FIELD_REPAIR']) expect(edgeOf(doc, end as TreeNodeId, 'SIEGE_MASTER')).toBeDefined();
    // SCRAMBLE is gone (owner 2026-12-16): Trap Charge ends the turret chain.
    for (const end of [V2_WALLS_ENABLED ? 'BARRIER_POWER' : 'HARD_BUILDINGS', 'TRAP_CHARGE', 'BURIED_VAULTS']) expect(edgeOf(doc, end as TreeNodeId, 'FORTRESS_SHIELD')).toBeDefined();
    const ids = treeView(doc, T0).edges.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('lights a trunk edge once its node has a level, the branch edges at trunk total 4, a chain edge at level 2 of the node before, a tip edge at 15 levels', () => {
    expect(edgeOf(base(), 'ORE_YIELD', 'HUB')!.lit).toBe(false);
    expect(edgeOf(base({ ORE_YIELD: 1 }), 'ORE_YIELD', 'HUB')!.lit).toBe(true);
    expect(edgeOf(base({ ORE_YIELD: 1 }), 'WIDE_STORES', 'HUB')!.lit).toBe(false);

    expect(edgeOf(base({ ORE_YIELD: 3 }), 'HUB', 'BRANCH_ATTACK')!.lit).toBe(false);
    expect(edgeOf(base(TRUNK), 'HUB', 'BRANCH_ATTACK')!.lit).toBe(true);
    expect(edgeOf(base(TRUNK), 'HUB', 'BRANCH_DEFENCE')!.lit).toBe(true);
    expect(edgeOf(base({ ORE_YIELD: 3 }), 'BRANCH_ATTACK', 'THRUSTERS')!.lit).toBe(false);
    expect(edgeOf(base(TRUNK), 'BRANCH_ATTACK', 'THRUSTERS')!.lit).toBe(true);

    expect(edgeOf(base({ ...TRUNK, THRUSTERS: 1 }), 'THRUSTERS', 'FUEL_CYCLE')!.lit).toBe(false);
    expect(edgeOf(base({ ...TRUNK, THRUSTERS: 2 }), 'THRUSTERS', 'FUEL_CYCLE')!.lit).toBe(true);

    const fourteen = { ...TRUNK, THRUSTERS: 4, FUEL_CYCLE: 4, SHIP_GUNS: 4, HULL_PLATE: 2 };
    expect(edgeOf(base(fourteen), 'HULL_PLATE', 'SIEGE_MASTER')!.lit).toBe(false);
    expect(edgeOf(base({ ...fourteen, HULL_PLATE: 3 }), 'HULL_PLATE', 'SIEGE_MASTER')!.lit).toBe(true);
    expect(edgeOf(base({ ...fourteen, HULL_PLATE: 3 }), 'FAST_PROBE', 'SIEGE_MASTER')!.lit).toBe(true);
  });

  it('tags each edge with its branch so the screen can paint it in the branch colour', () => {
    const edges = treeView(base(), T0).edges;
    expect(edges.find((e) => e.to === 'FUEL_CYCLE')!.branch).toBe('ATTACK');
    expect(edges.find((e) => e.to === 'TRAP_CHARGE')!.branch).toBe('DEFENCE');
    expect(edges.find((e) => e.from === 'ORE_YIELD')!.branch).toBe('TRUNK');
    expect(edges.find((e) => e.to === 'BRANCH_DEFENCE')!.branch).toBe('DEFENCE');
  });
});

describe('treeView: node states and why a node is locked', () => {
  it('starts with the trunk open and both branches locked, naming the trunk levels still missing', () => {
    const doc = base({ ORE_YIELD: 1 });
    expect(node(doc, 'ORE_YIELD')).toMatchObject({ state: 'open', level: 1, max: 4, gate: null, refusal: null });
    expect(node(doc, 'THRUSTERS')).toMatchObject({ state: 'locked', level: 0, gate: { kind: 'branch', have: 1, need: 4 }, refusal: 'BRANCH_LOCKED' });
    expect(node(doc, 'TURRET_FIRE').gate).toEqual({ kind: 'branch', have: 1, need: 4 });
  });

  it('opens chain heads at trunk total 4 and keeps the next node of the chain locked until the one before is at level 2', () => {
    const doc = base({ ...TRUNK, THRUSTERS: 1 });
    expect(node(doc, 'SHIP_GUNS').state).toBe('open');
    expect(node(doc, 'FUEL_CYCLE')).toMatchObject({ state: 'locked', gate: { kind: 'chain', node: 'THRUSTERS', have: 1, need: 2 }, refusal: 'CHAIN_LOCKED' });
    expect(node(base({ ...TRUNK, THRUSTERS: 2 }), 'FUEL_CYCLE')).toMatchObject({ state: 'open', gate: null });
  });

  it('locks a tip until the branch holds 15 levels, naming how many it holds', () => {
    const doc = base({ ...TRUNK, THRUSTERS: 4, FUEL_CYCLE: 4, SHIP_GUNS: 4, HULL_PLATE: 2 });
    expect(node(doc, 'SIEGE_MASTER')).toMatchObject({ state: 'locked', gate: { kind: 'tip', have: 14, need: 15 }, refusal: 'TIP_LOCKED', max: 1 });
    expect(node(base({ ...TRUNK, THRUSTERS: 4, FUEL_CYCLE: 4, SHIP_GUNS: 4, HULL_PLATE: 3 }), 'SIEGE_MASTER')).toMatchObject({ state: 'open', gate: null });
    expect(node(doc, 'FORTRESS_SHIELD').gate).toEqual({ kind: 'tip', have: 0, need: 15 });
  });

  it('a node whose next level needs a higher Lab is locked and names the Lab it needs, with the Lab busy too (owner 2027-01-01)', () => {
    const doc = base({}, { lab: 1 });
    expect(node(doc, 'ORE_YIELD')).toMatchObject({ state: 'open', gate: null, refusal: null });
    const two = base({ ORE_YIELD: 3 }, { lab: 3 });
    const shut = { state: 'locked', gate: { kind: 'lab', level: nodeCost('ORE_YIELD', 4).lab }, refusal: 'LAB_TOO_LOW' };
    expect(node(two, 'ORE_YIELD')).toMatchObject(shut);
    expect(node({ ...two, researching: { ship: 'SWARM', toLevel: 2, endsAt: T0 + 3_600_000 } }, 'ORE_YIELD')).toMatchObject(shut);
  });

  it('marks a maxed node, the running node and a missing Lab', () => {
    expect(node(base({ ORE_YIELD: 4 }), 'ORE_YIELD')).toMatchObject({ state: 'maxed', refusal: 'MAX_LEVEL', gate: null });
    const running = base({}, { researching: { node: 'WIDE_STORES', toLevel: 1, endsAt: T0 + 3_600_000 } });
    const view = treeView(running, T0);
    expect(view.nodes.find((n) => n.id === 'WIDE_STORES')).toMatchObject({ state: 'running', refusal: 'BUSY' });
    expect(view.running).toEqual({ node: 'WIDE_STORES', toLevel: 1, endsAt: T0 + 3_600_000 });
    expect(node(running, 'ORE_YIELD').refusal).toBe('BUSY');
    expect(treeView(base({}, { lab: null }), T0).nodes.every((n) => n.refusal === 'NO_LAB')).toBe(true);
  });

  it('a ship research in the Lab keeps every node busy but is not a tree job', () => {
    const doc = base({}, { researching: { ship: 'SWARM', toLevel: 2, endsAt: T0 + 3_600_000 } });
    expect(treeView(doc, T0).running).toBeNull();
    expect(node(doc, 'ORE_YIELD')).toMatchObject({ state: 'open', refusal: 'BUSY' });
  });

  it('reports not enough resources as the refusal while the node itself stays open', () => {
    expect(node(base({}, { ALLOY: 10 }), 'ORE_YIELD')).toMatchObject({ state: 'open', refusal: 'NOT_ENOUGH', gate: null });
  });

  it('always agrees with the rules: the refusal is what RESEARCH_NODE answers, null when it would start', () => {
    const docs = [base(), base(TRUNK), base({ ...TRUNK, THRUSTERS: 2, SHIP_GUNS: 4 }, { lab: 4 }), base({ ORE_YIELD: 4, WIDE_STORES: 4, BUILD_DRONES: 4 }), base({}, { lab: null }), base({}, { ALLOY: 0, CRYSTAL: 0 })];
    for (const doc of docs) {
      for (const n of treeView(doc, T0).nodes) {
        const answer = applyCommand(doc, { kind: 'RESEARCH_NODE', node: n.id }, T0);
        expect(n.refusal, n.id).toBe(answer.ok ? null : answer.code);
      }
    }
  });

  it('counts levels per branch for the header', () => {
    const { branches } = treeView(base({ ...TRUNK, THRUSTERS: 3, HARD_BUILDINGS: 1 }), T0);
    expect(branches).toEqual({
      TRUNK: { levels: 4, max: 12, open: true },
      ATTACK: { levels: 3, max: 25, open: true },
      DEFENCE: { levels: 1, max: V2_WALLS_ENABLED ? 22 : 18, open: true },
    });
    expect(treeView(base({ ORE_YIELD: 1 }), T0).branches.ATTACK.open).toBe(false);
  });
});

describe('nodeCard', () => {
  it('lists every level with its effect, price, time and Lab gate, marking done / next / later', () => {
    const card = nodeCard(base({ ...TRUNK, THRUSTERS: 2 }), 'THRUSTERS', T0);
    expect(card.rows.map((r) => [r.level, r.effect, r.state])).toEqual([[1, 8, 'done'], [2, 14, 'done'], [3, 18, 'next'], [4, 20, 'later']]);
    for (const r of card.rows) expect(r).toMatchObject(nodeCost('THRUSTERS', r.level));
    expect(card).toMatchObject({ id: 'THRUSTERS', level: 2, max: 4, nowEffect: 14, nextEffect: 18, price: nodeCost('THRUSTERS', 3), refusal: null, running: null });
  });

  it('has no next effect or price at the top level, and a zero effect at level 0', () => {
    const top = nodeCard(base({ ORE_YIELD: 4 }), 'ORE_YIELD', T0);
    expect(top).toMatchObject({ nowEffect: 15, nextEffect: null, price: null, refusal: 'MAX_LEVEL' });
    expect(top.rows.every((r) => r.state === 'done')).toBe(true);
    expect(nodeCard(base(), 'ORE_YIELD', T0)).toMatchObject({ nowEffect: null, nextEffect: 6 });
  });

  it('a tip has one level', () => {
    const card = nodeCard(base(TRUNK), 'FORTRESS_SHIELD', T0);
    expect(card.rows).toHaveLength(1);
    expect(card.price).toEqual({ cost: 1_500_000, resource: 'ALLOY', seconds: 72 * 3600, lab: 8 });
    expect(card.gate).toEqual({ kind: 'tip', have: 0, need: 15 });
  });

  it('carries the countdown and the gem price of its own running research, and only its own', () => {
    const running = base({}, { researching: { node: 'ORE_YIELD', toLevel: 1, endsAt: T0 + 2 * 3600_000 } });
    expect(nodeCard(running, 'ORE_YIELD', T0).running).toEqual({ toLevel: 1, endsAt: T0 + 2 * 3600_000, finishGems: speedUpGems(2 * 3600) });
    expect(nodeCard(running, 'WIDE_STORES', T0).running).toBeNull();
  });

  it('the free capsule heals before its research too: the card starts from that rate (owner 2026-12-24)', () => {
    expect(nodeCard(base(), 'FIELD_REPAIR', T0)).toMatchObject({ level: 0, nowEffect: 2, nextEffect: 3 });
    expect(nodeCard(base(), 'ORE_YIELD', T0).nowEffect).toBeNull();
  });

  it('says which branch the node is in and whether it is a tip', () => {
    expect(nodeCard(base(), 'SIEGE_MASTER', T0)).toMatchObject({ branch: 'ATTACK', tip: true });
    expect(nodeCard(base(), 'ORE_YIELD', T0)).toMatchObject({ branch: 'TRUNK', tip: false });
  });
});

describe('effectParts and keepSignedPercent', () => {
  it('gives each node its sign and unit, so the table and the card read the same number', () => {
    expect(effectParts('ORE_YIELD')).toEqual({ sign: '+', unit: 'pct' });
    expect(effectParts('BUILD_DRONES')).toEqual({ sign: '−', unit: 'pct' });
    expect(effectParts('THRUSTERS')).toEqual({ sign: '−', unit: 'pct' });
    expect(effectParts('FIELD_REPAIR')).toEqual({ sign: '', unit: 'pctSec' });
    expect(effectParts('EARLY_WARNING')).toEqual({ sign: '+', unit: 'min' });
    expect(effectParts('SIEGE_MASTER')).toEqual({ sign: '+', unit: 'slot' });
    expect(effectParts('FORTRESS_SHIELD')).toEqual({ sign: '−', unit: 'pct' });
    for (const id of TREE_NODE_IDS) expect(treeNodeSpec(id).effect.length).toBeGreaterThan(0);
  });

  it('joins signed and spaced percentages so they never break across lines in any locale (U2)', () => {
    expect(keepSignedPercent('İnşa süresi −%20')).toBe('İnşa süresi −⁠%⁠20');
    expect(keepSignedPercent('Üretim +%10')).toBe('Üretim +⁠%⁠10');
    expect(keepSignedPercent('Build time −20%')).toBe('Build time −⁠20⁠%');
    expect(keepSignedPercent('Bauzeit −20 %')).toBe('Bauzeit −⁠20 %');
  });
});

/**
 * CARDS AND ROUTES (owner 2026-12-07: "ağaç çizgileri niye node'ların altından üstünden geçiyor"). A node is a card that
 * holds its picture, name and level; a line leaves a card from the middle of its top edge, runs only up and across, and
 * comes into the next card at the middle of its bottom edge. It never runs over another card.
 */
describe('tree cards and their routes', () => {
  const slots = [...TREE_NODE_IDS, 'BRANCH_ATTACK', 'BRANCH_DEFENCE'] as const;
  /** A closed node's card is not drawn: a line may pass its empty place. */
  const hidden: ReadonlySet<string> = V2_HIDDEN_TREE_NODES;
  const overlaps = (a: TreeBox, b: TreeBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it('lays the cards apart and inside the canvas', () => {
    for (const a of slots) {
      const box = treeBox(a);
      expect(box.left).toBeGreaterThanOrEqual(0);
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.right).toBeLessThanOrEqual(TREE_WORLD.width);
      expect(box.bottom).toBeLessThanOrEqual(TREE_WORLD.height);
      for (const b of slots) if (a < b) expect(overlaps(box, treeBox(b)), `${a} / ${b}`).toBe(false);
    }
  });

  it('routes every line straight up and across, from the top of one card to the bottom of the next', () => {
    for (const e of treeView(base(), T0).edges) {
      const route = edgeRoute(e);
      expect(route.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < route.length; i++) {
        const [p, q] = [route[i - 1]!, route[i]!];
        expect(p.x === q.x || p.y === q.y, `${e.id} segment ${String(i)}`).toBe(true);
        expect(q.y, `${e.id} never runs down`).toBeLessThanOrEqual(p.y);
      }
      const from = e.from === 'HUB' ? null : treeBox(e.from);
      const to = e.to === 'HUB' ? null : treeBox(e.to);
      if (from) expect(route[0]).toEqual({ x: (from.left + from.right) / 2, y: from.top });
      if (to) expect(route.at(-1)).toEqual({ x: (to.left + to.right) / 2, y: to.bottom });
    }
  });

  it('never runs a line over a card it does not join', () => {
    for (const e of treeView(base(), T0).edges) {
      const route = edgeRoute(e);
      for (const s of slots) {
        if (s === e.from || s === e.to || hidden.has(s)) continue;
        const box = treeBox(s);
        for (let i = 1; i < route.length; i++) {
          const [p, q] = [route[i - 1]!, route[i]!];
          const seg = { left: Math.min(p.x, q.x) - 2, right: Math.max(p.x, q.x) + 2, top: Math.min(p.y, q.y) - 2, bottom: Math.max(p.y, q.y) + 2 };
          expect(overlaps(seg, box), `${e.id} crosses ${s}`).toBe(false);
        }
      }
    }
  });
});
