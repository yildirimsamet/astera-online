import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SHIPS, TECHS, TECH_EFFECT, type BaseCommand, type CapsuleType, type ShipType, type TechBranch, type TechId } from '@astera/rules/base2d';
import { shipProfile } from '@astera/rules/siege2d';
import {
  Choices, CostLine, Dialog, EmptyState, GameButton, GameTabs, Glyph, PortraitTile, ProgressBar, RoomGauge, SectionTag, ShipCard, ShopTile, StatusChip, TileGrid,
  type GlyphId, type ShipCardProps,
} from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { capsuleArt, itemArt } from './art.js';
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
import { keepSignedPercent, type TechBranchGroup } from './techModel.js';

/**
 * THE ARMY (notebook §10.7, step 4.5). Four shelves: the Shipyard trains (a tap queues one ship,
 * paid up front, into the hangars' room), the Lab raises a ship type or specialisation tech, the
 * Repair Yard mends the wounded and rebuilds the wrecks (owner 2026-12-02: wounds persist).
 */
export type ArmyTab = 'SHIPYARD' | 'LAB' | 'REPAIR' | 'CAPSULES';
type LabSegment = 'SHIPS' | 'TECH';
const TABS: readonly ArmyTab[] = ['SHIPYARD', 'LAB', 'REPAIR', 'CAPSULES'];
const LAB_SEGMENTS: readonly LabSegment[] = ['SHIPS', 'TECH'];
const artOf = (ship: ShipType): string => shipArt(ship);
const PRICE_ART: Readonly<Record<string, string>> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };
/** A training time as a clock, narrow enough for a card: 0:20, 1:30, 2h05. */
const clockOf = (seconds: number): string => {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = Math.floor(seconds % 60);
  return h > 0 ? `${String(h)}:${String(m).padStart(2, '0')}h` : `${String(m)}:${String(s).padStart(2, '0')}`;
};
const heldOf = (held: { alloy: number; crystal: number; deuterium: number; gem: number }, resource: string): number =>
  resource === 'ALLOY' ? held.alloy : resource === 'CRYSTAL' ? held.crystal : resource === 'DEUTERIUM' ? held.deuterium : held.gem;
const BRANCH_ART: Readonly<Record<TechBranch, () => string>> = {
  PRODUCER: () => itemArt('ALLOY_REFINERY', 1),
  RAIDER: () => shipArt('BOMBER'),
  DEFENDER: () => itemArt('BASTION', 1),
  SCOUT: () => itemArt('RADAR_STATION', 1),
};
const BRANCH_GLYPH: Readonly<Record<TechBranch, GlyphId>> = {
  PRODUCER: 'mine',
  RAIDER: 'attack',
  DEFENDER: 'shield',
  SCOUT: 'eye',
};
const TECH_PARAMS: Readonly<Record<TechId, Record<string, number>>> = {
  RICH_HEARTHS: { pct: TECH_EFFECT.RICH_HEARTHS_PCT },
  DEEP_VAULTS: { pct: TECH_EFFECT.DEEP_VAULTS_PCT },
  MASTER_DRONES: { pct: TECH_EFFECT.MASTER_DRONES_PCT },
  SERIAL_YARD: { pct: TECH_EFFECT.SERIAL_YARD_PCT },
  TUNED_ENGINES: { pct: TECH_EFFECT.TUNED_ENGINES_PCT },
  FUEL_RECOVERY: { pct: TECH_EFFECT.FUEL_RECOVERY_PCT },
  WIDE_HOLD: { pct: TECH_EFFECT.WIDE_HOLD_PCT },
  FIELD_REPAIR: { pct: Math.round(TECH_EFFECT.FIELD_REPAIR_MEND * 100) },
  ARMOURED_GUNS: { pct: TECH_EFFECT.ARMOURED_GUNS_PCT },
  HARD_WALLS: { pct: TECH_EFFECT.HARD_WALLS_PCT },
  SWIFT_TAKEOFF: { ticks: TECH_EFFECT.SWIFT_TAKEOFF_TICKS },
  BURIED_VAULTS: { pct: TECH_EFFECT.BURIED_VAULTS_PCT },
  FAST_PROBE: { pct: TECH_EFFECT.FAST_PROBE_PCT },
  EARLY_WARNING: { minutes: TECH_EFFECT.EARLY_WARNING_MINUTES },
  FOG: { step: TECH_EFFECT.FOG_SHIP_STEP },
  KEEN_EYE: {},
};

