import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { treeNodeSpec, type BaseCommand, type BaseDoc, type TreeNodeId } from '@astera/rules/base2d';
import { CostLine, GameButton, Glyph, RoundButton, StatusChip, longTitle } from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { countdown, roughDuration } from '../lib/time.js';
import { useNativeBack } from '../platform/nativeBack.js';
import { Sheet, SheetClose } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { costOf } from './cost.js';
import { SpeedupAd } from '../ui/AdButton.js';
import { timeLeft } from './hudModel.js';
import { refusalKey } from './names.js';
import {
  TREE_ZOOM, initialTreeView, pannedTree, pinchedTree, wholeTreeView, type TreeCamera, type TreeScreen as Screen,
} from './treeCamera.js';
import {
  TREE_BACKDROP, TREE_HUB, TREE_WORLD, edgeRoute, effectParts, keepSignedPercent, labLevelOf, nodeCard, routePath, treeArt, treeBox, treeView,
  type NodeCard, type TreeGate, type TreeNodeView,
} from './treeModel.js';

interface Held { alloy: number; crystal: number; deuterium: number; gem: number }

/** Pointer travel (px) that turns a press on a node into a pan instead of a tap. */
const SLOP_PX = 8;

/** The room the canvas has: its own box (between the top bar and the dock), the window where nothing is measured. */
const roomOf = (el: HTMLElement | null): Screen =>
  el && el.clientWidth > 0 && el.clientHeight > 0 ? { width: el.clientWidth, height: el.clientHeight } : { width: window.innerWidth, height: window.innerHeight };

/**
 * THE RESEARCH TREE (docs/arastirma-agaci-plani-2026-12-06.md, "Ekran"): a full-screen canvas, one finger pans, two
 * zoom. The trunk sits at the bottom, Attack climbs up-left, Defence up-right, the tips on top. A tap on a node opens
 * its card; the press is grey for the very reason the rules would refuse it (`treeModel`).
 */
