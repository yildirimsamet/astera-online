import {
  BRANCH_OPENS_AT, FREE_CAPSULE, TIP_NEEDS, TREE_NODES, V2_HIDDEN_TREE_NODES, applyCommand, branchLevels, capsuleHeal, levelIn, nodeCost, nodeEffect, speedUpGems, treeNodeMaxLevel, treeNodeSpec,
  type BaseDoc, type StoredResource, type TreeBranch, type TreeNodeId,
} from '@astera/rules/base2d';

/**
 * THE RESEARCH TREE SCREEN'S MODEL (docs/arastirma-agaci-plani-2026-12-06.md, "Ekran"). Where every node stands on the
 * canvas, which lines are lit, what a node shows and why it is locked. States and refusals come straight from the rules
 * (`applyCommand`), so a button is grey for the very reason the server would refuse.
 */
export const TREE_WORLD = { width: 640, height: 1000 } as const;

export type TreeSlot = TreeNodeId | 'BRANCH_ATTACK' | 'BRANCH_DEFENCE' | 'HUB';
export interface TreePoint { x: number; y: number }
export interface TreeBox { left: number; top: number; right: number; bottom: number }

/**
 * A node is a card: its picture, name and level inside one frame (owner 2026-12-07: lines ran over names). A branch
 * root is a medallion with its name and count under it. Every size here is in canvas units.
 */
export const TREE_CARD = { width: 92, height: 126 } as const;
export const TREE_ROOT = { width: 104, height: 100 } as const;

/** Chain columns: a node sits above the one before it. Attack up-left, Defence up-right, tips on top. */
const COLUMN = { SILAH: 56, MOTOR: 160, GANIMET: 264, ZIRH: 376, TARET: 480, RADAR: 584 } as const;
const ROW_Y = [900, 574, 418, 262] as const;
const CENTRE = TREE_WORLD.width / 2;
const TIP_Y = 92;
const ROOT_Y = 722;

export const TREE_HUB: TreePoint = { x: CENTRE, y: 806 };
export const TREE_POSITIONS: Readonly<Record<TreeNodeId | 'BRANCH_ATTACK' | 'BRANCH_DEFENCE', TreePoint>> = {
  ORE_YIELD: { x: CENTRE - 110, y: ROW_Y[0] },
  WIDE_STORES: { x: CENTRE, y: ROW_Y[0] },
  BUILD_DRONES: { x: CENTRE + 110, y: ROW_Y[0] },
  // Nearer the middle than their columns: a phone sees both, and what they wait for, beside the trunk (G-10).
  BRANCH_ATTACK: { x: CENTRE - 104, y: ROOT_Y },
  BRANCH_DEFENCE: { x: CENTRE + 104, y: ROOT_Y },
  THRUSTERS: { x: COLUMN.MOTOR, y: ROW_Y[1] },
  FUEL_CYCLE: { x: COLUMN.MOTOR, y: ROW_Y[2] },
  FAST_PROBE: { x: COLUMN.MOTOR, y: ROW_Y[3] },
  SHIP_GUNS: { x: COLUMN.SILAH, y: ROW_Y[1] },
  HULL_PLATE: { x: COLUMN.SILAH, y: ROW_Y[2] },
  WIDE_HOLD: { x: COLUMN.GANIMET, y: ROW_Y[1] },
  FIELD_REPAIR: { x: COLUMN.GANIMET, y: ROW_Y[2] },
  SIEGE_MASTER: { x: COLUMN.MOTOR, y: TIP_Y },
  HARD_BUILDINGS: { x: COLUMN.ZIRH, y: ROW_Y[1] },
  BARRIER_POWER: { x: COLUMN.ZIRH, y: ROW_Y[2] },
  TURRET_FIRE: { x: COLUMN.TARET, y: ROW_Y[1] },
  TRAP_CHARGE: { x: COLUMN.TARET, y: ROW_Y[2] },
  EARLY_WARNING: { x: COLUMN.RADAR, y: ROW_Y[1] },
  BURIED_VAULTS: { x: COLUMN.RADAR, y: ROW_Y[2] },
  FORTRESS_SHIELD: { x: COLUMN.TARET, y: TIP_Y },
};

export const treeArt = (id: TreeNodeId | 'BRANCH_ATTACK' | 'BRANCH_DEFENCE'): string => `/assets/v2base/tree/${id}.webp`;
export const TREE_BACKDROP = '/assets/v2base/tree/backdrop.webp';

