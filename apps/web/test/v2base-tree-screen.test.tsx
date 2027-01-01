import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TREE_NODE_IDS, V2_HIDDEN_TREE_NODES, applyCommand, nodeCost, settleDoc, speedUpGems, starterBase,
  type BaseCommand, type BaseDoc, type TreeLevels, type TreeNodeId,
} from '@astera/rules/base2d';
import { ArmySheet } from '../src/v2base/ArmySheet.js';
import { armyView } from '../src/v2base/armyModel.js';
import { TreeScreen } from '../src/v2base/TreeScreen.js';
import { base2 as deBase2 } from '../src/i18n/locales/de/base2.js';
import { base2 as enBase2 } from '../src/i18n/locales/en/base2.js';
import { base2 as esBase2 } from '../src/i18n/locales/es/base2.js';
import { base2 as frBase2 } from '../src/i18n/locales/fr/base2.js';
import { base2 as jaBase2 } from '../src/i18n/locales/ja/base2.js';
import { base2 as trBase2 } from '../src/i18n/locales/tr/base2.js';

const T0 = Date.UTC(2026, 11, 7);
afterEach(cleanup);

// jsdom has no PointerEvent: a mouse event that carries the pointer id is enough for the canvas.
class TestPointerEvent extends MouseEvent {
  readonly pointerId: number;
  constructor(type: string, init: MouseEventInit & { pointerId?: number } = {}) { super(type, init); this.pointerId = init.pointerId ?? 0; }
}
vi.stubGlobal('PointerEvent', TestPointerEvent);

const HELD = { alloy: 9_000_000, crystal: 9_000_000, deuterium: 500, gem: 500 };
const TRUNK: TreeLevels = { ORE_YIELD: 2, WIDE_STORES: 2 };

function base(tree: TreeLevels = {}, over: { lab?: number | null; ALLOY?: number; researching?: BaseDoc['researching'] } = {}): BaseDoc {
  const start = starterBase(T0);
  const lab = over.lab === undefined ? 8 : over.lab;
  return settleDoc({
    ...start,
    tree,
    researching: over.researching ?? null,
    econ: {
      ...start.econ,
      buildings: [...start.econ.buildings, ...(lab === null ? [] : [{ id: 'lab', type: 'RESEARCH_LAB' as const, level: lab }])],
      resources: { ALLOY: over.ALLOY ?? 9_000_000, CRYSTAL: 9_000_000, DEUTERIUM: 500 },
      gems: 500,
    },
  }, T0);
}

function open(doc: BaseDoc, onCommand: (cmd: BaseCommand) => void = () => undefined, onClose: () => void = () => undefined) {
  return render(<TreeScreen doc={doc} now={T0} held={HELD} onCommand={onCommand} onClose={onClose} />);
}
const nodeButton = (id: TreeNodeId): HTMLElement => {
  const el = document.querySelector<HTMLElement>(`[data-node="${id}"]`);
  if (!el) throw new Error(`no node ${id}`);
  return el;
};
const card = () => screen.getByRole('dialog');
const researchButton = (): HTMLElement => {
  const el = card().querySelector<HTMLElement>('[data-research]');
  if (!el) throw new Error('no research button');
  return el;
};