export function TreeScreen({ doc, now, held, onCommand, onClose }: {
  doc: BaseDoc;
  now: number;
  /** What the commander holds and where an order goes; without them the tree is only read (a clan mate's, owner 2026-12-26). */
  held?: Held;
  onCommand?: (cmd: BaseCommand) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const orders = held && onCommand ? { held, onCommand } : null;
  const view = treeView(doc, now);
  // It opens on what can be researched next, once that is past the trunk (G-10).
  const [next] = useState<TreeNodeId | null>(() => { const open = view.nodes.find((n) => n.state === 'open'); return open && open.branch !== 'TRUNK' ? open.id : null; });
  const [camera, setCamera] = useState<TreeCamera>(() => initialTreeView(roomOf(null), next));
  const [chosen, setChosen] = useState<TreeNodeId | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  useNativeBack(root, onClose);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;
  /** The camera moves at once in the ref, so several touch moves inside one frame add up instead of overwriting each other. */
  const steer = useCallback((next: TreeCamera): void => { cameraRef.current = next; setCamera(next); }, []);
  useLayoutEffect(() => { steer(initialTreeView(roomOf(room.current), next)); }, [steer, next]);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(false);
  const travel = useRef({ x: 0, y: 0 });

  const far = camera.zoom < TREE_ZOOM.far;
  const nodeName = (id: TreeNodeId): string => t(`base2.tree.items.${id}.name`);

  useEffect(() => {
    const move = (e: PointerEvent): void => {
      const was = fingers.current.get(e.pointerId);
      if (!was) return;
      const screen = roomOf(room.current);
      if (fingers.current.size === 1) {
        travel.current = { x: travel.current.x + Math.abs(e.clientX - was.x), y: travel.current.y + Math.abs(e.clientY - was.y) };
        if (Math.hypot(travel.current.x, travel.current.y) > SLOP_PX) moved.current = true;
        if (moved.current) steer(pannedTree(cameraRef.current, screen, e.clientX - was.x, e.clientY - was.y));
        fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        return;
      }
      const others = [...fingers.current.entries()].filter(([id]) => id !== e.pointerId);
      const other = others[0]?.[1];
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!other) return;
      moved.current = true;
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before < 1) return;
      steer(pinchedTree(cameraRef.current, screen, {
        factor: after / before, x: (e.clientX + other.x) / 2, y: (e.clientY + other.y) / 2,
        dx: (e.clientX - was.x) / 2, dy: (e.clientY - was.y) / 2,
      }));
    };
    const up = (e: PointerEvent): void => { fingers.current.delete(e.pointerId); };
    const resize = (): void => { steer(pannedTree(cameraRef.current, roomOf(room.current), 0, 0)); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('resize', resize);
    };
  }, [steer]);

  const down = useCallback((e: ReactPointerEvent): void => {
    if (fingers.current.size === 0) { moved.current = false; travel.current = { x: 0, y: 0 }; }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }, []);
  const choose = (id: TreeNodeId): void => { if (!moved.current) setChosen(id); };

  // Dim lines first, so a lit line that shares a run with a dim one is drawn over it.
  const edges = [...view.edges].sort((x, y) => Number(x.lit) - Number(y.lit));
  return (
    <div ref={root} className="v2-tree gk-skin gk-sheet" data-tree-screen="" data-native-back-layer="context">
      <div className="v2-tree__inner">
        <header className="gk-sheet__head" data-tone="self">
          <img className="gk-sheet__art" src={itemArt('RESEARCH_LAB')} alt="" draggable={false} />
          <div className="min-w-0">
            <div className="gk-sheet__line">
              <p className="gk-sheet__eyebrow">{`${t('base2.items.RESEARCH_LAB')} · ${t('base2.army.levelShort', { level: labLevelOf(doc) })}`}</p>
              {view.running && (
                <div className="gk-sheet__meta">
                  <StatusChip tone="info" glyph="clock" label={nodeName(view.running.node)} value={countdown(timeLeft(view.running.endsAt - now))} />
                </div>
              )}
            </div>
            <h2 className="gk-sheet__title gk-display gk-outlined" {...longTitle(t('base2.tree.title'))}>{t('base2.tree.title')}</h2>
          </div>
          <SheetClose onClose={onClose} small />
        </header>
        <div ref={room} className="v2-tree__canvas" data-tree-canvas="" onPointerDown={down} style={{ backgroundImage: `url(${TREE_BACKDROP})` }}>
          <div className="v2-tree__world" data-tree-world="" {...(far ? { 'data-far': '' } : {})} style={{
            width: TREE_WORLD.width, height: TREE_WORLD.height,
            transform: `translate(${camera.x.toFixed(2)}px, ${camera.y.toFixed(2)}px) scale(${camera.zoom.toFixed(4)})`,
          }}>
            <svg className="v2-tree__lines" width={TREE_WORLD.width} height={TREE_WORLD.height} aria-hidden="true">
              {edges.map((e) => <path key={`under-${e.id}`} className="v2-tree__groove" d={routePath(edgeRoute(e))} />)}
              {edges.map((e) => <path key={e.id} data-edge={e.id} data-branch={e.branch} data-lit={e.lit ? 'on' : 'off'} d={routePath(edgeRoute(e))} />)}
              <rect className="v2-tree__hub" x={TREE_HUB.x - 8} y={TREE_HUB.y - 8} width={16} height={16} transform={`rotate(45 ${String(TREE_HUB.x)} ${String(TREE_HUB.y)})`} />
            </svg>
            {(['BRANCH_ATTACK', 'BRANCH_DEFENCE'] as const).map((slot) => {
              const branch = slot === 'BRANCH_ATTACK' ? 'ATTACK' : 'DEFENCE';
              const info = view.branches[branch];
              const box = treeBox(slot);
              // What the whole branch waits for, said once here instead of on each of its nodes (G-10).
              const gate = view.nodes.find((n) => n.branch === branch && n.gate?.kind === 'branch')?.gate;
              return (
                <div key={slot} className="v2-tree__root" data-root={slot} data-open={info.open ? 'on' : 'off'} data-branch={branch}
                  style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }}>
                  <img src={treeArt(slot)} alt="" draggable={false} />
                  <span className="v2-tree__label">{t(`base2.tree.branches.${branch}`)}</span>
                  {gate?.kind === 'branch'
                    ? <span className="gk-num v2-tree__need"><Glyph id="lock" />{`${t('base2.tree.branches.TRUNK')} ${String(gate.have)}/${String(gate.need)}`}</span>
                    : <span className="gk-num v2-tree__count">{`${String(info.levels)}/${String(info.max)}`}</span>}
                </div>
              );
            })}
            {view.nodes.map((n) => (
              <NodeButton key={n.id} node={n} name={nodeName(n.id)} left={view.running?.node === n.id ? countdown(timeLeft(view.running.endsAt - now)) : null} onPress={() => { choose(n.id); }} />
            ))}
          </div>
          <div className="v2-tree__zoom" onPointerDown={(e) => { e.stopPropagation(); }}>
            <RoundButton glyph="zoom" label={t(far ? 'base2.tree.closer' : 'base2.tree.whole')}
              onPress={() => { const screen = roomOf(room.current); steer(far ? initialTreeView(screen, next) : wholeTreeView(screen)); }} />
          </div>
        </div>
      </div>
      <div className="v2-tree__rim" aria-hidden="true" />
      {chosen && <NodeSheet doc={doc} id={chosen} now={now} orders={orders} name={nodeName(chosen)} onClose={() => { setChosen(null); }} />}
    </div>
  );
}