export function ArmySheet({ view, tech = [], now, tab, held, onTab, onCommand, onClose }: {
  view: ArmyView;
  tech?: readonly TechBranchGroup[];
  now: number;
  tab: ArmyTab;
  held: { alloy: number; crystal: number; deuterium: number; gem: number };
  onTab: (tab: ArmyTab) => void;
  onCommand: (cmd: BaseCommand) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const why = (code: string | null) => (code === null || code === 'NOT_ENOUGH' ? null : t(`base2.refuse.${refusalKey(code)}`));
  const name = (ship: ShipType) => t(`base2.ships.${ship}`);
  const techName = (id: TechId) => t(`base2.tech.items.${id}.name`);
  /** The ship whose information is open over the shelf. */
  const [about, setAbout] = useState<{ ship: ShipType; level: number; lab?: true } | null>(null);
  const [labSegment, setLabSegment] = useState<LabSegment>('SHIPS');
  const [capsuleInfo, setCapsuleInfo] = useState<CapsuleType | null>(null);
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
    ? ('tech' in running
      ? `${t('base2.army.researching')}: ${techName(running.tech)}`
      : `${t('base2.army.researching')}: ${name(running.ship)} → ${t('base2.army.level', { level: running.toLevel })}`)
    : null;
  const queuedRoom = view.queue.reduce((n, q) => n + SHIPS[q.ship].housing, 0);
  const noLab = view.lab.rows.some((r) => r.refusal === 'NO_LAB');
  return (
    <Sheet kit={{ tone: 'self' }} title={t('base2.army.title')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <GameTabs label={t('base2.army.title')} value={tab} onChange={onTab} tabs={TABS.map((id) => ({ id, label: t(`base2.army.tabs.${id}`) }))} />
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
              <Running art={'tech' in running ? BRANCH_ART[TECHS.find((x) => x.id === running.tech)?.branch ?? 'PRODUCER']() : artOf(running.ship)} title={runningTitle} left={countdown(timeLeft(running.endsAt - now))} action={(
                <GameButton tone="self" size="sm" heavy onPress={() => { onCommand({ kind: 'FINISH_RESEARCH' }); }}
                  cost={<CostLine cost={costOf('GEMS', running.finishGems)} held={held} />}
                  disabledReason={held.gem < running.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null}
                  spoken={`${t('base2.card.finish')}: ${runningTitle}`}>{t('base2.builder.finish')}</GameButton>
              )} />
            )}
            {noLab ? <EmptyState art={itemArt('RESEARCH_LAB', 1)} title={t('base2.refuse.NO_LAB')} body="" /> : (
              <>
                <Choices size="sm" label={t('base2.army.tabs.LAB')} value={labSegment} onChange={setLabSegment}
                  options={LAB_SEGMENTS.map((id) => ({ id, label: t(`base2.tech.segments.${id}`) }))} />
                {labSegment === 'SHIPS' ? (
                  <div className="gk-army-grid gk-army-grid--cards">
                    {view.lab.rows.map((r) => {
                      const here = running !== null && !('tech' in running) && running.ship === r.ship;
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
                    {tech.map((group) => (
                      <section key={group.branch} className="grid gap-2">
                        <div className="grid gap-0.5">
                          <SectionTag>{t(`base2.tech.branches.${group.branch}.name`)}</SectionTag>
                          <p className="gk-sub m-0">{t(`base2.tech.branches.${group.branch}.summary`)}</p>
                        </div>
                        <TileGrid>
                          {group.steps.map((r) => {
                            const locked = r.state === 'locked'
                              ? (r.lockReason?.kind === 'prereq'
                                ? t('base2.tech.prereq', { name: techName(r.lockReason.tech) })
                                : t('base2.army.labNeeds', { level: r.lockReason?.level ?? r.lab }))
                              : r.state === 'next' ? why(r.refusal) : null;
                            const cost = r.state === 'done'
                              ? <StatusChip tone="good" glyph="check" label={t('base2.tech.done')} value="✓" />
                              : r.state === 'running'
                                ? <StatusChip tone="info" glyph="clock" label={t('base2.army.researching')} value={countdown(timeLeft((r.endsAt ?? now) - now))} />
                                : r.state === 'next'
                                  ? <CostLine cost={costOf(r.resource, r.cost)} held={held} time={<span className="gk-num">{countdown(r.seconds * 1000)}</span>} />
                                  : null;
                            return (
                              <ShopTile key={r.id} tile={`tech-${r.id}`} art={BRANCH_ART[r.branch]()} name={techName(r.id)}
                                facts={[{ glyph: BRANCH_GLYPH[r.branch], label: t('base2.tech.effect'), value: keepSignedPercent(t(`base2.tech.items.${r.id}.effect`, TECH_PARAMS[r.id])) }]}
                                locked={locked} cost={cost}
                                onPress={() => { if (r.state === 'next') onCommand({ kind: 'RESEARCH_TECH', tech: r.id }); }} />
                            );
                          })}
                        </TileGrid>
                      </section>
                    ))}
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
      </div>
    </Sheet>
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
