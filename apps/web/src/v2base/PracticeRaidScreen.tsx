import { Suspense, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { fleetAfter, siegeResult, splitCommands } from '@astera/rules/siege2d';
import { ArrivalCurtain } from './sceneReady.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud } from './BattleHud.js';
import type { SceneItem } from './baseView.js';
import { capsuleTrayOf, endBattle, selectCapsule, selectShip, trayOf, type LiveRaid } from './liveRaid.js';
import { RedZone } from './FlatMarks.js';
import { useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { useDrops } from './useDrops.js';
import { ForceMeter, SiegeMotion, fieldItems, fieldKey, forceLeft, liveScore, type SiegeMoment } from './siegeView.js';
import { fleetReport, outcomeOf } from './outcome.js';
import { RaidEnd } from './RaidEnd.js';
import { practiceSession } from './tutorial.js';

/**
 * THE PRACTICE RAID (notebook §10.7, step 4.9). The live raid's screen on a pirate outpost with five
 * lent Swarms, run on the phone alone: nothing is sent, nothing is won or lost but the lesson.
 */
export function PracticeRaidScreen({ session = practiceSession, onDone }: { session?: () => LiveRaid; onDone: () => void }) {
  const { t } = useTranslation();
  const [live] = useState(() => {
    const s = session();
    const first = trayOf(s)[0];
    if (first) selectShip(s, first.ship);
    return s;
  });
  const [, setFrame] = useState(0);
  const [over, setOver] = useState(false);
  // The battle's picture stays while the cargo rocket lifts off; the end screen comes after.
  const ended = useLiftoffHold(over);
  const siege = live.siege;
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const meter = useMemo(() => new ForceMeter(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const items = useMemo(() => fieldItems(live.layout, siege), [live, siege, fieldState]);
  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    if (siege?.finished) { if (!over) { setOver(true); playSound('rankup'); } return; }
    if (moments.some((m) => m.kind === 'FALL') || (siege?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [siege, over]);
  const { drop, word, red } = useDrops(() => (over ? null : live), () => { setFrame((n) => n + 1); });
  const begun = live.drops.length > 0;
  const score = siege && begun ? liveScore(siege) : null;
  const force = siege && begun ? meter.observe(forceLeft(siege, trayOf(live))) : null;

  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move} hands={{ tap: drop, stream: drop }}>
        {!over && ((!begun && live.selected !== null) || (red && live.selectedCapsule === null)) && <RedZone mask={live.mask} />}
        {!ended && (
          <Suspense fallback={null}>
            <SiegeLayer motion={siegeMotion} live={live} onFrame={onFrame} />
          </Suspense>
        )}
      </BaseScene>
      {!over && (
        <BattleHud tray={trayOf(live)} selected={live.selected} onSelect={(ship) => { selectShip(live, ship); setFrame((n) => n + 1); }}
          capsules={capsuleTrayOf(live)} selectedCapsule={live.selectedCapsule} onSelectCapsule={(capsule) => { selectCapsule(live, capsule); setFrame((n) => n + 1); }}
          word={word}
          clock={score ? { label: t('base2.live.ends'), value: countdown(score.secondsLeft * 1000) } : null}
          score={score} force={force} haul={null} hint={null}
          out={begun ? { label: t('base2.live.end'), ask: true, onOut: () => { endBattle(live); setOver(true); } }
            : { label: t('base2.live.retreat'), ask: false, onOut: onDone }} />
      )}
      <ArrivalCurtain />
      {ended && (
        <RaidEnd outcome={outcomeOf({ stars: score?.stars ?? 0, percent: score?.percent ?? 0 })} trophies={false}
          fleet={siege ? fleetReport(live.fleet, splitCommands(live.drops).ships, fleetAfter(live.fleet, splitCommands(live.drops).ships, siegeResult(siege))) : []} onDone={onDone} />
      )}
    </div>
  );
}