export const pointOf = (slot: TreeSlot): TreePoint => (slot === 'HUB' ? TREE_HUB : TREE_POSITIONS[slot]);

/** The frame a slot fills on the canvas: a card, or a root's medallion with its name. */
export function treeBox(slot: Exclude<TreeSlot, 'HUB'>): TreeBox {
  const p = TREE_POSITIONS[slot];
  const size = slot === 'BRANCH_ATTACK' || slot === 'BRANCH_DEFENCE' ? TREE_ROOT : TREE_CARD;
  return { left: p.x - size.width / 2, top: p.y - size.height / 2, right: p.x + size.width / 2, bottom: p.y + size.height / 2 };
}

/** Where the lines that fan out run across: halfway between the cards they leave and the cards they reach. */
const TIP_BUS = (TIP_Y + TREE_CARD.height / 2 + ROW_Y[3] - TREE_CARD.height / 2) / 2;

/**
 * A line's way on the canvas: out of the top of the lower card, up to where it turns, across, and up into the bottom of
 * the next card; only straight up and across, so it never runs over a card (the layout keeps those lanes clear). A tip's
 * lines all turn on one level, above the highest chain, so they meet as one bar under it.
 */
export function edgeRoute(e: TreeEdge): TreePoint[] {
  const from = e.from === 'HUB' ? TREE_HUB : { x: TREE_POSITIONS[e.from].x, y: treeBox(e.from).top };
  const to = e.to === 'HUB' ? TREE_HUB : { x: TREE_POSITIONS[e.to].x, y: treeBox(e.to).bottom };
  if (from.x === to.x) return [from, to];
  const turn = e.from === 'HUB' ? from.y : treeNodeTip(e.to) ? TIP_BUS : (from.y + to.y) / 2;
  return [from, ...(turn === from.y ? [] : [{ x: from.x, y: turn }]), { x: to.x, y: turn }, to];
}
const treeNodeTip = (slot: TreeSlot): boolean => slot === 'SIEGE_MASTER' || slot === 'FORTRESS_SHIELD';

/** The route drawn with soft elbows: each turn rounds off over at most `radius` canvas units. */
export function routePath(route: readonly TreePoint[], radius = 10): string {
  const parts = [`M${String(route[0]!.x)} ${String(route[0]!.y)}`];
  for (let i = 1; i < route.length - 1; i++) {
    const [a, b, c] = [route[i - 1]!, route[i]!, route[i + 1]!];
    const r = Math.min(radius, Math.hypot(b.x - a.x, b.y - a.y) / 2, Math.hypot(c.x - b.x, c.y - b.y) / 2);
    const inX = b.x + Math.sign(a.x - b.x) * r, inY = b.y + Math.sign(a.y - b.y) * r;
    const outX = b.x + Math.sign(c.x - b.x) * r, outY = b.y + Math.sign(c.y - b.y) * r;
    parts.push(`L${String(inX)} ${String(inY)}`, `Q${String(b.x)} ${String(b.y)} ${String(outX)} ${String(outY)}`);
  }
  const last = route.at(-1)!;
  parts.push(`L${String(last.x)} ${String(last.y)}`);
  return parts.join(' ');
}

/** Why a node cannot be researched yet, with the numbers the player needs. */
export type TreeGate =
  | { kind: 'branch'; have: number; need: number }
  | { kind: 'chain'; node: TreeNodeId; have: number; need: number }
  | { kind: 'tip'; have: number; need: number }
  | { kind: 'lab'; level: number };

/** `locked`: a rule of the tree or the Lab's level holds it shut (grey). `open`: it can take a level (the stock or the queue may still say wait). */
export type TreeNodeState = 'locked' | 'open' | 'running' | 'maxed';

export interface TreeNodeView {
  id: TreeNodeId;
  branch: TreeBranch;
  tip: boolean;
  level: number;
  max: number;
  state: TreeNodeState;
  gate: TreeGate | null;
  /** What RESEARCH_NODE answers right now; null when the press would start. */
  refusal: string | null;
}

export interface TreeEdge { id: string; from: TreeSlot; to: TreeSlot; branch: TreeBranch; lit: boolean }

export interface TreeView {
  nodes: TreeNodeView[];
  edges: TreeEdge[];
  running: { node: TreeNodeId; toLevel: number; endsAt: number } | null;
  branches: Record<TreeBranch, { levels: number; max: number; open: boolean }>;
}

export const labLevelOf = (doc: BaseDoc): number =>
  Math.max(0, ...doc.econ.buildings.filter((b) => b.type === 'RESEARCH_LAB').map((b) => b.level));

