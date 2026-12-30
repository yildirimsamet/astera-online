import { useTranslation } from 'react-i18next';
import { capsulesCount } from '@astera/rules/base2d';
import type { FriendlyLogEntry, RaidLogEntry } from '../api/v2Schemas.js';
import { CostLine, GameButton, NewsRow } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { DefenceReport, costOf, total } from './DefenceReport.js';
import { logOutcome } from './battleLog.js';
import { attackWon } from './outcome.js';
import { raidShowsTrophies, turnedWhy } from './raidModel.js';

/** One raid as both of its lists tell it: the base's battle log and Intel's Battles tab. */
export function RaidLogRow({ entry: e, now, onWatch, onShowBase }: { entry: RaidLogEntry; now: number; onWatch: (id: string) => void; onShowBase?: ((planetId: string) => void) | undefined }) {
  const { t } = useTranslation();
  // Turned home unfought (owner 2026-12-21): the target and why, nothing to watch.
  if (e.status === 'TURNED') return (
    <NewsRow glyph="attack" tone="info" age={t('base2.log.ago', { time: countdown(Math.max(0, now - Date.parse(e.resolvedAt))) })}
      {...(e.aborted ? { detail: t(turnedWhy(e, e.aborted)) } : {})}>
      {t('base2.log.unfought', { name: e.opponent })}
    </NewsRow>
  );
  const shown = (e.role === 'ATTACKER' ? e.result?.trophies : e.result?.defenderTrophies) ?? 0;
  const capsUsed = capsulesCount(e.result?.capsulesUsed);
  const baseDetail = e.pirate === true ? t(attackWon(e.result) ? 'base2.pirate.logWon' : 'base2.pirate.logLost') : raidShowsTrophies(e)
    ? t('base2.log.outcome', { stars: e.result?.stars ?? 0, percent: e.result?.percent ?? 0, trophies: `${shown >= 0 ? '+' : ''}${full(shown)}` })
    : t('base2.log.outcomeNeutral', { stars: e.result?.stars ?? 0, percent: e.result?.percent ?? 0 });
  const age = t('base2.log.ago', { time: countdown(Math.max(0, now - Date.parse(e.resolvedAt))) });
  const line = capsUsed > 0 ? `${baseDetail} · ${t('base2.log.capsulesUsed', { count: capsUsed })}` : baseDetail;
  const defence = e.role === 'DEFENDER' ? e.result?.defence : undefined;
  const detail = defence ? <>{line}<DefenceReport report={defence} now={now} /></>
    : e.role === 'ATTACKER' ? <>{line}<AttackReport loot={e.result?.loot} lost={e.lost} /></> : line;
  const raider = e.role === 'DEFENDER' && onShowBase ? e.opponentPlanetId : null;
  // While the raid may be avenged its key says so, and for how long (owner 2026-12-26); it leads to the same base.
  const revengeMs = e.revengeUntil === undefined ? 0 : Date.parse(e.revengeUntil) - now;
  const told = [age, ...(e.auto ? [t('base2.auto.mark')] : []), ...(e.revenge ? [t('base2.revenge.mark')] : [])].join(' · ');
  return (
    <NewsRow glyph={e.role === 'ATTACKER' ? 'attack' : 'shield'} tone={e.role === 'ATTACKER' ? 'info' : 'hostile'} outcome={logOutcome(e)}
      age={told}
      detail={detail}
      {...(raider ? { foot: revengeMs > 0
        ? <GameButton tone="action" size="sm" glyph="attack" detail={countdown(revengeMs)} spoken={t('base2.revenge.takeSpoken', { name: e.opponent, time: countdown(revengeMs) })} onPress={() => { onShowBase?.(raider); }}>{t('base2.revenge.take')}</GameButton>
        : <GameButton size="sm" glyph="target" spoken={t('base2.log.toBaseSpoken', { name: e.opponent })} onPress={() => { onShowBase?.(raider); }}>{t('base2.log.toBase')}</GameButton> } : {})}
      open={{ label: t('base2.log.watch'), shown: true, onPress: () => { onWatch(e.id); } }}>
      {t(e.role === 'ATTACKER' ? 'base2.log.attacked' : 'base2.log.defended', { name: e.opponent })}
    </NewsRow>
  );
}

/** A friendly battle (C3): how far it went and nothing more, for nothing was taken, lost or won in it. */
export function FriendlyLogRow({ entry: e, now, onWatch }: { entry: FriendlyLogEntry; now: number; onWatch?: ((id: string) => void) | undefined }) {
  const { t } = useTranslation();
  return (
    <NewsRow glyph={e.role === 'ATTACKER' ? 'attack' : 'shield'} tone="steel" age={t('base2.log.ago', { time: countdown(Math.max(0, now - Date.parse(e.at))) })}
      detail={t('base2.log.outcomeNeutral', { stars: e.stars, percent: e.percent })}
      {...(onWatch ? { open: { label: t('base2.log.watch'), shown: true, onPress: () => { onWatch(e.id); } } } : {})}>
      {t(e.role === 'ATTACKER' ? 'base2.friendly.attacked' : 'base2.friendly.defended', { name: e.opponent })}
    </NewsRow>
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
