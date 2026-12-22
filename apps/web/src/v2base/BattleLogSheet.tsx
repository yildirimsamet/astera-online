import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { capsulesCount } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { RaidLogEntry } from '../api/v2Schemas.js';
import { CostLine, EmptyState, GameButton, NewsList, NewsRow } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { V2_ART } from '../ui/assets.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { DefenceReport, costOf, total } from './DefenceReport.js';
import { raidShowsTrophies } from './raidModel.js';
import { logOutcome } from './replay.js';

/**
 * THE BATTLE LOG (notebook §10.7, step 4.8; CoC's attack and defence log). Every fought raid both
 * ways, and the attacker's raids that turned home unfought, newest first: who, how it went (stars, destruction, trophies) and a press to watch it again. Under a
 * defence, what it gave and cost the defender (`DefenceReport`, Faz 5 G8), and the way to the raider's base; under an
 * attack, the loot it brought and the ships it cost (owner 2026-12-22, D12-5).
 */
export function BattleLogSheet({ now, onWatch, onShowBase, onClose }: { now: number; onWatch: (id: string) => void; onShowBase?: ((planetId: string) => void) | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const log = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog() });
  const rows = log.data ?? [];
  return (
    <Sheet kit={{ tone: 'self', art: V2_ART.log }} title={t('base2.log.title')} detents={['fit']} placement="page" onClose={onClose}>
      {log.isPending ? <p className="gk-label">{t('base2.loading')}</p> : rows.length === 0 ? <EmptyState art={itemArt('BASTION', 1)} title={t('base2.log.empty')} body={t('base2.log.emptyHint')} /> : (
        <NewsList label={t('base2.log.title')}>
          {rows.map((e) => {
            // Turned home unfought (owner 2026-12-21): the target and why, nothing to watch.
            if (e.status === 'TURNED') return (
              <li key={e.id}>
                <NewsRow glyph="attack" tone="info" age={t('base2.log.ago', { time: countdown(Math.max(0, now - Date.parse(e.resolvedAt))) })}
                  {...(e.aborted ? { detail: t(`base2.raid.aborted.${e.aborted}`) } : {})}>
                  {t('base2.log.unfought', { name: e.opponent })}
                </NewsRow>
              </li>
            );
            const shown = (e.role === 'ATTACKER' ? e.result?.trophies : e.result?.defenderTrophies) ?? 0;
            const capsUsed = capsulesCount(e.result?.capsulesUsed);
            const baseDetail = raidShowsTrophies(e)
              ? t('base2.log.outcome', { stars: e.result?.stars ?? 0, percent: e.result?.percent ?? 0, trophies: `${shown >= 0 ? '+' : ''}${full(shown)}` })
              : t('base2.log.outcomeNeutral', { stars: e.result?.stars ?? 0, percent: e.result?.percent ?? 0 });
            const line = capsUsed > 0 ? `${baseDetail} · ${t('base2.log.capsulesUsed', { count: capsUsed })}` : baseDetail;
            const defence = e.role === 'DEFENDER' ? e.result?.defence : undefined;
            const detail = defence ? <>{line}<DefenceReport report={defence} now={now} /></>
              : e.role === 'ATTACKER' ? <>{line}<AttackReport loot={e.result?.loot} lost={e.lost} /></> : line;
            const raider = e.role === 'DEFENDER' && onShowBase ? e.opponentPlanetId : null;
            return (
              <li key={e.id}>
                <NewsRow glyph={e.role === 'ATTACKER' ? 'attack' : 'shield'} tone={e.role === 'ATTACKER' ? 'info' : 'hostile'} outcome={logOutcome(e)}
                  age={t('base2.log.ago', { time: countdown(Math.max(0, now - Date.parse(e.resolvedAt))) })}
                  detail={detail}
                  {...(raider ? { tool: <GameButton size="sm" glyph="target" spoken={t('base2.log.toBaseSpoken', { name: e.opponent })} onPress={() => { onShowBase?.(raider); }}>{t('base2.log.toBase')}</GameButton> } : {})}
                  open={{ label: t('base2.log.watch'), shown: true, onPress: () => { onWatch(e.id); } }}>
                  {t(e.role === 'ATTACKER' ? 'base2.log.attacked' : 'base2.log.defended', { name: e.opponent })}
                </NewsRow>
              </li>
            );
          })}
        </NewsList>
      )}
    </Sheet>
  );
}

function AttackReport({ loot, lost }: { loot: NonNullable<RaidLogEntry['result']>['loot']; lost: RaidLogEntry['lost'] }) {
  const { t } = useTranslation();
  const ships = lost && Object.values(lost).reduce((n, c) => n + c, 0);
  return (
    <span className="v2-defence">
      {loot && (
        <span className="v2-defence__line">
          {total(loot) > 0 ? <><span>{t('base2.log.loot')}</span><CostLine cost={costOf(loot)} /></> : <span>{t('base2.log.noLoot')}</span>}
        </span>
      )}
      {ships !== undefined && <span className="v2-defence__line">{ships > 0 ? t('base2.log.lost', { count: ships }) : t('base2.log.lostNone')}</span>}
    </span>
  );
}
