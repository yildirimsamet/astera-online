import { useQuery } from '@tanstack/react-query';
import { Suspense, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import type { ReplayView } from '../api/v2Schemas.js';
import { Choices, ContextCard, GameButton, RoundButton } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud } from './BattleHud.js';
import type { SceneItem } from './baseView.js';
import type { LiveRaid } from './liveRaid.js';
import { replaySession } from './replay.js';
import { SiegeLayer } from './SiegeLayer.js';
import { SiegeMotion, fieldItems, fieldKey, liveScore, type SiegeMoment } from './siegeView.js';

/**
 * WATCHING A RAID AGAIN (notebook §10.7, step 4.8; plan §4.3 rule 8). The stored battle plays on
 * the base at 1×, 2× or 4×; at its end the summary. A raid from an older engine shows only the
 * summary (its inputs would not fight the same way any more).
 */
const SPEEDS = ['1', '2', '4'] as const;
type Speed = (typeof SPEEDS)[number];

export function ReplayScreen({ raidId, onClose }: { raidId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const api = useApi();
  const replay = useQuery({ queryKey: ['v2', 'replay', raidId], queryFn: () => api.v2Replay(raidId), staleTime: Infinity });
  if (!replay.data) {
    if (!replay.isError) return <LoadingScreen caption={t('base2.log.replay')} />;
    return (
      <div className="v2-base v2-base--message">
        <GameButton tone="action" glyph="back" onPress={onClose}>{t('base2.live.home')}</GameButton>
      </div>
    );
  }
  return <Playback raidId={raidId} replay={replay.data} onClose={onClose} />;
}

function Playback({ raidId, replay, onClose }: { raidId: string; replay: ReplayView; onClose: () => void }) {
  const { t } = useTranslation();
  const [speed, setSpeed] = useState<Speed>('1');
  const [, setFrame] = useState(0);
  const [done, setDone] = useState(false);
  const live = useMemo<LiveRaid | null>(() => {
    if (!replay.replayable || replay.seed === undefined || !replay.layout || !replay.fleet || !replay.commands) return null;
    return replaySession({ raidId, seed: replay.seed, layout: replay.layout, garrisons: replay.garrisons ?? [], fleet: replay.fleet, ...(replay.capsules ? { capsules: replay.capsules } : {}), commands: replay.commands, silenced: replay.silenced, ...(replay.boosts ? { boosts: replay.boosts } : {}) });
  }, [raidId, replay]);
  const siege = live?.siege ?? null;
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const items = useMemo(() => (live ? fieldItems(live.layout, siege, live.silenced) : []), [live, siege, fieldState]);
  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    if (siege?.finished) setDone(true);
    if (moments.some((m) => m.kind === 'FALL') || (siege?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [siege]);
  const score = siege ? liveScore(siege) : null;
  const r = replay.result;
  const stars = r?.stars ?? score?.stars ?? 0;

  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move}>
        {live && !done && (
          <Suspense fallback={null}>
            <SiegeLayer motion={siegeMotion} live={live} speed={Number(speed)} onFrame={onFrame} />
          </Suspense>
        )}
      </BaseScene>
      <div className="v2-base__close"><RoundButton small glyph="close" label={t('base2.live.home')} onPress={onClose} /></div>
      {score && !done && (
        <BattleHud tray={[]} selected={null} onSelect={() => undefined} word={null} hint={null} out={null} haul={null} score={score}
          clock={{ label: t('base2.log.replay'), value: countdown(score.secondsLeft * 1000) }} />
      )}
      {live && !done && (
        <div className="v2-live__tray">
          <Choices label={t('base2.log.speed')} value={speed} onChange={setSpeed}
            options={SPEEDS.map((id) => ({ id, label: `${id}×` }))} />
        </div>
      )}
      {(done || !live) && (
        <div className="v2-base__card">
          <ContextCard tone={stars > 0 ? 'self' : 'hostile'} glyph="history"
            eyebrow={replay.targetName ? `${t('base2.log.replay')} · ${replay.targetName}` : t('base2.log.replay')}
            title={`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} · ${t('base2.live.destroyed', { percent: r?.percent ?? score?.percent ?? 0 })}`}
            onDismiss={onClose} dismissLabel={t('base2.live.home')}
            actions={<GameButton tone="action" heavy glyph="home" onPress={onClose}>{t('base2.live.home')}</GameButton>}>
            {!live && <p>{t('base2.log.oldEngine')}</p>}
          </ContextCard>
        </div>
      )}
    </div>
  );
}
