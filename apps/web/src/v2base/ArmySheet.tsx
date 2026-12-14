import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SHIPS, type BaseCommand, type CapsuleType, type ModuleId, type ShipType, type TreeNodeId } from '@astera/rules/base2d';
import { shipProfile } from '@astera/rules/siege2d';
import {
  Choices, CostLine, Dialog, EmptyState, GameButton, GameTabs, Glyph, PortraitTile, ProgressBar, RoomGauge, SectionTag, ShipCard,
  type GlyphId, type ShipCardProps,
} from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { countdown, duration, roughDuration } from '../lib/time.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { PART_ART, capsuleArt, itemArt } from './art.js';
import { shipArt } from './kitModels.js';
import { Sheet } from '../v2/kit/Sheet.js';
import type { ArmyView } from './armyModel.js';
import { costOf } from './cost.js';
import { timeLeft } from './hudModel.js';
import { refusalKey } from './names.js';
import { shipFacts } from './shipInfo.js';
import { familyOf, roleOf } from './shipRole.js';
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
const artOf = (ship: ShipType): string => shipArt(ship);
const PRICE_ART: Readonly<Record<string, string>> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };
/** Localized duration for a ship card (T-12: uses i18n units instead of hardcoded English "h"). */
const clockOf = (seconds: number): string => {
  if (seconds >= 86_400) return duration(seconds / 60);
  if (seconds >= 3600 && seconds % 3600 === 0) return roughDuration(seconds / 60);
  if (seconds >= 60 && seconds % 60 === 0 && seconds < 3600) return duration(seconds / 60);
  return countdown(seconds * 1000);
};
const heldOf = (held: { alloy: number; crystal: number; deuterium: number; gem: number }, resource: string): number =>
  resource === 'ALLOY' ? held.alloy : resource === 'CRYSTAL' ? held.crystal : resource === 'DEUTERIUM' ? held.deuterium : held.gem;