const BRANCHES: readonly TreeBranch[] = ['TRUNK', 'ATTACK', 'DEFENCE'];
const rootOf = (branch: TreeBranch): 'BRANCH_ATTACK' | 'BRANCH_DEFENCE' => (branch === 'ATTACK' ? 'BRANCH_ATTACK' : 'BRANCH_DEFENCE');

/** The first rule that holds the node's next level shut, in the order the rules check them: the tree's, then the Lab's level. */
function gateOf(doc: BaseDoc, id: TreeNodeId): TreeGate | null {
  const spec = treeNodeSpec(id);
  const trunk = branchLevels(doc.tree, 'TRUNK');
  if (spec.branch !== 'TRUNK' && trunk < BRANCH_OPENS_AT) return { kind: 'branch', have: trunk, need: BRANCH_OPENS_AT };
  if (spec.prereq !== null && levelIn(doc.tree, spec.prereq) < 2) return { kind: 'chain', node: spec.prereq, have: levelIn(doc.tree, spec.prereq), need: 2 };
  if (spec.tip) {
    const have = branchLevels(doc.tree, spec.branch);
    if (have < TIP_NEEDS) return { kind: 'tip', have, need: TIP_NEEDS };
  }
  const lab = labLevelOf(doc);
  const needs = nodeCost(id, levelIn(doc.tree, id) + 1).lab;
  return lab > 0 && lab < needs ? { kind: 'lab', level: needs } : null;
}

function nodeOf(doc: BaseDoc, id: TreeNodeId, now: number, running: TreeView['running']): TreeNodeView {
  const spec = treeNodeSpec(id);
  const level = levelIn(doc.tree, id);
  const max = treeNodeMaxLevel(id);
  const answer = applyCommand(doc, { kind: 'RESEARCH_NODE', node: id }, now);
  const refusal = answer.ok ? null : answer.code;
  const base = { id, branch: spec.branch, tip: spec.tip, level, max, refusal };
  if (running?.node === id) return { ...base, state: 'running', gate: null };
  if (level >= max) return { ...base, state: 'maxed', gate: null };
  const gate = gateOf(doc, id);
  return { ...base, state: gate === null ? 'open' : 'locked', gate };
}

/** The nodes the tree shows: none the rules close while what it raises is hidden (walls, owner 2026-12-17). */
const SHOWN = TREE_NODES.filter((n) => !V2_HIDDEN_TREE_NODES.has(n.id));

function edgesOf(doc: BaseDoc): TreeEdge[] {
  const trunk = branchLevels(doc.tree, 'TRUNK');
  const open = trunk >= BRANCH_OPENS_AT;
  const edges: TreeEdge[] = [];
  const add = (from: TreeSlot, to: TreeSlot, branch: TreeBranch, lit: boolean) => edges.push({ id: `${from}>${to}`, from, to, branch, lit });
  const chainEnds = new Set(SHOWN.filter((n) => !n.tip && !SHOWN.some((m) => m.prereq === n.id)).map((n) => n.id));
  for (const n of SHOWN) {
    if (n.branch === 'TRUNK') add(n.id, 'HUB', 'TRUNK', levelIn(doc.tree, n.id) > 0);
  }
  for (const branch of ['ATTACK', 'DEFENCE'] as const) add('HUB', rootOf(branch), branch, open);
  for (const n of SHOWN) {
    if (n.branch === 'TRUNK') continue;
    if (n.tip) {
      const lit = branchLevels(doc.tree, n.branch) >= TIP_NEEDS;
      for (const end of chainEnds) if (treeNodeSpec(end).branch === n.branch) add(end, n.id, n.branch, lit);
    } else if (n.prereq === null) add(rootOf(n.branch), n.id, n.branch, open);
    else add(n.prereq, n.id, n.branch, levelIn(doc.tree, n.prereq) >= 2);
  }
  return edges;
}

export function treeView(doc: BaseDoc, now: number): TreeView {
  const job = doc.researching;
  const running = job && 'node' in job ? { node: job.node, toLevel: job.toLevel, endsAt: job.endsAt } : null;
  const branches = Object.fromEntries(BRANCHES.map((branch) => [branch, {
    levels: branchLevels(doc.tree, branch),
    max: SHOWN.filter((n) => n.branch === branch && !n.tip).reduce((sum, n) => sum + n.effect.length, 0),
    open: branch === 'TRUNK' || branchLevels(doc.tree, 'TRUNK') >= BRANCH_OPENS_AT,
  }])) as TreeView['branches'];
  return { nodes: SHOWN.map((n) => nodeOf(doc, n.id, now, running)), edges: edgesOf(doc), running, branches };
}

