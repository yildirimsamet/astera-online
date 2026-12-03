import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BaseCommand, ShipType } from '@astera/rules/base2d';
import {
  Choices, CostLine, EmptyState, GameButton, GameTabs, ProgressBar, QueueSlot, SectionTag, ShopTile, TileGrid, UnitCard,
} from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { itemArt } from './art.js';
import { shipArt } from './kitModels.js';
import { Sheet } from '../v2/kit/Sheet.js';
import type { ArmyView } from './armyModel.js';
import { costOf } from './cost.js';
import { refusalKey } from './names.js';
import { shipFacts } from './shipInfo.js';
import { ShipInfoSheet } from './ShipInfoSheet.js';

/**
 * THE ARMY (notebook §10.7, step 4.5). Four shelves: the Shipyard trains (a tap queues one ship,
 * paid up front, into the hangars' room), the Lab raises a ship type, the Garrison holds the ships
 * that defend the base, the repair dock mends the wounded (owner 2026-12-02: wounds persist).
 */
export type ArmyTab = 'SHIPYARD' | 'LAB' | 'GARRISON' | 'REPAIR';
const TABS: readonly ArmyTab[] = ['SHIPYARD', 'LAB', 'GARRISON', 'REPAIR'];
const artOf = (ship: ShipType): string => shipArt(ship);

export function ArmySheet({ view, now, tab, held, onTab, onCommand, onClose }: {
  view: ArmyView;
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
  /** The ship whose information is open over the shelf. */
  const [about, setAbout] = useState<{ ship: ShipType; level: number } | null>(null);
  const info = (ship: ShipType, level: number) => ({ label: t('base2.info.of', { name: name(ship) }), onPress: () => { setAbout({ ship, level }); } });
  /** How many of each the garrison was last asked to hold: a held press steps again before the base answers. */
  const asked = useRef(new Map<ShipType, number>());
  asked.current = new Map(view.ships.map((s) => [s.ship, s.inGarrison]));
  const post = (ship: ShipType, want: number) => {
    const step = want - (asked.current.get(ship) ?? 0);
    if (step === 0) return;
    asked.current.set(ship, want);
    onCommand({ kind: 'GARRISON', ship, count: Math.abs(step), to: step > 0 ? 'GARRISON' : 'ARMY' });
  };
  if (about) return <ShipInfoSheet ship={about.ship} level={about.level} onClose={() => { setAbout(null); }} />;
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
            {view.lab.researching && (
              <Running title={`${t('base2.army.researching')}: ${name(view.lab.researching.ship)} → ${t('base2.army.level', { level: view.lab.researching.toLevel })}`}
                left={countdown(view.lab.researching.endsAt - now)} />
            )}
            {view.lab.rows.some((r) => r.refusal === 'NO_LAB') ? <EmptyState art={itemArt('RESEARCH_LAB', 1)} title={t('base2.refuse.NO_LAB')} body="" /> : (
            <TileGrid>
              {view.lab.rows.map((r) => (
                <ShopTile key={r.ship} tile={`lab-${r.ship}`} art={artOf(r.ship)} name={`${name(r.ship)} · ${t('base2.army.level', { level: r.level })}`} facts={shipFacts(r.ship, r.level, 'RESEARCH', t)} info={info(r.ship, r.level)}
                  locked={r.next === null ? t('base2.army.maxed') : r.refusal === 'LAB_TOO_LOW' ? t('base2.army.labNeeds', { level: r.next.lab }) : why(r.refusal)}
                  cost={r.next ? <CostLine cost={costOf(r.next.resource, r.next.cost)} held={held} time={<span className="gk-num">{countdown(r.next.seconds * 1000)}</span>} /> : null}
                  onPress={() => { onCommand({ kind: 'RESEARCH', ship: r.ship }); }} />
              ))}
            </TileGrid>
            )}
          </>
        )}
        {tab === 'GARRISON' && (
          <>
            <ProgressBar value={view.garrison.used} max={view.garrison.cap} label={t('base2.army.garrisonRoom')}
              text={`${t('base2.army.garrisonRoom')} ${String(view.garrison.used)}/${String(view.garrison.cap)}`} />
            <Choices label={t('base2.army.tabs.GARRISON')} value={view.garrison.posture}
              options={(['DEFEND', 'HOLD'] as const).map((id) => ({ id, label: t(`base2.army.posture.${id}`) }))}
              onChange={(posture) => { onCommand({ kind: 'POSTURE', posture }); }} />
            <div className="gk-unitgrid">
              {view.ships.filter((s) => s.inArmy + s.inGarrison > 0).map((s) => (
                <UnitCard key={s.ship} name={name(s.ship)} art={artOf(s.ship)} home={s.inArmy + s.inGarrison} chosen={s.inGarrison}
                  max={s.inGarrison + Math.floor(Math.max(0, view.garrison.cap - view.garrison.used) / s.housing)} onChange={(n) => { post(s.ship, n); }} />
              ))}
            </div>
          </>
        )}
        {tab === 'REPAIR' && (
          <>
            {view.repair.endsAt !== null ? (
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
            {(view.rebuild.wrecks.length > 0 || view.rebuild.queue.length > 0) && (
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
      </div>
    </Sheet>
  );
}

/** A job the base is running (a research, a repair): what it is and the time left. */
function Running({ title, left }: { title: string; left: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <SectionTag>{title}</SectionTag>
      <span className="gk-num">{left}</span>
    </div>
  );
}
