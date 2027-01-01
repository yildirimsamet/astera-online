import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MODULES, MODULE_MAX_LEVEL, SHIPS, type BaseCommand, type BaseItemType, type CapsuleType, type ModuleId, type ShipPrice, type ShipType, type TreeNodeId } from '@astera/rules/base2d';
import {
  Choices, CostLine, Dialog, EmptyState, FitCard, FitStage, GameButton, GameTabs, Glyph, PartCard, PartRow, PortraitTile, ProgressBar, RoomGauge, SectionTag, ShipCard,
  type GlyphId, type PartCardFooter, type PartSlotView,
} from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { cardClock, countdown } from '../lib/time.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { PART_ART, PART_TINT, capsuleArt, itemArt } from './art.js';
import { useShipArt } from './shipSkin.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { capsuleEffect, partEffect, partSlots, refit, type ArmyView, type ModuleRow } from './armyModel.js';
import { PartDialog, usePartViews } from './PartDialog.js';
import { costOf } from './cost.js';
import { timeLeft } from './hudModel.js';
import { refusalKey } from './names.js';
import { useShipCards } from './shipCards.js';
import { SpeedupAd } from '../ui/AdButton.js';
import { ShipInfoSheet } from './ShipInfoSheet.js';
import { TrainQueue } from './TrainQueue.js';
import { treeArt } from './treeModel.js';

/**
 * THE ARMY (notebook §10.7, step 4.5). Four shelves: the Shipyard trains (a tap queues one ship,
 * paid up front, into the hangars' room), the Lab raises a ship type or specialisation tech, the
 * Repair Yard mends the wounded and rebuilds the wrecks (owner 2026-12-02: wounds persist).
 */
export type ArmyTab = 'SHIPYARD' | 'LAB' | 'REPAIR' | 'CAPSULES' | 'WORKSHOP';
type LabSegment = 'SHIPS' | 'TREE';
const TABS: readonly ArmyTab[] = ['SHIPYARD', 'LAB', 'REPAIR', 'CAPSULES', 'WORKSHOP'];
/** Five across a phone: each name under its mark, so none breaks mid-word. */
const TAB_GLYPH: Readonly<Record<ArmyTab, GlyphId>> = { SHIPYARD: 'rocket', LAB: 'flask', REPAIR: 'repair', CAPSULES: 'crate', WORKSHOP: 'settings' };
const LAB_SEGMENTS: readonly LabSegment[] = ['SHIPS', 'TREE'];
const PRICE_ART: Readonly<Record<string, string>> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };
const heldOf = (held: { alloy: number; crystal: number; deuterium: number; gem: number }, resource: string): number =>
  resource === 'ALLOY' ? held.alloy : resource === 'CRYSTAL' ? held.crystal : resource === 'DEUTERIUM' ? held.deuterium : held.gem;
/** A price as the ship card shows it: a tag for each resource it asks, marked where the store is short. */
const priceTags = (cost: ShipPrice, held: Parameters<typeof heldOf>[0]) => (['ALLOY', 'CRYSTAL', 'DEUTERIUM'] as const)
  .filter((r) => cost[r] > 0).map((r) => ({ art: PRICE_ART[r]!, amount: compact(cost[r]), short: heldOf(held, r) < cost[r] }));