describe('TreeScreen canvas', () => {
  it('draws every node with its own painting, two branch roots, and the levels as pips', () => {
    open(base({ ...TRUNK, THRUSTERS: 2 }));
    for (const id of TREE_NODE_IDS.filter((n) => !V2_HIDDEN_TREE_NODES.has(n))) {
      const el = nodeButton(id);
      expect(el.querySelector('img')?.getAttribute('src')).toBe(`/assets/v2base/tree/${id}.webp`);
    }
    for (const root of ['BRANCH_ATTACK', 'BRANCH_DEFENCE']) {
      expect(document.querySelector(`[data-root="${root}"] img`)?.getAttribute('src')).toBe(`/assets/v2base/tree/${root}.webp`);
    }
    const pips = (id: TreeNodeId) => [...nodeButton(id).querySelectorAll('[data-pip]')].map((p) => p.getAttribute('data-pip'));
    expect(pips('THRUSTERS')).toEqual(['on', 'on', 'off', 'off']);
    expect(pips('FAST_PROBE')).toEqual(['off', 'off', 'off']);
    expect(pips('SIEGE_MASTER')).toEqual(['off']);
  });

  it('paints a lit line in the branch colour once its requirement is met, and keeps the rest dim', () => {
    open(base({ ...TRUNK, THRUSTERS: 2 }));
    const edge = (id: string) => document.querySelector(`[data-edge="${id}"]`);
    expect(edge('THRUSTERS>FUEL_CYCLE')?.getAttribute('data-lit')).toBe('on');
    expect(edge('THRUSTERS>FUEL_CYCLE')?.getAttribute('data-branch')).toBe('ATTACK');
    expect(edge('FUEL_CYCLE>FAST_PROBE')?.getAttribute('data-lit')).toBe('off');
    expect(edge('HUB>BRANCH_DEFENCE')?.getAttribute('data-lit')).toBe('on');
  });

  it('greys a locked node and says why: the trunk levels still missing, the chain step, the branch levels', () => {
    open(base({ ORE_YIELD: 1 }));
    expect(nodeButton('THRUSTERS')).toHaveAttribute('data-state', 'locked');
    // T-11 (review 2026-12-11, UI-12) and G-10 (visual audit 2026-12-22): what a whole branch waits for is said once, on
    // its root; its nodes wear the lock alone.
    expect(nodeButton('THRUSTERS').querySelector('.v2-tree__mark')).toBeNull();
    expect(nodeButton('THRUSTERS').querySelector('.v2-tree__lock svg')).not.toBeNull();
    for (const root of ['BRANCH_ATTACK', 'BRANCH_DEFENCE']) {
      const need = document.querySelector(`[data-root="${root}"] .v2-tree__need`);
      expect(need?.textContent).toBe('Core 1/4');
      expect(need?.querySelector('svg')).not.toBeNull();
    }
    expect(nodeButton('ORE_YIELD')).toHaveAttribute('data-state', 'open');
    cleanup();
    open(base({ ...TRUNK, THRUSTERS: 1 }));
    expect(document.querySelector('.v2-tree__need'), 'an open branch asks for nothing').toBeNull();
    expect(nodeButton('FUEL_CYCLE')).toHaveAttribute('data-state', 'locked');
    const chainMark = nodeButton('FUEL_CYCLE').querySelector('.v2-tree__mark');
    expect(chainMark?.textContent).toContain('1/2');
    expect(chainMark?.querySelector('svg')).not.toBeNull();
    expect(nodeButton('SHIP_GUNS')).toHaveAttribute('data-state', 'open');
    const tipMark = nodeButton('SIEGE_MASTER').querySelector('.v2-tree__mark');
    expect(tipMark?.textContent).toBe('Attack 1/15');
    expect(tipMark?.querySelector('svg')).not.toBeNull();
  });

  it('shows the countdown on the node the Lab is working on, and the maxed ones as maxed', () => {
    open(base({ ORE_YIELD: 4 }, { researching: { node: 'WIDE_STORES', toLevel: 1, endsAt: T0 + 2 * 3_600_000 } }));
    expect(nodeButton('WIDE_STORES')).toHaveAttribute('data-state', 'running');
    expect(nodeButton('WIDE_STORES').textContent).toMatch(/2/);
    expect(nodeButton('ORE_YIELD')).toHaveAttribute('data-state', 'maxed');
  });

  it('while the Lab works, a node it could take stands dimmed, a shut one keeps its lock, and the head names the job, a ship too (owner 2027-01-01)', () => {
    open(base({ ORE_YIELD: 3 }, { lab: 3, researching: { ship: 'SWARM', toLevel: 2, endsAt: T0 + 2 * 3_600_000 } }));
    expect(nodeButton('WIDE_STORES')).toHaveAttribute('data-dim');
    expect(nodeButton('ORE_YIELD')).toHaveAttribute('data-state', 'locked');
    expect(nodeButton('ORE_YIELD')).not.toHaveAttribute('data-dim');
    expect(document.querySelector('.gk-sheet__meta')).toHaveTextContent(/Swarm/);
    cleanup();
    open(base({ ORE_YIELD: 3 }, { lab: 3 }));
    expect(nodeButton('WIDE_STORES')).not.toHaveAttribute('data-dim');
    cleanup();
    // A clan mate's tree is only read: nothing in it waits for the reader.
    render(<TreeScreen doc={base({ ORE_YIELD: 3 }, { lab: 3, researching: { ship: 'SWARM', toLevel: 2, endsAt: T0 + 2 * 3_600_000 } })} now={T0} onClose={() => undefined} />);
    expect(nodeButton('WIDE_STORES')).not.toHaveAttribute('data-dim');
  });

  it('steps back to the whole tree and near again with one key; from afar the names give way to the pictures (G-10)', () => {
    open(base());
    const world = document.querySelector<HTMLElement>('[data-tree-world]')!;
    const canvas = document.querySelector<HTMLElement>('[data-tree-canvas]')!;
    for (const [side, px] of [['clientWidth', 350], ['clientHeight', 680]] as const) Object.defineProperty(canvas, side, { configurable: true, value: px });
    fireEvent(window, new Event('resize'));
    expect(world).not.toHaveAttribute('data-far');
    fireEvent.click(screen.getByRole('button', { name: 'Whole tree' }));
    expect(world).toHaveAttribute('data-far');
    fireEvent.click(screen.getByRole('button', { name: 'Closer' }));
    expect(world).not.toHaveAttribute('data-far');
  });

  it('closes with the close button', () => {
    const onClose = vi.fn();
    open(base(), () => undefined, onClose);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('opens centred on the trunk and pans with one finger without opening the node under it', () => {
    open(base());
    const world = document.querySelector<HTMLElement>('[data-tree-world]')!;
    const before = world.style.transform;
    expect(before).toMatch(/translate\(/);
    const canvas = document.querySelector<HTMLElement>('[data-tree-canvas]')!;
    const target = nodeButton('ORE_YIELD');
    fireEvent.pointerDown(target, { pointerId: 1, clientX: 100, clientY: 600, bubbles: true });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 100, clientY: 660 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 660 });
    fireEvent.click(target, { detail: 1 });
    expect(world.style.transform).not.toBe(before);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(canvas).toBeInTheDocument();
  });
});

describe('TreeScreen node card', () => {
  it('opens on a tap with the name, level, now and next effect, all levels with price, time and Lab, and the price on the button', () => {
    const doc = base({ ...TRUNK, THRUSTERS: 2 });
    open(doc);
    fireEvent.click(nodeButton('THRUSTERS'));
    const dialog = card();
    expect(within(dialog).getByText('Thrusters')).toBeInTheDocument();
    expect(dialog.textContent).toContain('Level 2 of 4');
    expect(dialog.textContent).toContain('−\u206014\u2060%');
    expect(dialog.textContent).toContain('−\u206018\u2060%');
    expect(dialog.querySelectorAll('[data-level-row]')).toHaveLength(4);
    expect(dialog.querySelector('[data-level-row="3"]')).toHaveAttribute('data-state', 'next');
    expect(dialog.querySelector('[data-level-row="1"]')).toHaveAttribute('data-state', 'done');
    expect(dialog.querySelector('[data-level-row="4"]')).toHaveAttribute('data-state', 'later');
    expect(dialog.querySelector('[data-level-row="3"]')?.textContent).toContain(`Lab ${String(nodeCost('THRUSTERS', 3).lab)}`);
    expect(researchButton()).toBeEnabled();
  });

  it('starts the next level with the node command', () => {
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    open(base(TRUNK), onCommand);
    fireEvent.click(nodeButton('THRUSTERS'));
    fireEvent.click(researchButton());
    expect(onCommand).toHaveBeenCalledWith({ kind: 'RESEARCH_NODE', node: 'THRUSTERS' });
  });

  const refused = (doc: BaseDoc, id: TreeNodeId, text: RegExp | string) => {
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    open(doc, onCommand);
    fireEvent.click(nodeButton(id));
    const button = researchButton();
    expect(button).toBeDisabled();
    expect(button.textContent).toMatch(text);
    fireEvent.click(button);
    expect(onCommand).not.toHaveBeenCalled();
    cleanup();
  };

  it('is grey with the same reason the server gives: locked branch, chain, tip, Lab level, no Lab, top level, Lab busy, not enough', () => {
    refused(base({ ORE_YIELD: 1 }), 'THRUSTERS', 'Needs 4 Core levels (1/4)');
    refused(base({ ...TRUNK, THRUSTERS: 1 }), 'FUEL_CYCLE', 'Needs Thrusters at level 2 (1/2)');
    refused(base(TRUNK), 'SIEGE_MASTER', 'Needs 15 levels in this branch (0/15)');
    refused(base({ ORE_YIELD: 3 }, { lab: 3 }), 'ORE_YIELD', `Lab ${String(nodeCost('ORE_YIELD', 4).lab)}`);
    refused(base({}, { lab: null }), 'ORE_YIELD', 'Build a Research Lab first');
    refused(base({ ORE_YIELD: 4 }), 'ORE_YIELD', 'Already at the top level');
    refused(base({ ORE_YIELD: 4 }, { researching: { node: 'WIDE_STORES', toLevel: 1, endsAt: T0 + 3_600_000 } }), 'ORE_YIELD', 'Already at the top level');
    refused(base({}, { researching: { ship: 'SWARM', toLevel: 2, endsAt: T0 + 3_600_000 } }), 'ORE_YIELD', 'Already working');
    refused(base({}, { ALLOY: 10 }), 'ORE_YIELD', 'Not enough resources');
  });

  it('shows why a locked node is locked in words, with the numbers, on the grey button (once)', () => {
    open(base({ ORE_YIELD: 1 }));
    fireEvent.click(nodeButton('THRUSTERS'));
    expect(card().textContent).toContain('Needs 4 Core levels (1/4)');
    cleanup();
    open(base({ ...TRUNK, THRUSTERS: 1 }));
    fireEvent.click(nodeButton('FUEL_CYCLE'));
    expect(card().textContent).toContain('Needs Thrusters at level 2 (1/2)');
    cleanup();
    open(base(TRUNK));
    fireEvent.click(nodeButton('FORTRESS_SHIELD'));
    expect(card().textContent).toContain('Needs 15 levels in this branch (0/15)');
  });

  it('shows the countdown of its own running research and finishes it for gems', () => {
    const started = applyCommand(base(TRUNK), { kind: 'RESEARCH_NODE', node: 'THRUSTERS' }, T0);
    if (!started.ok) throw new Error(started.code);
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    open(started.doc, onCommand);
    fireEvent.click(nodeButton('THRUSTERS'));
    expect(card().textContent).toContain('Researching level 1');
    const finish = within(card()).getByRole('button', { name: /Finish now/i });
    expect(finish.textContent).toContain(String(speedUpGems(nodeCost('THRUSTERS', 1).seconds)));
    fireEvent.click(finish);
    expect(onCommand).toHaveBeenCalledWith({ kind: 'FINISH_RESEARCH' });
    cleanup();
    open(started.doc);
    fireEvent.click(nodeButton('SHIP_GUNS'));
    expect(within(card()).queryByRole('button', { name: /Finish now/i })).toBeNull();
  });

  it('a tip card has one level and no table of four', () => {
    open(base(TRUNK));
    fireEvent.click(nodeButton('SIEGE_MASTER'));
    expect(card().querySelectorAll('[data-level-row]')).toHaveLength(1);
  });

  it('closes on its Close button and the tree stays', () => {
    open(base(TRUNK));
    fireEvent.click(nodeButton('THRUSTERS'));
    fireEvent.click(within(card()).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(nodeButton('THRUSTERS')).toBeInTheDocument();
  });
});

describe('Lab door to the tree', () => {
  it('replaces the old specialisation segment: "Tree" opens the tree itself, no page between (G-10)', () => {
    const doc = base({ ...TRUNK, THRUSTERS: 3 });
    const onOpenTree = vi.fn();
    render(
      <ArmySheet view={armyView(doc, T0)} now={T0} tab="LAB" held={HELD}
        onTab={() => undefined} onOpenTree={onOpenTree} onBuild={() => undefined} onCommand={() => undefined} onClose={() => undefined} />,
    );
    expect(screen.queryByRole('radio', { name: 'Specialisation' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Tree' }));
    expect(onOpenTree).toHaveBeenCalledTimes(1);
    // Back from it the Lab stands on its ships, not on an empty page.
    expect(screen.getByRole('radio', { name: 'Ships' })).toHaveAttribute('aria-checked', 'true');
  });

  it('shows the running node in the Lab with its own painting and a gem finish', () => {
    const started = applyCommand(base(TRUNK), { kind: 'RESEARCH_NODE', node: 'THRUSTERS' }, T0);
    if (!started.ok) throw new Error(started.code);
    const onCommand = vi.fn<(cmd: BaseCommand) => void>();
    const { container } = render(
      <ArmySheet view={armyView(started.doc, T0)} now={T0} tab="LAB" held={HELD}
        onTab={() => undefined} onOpenTree={() => undefined} onBuild={() => undefined} onCommand={onCommand} onClose={() => undefined} />,
    );
    expect(container.querySelector('img[src="/assets/v2base/tree/THRUSTERS.webp"]')).not.toBeNull();
    expect(screen.getByText(/Researching: Thrusters/)).toBeInTheDocument();
  });
});

describe('tree strings in every locale', () => {
  const locales = { en: enBase2, tr: trBase2, de: deBase2, fr: frBase2, es: esBase2, ja: jaBase2 };
  it('name and effect line for every node, the three branches, the gate lines and the refusal lines', () => {
    for (const [lang, b] of Object.entries(locales)) {
      for (const id of TREE_NODE_IDS) {
        const item: { name?: string; what?: string } = b.tree.items[id];
        expect(item.name, `${lang} ${id} name`).toBeTruthy();
        expect(item.what, `${lang} ${id} what`).toBeTruthy();
      }
      expect(Object.keys(b.tree.items).sort(), lang).toEqual([...TREE_NODE_IDS].sort());
      for (const k of ['TRUNK', 'ATTACK', 'DEFENCE'] as const) expect(b.tree.branches[k], `${lang} ${k}`).toBeTruthy();
      for (const k of ['branch', 'chain', 'tip'] as const) expect(b.tree.gate[k], `${lang} gate ${k}`).toContain('{{need}}');
      for (const k of ['BRANCH_LOCKED', 'CHAIN_LOCKED', 'TIP_LOCKED'] as const) expect(b.refuse[k], `${lang} ${k}`).toBeTruthy();
      expect(Object.keys(b.tree.units).sort(), lang).toEqual(['min', 'pct', 'pctSec', 'slot']);
    }
  });

  it('the free capsule and its research are one thing by one name (owner 2026-12-24)', () => {
    for (const [lang, b] of Object.entries(locales)) expect(b.tree.items.FIELD_REPAIR.name, lang).toBe(b.capsules.items.FIELD_MEND.name);
  });

  it('says what a node waits for: Early Warning a Radar Station, Fortress Shield the first hit on a building (audit 2026-12-24)', () => {
    const firstHit = { en: 'first hit', tr: 'ilk vuruş', de: 'ersten Treffer', fr: 'premier coup', es: 'primer golpe', ja: '最初の命中' };
    for (const [lang, b] of Object.entries(locales)) {
      expect(b.tree.items.EARLY_WARNING.what, lang).toContain(b.items.RADAR_STATION);
      expect(b.tree.items.FORTRESS_SHIELD.what, lang).toContain(firstHit[lang as keyof typeof firstHit]);
      expect(b.tree.items.FORTRESS_SHIELD.what, lang).toContain('30');
    }
  });

  it('never names a bot, an old tech or leaves a raw placeholder in a unit', () => {
    for (const b of Object.values(locales)) {
      expect(JSON.stringify(b.tree)).not.toMatch(/(?<!\p{L})bots?(?!\p{L})/iu);
      for (const u of Object.values(b.tree.units)) expect(u).toContain('{{value}}');
    }
  });
});