function gateText(t: TFunction, gate: TreeGate): string {
  switch (gate.kind) {
    case 'branch': return t('base2.tree.gate.branch', { need: gate.need, have: gate.have });
    case 'chain': return t('base2.tree.gate.chain', { need: gate.need, have: gate.have, name: t(`base2.tree.items.${gate.node}.name`) });
    case 'tip': return t('base2.tree.gate.tip', { need: gate.need, have: gate.have });
    case 'lab': return t('base2.army.labNeeds', { level: gate.level });
  }
}

/** A node's card: its picture, name, and at its foot the level pips, or why it is shut ("Core 1/4", "Lab 5"), or the clock of its running level. */
function NodeButton({ node, name, left, onPress }: { node: TreeNodeView; name: string; left: string | null; onPress: () => void }) {
  const { t } = useTranslation();
  const mark = node.gate === null || node.gate.kind === 'branch' ? null
    : node.gate.kind === 'lab' ? t('base2.army.labNeeds', { level: node.gate.level })
      : node.gate.kind === 'tip' ? `${t(`base2.tree.branches.${node.branch}`)} ${String(node.gate.have)}/${String(node.gate.need)}`
        : `${String(node.gate.have)}/${String(node.gate.need)}`;
  const gateLocked = left === null && node.gate !== null && node.gate.kind !== 'lab';
  const box = treeBox(node.id);
  return (
    <button type="button" className="v2-tree__node" data-node={node.id} data-state={node.state} data-branch={node.branch} data-tip={node.tip ? '' : undefined}
      style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }} aria-label={name} onClick={onPress}>
      <span className="v2-tree__icon">
        <img src={treeArt(node.id)} alt="" draggable={false} />
        {node.state === 'locked' && <span className="v2-tree__lock"><Glyph id="lock" /></span>}
      </span>
      <span className="v2-tree__name">{name}</span>
      <span className="v2-tree__pips" aria-hidden="true">
        {Array.from({ length: node.max }, (_, i) => <i key={i} data-pip={i < node.level ? 'on' : 'off'} />)}
      </span>
      {(left !== null || mark !== null) && (
        <span className="gk-num v2-tree__mark" title={left === null && node.gate !== null ? gateText(t, node.gate) : undefined}>
          {left !== null ? <Glyph id="clock" /> : gateLocked ? <Glyph id="lock" /> : null}
          {left ?? mark}
        </span>
      )}
    </button>
  );
}

type Orders = { held: Held; onCommand: (cmd: BaseCommand) => void } | null;

