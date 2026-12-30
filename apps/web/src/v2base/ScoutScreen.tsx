import { useQuery } from '@tanstack/react-query';
import { Suspense, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import type { ProbeReport } from '../api/schemas.js';
import { GameButton } from '../game-ui/index.js';
import { staleness } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseLook, LookShut } from './BaseLook.js';
import { useV2Base } from './baseQuery.js';
import { sceneItems } from './baseView.js';
import { FoeShip, duelLine } from './BattleHud.js';
import { PadCommander } from './PadCommander.js';

/**
 * THE BASE AS THE PROBE SAW IT (owner 2026-12-16, CoC's scouting): a rival's or a neutral world's base as the
 * commander's probe saw it, frozen at that moment, walked round and tapped like one's own. No fleet stands on it (the
 * report estimates the fleet), and what a probe cannot see (traps, hidden guns) is not there: the server leaves it out.
 * Its Commander Ship stands on its pad if it was home, and one line says which of the two beats the other (phase 14 D2).
 * A raid of theirs leaves the same look (owner 2026-12-26), and the bar says which of the two took it.
 */
export interface ScoutTarget { planetId: string; missionId?: string }

export const scoutKey = (planetId: string, missionId?: string) => ['v2', 'scout', planetId, missionId ?? 'latest'] as const;

/**
 * The door to it, on the focus sheet and on a probe report: open with how long ago the look was on its face (owner
 * 2026-12-16: no date, "34 dk önce" is enough), shut and saying
 * why before any probe has been there or when the last report was written before looks were kept.
 */
export function ScoutDoor({ report, now, onOpen, className = '' }: {
  report: ProbeReport | undefined;
  now: number;
  onOpen: (target: ScoutTarget) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const shut = !report ? t('base2.scout.needProbe') : report.base?.scouted !== true ? t('base2.scout.needNewProbe') : null;
  return (
    <GameButton glyph={shut === null ? 'zoom' : 'lock'} size="sm" className={className} named disabledReason={shut}
      {...(report && shut === null ? { detail: staleness((now - report.at.getTime()) / 60_000) } : {})}
      onPress={() => { if (report) onOpen({ planetId: report.targetPlanetId, ...(report.missionId ? { missionId: report.missionId } : {}) }); }}>
      {t('base2.scout.open')}
    </GameButton>
  );
}

export function ScoutScreen({ target, title, onClose }: { target: ScoutTarget; title: string; onClose: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const view = useQuery({
    queryKey: scoutKey(target.planetId, target.missionId),
    queryFn: () => api.v2ScoutedBase(target.planetId, target.missionId),
    staleTime: Infinity,
    retry: false,
  });
  const mine = useV2Base().data?.doc.commander?.hull;
  const items = useMemo(() => (view.data ? sceneItems(view.data.layout) : []), [view.data]);
  if (!view.data) {
    if (!view.isError) return <div className="v2-base"><LoadingScreen caption={t('base2.scout.loading')} /></div>;
    return <LookShut why={t('base2.scout.none')} onClose={onClose} />;
  }
  const ship = view.data.commander, foe = duelLine(mine, ship, t);
  const pad = items.find((i) => i.type === 'COMMAND_PAD' && i.level > 0) ?? null;
  const when = staleness((Date.now() - view.data.at.getTime()) / 60_000);
  return (
    <BaseLook items={items} title={title} stamp={t(view.data.raid ? 'base2.scout.takenRaid' : 'base2.scout.taken', { when })}
      rule={<><p>{t('dossier.base.gunsNote')}</p><p>{t('base2.scout.noFleet')}</p></>} onClose={onClose}
      ships={ship && <Suspense fallback={null}><PadCommander pad={pad} hull={ship.hull} away={false} hurt={false} foe /></Suspense>}>
      {foe && <div className="v2-scout__foe"><FoeShip foe={foe} /></div>}
    </BaseLook>
  );
}
