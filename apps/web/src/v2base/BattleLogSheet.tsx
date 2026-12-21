import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { capsulesCount } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { EmptyState, NewsList, NewsRow } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { itemArt } from './art.js';
import { DefenceReport } from './DefenceReport.js';
import { raidShowsTrophies } from './raidModel.js';
import { logOutcome } from './replay.js';

/**
 * THE BATTLE LOG (notebook §10.7, step 4.8; CoC's attack and defence log). Every fought raid both
 * ways, and the attacker's raids that turned home unfought, newest first: who, how it went (stars, destruction, trophies) and a press to watch it again. Under a
 * defence, what it gave and cost the defender (`DefenceReport`, Faz 5 G8).
 */
export function BattleLogSheet({ now, onWatch, onClose }: { now: number; onWatch: (id: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const log = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog() });
  const rows = log.data ?? [];
  return (
    <Sheet kit={{ tone: 'self' }} title={t('base2.log.title')} detents={['fit']} placement="page" onClose={onClose}>
      {log.isPending ? <p className="gk-label">{t('base2.loading')}</p> : rows.length === 0 ? <EmptyState art={itemArt('BASTION', 1)} title={t('base2.log.empty')} body="" /> : (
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
            const detail = defence ? <>{line}<DefenceReport report={defence} now={now} /></> : line;
            return (
              <li key={e.id}>
                <NewsRow glyph={e.role === 'ATTACKER' ? 'attack' : 'shield'} tone={e.role === 'ATTACKER' ? 'info' : 'hostile'} outcome={logOutcome(e)}
                  age={t('base2.log.ago', { time: countdown(Math.max(0, now - Date.parse(e.resolvedAt))) })}
                  detail={detail}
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