export function ArmySheet({ view, now, tab, held, guideShip = null, guideWaiting = false, onTab, onOpenTree, onBuild, onCommand, onClose }: {
  view: ArmyView;
  now: number;
  tab: ArmyTab;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  /** When onboarding guides the player to train one specific ship, lock all other tabs and cards. */
  guideShip?: ShipType | null;
  /** True during onboarding TRAIN_WAIT: keep modal open so player watches the queue finish live. */
  guideWaiting?: boolean;
  onTab: (tab: ArmyTab) => void;
  /** A department without its building: opens the building list at its shelf. */
  onBuild: (type: BaseItemType) => void;
  /** Opens the research tree over the sheet. */
  onOpenTree: () => void;
  onCommand: (cmd: BaseCommand) => void;
  onClose: () => void;
}) {
  const artOf = useShipArt();
  const { t } = useTranslation();
  const why = (code: string | null) => (code === null || code === 'NOT_ENOUGH' ? null : t(`base2.refuse.${refusalKey(code)}`));
  const name = (ship: ShipType) => t(`base2.ships.${ship}`);
  const nodeName = (id: TreeNodeId) => t(`base2.tree.items.${id}.name`);
  /** The ship whose information is open over the shelf. */
  const [about, setAbout] = useState<{ ship: ShipType; level: number; lab?: true } | null>(null);
  const [capsuleInfo, setCapsuleInfo] = useState<CapsuleType | null>(null);
  /** A worn part's information, or the slot of a ship type being fitted (owner 2026-12-15, "attachment sistemi gibi"). */
  const [partInfo, setPartInfo] = useState<{ module: ModuleId; level: number } | null>(null);
  const [fitting, setFitting] = useState<{ ship: ShipType; slot: number } | null>(null);
  const { views } = usePartViews();
  const slotsOf = (ship: ShipType) => views(partSlots(view.workshop, ship), (_m, _l, slot) => { setFitting({ ship, slot }); }, (slot) => { setFitting({ ship, slot }); });
  const info = (ship: ShipType, level: number) => ({ label: t('base2.info.of', { name: name(ship) }), onPress: () => { setAbout({ ship, level }); } });
  const { cardOf, figures } = useShipCards();
  const running = view.lab.researching;
  const capsulesFull = view.capsules.rows.some((c) => c.locked === null && c.refusal === 'NO_ROOM');
  if (about) {
    const row = about.lab ? view.lab.rows.find((r) => r.ship === about.ship) : undefined;
    const next = row?.next ?? null;
    return (
      <ShipInfoSheet ship={about.ship} level={about.level} lift={view.lift(about.ship)} onClose={() => { setAbout(null); }}
        {...(row && next ? {
          research: {
            cost: <CostLine cost={{ ...costOf(next.resource, next.cost), ...(next.deuterium > 0 ? { deuterium: next.deuterium } : {}) }} held={held} time={<span className="gk-num">{countdown(next.seconds * 1000)}</span>} />,
            refusal: row.refusal === 'LAB_TOO_LOW' ? t('base2.army.labNeeds', { level: next.lab }) : why(row.refusal),
            onResearch: () => { onCommand({ kind: 'RESEARCH', ship: about.ship }); setAbout(null); },
          },
        } : {})} />
    );
  }
  const runningTitle = running
    ? ('node' in running
      ? `${t('base2.army.researching')}: ${nodeName(running.node)} → ${t('base2.army.level', { level: running.toLevel })}`
      : `${t('base2.army.researching')}: ${name(running.ship)} → ${t('base2.army.level', { level: running.toLevel })}`)
    : null;
  const queuedRoom = view.queue.reduce((n, q) => n + SHIPS[q.ship].housing, 0);
  const noLab = view.lab.rows.some((r) => r.refusal === 'NO_LAB');
  const guided = guideShip !== null || guideWaiting;
  const activeTab: ArmyTab = guided ? 'SHIPYARD' : tab;
  return (
    <Sheet kit={{ tone: 'self', art: V2_ART.army }} title={t('base2.army.title')} detents={['fit']} fill placement="page" hideClose={guided} onClose={guided ? () => undefined : onClose}>
      <div className="grid gap-3">
        <div className={guided ? 'v2-tutorial-dim' : undefined}>
          <GameTabs stacked label={t('base2.army.title')} value={activeTab} onChange={(next) => { if (!guided) onTab(next); }} tabs={TABS.map((id) => ({ id, label: t(`base2.army.tabs.${id}`), glyph: { id: TAB_GLYPH[id] } }))} />
        </div>
        {activeTab === 'SHIPYARD' && (
          <>
            <RoomGauge label={t('base2.army.room')} total={view.room.cap} home={view.room.used - queuedRoom} away={0} queued={queuedRoom}>
              {/* The row stands empty too, so an order fills it instead of pushing the ships down (owner 2026-12-09 S2). */}
              <TrainQueue label={t('base2.army.queueLabel')} items={view.queue} same={(a, b) => a.ship === b.ship} now={now}
                empty={t('base2.army.emptyQueue')}
                art={(q) => artOf(q.ship)} name={(q) => name(q.ship)} ask={{ title: t('base2.army.cancelTitle'), body: (words) => t('base2.army.cancelBody', words) }}
                onCancel={(index) => { if (!guided) onCommand({ kind: 'CANCEL_TRAIN', index }); }} />
            </RoomGauge>
            <div className="gk-army-grid gk-army-grid--cards">
              {view.ships.map((s) => {
                const reason = s.locked !== null ? t('base2.army.yardNeeds', { level: s.locked }) : why(s.refusal);
                const about = info(s.ship, s.level);
                const prices = priceTags(s.cost, held);
                const base = { ...cardOf(s.ship, s.level, figures(s.ship, s.level, 'TRAIN', view.lift(s.ship)), about), time: { value: cardClock(s.seconds), label: t('base2.army.trainTime') }, count: s.inArmy, ...(s.locked === null ? { parts: slotsOf(s.ship) } : {}) };
                const room = { value: String(s.housing), label: `${t('base2.shipInfo.stats.housing')} ${String(s.housing)}` };
                const isTarget = guideShip !== null && s.ship === guideShip;
                const dimmed = guided && !isTarget;
                const place = () => {
                  if (dimmed) return;
                  if (reason === null) onCommand({ kind: 'TRAIN', ship: s.ship, count: 1 });
                  else if (!guided) about.onPress();
                };
                const wrap = (node: ReactNode) => (
                  <div key={s.ship} className={`grid${dimmed ? ' v2-tutorial-dim' : ''}`} {...(isTarget ? { 'data-tutorial-target': 'active' } : {})}>{node}</div>
                );
                // Beside cards with slots a locked one keeps their two lines: what it will cost, then its lock where their slots are.
                if (s.locked !== null && reason !== null && view.workshop.level > 0) return wrap(<ShipCard {...base} state="locked" footer={{ kind: 'price', prices: prices.map((p) => ({ ...p, short: false })), room }} lock={reason} onPress={place} />);
                if (s.locked !== null && reason !== null) return wrap(<ShipCard {...base} state="locked" footer={{ kind: 'locked', text: reason }} onPress={place} />);
                if (s.refusal === 'NO_ROOM' && reason !== null) return wrap(<ShipCard {...base} state="full" footer={{ kind: 'note', text: t('base2.army.noRoom'), spoken: reason, room }} onPress={place} />);
                if (reason !== null) return wrap(<ShipCard {...base} state="locked" footer={{ kind: 'locked', text: reason }} onPress={place} />);
                return wrap(
                  <ShipCard {...base} state={prices.some((p) => p.short) ? 'short' : 'ready'}
                    footer={{ kind: 'price', prices, room }}
                    onPress={place} />,
                );
              })}
            </div>
          </>
        )}
        {activeTab === 'LAB' && (
          <>
            {running && runningTitle !== null && (
              <Running art={'node' in running ? treeArt(running.node) : artOf(running.ship)} title={runningTitle} left={countdown(timeLeft(running.endsAt - now))} action={(
                <span className="gk-srow__acts">
                <SpeedupAd target={{ targetKind: 'research' }} endsAt={running.endsAt} now={now} />
                <GameButton tone="self" size="sm" heavy onPress={() => { onCommand({ kind: 'FINISH_RESEARCH' }); }}
                  cost={<CostLine cost={costOf('GEMS', running.finishGems)} held={held} />}
                  disabledReason={held.gem < running.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null}
                  spoken={`${t('base2.card.finish')}: ${runningTitle}`}>{t('base2.builder.finish')}</GameButton>
                </span>
              )} />
            )}
            {noLab ? <BuildFirst type="RESEARCH_LAB" title={t('base2.refuse.NO_LAB')} onBuild={onBuild} /> : (
              <>
                <Choices size="sm" label={t('base2.army.tabs.LAB')} value="SHIPS" onChange={(id: LabSegment) => { if (id === 'TREE') onOpenTree(); }}
                  options={LAB_SEGMENTS.map((id) => ({ id, label: t(`base2.tree.segments.${id}`) }))} />
                <div className="gk-army-grid gk-army-grid--cards">
                  {view.lab.rows.map((r) => {
                    const here = running !== null && !('node' in running) && running.ship === r.ship;
                    const open = () => { setAbout({ ship: r.ship, level: r.level, lab: true }); };
                    const base = { ...cardOf(r.ship, r.level, figures(r.ship, r.level, 'RESEARCH', view.lift(r.ship)), info(r.ship, r.level)), onPress: open };
                    if (r.next !== null && r.refusal === 'LAB_TOO_LOW') return <ShipCard key={r.ship} {...base} state="locked" footer={{ kind: 'locked', text: t('base2.army.labNeeds', { level: r.next.lab }) }} />;
                    if (here) return <ShipCard key={r.ship} {...base} state="ready" footer={{ kind: 'running', text: countdown(timeLeft(running.endsAt - now)) }} />;
                    if (r.next === null) return <ShipCard key={r.ship} {...base} state="ready" footer={{ kind: 'note', text: t('base2.army.maxed') }} />;
                    // A crystal step's deuterium beside it (owner 2026-12-18), as a ship's training shows it.
                    const price = { ALLOY: 0, CRYSTAL: 0, DEUTERIUM: r.next.deuterium };
                    const prices = priceTags(r.next.resource === 'GEMS' ? price : { ...price, [r.next.resource]: r.next.cost }, held);
                    // The one Lab works on another: this one waits, dimmed; the running card above says why.
                    const busy = r.refusal === 'BUSY';
                    return (
                      <ShipCard key={r.ship} {...base} state={busy ? 'full' : prices.some((p) => p.short) ? 'short' : 'ready'} {...(busy ? { wait: t('base2.refuse.BUSY') } : {})}
                        footer={{ kind: 'price', prices }} time={{ value: cardClock(r.next.seconds), label: t('base2.army.researchTime') }} />
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
        {activeTab === 'REPAIR' && (
          <>
            {view.repair.refusal === 'NO_YARD' ? <BuildFirst type="REPAIR_YARD" title={t('base2.refuse.NO_YARD')} onBuild={onBuild} /> : view.repair.endsAt !== null ? (
              <Running art={artOf('REPAIR')} title={t('base2.army.repairing')} left={countdown(view.repair.endsAt - now)} />
            ) : (
              view.repair.wounded === 0 ? (
                // Beside wrecks to rebuild the empty dock is one quiet line, not the page.
                view.rebuild.wrecks.length + view.rebuild.queue.length > 0
                  ? <p className="gk-label">{t('base2.army.noWounded')}</p>
                  : <EmptyState art={artOf('REPAIR')} title={t('base2.army.noWounded')} body={t('base2.army.noWoundedHint')} />
              ) : (
                <div className="grid gap-2">
                  <p>{t('base2.army.wounded', { count: view.repair.wounded })}</p>
                  <GameButton tone="action" heavy glyph="repair" disabledReason={why(view.repair.refusal)}
                    cost={<CostLine cost={{ alloy: view.repair.cost.ALLOY, crystal: view.repair.cost.CRYSTAL, deuterium: view.repair.cost.DEUTERIUM }} held={held}
                      time={<span className="gk-cost__time"><Glyph id="clock" /><span className="gk-num">{countdown(view.repair.seconds * 1000)}</span></span>} />}
                    onPress={() => { onCommand({ kind: 'REPAIR' }); }}>{t('base2.army.repairAll')}</GameButton>
                </div>
              )
            )}
            {/* Owner 2026-12-03: what was shot down defending comes back at half price, twice as fast, on its own line. */}
            {view.repair.refusal !== 'NO_YARD' && (view.rebuild.wrecks.length > 0 || view.rebuild.queue.length > 0) && (
              <>
                <SectionTag>{t('base2.army.rebuild')}</SectionTag>
                {view.rebuild.queue[0] && (
                  <Running art={artOf(view.rebuild.queue[0].ship)} title={`${t('base2.army.rebuilding')}: ${name(view.rebuild.queue[0].ship)}${view.rebuild.queue.length > 1 ? ` +${String(view.rebuild.queue.length - 1)}` : ''}`}
                    left={countdown(Math.max(0, view.rebuild.queue[0].readyAt - now))} />
                )}
                <div className="gk-army-grid gk-army-grid--cards">
                  {view.rebuild.wrecks.map((w) => {
                    const level = view.ships.find((s) => s.ship === w.ship)?.level ?? 1;
                    const card = cardOf(w.ship, level, figures(w.ship, level, 'TRAIN', view.lift(w.ship)), info(w.ship, level));
                    const prices = priceTags(w.cost, held);
                    const refused = why(w.refusal);
                    return (
                      <ShipCard key={w.ship} {...card} role={{ ...card.role, label: t('base2.army.wrecks', { count: w.count }) }}
                        state={refused !== null ? 'full' : prices.some((p) => p.short) ? 'short' : 'ready'} footer={refused === null ? { kind: 'price', prices } : { kind: 'note', text: refused }}
                        onPress={() => { onCommand({ kind: 'REBUILD', ship: w.ship, count: 1 }); }} />
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
        {activeTab === 'CAPSULES' && (
          <>
            {view.capsules.labLevel === 0 ? <BuildFirst type="CAPSULE_LAB" title={t('base2.capsules.noLab')} onBuild={onBuild} /> : (
              <>
                <ProgressBar value={view.capsules.slots.used} max={view.capsules.slots.cap} label={t('base2.capsules.slots')}
                  text={`${t(capsulesFull ? 'base2.capsules.noRoom' : 'base2.capsules.slots')} ${String(view.capsules.slots.used)}/${String(view.capsules.slots.cap)}`} />
                {view.capsules.slots.away > 0 && <p className="gk-sub m-0">{t('base2.capsules.away', { count: view.capsules.slots.away })}</p>}
                <SectionTag>{t('base2.army.queue')}</SectionTag>
                <TrainQueue label={t('base2.capsules.queueLabel')} items={view.capsules.queue} same={(x, y) => x.capsule === y.capsule} now={now}
                  empty={t('base2.capsules.emptyQueue')}
                  art={(q) => capsuleArt(q.capsule)} name={(q) => t(`base2.capsules.items.${q.capsule}.name`)}
                  ask={{ title: t('base2.capsules.cancelTitle'), body: (words) => t('base2.capsules.cancelBody', words) }}
                  onCancel={(index) => { onCommand({ kind: 'CANCEL_CAPSULE', index }); }} />
                <div className="gk-army-grid">
                  {view.capsules.rows.map((c) => {
                    const capName = t(`base2.capsules.items.${c.capsule}.name`);
                    return (
                      <PortraitTile key={c.capsule} tile={`cap-${c.capsule}`} family="scout" art={capsuleArt(c.capsule)} name={capName}
                        {...(c.ready > 0 ? { count: `×${String(c.ready)}` } : {})}
                        info={{ label: t('base2.info.of', { name: capName }), onPress: () => { setCapsuleInfo(c.capsule); } }}
                        locked={c.locked !== null ? t('base2.capsules.labNeeds', { level: c.locked }) : c.refusal === 'NO_ROOM' ? null : why(c.refusal)}
                        dim={c.locked === null && c.refusal === 'NO_ROOM' ? t('base2.capsules.noRoom') : null}
                        price={{ art: PRICE_ART[c.resource] ?? RESOURCE_ART.crystal, amount: compact(c.cost), short: heldOf(held, c.resource) < c.cost, time: cardClock(c.seconds) }}
                        onPress={() => { onCommand({ kind: 'MAKE_CAPSULE', capsule: c.capsule }); }} />
                    );
                  })}
                </div>
                {capsuleInfo && (
                  <Dialog ribbon={t(`base2.capsules.items.${capsuleInfo}.name`)} onBack={() => { setCapsuleInfo(null); }}
                    actions={<GameButton tone="ghost" wide onPress={() => { setCapsuleInfo(null); }}>{t('base2.army.close')}</GameButton>}>
                    <div className="grid justify-items-center gap-2">
                      <img className="h-16 w-16 object-contain" src={capsuleArt(capsuleInfo)} alt="" draggable={false} />
                      <p className="m-0 text-center">{capsuleEffect(t, capsuleInfo)}</p>
                    </div>
                  </Dialog>
                )}
              </>
            )}
          </>
        )}
        {activeTab === 'WORKSHOP' && (
          <Workshop view={view} now={now} held={held} onCommand={onCommand} onBuild={onBuild} onPartInfo={setPartInfo} onFit={(ship) => { setFitting({ ship, slot: 0 }); }}
            slotsOf={slotsOf} />
        )}
      </div>
      {fitting && <FitDialog view={view} ship={fitting.ship} slot={fitting.slot} onCommand={onCommand} onPartInfo={setPartInfo} onClose={() => { setFitting(null); }} />}
      {partInfo && <PartDialog module={partInfo.module} level={partInfo.level} onClose={() => { setPartInfo(null); }} />}
    </Sheet>
  );
}

/** The Module Workshop (Faz 4): level a part with one press; fit owned parts into a ship type's slots. */
/** A department whose building does not stand yet: its picture, and the way to build it (G-26). */
function BuildFirst({ type, title, onBuild }: { type: BaseItemType; title: string; onBuild: (type: BaseItemType) => void }) {
  const { t } = useTranslation();
  return <EmptyState art={itemArt(type)} title={title} body="" action={<GameButton tone="action" glyph="next" onPress={() => { onBuild(type); }}>{t('base2.shop.open')}</GameButton>} />;
}

function Workshop({ view, now, held, onCommand, onBuild, onPartInfo, onFit, slotsOf }: {
  view: ArmyView;
  now: number;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onCommand: (cmd: BaseCommand) => void;
  onBuild: (type: BaseItemType) => void;
  onPartInfo: (part: { module: ModuleId; level: number }) => void;
  onFit: (ship: ShipType) => void;
  slotsOf: (ship: ShipType) => PartSlotView[];
}) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const shop = view.workshop;
  if (shop.level === 0) return <BuildFirst type="MODULE_WORKSHOP" title={t('base2.modules.noWorkshop')} onBuild={onBuild} />;
  const partName = (id: ModuleId) => t(`base2.modules.items.${id}.name`);
  const running = shop.running;
  const ships = new Map(view.ships.filter((s) => s.locked === null || s.inArmy > 0).map((s) => [s.ship, s.inArmy]));
  const footOf = (r: ModuleRow): PartCardFooter => {
    if (running?.module === r.module) return { kind: 'running', text: countdown(timeLeft(running.endsAt - now)) };
    if (r.next === null) return { kind: 'note', text: t('base2.army.maxed') };
    if (r.refusal !== null && r.refusal !== 'NOT_ENOUGH') return { kind: 'locked', text: r.refusal === 'WORKSHOP_TOO_LOW' ? t('base2.modules.slotLocked', { level: r.opensAt }) : t(`base2.refuse.${refusalKey(r.refusal)}`) };
    return { kind: 'price', verb: t(r.level > 0 ? 'base2.modules.raise' : 'base2.modules.make'), art: PRICE_ART[r.next.resource] ?? RESOURCE_ART.crystal, amount: compact(r.next.cost), short: heldOf(held, r.next.resource) < r.next.cost };
  };
  return (
    <>
      {running && (
        <Running art={PART_ART[running.module]} title={`${t('base2.modules.upgrading')}: ${partName(running.module)} · ${t('base2.army.levelShort', { level: running.toLevel })}`}
          left={countdown(timeLeft(running.endsAt - now))} action={(
                <span className="gk-srow__acts">
                <SpeedupAd target={{ targetKind: 'module' }} endsAt={running.endsAt} now={now} />
            <GameButton tone="self" size="sm" heavy onPress={() => { onCommand({ kind: 'FINISH_MODULE' }); }}
              cost={<CostLine cost={costOf('GEMS', running.finishGems)} held={held} />}
              disabledReason={held.gem < running.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null}
              spoken={`${t('base2.card.finish')}: ${partName(running.module)}`}>{t('base2.builder.finish')}</GameButton>
                </span>
          )} />
      )}
      <SectionTag>{t('base2.modules.parts')}</SectionTag>
      <div className="gk-part-grid">
        {shop.rows.map((r) => (
          <PartCard key={r.module} part={r.module} art={PART_ART[r.module]} tint={PART_TINT[r.module]} name={partName(r.module)}
            level={r.level} maxLevel={MODULE_MAX_LEVEL} levelLabel={t('base2.army.levelShort', { level: r.level })} missing={t('base2.modules.missing')}
            effect={t(`base2.modules.items.${r.module}.short`, { value: partEffect(r.module, Math.max(1, r.level)) })}
            {...(r.level > 0 && r.nextEffect !== null ? { gain: MODULES[r.module].effect.plates ? String(r.nextEffect) : t('base2.info.percent', { n: r.nextEffect }) } : {})}
            footer={footOf(r)} {...(r.next ? { time: cardClock(r.next.seconds) } : {})}
            info={{ label: t('base2.info.of', { name: partName(r.module) }), onPress: () => { onPartInfo({ module: r.module, level: r.level }); } }}
            onPress={() => { onCommand({ kind: 'START_MODULE', module: r.module }); }} />
        ))}
      </div>
      <SectionTag>{t('base2.modules.fit')}</SectionTag>
      <div className="gk-part-grid">
        {/* A card a ship type: its slots, one per workshop level; the ship and any open slot, worn or empty, open the parts that fit it (owner 2026-12-15). */}
        {shop.loadouts.filter((l) => ships.has(l.ship)).map((l) => {
          const name = t(`base2.ships.${l.ship}`);
          return <FitCard key={l.ship} ship={l.ship} art={shipArt(l.ship)} name={name} count={ships.get(l.ship) ?? 0} label={`${t('base2.modules.fitPart')}: ${name}`} slots={slotsOf(l.ship)} onPress={() => { onFit(l.ship); }} />;
        })}
      </div>
    </>
  );
}

/**
 * Fitting one ship type (owner 2026-12-27: "ne bir tak çıkar gibi buton var, ne olduğu anlaşılmıyor"): the ship with the figures
 * its parts raise, then every part that fits it with its own key. It stays open, so the part is seen going in and the figures
 * rising; a part not made yet stands dark at the end.
 */
function FitDialog({ view, ship, slot, onCommand, onPartInfo, onClose }: { view: ArmyView; ship: ShipType; slot: number; onCommand: (cmd: BaseCommand) => void; onPartInfo: (part: { module: ModuleId; level: number }) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const shipArt = useShipArt();
  const { figures } = useShipCards();
  const { views, name } = usePartViews();
  const [at, setAt] = useState(slot);
  const fit = view.workshop.loadouts.find((l) => l.ship === ship);
  if (!fit) return null;
  const { worn } = fit;
  // The slot the next part goes into: the one pressed, or the first open one before it.
  const here = Math.min(at, worn.length, view.workshop.slots - 1);
  const sockets = partSlots(view.workshop, ship);
  const several = sockets.length > 1;
  const levelOf = (id: ModuleId) => view.workshop.rows.find((r) => r.module === id)?.level ?? 0;
  const face = (id: ModuleId) => ({
    part: id, art: PART_ART[id], tint: PART_TINT[id], name: name(id), level: levelOf(id), maxLevel: MODULE_MAX_LEVEL, levelLabel: t('base2.army.levelShort', { level: levelOf(id) }),
    effect: t(`base2.modules.items.${id}.effect`, { value: partEffect(id, Math.max(1, levelOf(id))) }),
    info: { label: t('base2.info.of', { name: name(id) }), onPress: () => { onPartInfo({ module: id, level: levelOf(id) }); } },
  });
  const wear = (index: number, module: ModuleId | null) => {
    const modules = refit(worn, index, module);
    onCommand({ kind: 'SET_LOADOUT', ship, modules });
    if (module !== null && modules.length < view.workshop.slots) setAt(modules.length);
  };
  const key = (action: string, id: ModuleId, tone: 'self' | 'steel', onPress: () => void) => (
    <GameButton tone={tone} size="sm" heavy spoken={`${action}: ${name(id)}`} onPress={onPress}>{action}</GameButton>
  );
  return (
    <Dialog ribbon={t(`base2.ships.${ship}`)} onBack={onClose} actions={<GameButton tone="ghost" wide onPress={onClose}>{t('base2.army.close')}</GameButton>}>
      <div className="grid gap-1">
        <FitStage art={shipArt(ship)} stats={figures(ship, view.ships.find((s) => s.ship === ship)?.level ?? 1, 'TRAIN', view.lift(ship))} chosen={here}
          slots={views(sockets, (_m, _l, i) => { setAt(i); }, several ? setAt : undefined)} />
        {fit.options.map((id) => {
          const on = worn.indexOf(id);
          return on >= 0
            ? <PartRow key={id} {...face(id)} worn={t('base2.modules.worn')} action={key(t('base2.modules.takeOff'), id, 'steel', () => { wear(on, null); })} />
            : <PartRow key={id} {...face(id)} action={key(t(worn[here] === undefined ? 'base2.modules.putOn' : 'base2.modules.swap'), id, 'self', () => { wear(here, id); })} />;
        })}
        {fit.missing.map((id) => <PartRow key={id} {...face(id)} missing={t('base2.modules.madeIn')} />)}
      </div>
    </Dialog>
  );
}

/** A job the base is running (a research, a repair, a rebuild) as one card: its picture, what it is, the clock, and an optional action. */
function Running({ art, title, left, action }: { art: string; title: string; left: string; action?: ReactNode }) {
  return (
    <div className="gk-army-run">
      <img className="gk-army-run__art" src={art} alt="" draggable={false} />
      <span className="gk-army-run__text">
        <span className="gk-army-run__title">{title}</span>
        <span className="gk-army-run__left gk-num gk-outlined"><Glyph id="clock" />{left}</span>
      </span>
      {action}
    </div>
  );
}
