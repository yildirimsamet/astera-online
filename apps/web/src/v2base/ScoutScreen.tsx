import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isBaseItemType } from '@astera/rules/base2d';
import { useApi } from '../api/context.js';
import type { ProbeReport } from '../api/schemas.js';
import { CutPlate, GameButton, Glyph, InfoPeek, RoundButton } from '../game-ui/index.js';
import { staleness } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import { sceneItems } from './baseView.js';
import type { Hands } from './CameraRig.js';
import { sightOf } from './cameraView.js';
import { InfoSheet } from './InfoSheet.js';
import { maskAt } from './SpriteLayer.js';
import { pickItem } from './spriteModel.js';

/**
 * THE BASE AS THE PROBE SAW IT (owner 2026-12-16, CoC's scouting): a rival's or a neutral world's base as the
 * commander's probe saw it, frozen at that moment, walked round and tapped like one's own. No fleet stands on it (the
 * report estimates the fleet), and what a probe cannot see (traps, hidden guns) is not there: the server leaves it out.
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
  const items = useMemo(() => (view.data ? sceneItems(view.data.layout) : []), [view.data]);
  const [picked, setPicked] = useState<string | null>(null);
  const selected = items.find((i) => i.id === picked) ?? null;
  const hands = useMemo<Hands>(() => ({
    tap: (at) => { setPicked(pickItem(items, at.wx, at.wz, maskAt, sightOf(at))?.id ?? null); },
  }), [items]);
  const back = <RoundButton glyph="back" label={t('base2.scout.close')} onPress={onClose} />;

  if (!view.data) {
    if (!view.isError) return <div className="v2-base"><LoadingScreen caption={t('base2.loading')} /></div>;
    return (
      <div className="v2-base v2-base--message">
        <div className="grid justify-items-center gap-2">
          <p className="gk-sub">{t('base2.scout.none')}</p>
          {back}
        </div>
      </div>
    );
  }
  const at = view.data.at;
  return (
    <div className="v2-base" data-scout="">
      <BaseScene items={items} selected={selected} hands={hands} />
      {/* Owner 2026-12-16: a calm bar, how long ago the look was, what a probe cannot see behind its "?". */}
      <CutPlate className="v2-scout__bar">
        {back}
        <div className="v2-scout__words">
          <p className="v2-scout__title">{title}</p>
          <InfoPeek lead={<Glyph id="eye" />}
            fact={<span className="v2-scout__stamp">{t('base2.scout.taken', { when: staleness((Date.now() - at.getTime()) / 60_000) })}</span>}
            rule={<><p>{t('dossier.base.gunsNote')}</p><p>{t('base2.scout.noFleet')}</p></>} />
        </div>
      </CutPlate>
      {selected && isBaseItemType(selected.type) && (
        <InfoSheet type={selected.type} level={selected.level} onClose={() => { setPicked(null); }} />
      )}
    </div>
  );
}
