import { useTranslation } from 'react-i18next';
import type { BaseCommand, ShipType } from '@astera/rules/base2d';
import {
  Choices, CostLine, GameButton, GameTabs, ProgressBar, QueueSlot, RoundButton, SectionTag, ShopTile, TileGrid,
} from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { HULL_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import type { ArmyView } from './armyModel.js';
import { costOf } from './cost.js';
import { refusalKey } from './names.js';

/**
 * THE ARMY (notebook §10.7, step 4.5). Four shelves: the Shipyard trains (a tap queues one ship,
 * paid up front, into the hangars' room), the Lab raises a ship type, the Garrison holds the ships
 * that defend the base, the repair dock mends the wounded (owner 2026-12-02: wounds persist).
 */
export type ArmyTab = 'SHIPYARD' | 'LAB' | 'GARRISON' | 'REPAIR';
const TABS: readonly ArmyTab[] = ['SHIPYARD', 'LAB', 'GARRISON', 'REPAIR'];
const artOf = (ship: ShipType): string => HULL_ART[ship] ?? '';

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
                  count={t('base2.army.inArmy', { count: s.inArmy })}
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
            {view.lab.rows.some((r) => r.refusal === 'NO_LAB') ? <p>{t('base2.refuse.NO_LAB')}</p> : (
            <TileGrid>
              {view.lab.rows.map((r) => (
                <ShopTile key={r.ship} tile={`lab-${r.ship}`} art={artOf(r.ship)} name={`${name(r.ship)} · ${t('base2.army.level', { level: r.level })}`}
                  count={r.next ? t('base2.army.labNeeds', { level: r.next.lab }) : t('base2.army.maxed')}
                  locked={r.next ? why(r.refusal) : t('base2.army.maxed')}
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
            <div className="grid gap-2">
              {view.ships.filter((s) => s.inArmy + s.inGarrison > 0).map((s) => (
                <div key={s.ship} className="flex items-center gap-2">
                  <img src={artOf(s.ship)} alt="" className="size-10 object-contain" />
                  <span className="min-w-0 flex-1">{name(s.ship)}</span>
                  <RoundButton small glyph="back" label={`${t('base2.army.toArmy')} · ${name(s.ship)}`} onPress={() => { onCommand({ kind: 'GARRISON', ship: s.ship, count: 1, to: 'ARMY' }); }} />
                  <span className="gk-num">{s.inArmy} · {s.inGarrison}</span>
                  <RoundButton small glyph="next" label={`${t('base2.army.toGarrison')} · ${name(s.ship)}`} onPress={() => { onCommand({ kind: 'GARRISON', ship: s.ship, count: 1, to: 'GARRISON' }); }} />
                </div>
              ))}
            </div>
          </>
        )}
        {tab === 'REPAIR' && (
          view.repair.endsAt !== null ? (
            <Running title={t('base2.army.repairing')} left={countdown(view.repair.endsAt - now)} />
          ) : (
            view.repair.wounded === 0 ? <p>{t('base2.army.noWounded')}</p> : (
              <div className="grid gap-2">
                <p>{t('base2.army.wounded', { count: view.repair.wounded })}</p>
                <GameButton tone="action" heavy glyph="repair" disabledReason={why(view.repair.refusal)}
                  onPress={() => { onCommand({ kind: 'REPAIR' }); }}>{t('base2.army.repairAll')}</GameButton>
              </div>
            )
          )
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
