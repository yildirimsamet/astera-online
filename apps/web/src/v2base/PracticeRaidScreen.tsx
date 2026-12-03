import { Suspense, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ShipType } from '@astera/rules/base2d';
import { GameButton, StatusChip, UnitBay } from '../game-ui/index.js';
import { ArrivalCurtain } from './sceneReady.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { BaseScene } from './BaseScene.js';
import { nearestTile, type SceneItem } from './baseView.js';
import type { Point } from './CameraRig.js';
import { dropAt, endBattle, selectShip, trayOf } from './liveRaid.js';
import { shipArt } from './kitModels.js';
import { RedZone } from './FlatMarks.js';
import { SiegeLayer } from './SiegeLayer.js';
import { useFlash } from './useFlash.js';
import { SiegeMotion, fieldItems, fieldKey, liveScore, type SiegeMoment } from './siegeView.js';
import { outcomeOf } from './outcome.js';
import { RaidEnd } from './RaidEnd.js';
import { practiceSession } from './tutorial.js';
import type { Refusal } from './useBaseCommand.js';

/**
 * THE PRACTICE RAID (notebook §10.7, step 4.9). The live raid's screen on a pirate outpost with five
 * lent Swarms, run on the phone alone: nothing is sent, nothing is won or lost but the lesson.
 */
export function PracticeRaidScreen({ onRefused, onDone }: { onRefused: (r: Refusal) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const live = useMemo(() => practiceSession(), []);
  const [, setFrame] = useState(0);
  const [over, setOver] = useState(false);
  const [flash, showRed] = useFlash(1500);
  const siege = live.siege;
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const items = useMemo(() => fieldItems(live.layout, siege), [live, siege, fieldState]);
  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    if (siege?.finished) { setOver(true); playSound('rankup'); return; }
    if (moments.some((m) => m.kind === 'FALL') || (siege?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [siege]);
  const drop = (at: Point) => {
    const { tx, ty } = nearestTile(at.wx, at.wz);
    if (over) return;
    const answer = dropAt(live, tx + 0.5, ty + 0.5);
    if (!answer.ok) { if (answer.code === 'RED_ZONE') showRed(); onRefused({ code: answer.code }); return; }
    playSound('launch');
    haptic('tap');
    setFrame((n) => n + 1);
  };
  const choose = (ship: ShipType) => { selectShip(live, ship); setFrame((n) => n + 1); };
  const score = siege && live.drops.length > 0 ? liveScore(siege) : null;
  const stars = score?.stars ?? 0;

  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move} hands={{ tap: drop, stream: drop }}>
        {!over && ((live.drops.length === 0 && live.selected !== null) || flash) && <RedZone mask={live.mask} />}
        {!over && (
          <Suspense fallback={null}>
            <SiegeLayer motion={siegeMotion} live={live} onFrame={onFrame} />
          </Suspense>
        )}
      </BaseScene>
      <div className="v2-base__chips">
        <StatusChip glyph="pirate" tone="hostile" label={t('base2.tutorial.practice')} value={score ? countdown(score.secondsLeft * 1000) : t('base2.tutorial.practice')} />
        {score && <StatusChip glyph="star" tone="info" label={t('base2.live.destroyed', { percent: score.percent })}
          value={`${'★'.repeat(score.stars)}${'☆'.repeat(3 - score.stars)} ${String(score.percent)}%`} />}
      </div>
      {live.drops.length === 0 && <p className="v2-live__hint gk-label">{t('base2.live.scoutHint')}</p>}
      {!over && (
        <div className="v2-live__tray">
          <div className="v2-live__bays">
            {trayOf(live).map((b) => (
              <UnitBay key={b.ship} name={t(`base2.ships.${b.ship}`)} art={shipArt(b.ship)} multiplier={null}
                home={live.fleet.filter((f) => f.ship === b.ship).length} chosen={b.left} selected={live.selected === b.ship}
                onSelect={() => { choose(b.ship); }} />
            ))}
          </div>
          {live.drops.length > 0 && (
            <GameButton tone="danger" glyph="close" onPress={() => { endBattle(live); setOver(true); }}>{t('base2.live.end')}</GameButton>
          )}
        </div>
      )}
      <ArrivalCurtain />
      {over && <RaidEnd outcome={outcomeOf({ stars, percent: score?.percent ?? 0 })} trophies={false} onDone={onDone} />}
    </div>
  );
}