export function ArmySheet({ view, tree, now, tab, held, onTab, onOpenTree, onCommand, onClose }: {
  view: ArmyView;
  tree: TreeView;
  now: number;
  tab: ArmyTab;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onTab: (tab: ArmyTab) => void;
  /** Opens the research tree over the sheet. */
  onOpenTree: () => void;
  onCommand: (cmd: BaseCommand) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const why = (code: string | null) => (code === null || code === 'NOT_ENOUGH' ? null : t(`base2.refuse.${refusalKey(code)}`));
  const name = (ship: ShipType) => t(`base2.ships.${ship}`);
  const nodeName = (id: TreeNodeId) => t(`base2.tree.items.${id}.name`);
  /** The ship whose information is open over the shelf. */
  const [about, setAbout] = useState<{ ship: ShipType; level: number; lab?: true } | null>(null);
  const [labSegment, setLabSegment] = useState<LabSegment>('SHIPS');
  const [capsuleInfo, setCapsuleInfo] = useState<CapsuleType | null>(null);
  const [partInfo, setPartInfo] = useState<ModuleId | null>(null);
  const info = (ship: ShipType, level: number) => ({ label: t('base2.info.of', { name: name(ship) }), onPress: () => { setAbout({ ship, level }); } });
  /** What every ship card says before its footer: picture, name, what it is for, level, battle figures. */
  const cardOf = (ship: ShipType, level: number, stats: ShipCardProps['stats'], onInfo: ShipCardProps['info']): Omit<ShipCardProps, 'footer' | 'state' | 'onPress' | 'count'> => {
    const profile = shipProfile(ship, level);
    const role = roleOf(profile);
    return {
      ship, art: artOf(ship), name: name(ship), role: { label: t(`base2.army.role.${role}`), family: familyOf(role) },
      overWalls: profile.jumper, overWallsLabel: t('base2.army.overWalls'), overWallsArt: itemArt('ENERGY_WALL', 1), level, maxLevel: SHIPS[ship].maxLevel, levelLabel: t('base2.army.levelShort', { level }), stats, info: onInfo,
    };
  };
  /** Training shows what a ship has; the Lab shows only what the next level adds (the card is narrow, the info sheet has both). */
  const figures = (ship: ShipType, level: number, of: 'TRAIN' | 'RESEARCH'): ShipCardProps['stats'] =>
    shipFacts(ship, level, of, t).flatMap((f): ShipCardProps['stats'] => {
      if (f.glyph === undefined || f.glyph === 'bay') return [];
      if (of === 'RESEARCH') return f.gain === undefined ? [] : [{ glyph: f.glyph, value: f.gain, label: `${f.label} ${f.value} ${f.gain}`, lit: true }];
      return [{ glyph: f.glyph, value: f.value, label: f.label }];
    });
  const running = view.lab.researching;
  if (about) {
    const row = about.lab ? view.lab.rows.find((r) => r.ship === about.ship) : undefined;
    const next = row?.next ?? null;
    return (
      <ShipInfoSheet ship={about.ship} level={about.level} onClose={() => { setAbout(null); }}
        {...(row && next ? {
          research: {
            cost: <CostLine cost={costOf(next.resource, next.cost)} held={held} time={<span className="gk-num">{countdown(next.seconds * 1000)}</span>} />,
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
  return (
    <Sheet kit={{ tone: 'self' }} title={t('base2.army.title')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <GameTabs stacked label={t('base2.army.title')} value={tab} onChange={onTab} tabs={TABS.map((id) => ({ id, label: t(`base2.army.tabs.${id}`), glyph: { id: TAB_GLYPH[id] } }))} />
        {tab === 'SHIPYARD' && (
          <>
            <RoomGauge label={t('base2.army.room')} total={view.room.cap} home={view.room.used - queuedRoom} away={0} queued={queuedRoom}>
              {/* The row stands empty too, so an order fills it instead of pushing the ships down (owner 2026-12-09 S2). */}
              <TrainQueue label={t('base2.army.queueLabel')} items={view.queue} same={(a, b) => a.ship === b.ship} now={now}
                {...(view.room.used === 0 ? { empty: t('base2.army.emptyQueue') } : {})}
                art={(q) => artOf(q.ship)} name={(q) => name(q.ship)} ask={{ title: t('base2.army.cancelTitle'), body: (words) => t('base2.army.cancelBody', words) }}
                onCancel={(index) => { onCommand({ kind: 'CANCEL_TRAIN', index }); }} />
            </RoomGauge>
            <div className="gk-army-grid gk-army-grid--cards">
              {view.ships.map((s) => {
                const reason = s.locked !== null ? t('base2.army.yardNeeds', { level: s.locked }) : why(s.refusal);
                const about = info(s.ship, s.level);
                const short = heldOf(held, s.resource) < s.cost;
                const also = s.deuterium > 0 ? { also: { art: RESOURCE_ART.deuterium, amount: compact(s.deuterium), short: held.deuterium < s.deuterium } } : {};
                const base = { ...cardOf(s.ship, s.level, [...figures(s.ship, s.level, 'TRAIN'), { glyph: 'clock', value: clockOf(s.seconds), label: t('base2.army.trainTime') }], about), count: s.inArmy };
                const place = () => { if (reason === null) onCommand({ kind: 'TRAIN', ship: s.ship, count: 1 }); else about.onPress(); };
                if (s.locked !== null && reason !== null) return <ShipCard key={s.ship} {...base} state="locked" footer={{ kind: 'locked', text: reason }} onPress={place} />;
                if (s.refusal === 'NO_ROOM' && reason !== null) return <ShipCard key={s.ship} {...base} state="full" footer={{ kind: 'note', text: reason }} onPress={place} />;
                if (reason !== null) return <ShipCard key={s.ship} {...base} state="locked" footer={{ kind: 'locked', text: reason }} onPress={place} />;
                return (
                  <ShipCard key={s.ship} {...base} state={short || (also.also?.short ?? false) ? 'short' : 'ready'}
                    footer={{ kind: 'price', art: PRICE_ART[s.resource] ?? RESOURCE_ART.crystal, amount: compact(s.cost), short, ...also, room: String(s.housing), roomLabel: `${t('base2.shipInfo.stats.housing')} ${String(s.housing)}` }}
                    onPress={place} />
                );
              })}
            </div>
          </>
        )}
        {tab === 'LAB' && (
          <>
            {running && runningTitle !== null && (
              <Running art={'node' in running ? treeArt(running.node) : artOf(running.ship)} title={runningTitle} left={countdown(timeLeft(running.endsAt - now))} action={(
                <GameButton tone="self" size="sm" heavy onPress={() => { onCommand({ kind: 'FINISH_RESEARCH' }); }}
                  cost={<CostLine cost={costOf('GEMS', running.finishGems)} held={held} />}
                  disabledReason={held.gem < running.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null}
                  spoken={`${t('base2.card.finish')}: ${runningTitle}`}>{t('base2.builder.finish')}</GameButton>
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
                      return (
                        <ShipCard key={r.ship} {...base} state={short ? 'short' : 'ready'}
                          footer={{ kind: 'price', art: PRICE_ART[r.next.resource] ?? RESOURCE_ART.crystal, amount: compact(r.next.cost), short, room: clockOf(r.next.seconds), roomLabel: countdown(r.next.seconds * 1000), roomGlyph: 'clock' }} />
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
        {tab === 'REPAIR' && (
          <>
            {view.repair.refusal === 'NO_YARD' ? <EmptyState art={itemArt('REPAIR_YARD', 1)} title={t('base2.refuse.NO_YARD')} body="" /> : view.repair.endsAt !== null ? (
              <Running art={shipArt('REPAIR')} title={t('base2.army.repairing')} left={countdown(view.repair.endsAt - now)} />
            ) : (
              view.repair.wounded === 0 ? (
                // Beside wrecks to rebuild the empty dock is one quiet line, not the page.
                view.rebuild.wrecks.length + view.rebuild.queue.length > 0
                  ? <p className="gk-label">{t('base2.army.noWounded')}</p>
                  : <EmptyState art={shipArt('REPAIR')} title={t('base2.army.noWounded')} body="" />
              ) : (
                <div className="grid gap-2">
                  <p>{t('base2.army.wounded', { count: view.repair.wounded })}</p>
                  <GameButton tone="action" heavy glyph="repair" disabledReason={why(view.repair.refusal)}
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
        {tab === 'CAPSULES' && (
          <>
            {view.capsules.labLevel === 0 ? <EmptyState art={itemArt('CAPSULE_LAB', 1)} title={t('base2.capsules.noLab')} body="" /> : (
              <>
                <ProgressBar value={view.capsules.slots.used} max={view.capsules.slots.cap} label={t('base2.capsules.slots')}
                  text={`${t('base2.capsules.slots')} ${String(view.capsules.slots.used)}/${String(view.capsules.slots.cap)}`} />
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
                        locked={c.locked !== null ? t('base2.capsules.labNeeds', { level: c.locked }) : c.refusal === 'NO_ROOM' ? t('base2.capsules.noRoom') : why(c.refusal)}
                        price={{ art: PRICE_ART[c.resource] ?? RESOURCE_ART.crystal, amount: compact(c.cost), short: heldOf(held, c.resource) < c.cost, time: countdown(c.seconds * 1000) }}
                        onPress={() => { onCommand({ kind: 'MAKE_CAPSULE', capsule: c.capsule }); }} />
                    );
                  })}
                </div>
                {capsuleInfo && (
                  <Dialog ribbon={t(`base2.capsules.items.${capsuleInfo}.name`)} onBack={() => { setCapsuleInfo(null); }}
                    actions={<GameButton tone="ghost" wide onPress={() => { setCapsuleInfo(null); }}>{t('base2.army.close')}</GameButton>}>
                    <div className="grid justify-items-center gap-2">
                      <img className="h-16 w-16 object-contain" src={capsuleArt(capsuleInfo)} alt="" draggable={false} />
                      <p className="m-0 text-center">{t(`base2.capsules.items.${capsuleInfo}.effect`)}</p>
                    </div>
                  </Dialog>
                )}
              </>
            )}
          </>
        )}
        {tab === 'WORKSHOP' && (
          <Workshop view={view} now={now} held={held} onCommand={onCommand} partInfo={partInfo} onPartInfo={setPartInfo} />
        )}
      </div>
    </Sheet>
  );
}

const NO_PART = 'NONE';

/** The Module Workshop (Faz 4): level a part with one press; fit an owned part to a ship type with one more. */
function Workshop({ view, now, held, onCommand, partInfo, onPartInfo }: {
  view: ArmyView;
  now: number;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onCommand: (cmd: BaseCommand) => void;
  partInfo: ModuleId | null;
  onPartInfo: (id: ModuleId | null) => void;
}) {
  const { t } = useTranslation();
  const shop = view.workshop;
  const [fitting, setFitting] = useState<ShipType | null>(null);
  if (shop.level === 0) return <EmptyState art={itemArt('MODULE_WORKSHOP', 1)} title={t('base2.modules.noWorkshop')} body="" />;
  const partName = (id: ModuleId) => t(`base2.modules.items.${id}.name`);
  const running = shop.running;
  const ships = new Set(view.ships.filter((s) => s.locked === null || s.inArmy > 0).map((s) => s.ship));
  const info = partInfo && shop.rows.find((r) => r.module === partInfo);
  const fit = fitting && shop.loadouts.find((l) => l.ship === fitting);
  return (
    <>
      {running && (
        <Running art={PART_ART[running.module]} title={`${t('base2.modules.upgrading')}: ${partName(running.module)} · Lv ${String(running.toLevel)}`}
          left={countdown(timeLeft(running.endsAt - now))} action={(
            <GameButton tone="self" size="sm" heavy onPress={() => { onCommand({ kind: 'FINISH_MODULE' }); }}
              cost={<CostLine cost={costOf('GEMS', running.finishGems)} held={held} />}
              disabledReason={held.gem < running.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null}
              spoken={`${t('base2.card.finish')}: ${partName(running.module)}`}>{t('base2.builder.finish')}</GameButton>
          )} />
      )}
      <SectionTag>{t('base2.modules.parts')}</SectionTag>
      <div className="gk-army-grid">
        {shop.rows.map((r) => (
          <PortraitTile key={r.module} tile={`part-${r.module}`} family="scout" art={PART_ART[r.module]} name={partName(r.module)}
            {...(r.level > 0 ? { count: `Lv ${String(r.level)}` } : {})}
            info={{ label: t('base2.info.of', { name: partName(r.module) }), onPress: () => { onPartInfo(r.module); } }}
            {...(running?.module === r.module ? { running: countdown(timeLeft(running.endsAt - now)) } : r.next ? { price: { art: PRICE_ART[r.next.resource] ?? RESOURCE_ART.crystal, amount: compact(r.next.cost), short: heldOf(held, r.next.resource) < r.next.cost, time: countdown(r.next.seconds * 1000) } } : { note: t('base2.army.maxed') })}
            locked={r.refusal === null || r.refusal === 'NOT_ENOUGH' || r.refusal === 'MAX_LEVEL' || running?.module === r.module ? null : t(`base2.refuse.${refusalKey(r.refusal)}`)}
            onPress={() => { onCommand({ kind: 'START_MODULE', module: r.module }); }} />
        ))}
      </div>
      <SectionTag>{t('base2.modules.fit')}</SectionTag>
      <div className="grid gap-1">
        {/* Two presses (plan §5 Faz 4): the ship's row, then its part. One slot at Workshop 1; more slots come in Faz 6. */}
        {shop.loadouts.filter((l) => ships.has(l.ship)).map((l) => {
          const worn = l.worn[0];
          return (
            <button key={l.ship} type="button" className="gk-army-fit" onClick={() => { setFitting(l.ship); }}>
              <img className="gk-army-fit__art" src={shipArt(l.ship)} alt="" draggable={false} />
              <span className="gk-army-fit__ship">{t(`base2.ships.${l.ship}`)}</span>
              {worn && <img className="gk-army-fit__part" src={PART_ART[worn]} alt="" draggable={false} />}
              <span className="gk-army-fit__worn" data-empty={worn === undefined}>{worn ? partName(worn) : t('base2.modules.none')}</span>
              <Glyph id="next" />
            </button>
          );
        })}
      </div>
      {fit && (
        <Dialog ribbon={t(`base2.ships.${fit.ship}`)} onBack={() => { setFitting(null); }}
          actions={<GameButton tone="ghost" wide onPress={() => { setFitting(null); }}>{t('base2.army.close')}</GameButton>}>
          <Choices size="sm" label={t(`base2.ships.${fit.ship}`)} value={fit.worn[0] ?? NO_PART}
            options={[{ id: NO_PART, label: t('base2.modules.none') }, ...fit.options.map((id) => ({ id, label: partName(id) }))]}
            onChange={(id) => { onCommand({ kind: 'SET_LOADOUT', ship: fit.ship, modules: id === NO_PART ? [] : [id] }); setFitting(null); }} />
        </Dialog>
      )}
      {info && (
        <Dialog ribbon={partName(info.module)} onBack={() => { onPartInfo(null); }}
          actions={<GameButton tone="ghost" wide onPress={() => { onPartInfo(null); }}>{t('base2.army.close')}</GameButton>}>
          <div className="grid justify-items-center gap-2">
            <img className="h-16 w-16 object-contain" src={PART_ART[info.module]} alt="" draggable={false} />
            <p className="m-0 text-center">{t(`base2.modules.items.${info.module}.effect`, { value: info.level > 0 ? info.effect : info.nextEffect })}</p>
            {info.level > 0 && info.nextEffect !== null && (
              <p className="gk-sub m-0 text-center">{`Lv ${String(info.level + 1)}: ${t(`base2.modules.items.${info.module}.effect`, { value: info.nextEffect })}`}</p>
            )}
          </div>
        </Dialog>
      )}
    </>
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
