import { useQuery } from '@tanstack/react-query';
import { Suspense, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import type { ReplayView } from '../api/v2Schemas.js';
import { BattleResult, GameButton } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud } from './BattleHud.js';
import type { SceneItem } from './baseView.js';
import type { LiveRaid } from './liveRaid.js';
import { replaySession } from './replay.js';
import { useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { MEYDAN, fieldToWorld } from '@astera/rules/siege2d';
import { BattleBanners } from './battleMoments.js';
import { useBattleShot, useLiftoffShot } from './battleShot.js';
import { battleForce, fieldFrame, raidPose } from './battleView.js';
import type { Focus } from './CameraRig.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';
import { ForceMeter, SiegeMotion, fieldItems, fieldKey, liveScore, type SiegeMoment } from './siegeView.js';

/**
 * WATCHING A RAID AGAIN (notebook §10.7, step 4.8; plan §4.3 rule 8; owner 2026-12-04, P3). The stored battle plays
 * on the base in the battle screen's own look: the way out and a speed key (1×, 2×, 4×) on its row; at its end the
 * kit's battle result. A raid from an older engine shows only the result (its inputs would not fight the same way).
 */
const SPEEDS = ['1', '2', '4'] as const;
type Speed = (typeof SPEEDS)[number];
/** The speed key's next step, round again after the last. */
export const nextSpeed = (speed: Speed): Speed => SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? '1';

export function ReplayScreen({ raidId, mock = false, onClose }: {
  raidId: string;
  /** A battle with nothing at stake (C3): stored apart, the same picture. */
  mock?: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const api = useApi();
  const replay = useQuery({ queryKey: ['v2', mock ? 'mock-replay' : 'replay', raidId], queryFn: () => (mock ? api.v2MockReplay(raidId) : api.v2Replay(raidId)), staleTime: Infinity });
  const home = t(mock ? 'base2.mock.back' : 'base2.live.home');
  if (!replay.data) {
    if (!replay.isError) return <LoadingScreen caption={t('base2.log.replay')} />;
    return (
      <div className="v2-base v2-base--message">
        <GameButton tone="action" glyph="back" onPress={onClose}>{home}</GameButton>
      </div>
    );
  }
  return <Playback raidId={raidId} replay={replay.data} home={home} onClose={onClose} />;
}

function Playback({ raidId, replay, home, onClose }: { raidId: string; replay: ReplayView; home: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [speed, setSpeed] = useState<Speed>('1');
  const [, setFrame] = useState(0);
  const [done, setDone] = useState(false);
  const live = useMemo<LiveRaid | null>(() => {
    if (!replay.replayable || replay.seed === undefined || !replay.layout || !replay.fleet || !replay.commands) return null;
    return replaySession({ raidId, seed: replay.seed, layout: replay.layout, garrisons: replay.garrisons ?? [], fleet: replay.fleet, ...(replay.capsules ? { capsules: replay.capsules } : {}), formation: replay.formation, commands: replay.commands, silenced: replay.silenced, ...(replay.boosts ? { boosts: replay.boosts } : {}) });
  }, [raidId, replay]);
  const siege = live?.siege ?? null;
  const battle = live?.battle ?? null;
  const rocket = (battle?.siegeAt ?? -1) >= 0;
  const held = useLiftoffHold(done, rocket);
  // The camera starts over the field the attack came from, wide enough for both fleets; then it is the viewer's.
  const opening = useMemo<Focus | null>(() => {
    if (!live) return null;
    const frame = live.battle && fieldFrame(live.battle, { width: window.innerWidth, height: window.innerHeight });
    if (frame) return { x: frame.x - FIELD, z: frame.y - FIELD, zoom: frame.zoom };
    const at = fieldToWorld(live.side, MEYDAN.width / 2, MEYDAN.depth / 2);
    return { x: at.x - FIELD, z: at.y - FIELD, zoom: zoomRange(window.innerWidth, window.innerHeight).min };
  }, [live]);
  // At the end it goes to the rocket lifting off, as it did in the battle.
  const [liftoff, setLiftoff] = useState<Focus | null>(null);
  useLiftoffShot(done && rocket, useBattleShot(useCallback(() => live, [live]), setLiftoff));
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const meter = useMemo(() => new ForceMeter(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const items = useMemo(() => (live ? fieldItems(live.layout, siege, live.silenced) : []), [live, siege, fieldState]);
  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    if (battle?.finished) setDone(true);
    if (moments.some((m) => m.kind === 'FALL') || (battle?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [battle]);
  const score = siege ? liveScore(siege) : null;
  const force = battle ? meter.observe(battleForce(battle)) : null;
  const r = replay.result;
  const stars = r?.stars ?? score?.stars ?? 0;

  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move} focus={liftoff ?? opening} pose={raidPose(live)} reach={FIELD_REACH}>
        {live && !held && (
          <Suspense fallback={null}>
            <SiegeLayer motion={siegeMotion} live={live} speed={done ? 1 : Number(speed)} onFrame={onFrame} {...(replay.skins ? { skins: replay.skins } : {})} />
          </Suspense>
        )}
      </BaseScene>
      {score && !done && (
        <BattleHud tray={[]} selected={null} onSelect={() => undefined} word={null} hint={null} haul={null} score={score} force={force}
          clock={{ label: t('base2.log.replay'), value: countdown(score.secondsLeft * 1000) }}
          out={{ label: t('base2.log.leave'), ask: false, onOut: onClose }}
          extra={live && (
            <GameButton size="sm" tone="steel" onPress={() => { setSpeed(nextSpeed); }} spoken={`${t('base2.log.speed')} ${speed}×`}>
              {`${speed}×`}
            </GameButton>
          )} />
      )}
      {live && !held && <BattleBanners opening={null} score={score} />}
      {(held || !live) && (
        <BattleResult tone={stars > 0 ? 'win' : 'loss'} title={t('base2.log.replay')}
          stars={stars} starsLabel={t('base2.live.starsOf', { stars })}
          detail={[replay.targetName, t('base2.live.destroyed', { percent: r?.percent ?? score?.percent ?? 0 })].filter(Boolean).join(' · ')} rows={[]}
          {...(live ? {} : { note: t('base2.log.oldEngine') })}
          action={{ label: home, onPress: onClose }} />
      )}
    </div>
  );
}
