import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TECH_EFFECT, type BaseCommand, type CapsuleType, type ShipType, type TechBranch, type TechId } from '@astera/rules/base2d';
import {
  Choices, CostLine, EmptyState, GameButton, GameTabs, PortraitTile, ProgressBar, QueueSlot, SectionTag, ShopTile, StatusChip, TileGrid,
  type GlyphId,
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
import { ShipInfoSheet } from './ShipInfoSheet.js';
import { keepSignedPercent, type TechBranchGroup } from './techModel.js';

/**
 * THE ARMY (notebook §10.7, step 4.5). Four shelves: the Shipyard trains (a tap queues one ship,
 * paid up front, into the hangars' room), the Lab raises a ship type or specialisation tech, the
 * Repair Yard mends the wounded and rebuilds the wrecks (owner 2026-12-02: wounds persist).
 */
export type ArmyTab = 'SHIPYARD' | 'LAB' | 'REPAIR' | 'CAPSULES';
type LabSegment = 'SHIPS' | 'TECH';
const TABS: readonly ArmyTab[] = ['SHIPYARD', 'LAB', 'REPAIR', 'CAPSULES'];
const CAPSULE_GLYPH: Readonly<Record<CapsuleType, GlyphId>> = {
  RAGE: 'attack',
  MEND: 'repair',
  PLASMA: 'target',
  BLIGHT: 'warn',
  BREAKER: 'shield',
};
const LAB_SEGMENTS: readonly LabSegment[] = ['SHIPS', 'TECH'];
const artOf = (ship: ShipType): string => shipArt(ship);
const PRICE_ART: Readonly<Record<string, string>> = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium };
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
  const info = (ship: ShipType, level: number) => ({ label: t('base2.info.of', { name: name(ship) }), onPress: () => { setAbout({ ship, level }); } });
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
  const noLab = view.lab.rows.some((r) => r.refusal === 'NO_LAB');
  return (
    <Sheet kit={{ tone: 'self' }} title={t('base2.army.title')} detents={['fit']} placement="page" onClose={onClose}>
      <div className="grid gap-3">
        <GameTabs label={t('base2.army.title')} value={tab} onChange={onTab} tabs={TABS.map((id) => ({ id, label: t(`base2.army.tabs.${id}`) }))} />
        {tab === 'SHIPYARD' && (
          <>
            <ProgressBar value={view.room.used} max={view.room.cap} label={t('base2.army.room')} text={`${t('base2.army.room')} ${String(view.room.used)}/${String(view.room.cap)}`} />
            <SectionTag>{t('base2.army.queue')}</SectionTag>
            {view.queue.length === 0 ? <p className="gk-label">{t('base2.army.emptyQueue')}</p> : (
              <div className="flex flex-wrap gap-2">
                {view.queue.map((q, index) => {
                  const total = (q.readyAt - (view.queue[index - 1]?.readyAt ?? now)) || 1;
                  const left = Math.max(0, q.readyAt - now);
                  return (
                    <QueueSlot key={`${String(index)}:${q.ship}`} art={artOf(q.ship)} name={name(q.ship)} state={index === 0 ? 'running' : 'waiting'}
                      progress={index === 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0} left={countdown(left)}
                      label={t('base2.army.cancel', { ship: name(q.ship) })} onPress={() => { onCommand({ kind: 'CANCEL_TRAIN', index }); }} />
                  );
                })}
              </div>
            )}
            <TileGrid>
              {view.ships.map((s) => (
                <ShopTile key={s.ship} tile={s.ship} art={artOf(s.ship)} name={`${name(s.ship)} · ${t('base2.army.level', { level: s.level })}`}
                  count={t('base2.army.inArmy', { count: s.inArmy })} facts={shipFacts(s.ship, s.level, 'TRAIN', t)} info={info(s.ship, s.level)}
                  locked={s.locked !== null ? t('base2.army.yardNeeds', { level: s.locked }) : why(s.refusal)}
                  cost={<CostLine cost={costOf(s.resource, s.cost)} held={held} time={<span className="gk-num">{countdown(s.seconds * 1000)}</span>} />}
                  onPress={() => { onCommand({ kind: 'TRAIN', ship: s.ship, count: 1 }); }} />
              ))}
            </TileGrid>
          </>
        )}
        {tab === 'LAB' && (
          <>
            {running && runningTitle !== null && (
              <Running title={runningTitle} left={countdown(timeLeft(running.endsAt - now))} action={(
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
                  <div className="grid grid-cols-3 gap-1">
                    {view.lab.rows.map((r) => {
                      const here = running !== null && !('tech' in running) && running.ship === r.ship;
                      return (
                        <PortraitTile key={r.ship} family="ships" art={artOf(r.ship)} name={name(r.ship)} level={r.level}
                          locked={r.next !== null && r.refusal === 'LAB_TOO_LOW' ? t('base2.army.labNeeds', { level: r.next.lab }) : null}
                          {...(here ? { running: countdown(timeLeft(running.endsAt - now)) } : {})}
                          {...(r.next === null ? { note: t('base2.army.maxed') } : {
                            price: { art: PRICE_ART[r.next.resource] ?? RESOURCE_ART.crystal, amount: compact(r.next.cost), short: heldOf(held, r.next.resource) < r.next.cost },
                          })}
                          onPress={() => { setAbout({ ship: r.ship, level: r.level, lab: true }); }} />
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
              <Running title={t('base2.army.repairing')} left={countdown(view.repair.endsAt - now)} />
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
                  <Running title={`${t('base2.army.rebuilding')}: ${name(view.rebuild.queue[0].ship)}${view.rebuild.queue.length > 1 ? ` +${String(view.rebuild.queue.length - 1)}` : ''}`}
                    left={countdown(Math.max(0, view.rebuild.queue[0].readyAt - now))} />
                )}
                <TileGrid>
                  {view.rebuild.wrecks.map((w) => (
                    <ShopTile key={w.ship} tile={`wreck-${w.ship}`} art={artOf(w.ship)} name={name(w.ship)} count={t('base2.army.wrecks', { count: w.count })}
                      locked={why(w.refusal)} cost={<CostLine cost={costOf(w.resource, w.cost)} held={held} />}
                      onPress={() => { onCommand({ kind: 'REBUILD', ship: w.ship, count: 1 }); }} />
                  ))}
                </TileGrid>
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
                {view.capsules.queue.length === 0 ? <p className="gk-label">{t('base2.capsules.emptyQueue')}</p> : (
                  <div className="flex flex-wrap gap-2">
                    {view.capsules.queue.map((q, index) => {
                      const total = (q.readyAt - (view.capsules.queue[index - 1]?.readyAt ?? now)) || 1;
                      const left = Math.max(0, q.readyAt - now);
                      const capName = t(`base2.capsules.items.${q.capsule}.name`);
                      return (
                        <QueueSlot key={`${String(index)}:${q.capsule}`} art={capsuleArt(q.capsule)} name={capName} state={index === 0 ? 'running' : 'waiting'}
                          progress={index === 0 ? Math.min(1, Math.max(0, 1 - left / total)) : 0} left={countdown(left)}
                          label={t('base2.army.cancel', { ship: capName })} onPress={() => { onCommand({ kind: 'CANCEL_CAPSULE', index }); }} />
                      );
                    })}
                  </div>
                )}
                <TileGrid>
                  {view.capsules.rows.map((c) => (
                    <ShopTile key={c.capsule} tile={`cap-${c.capsule}`} art={capsuleArt(c.capsule)}
                      name={t(`base2.capsules.items.${c.capsule}.name`)}
                      count={t('base2.capsules.ready', { count: c.ready })}
                      facts={[{ glyph: CAPSULE_GLYPH[c.capsule], label: t('base2.tech.effect'), value: t(`base2.capsules.items.${c.capsule}.effect`) }]}
                      locked={c.locked !== null ? t('base2.capsules.labNeeds', { level: c.locked }) : c.refusal === 'NO_ROOM' ? t('base2.capsules.noRoom') : why(c.refusal)}
                      cost={<CostLine cost={costOf(c.resource, c.cost)} held={held} time={<span className="gk-num">{countdown(c.seconds * 1000)}</span>} />}
                      onPress={() => { onCommand({ kind: 'MAKE_CAPSULE', capsule: c.capsule }); }} />
                  ))}
                </TileGrid>
              </>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

/** A job the base is running (a research, a repair): what it is, the time left, and an optional action. */
function Running({ title, left, action }: { title: string; left: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <SectionTag>{title}</SectionTag>
      <div className="flex items-center gap-2">
        <span className="gk-num">{left}</span>
        {action}
      </div>
    </div>
  );
}