export interface NodePrice { cost: number; resource: StoredResource; seconds: number; lab: number }
export interface NodeCardRow extends NodePrice { level: number; effect: number; state: 'done' | 'next' | 'later' }
export interface NodeCard {
  id: TreeNodeId;
  branch: TreeBranch;
  tip: boolean;
  level: number;
  max: number;
  state: TreeNodeState;
  gate: TreeGate | null;
  refusal: string | null;
  /** What it does now; null for nothing yet. The free capsule heals before its research does more. */
  nowEffect: number | null;
  nextEffect: number | null;
  price: NodePrice | null;
  rows: NodeCardRow[];
  /** Set when this very node is what the Lab is researching. */
  running: { toLevel: number; endsAt: number; finishGems: number } | null;
}

/** What the detail card of one node shows. */
export function nodeCard(doc: BaseDoc, id: TreeNodeId, now: number): NodeCard {
  const view = nodeOf(doc, id, now, treeView(doc, now).running);
  const level = view.level;
  const rows = Array.from({ length: view.max }, (_, i): NodeCardRow => ({
    level: i + 1, effect: nodeEffect(id, i + 1), ...nodeCost(id, i + 1), state: i + 1 <= level ? 'done' : i + 1 === level + 1 ? 'next' : 'later',
  }));
  const job = doc.researching;
  const running = job && 'node' in job && job.node === id
    ? { toLevel: job.toLevel, endsAt: job.endsAt, finishGems: speedUpGems(Math.max(0, Math.ceil((job.endsAt - now) / 1000))) }
    : null;
  return {
    id, branch: view.branch, tip: view.tip, level, max: view.max, state: view.state, gate: view.gate, refusal: view.refusal,
    nowEffect: level > 0 ? nodeEffect(id, level) : id === 'FIELD_REPAIR' ? capsuleHeal(FREE_CAPSULE) : null, nextEffect: level < view.max ? nodeEffect(id, level + 1) : null,
    price: level < view.max ? nodeCost(id, level + 1) : null, rows, running,
  };
}

export type EffectUnit = 'pct' | 'pctSec' | 'min' | 'slot';
const EFFECT_PARTS: Readonly<Record<TreeNodeId, { sign: '+' | '−' | ''; unit: EffectUnit }>> = {
  ORE_YIELD: { sign: '+', unit: 'pct' }, WIDE_STORES: { sign: '+', unit: 'pct' }, BUILD_DRONES: { sign: '−', unit: 'pct' },
  THRUSTERS: { sign: '−', unit: 'pct' }, FUEL_CYCLE: { sign: '−', unit: 'pct' }, FAST_PROBE: { sign: '+', unit: 'pct' },
  SHIP_GUNS: { sign: '+', unit: 'pct' }, HULL_PLATE: { sign: '+', unit: 'pct' }, WIDE_HOLD: { sign: '+', unit: 'pct' },
  FIELD_REPAIR: { sign: '', unit: 'pctSec' }, SIEGE_MASTER: { sign: '+', unit: 'slot' },
  HARD_BUILDINGS: { sign: '+', unit: 'pct' }, BARRIER_POWER: { sign: '+', unit: 'pct' }, TURRET_FIRE: { sign: '+', unit: 'pct' },
  TRAP_CHARGE: { sign: '+', unit: 'pct' }, EARLY_WARNING: { sign: '+', unit: 'min' },
  BURIED_VAULTS: { sign: '−', unit: 'pct' }, FORTRESS_SHIELD: { sign: '−', unit: 'pct' },
};
/** The sign and unit an effect number of `id` is written with ("−8 %", "+1 min", "2 s"). */
export const effectParts = (id: TreeNodeId): { sign: '+' | '−' | ''; unit: EffectUnit } => EFFECT_PARTS[id];

const WJ = '⁠';
const NBSP = ' ';

/** Keeps a signed or spaced percentage (e.g. "−%20", "+10%", "−20 %") on one line in every locale. */
export function keepSignedPercent(text: string): string {
  return text
    .replace(/([+\-−])(?=%?\d)/g, `$1${WJ}`)
    .replace(/%(?=\d)/g, `%${WJ}`)
    .replace(/(\d) (?=%)/g, `$1${NBSP}`)
    .replace(/(\d)(?=%)/g, `$1${WJ}`);
}
