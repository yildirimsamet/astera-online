import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SHIPS, type BaseCommand, type CapsuleType, type ModuleId, type ShipType, type TreeNodeId } from '@astera/rules/base2d';
import {
  Choices, CostLine, Dialog, EmptyState, GameButton, GameTabs, Glyph, PartSlots, PortraitTile, ProgressBar, RoomGauge, SectionTag, ShipCard,
  type GlyphId, type PartSlotView,
} from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { cardClock, countdown } from '../lib/time.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { PART_ART, capsuleArt, itemArt } from './art.js';
import { useShipArt } from './shipSkin.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { capsuleEffectKey, partEffect, partSlots, refit, type ArmyView } from './armyModel.js';
import { PartDialog, usePartViews } from './PartDialog.js';
import { costOf } from './cost.js';
import { timeLeft } from './hudModel.js';
import { refusalKey } from './names.js';
import { useShipCards } from './shipCards.js';
import { SpeedupAd } from '../ui/AdButton.js';
import { ShipInfoSheet } from './ShipInfoSheet.js';
import { TrainQueue } from './TrainQueue.js';
import { treeArt, type TreeView } from './treeModel.js';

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
export function ArmySheet({ view, tree, now, tab, held, guideShip = null, guideWaiting = false, onTab, onOpenTree, onCommand, onClose }: {
  view: ArmyView;
  tree: TreeView;
  now: number;
  tab: ArmyTab;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  /** When onboarding guides the player to train one specific ship, lock all other tabs and cards. */
  guideShip?: ShipType | null;
  /** True during onboarding TRAIN_WAIT: keep modal open so player watches the queue finish live. */
  guideWaiting?: boolean;
  onTab: (tab: ArmyTab) => void;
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
  const [labSegment, setLabSegment] = useState<LabSegment>('SHIPS');
  const [capsuleInfo, setCapsuleInfo] = useState<CapsuleType | null>(null);
  /** A worn part's information, or the slot of a ship type being fitted (owner 2026-12-15, "attachment sistemi gibi"). */
  const [partInfo, setPartInfo] = useState<{ module: ModuleId; level: number } | null>(null);
  const [fitting, setFitting] = useState<{ ship: ShipType; slot: number } | null>(null);
  const { views } = usePartViews();
  const slotsOf = (ship: ShipType) => views(partSlots(view.workshop, ship), (module, level) => { setPartInfo({ module, level }); }, (slot) => { setFitting({ ship, slot }); });
  const info = (ship: ShipType, level: number) => ({ label: t('base2.info.of', { name: name(ship) }), onPress: () => { setAbout({ ship, level }); } });
  const { cardOf, figures } = useShipCards();
  const running = view.lab.researching;
  const capsulesFull = view.capsules.rows.some((c) => c.locked === null && c.refusal === 'NO_ROOM');
  if (about) {
    const row = about.lab ? view.lab.rows.find((r) => r.ship === about.ship) : undefined;
    const next = row?.next ?? null;
    return (
      <ShipInfoSheet ship={about.ship} level={about.level} onClose={() => { setAbout(null); }}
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
    <Sheet kit={{ tone: 'self' }} title={t('base2.army.title')} detents={['fit']} fill placement="page" hideClose={guided} onClose={guided ? () => undefined : onClose}>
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
                const short = heldOf(held, s.resource) < s.cost;
                const also = s.deuterium > 0 ? { also: { art: RESOURCE_ART.deuterium, amount: compact(s.deuterium), short: held.deuterium < s.deuterium } } : {};
                const base = { ...cardOf(s.ship, s.level, figures(s.ship, s.level, 'TRAIN'), about), time: { value: cardClock(s.seconds), label: t('base2.army.trainTime') }, count: s.inArmy, ...(s.locked === null ? { parts: slotsOf(s.ship) } : {}) };
                const isTarget = guideShip !== null && s.ship === guideShip;
                const dimmed = guided && !isTarget;
                const place = () => {
                  if (dimmed) return;
                  if (reason === null) onCommand({ kind: 'TRAIN', ship: s.ship, count: 1 });
                  else if (!guided) about.onPress();
                };
                const wrap = (node: ReactNode) => (
                  <div key={s.ship} className={dimmed ? 'v2-tutorial-dim' : undefined} {...(isTarget ? { 'data-tutorial-target': 'active' } : {})}>{node}</div>
                );
                if (s.locked !== null && reason !== null) return wrap(<ShipCard {...base} state="locked" footer={{ kind: 'locked', text: reason }} onPress={place} />);
                if (s.refusal === 'NO_ROOM' && reason !== null) return wrap(<ShipCard {...base} state="full" footer={{ kind: 'note', text: reason }} onPress={place} />);
                if (reason !== null) return wrap(<ShipCard {...base} state="locked" footer={{ kind: 'locked', text: reason }} onPress={place} />);
                return wrap(
                  <ShipCard {...base} state={short || (also.also?.short ?? false) ? 'short' : 'ready'}
                    footer={{ kind: 'price', art: PRICE_ART[s.resource] ?? RESOURCE_ART.crystal, amount: compact(s.cost), short, ...also, room: { value: String(s.housing), label: `${t('base2.shipInfo.stats.housing')} ${String(s.housing)}` } }}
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
            {noLab ? <EmptyState art={itemArt('RESEARCH_LAB', 1)} title={t('base2.refuse.NO_LAB')} body="" /> : (
              <>
                <Choices size="sm" label={t('base2.army.tabs.LAB')} value={labSegment} onChange={setLabSegment}
                  options={LAB_SEGMENTS.map((id) => ({ id, label: t(`base2.tree.segments.${id}`) }))} />
                {labSegment === 'SHIPS' ? (
                  <div className="gk-army-grid gk-army-grid--cards">
                    {view.lab.rows.map((r) => {
                      const here = running !== null && !('node' in running) && running.ship === r.ship;
                      const open = () => { setAbout({ ship: r.ship, level: r.level, lab: true }); };
                      const base = { ...cardOf(r.ship, r.level, figures(r.ship, r.level, 'RESEARCH'), info(r.ship, r.level)), onPress: open };
                      if (r.next !== null && r.refusal === 'LAB_TOO_LOW') return <ShipCard key={r.ship} {...base} state="locked" footer={{ kind: 'locked', text: t('base2.army.labNeeds', { level: r.next.lab }) }} />;
                      if (here) return <ShipCard key={r.ship} {...base} state="ready" footer={{ kind: 'running', text: countdown(timeLeft(running.endsAt - now)) }} />;
                      if (r.next === null) return <ShipCard key={r.ship} {...base} state="ready" footer={{ kind: 'note', text: t('base2.army.maxed') }} />;
                      const short = heldOf(held, r.next.resource) < r.next.cost;
                      // A crystal step's deuterium beside it (owner 2026-12-18), as a ship's training shows it.
                      const also = r.next.deuterium > 0 ? { also: { art: RESOURCE_ART.deuterium, amount: compact(r.next.deuterium), short: held.deuterium < r.next.deuterium } } : {};
                      return (
                        <ShipCard key={r.ship} {...base} state={short || (also.also?.short ?? false) ? 'short' : 'ready'}
                          footer={{ kind: 'price', art: PRICE_ART[r.next.resource] ?? RESOURCE_ART.crystal, amount: compact(r.next.cost), short, ...also }} time={{ value: cardClock(r.next.seconds), label: t('base2.army.researchTime') }} />
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid gap-3">
                    <p className="gk-sub m-0">{t('base2.tree.intro')}</p>
                    <div className="v2-tree-door">
                      {(['TRUNK', 'ATTACK', 'DEFENCE'] as const).map((branch) => (
                        <div key={branch} className="v2-tree-door__branch" data-branch={branch}>
                          <span className="v2-tree-door__name">{t(`base2.tree.branches.${branch}`)}</span>
                          <span className="gk-num v2-tree-door__levels">{`${String(tree.branches[branch].levels)}/${String(tree.branches[branch].max)}`}</span>
                        </div>
                      ))}
                    </div>
                    <GameButton tone="action" size="lg" wide onPress={onOpenTree}>{t('base2.tree.open')}</GameButton>
                  </div>
                )}
              </>
            )}
          </>
        )}
        {activeTab === 'REPAIR' && (
          <>
            {view.repair.refusal === 'NO_YARD' ? <EmptyState art={itemArt('REPAIR_YARD', 1)} title={t('base2.refuse.NO_YARD')} body="" /> : view.repair.endsAt !== null ? (
              <Running art={artOf('REPAIR')} title={t('base2.army.repairing')} left={countdown(view.repair.endsAt - now)} />
            ) : (
              view.repair.wounded === 0 ? (
                // Beside wrecks to rebuild the empty dock is one quiet line, not the page.
                view.rebuild.wrecks.length + view.rebuild.queue.length > 0
                  ? <p className="gk-label">{t('base2.army.noWounded')}</p>
                  : <EmptyState art={artOf('REPAIR')} title={t('base2.army.noWounded')} body="" />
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
                <div className="gk-army-grid">
                  {view.rebuild.wrecks.map((w) => (
                    <PortraitTile key={w.ship} tile={`wreck-${w.ship}`} family="ships" art={artOf(w.ship)} name={name(w.ship)} count={t('base2.army.wrecks', { count: w.count })}
                      locked={why(w.refusal)} price={{ art: PRICE_ART[w.resource] ?? RESOURCE_ART.crystal, amount: compact(w.cost), short: heldOf(held, w.resource) < w.cost }}
                      onPress={() => { onCommand({ kind: 'REBUILD', ship: w.ship, count: 1 }); }} />
                  ))}
                </div>
              </>
            )}
          </>
        )}
        {activeTab === 'CAPSULES' && (
          <>
            {view.capsules.labLevel === 0 ? <EmptyState art={itemArt('CAPSULE_LAB', 1)} title={t('base2.capsules.noLab')} body="" /> : (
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
                      <p className="m-0 text-center">{t(capsuleEffectKey(capsuleInfo))}</p>
                    </div>
                  </Dialog>
                )}
              </>
            )}
          </>
        )}
        {activeTab === 'WORKSHOP' && (
          <Workshop view={view} now={now} held={held} onCommand={onCommand} onPartInfo={setPartInfo}
            slotsOf={(ship) => views(partSlots(view.workshop, ship), (_m, _l, slot) => { setFitting({ ship, slot }); }, (slot) => { setFitting({ ship, slot }); })} />
        )}
      </div>
      {fitting && <FitDialog view={view} ship={fitting.ship} slot={fitting.slot} onCommand={onCommand} onClose={() => { setFitting(null); }} />}
      {partInfo && <PartDialog module={partInfo.module} level={partInfo.level} onClose={() => { setPartInfo(null); }} />}
    </Sheet>
  );
}

/** The Module Workshop (Faz 4): level a part with one press; fit owned parts into a ship type's slots. */
function Workshop({ view, now, held, onCommand, onPartInfo, slotsOf }: {
  view: ArmyView;
  now: number;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onCommand: (cmd: BaseCommand) => void;
  onPartInfo: (part: { module: ModuleId; level: number }) => void;
  slotsOf: (ship: ShipType) => PartSlotView[];
}) {
  const shipArt = useShipArt();
  const { t } = useTranslation();
  const shop = view.workshop;
  if (shop.level === 0) return <EmptyState art={itemArt('MODULE_WORKSHOP', 1)} title={t('base2.modules.noWorkshop')} body="" />;
  const partName = (id: ModuleId) => t(`base2.modules.items.${id}.name`);
  const running = shop.running;
  const ships = new Set(view.ships.filter((s) => s.locked === null || s.inArmy > 0).map((s) => s.ship));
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
      <div className="gk-army-grid">
        {shop.rows.map((r) => (
          <PortraitTile key={r.module} tile={`part-${r.module}`} family="ships" art={PART_ART[r.module]} name={partName(r.module)}
            {...(r.level > 0 ? { count: t('base2.army.levelShort', { level: r.level }) } : {})}
            info={{ label: t('base2.info.of', { name: partName(r.module) }), onPress: () => { onPartInfo({ module: r.module, level: r.level }); } }}
            {...(running?.module === r.module ? { running: countdown(timeLeft(running.endsAt - now)) } : r.next ? { price: { art: PRICE_ART[r.next.resource] ?? RESOURCE_ART.crystal, amount: compact(r.next.cost), short: heldOf(held, r.next.resource) < r.next.cost, time: cardClock(r.next.seconds) } } : { note: t('base2.army.maxed') })}
            locked={r.refusal === null || r.refusal === 'NOT_ENOUGH' || r.refusal === 'MAX_LEVEL' || running?.module === r.module ? null : t(`base2.refuse.${refusalKey(r.refusal)}`)}
            onPress={() => { onCommand({ kind: 'START_MODULE', module: r.module }); }} />
        ))}
      </div>
      <SectionTag>{t('base2.modules.fit')}</SectionTag>
      <div className="grid gap-1">
        {/* A row a ship type: its slots, one per workshop level; any open slot, worn or empty, opens the parts that fit it (owner 2026-12-15). */}
        {shop.loadouts.filter((l) => ships.has(l.ship)).map((l) => (
          <div key={l.ship} className="gk-army-fit" data-fit={l.ship}>
            <img className="gk-army-fit__art" src={shipArt(l.ship)} alt="" draggable={false} />
            <span className="gk-army-fit__ship">{t(`base2.ships.${l.ship}`)}</span>
            <PartSlots slots={slotsOf(l.ship)} />
          </div>
        ))}
      </div>
    </>
  );
}

/** The parts that fit a ship type's slot, each with its picture and what it does; the worn one can be taken off. */
function FitDialog({ view, ship, slot, onCommand, onClose }: { view: ArmyView; ship: ShipType; slot: number; onCommand: (cmd: BaseCommand) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const fit = view.workshop.loadouts.find((l) => l.ship === ship);
  if (!fit) return null;
  const here = fit.worn[slot];
  const levelOf = (id: ModuleId) => view.workshop.rows.find((r) => r.module === id)?.level ?? 1;
  const set = (module: ModuleId | null) => { onCommand({ kind: 'SET_LOADOUT', ship, modules: refit(fit.worn, slot, module) }); onClose(); };
  return (
    <Dialog ribbon={t(`base2.ships.${ship}`)} onBack={onClose}
      actions={<>
        {here !== undefined && <GameButton tone="danger" wide onPress={() => { set(null); }}>{t('base2.modules.takeOff')}</GameButton>}
        <GameButton tone="ghost" wide onPress={onClose}>{t('base2.army.close')}</GameButton>
      </>}>
      <div className="grid gap-1">
        {here !== undefined && (
          <div className="gk-army-fit" data-worn>
            <img className="gk-army-fit__art" src={PART_ART[here]} alt="" draggable={false} />
            <span className="gk-army-fit__ship">{t(`base2.modules.items.${here}.name`)}
              <span className="gk-sub block">{t(`base2.modules.items.${here}.effect`, { value: partEffect(here, levelOf(here)) })}</span>
            </span>
            <span className="gk-army-fit__worn">{t('base2.modules.worn')}</span>
          </div>
        )}
        {fit.options.filter((id) => id !== here).map((id) => (
          <button key={id} type="button" className="gk-army-fit" onClick={() => { set(id); }}>
            <img className="gk-army-fit__art" src={PART_ART[id]} alt="" draggable={false} />
            <span className="gk-army-fit__ship">{t(`base2.modules.items.${id}.name`)}
              <span className="gk-sub block">{t(`base2.modules.items.${id}.effect`, { value: partEffect(id, levelOf(id)) })}</span>
            </span>
            <span className="gk-num">{t('base2.army.levelShort', { level: levelOf(id) })}</span>
          </button>
        ))}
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