function NodeSheet({ doc, id, now, orders, name, onClose }: {
  doc: BaseDoc; id: TreeNodeId; now: number; orders: Orders; name: string; onClose: () => void;
}) {
  const { t } = useTranslation();
  const card = nodeCard(doc, id, now);
  const spec = treeNodeSpec(id);
  const effect = (value: number): string => keepSignedPercent(t(`base2.tree.units.${effectParts(id).unit}`, { value: `${effectParts(id).sign}${String(value)}` }));
  const gated = card.state === 'locked' || card.gate?.kind === 'lab';
  // A node at its top level says so, even while the Lab is busy (the rules would say "busy" first).
  const reason = card.state === 'maxed' ? t('base2.refuse.MAX_LEVEL')
    : card.refusal === null ? null
      : gated && card.gate ? gateText(t, card.gate)
        : t(`base2.refuse.${refusalKey(card.refusal)}`);
  const price = card.price;
  return (
    <Sheet kit={{ tone: 'self', art: treeArt(id), meta: t('base2.tree.levelOf', { level: card.level, max: card.max }) }} title={name}
      detents={['fit']} placement="page" onClose={onClose}
      footer={card.running || !orders ? undefined : (
        <GameButton tone="action" size="lg" wide heavy marks={{ 'data-research': '' }} disabledReason={reason}
          cost={price ? <CostLine cost={costOf(price.resource, price.cost)} held={orders.held} /> : undefined}
          onPress={() => { orders.onCommand({ kind: 'RESEARCH_NODE', node: id }); onClose(); }}>{t('base2.tree.research')}</GameButton>
      )}>
      <div className="v2-tree-card" data-branch={spec.branch} data-tip={spec.tip ? '' : undefined}>
        <p className="v2-tree-card__what">{t(`base2.tree.items.${id}.what`)}</p>
        <div className="v2-tree-card__now">
          <Fig label={t('base2.tree.now')} value={card.nowEffect === null ? '—' : effect(card.nowEffect)} />
          <Fig label={t('base2.tree.next')} value={card.nextEffect === null ? t('base2.tree.top') : effect(card.nextEffect)} hot={card.nextEffect !== null} />
        </div>
        {card.running && <RunningRow card={card} name={name} now={now} orders={orders} t={t} />}
        <div className="v2-tree-card__table" role="table" aria-label={t('base2.tree.table')}>
          {card.rows.map((r) => (
            <div key={r.level} className="v2-tree-card__row" role="row" data-level-row={r.level} data-state={r.state}>
              <span className="gk-num v2-tree-card__lv">{r.level}</span>
              <span className="v2-tree-card__eff">{effect(r.effect)}</span>
              <span className="gk-num v2-tree-card__cost"><img src={RESOURCE_ART[r.resource === 'CRYSTAL' ? 'crystal' : 'alloy']} alt="" draggable={false} />{compact(r.cost)}</span>
              <span className="gk-num v2-tree-card__time">{roughDuration(r.seconds / 60)}</span>
              <span className="gk-num v2-tree-card__lab">{t('base2.army.labNeeds', { level: r.lab })}</span>
            </div>
          ))}
        </div>
      </div>
    </Sheet>
  );
}

function Fig({ label, value, hot = false }: { label: string; value: string; hot?: boolean }) {
  return (
    <div className="v2-tree-card__fig" data-hot={hot ? '' : undefined}>
      <span className="v2-tree-card__figlabel">{label}</span>
      <span className="gk-num v2-tree-card__figvalue">{value}</span>
    </div>
  );
}

function RunningRow({ card, name, now, orders, t }: { card: NodeCard; name: string; now: number; orders: Orders; t: TFunction }) {
  const job = card.running;
  if (!job) return null;
  return (
    <div className="v2-tree-card__running">
      <span>{t('base2.tree.researching', { level: job.toLevel })}</span>
      <span className="gk-num">{countdown(timeLeft(job.endsAt - now))}</span>
      {orders && (
        <span className="gk-srow__acts">
          <SpeedupAd target={{ targetKind: 'research' }} endsAt={job.endsAt} now={now} />
          <GameButton tone="self" size="sm" heavy onPress={() => { orders.onCommand({ kind: 'FINISH_RESEARCH' }); }} cost={<CostLine cost={costOf('GEMS', job.finishGems)} held={orders.held} />}
            disabledReason={orders.held.gem < job.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null}
            spoken={`${t('base2.card.finish')}: ${name}`}>{t('base2.builder.finish')}</GameButton>
        </span>
      )}
    </div>
  );
}
