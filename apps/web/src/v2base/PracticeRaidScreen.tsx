import { Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MEYDAN, battleResult, fieldToWorld, fleetAfterBattle } from '@astera/rules/siege2d';
import { ArrivalCurtain } from './sceneReady.js';
import { playSound } from '../lib/sound.js';
import { countdown } from '../lib/time.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud, scoutPick, scoutPlan } from './BattleHud.js';
import { LOOK_DEEP, battleForce } from './battleView.js';
import type { SceneItem } from './baseView.js';
import type { Focus } from './CameraRig.js';
import { capsuleTrayOf, chooseFormation, chooseSide, chooseType, confirmSide, endBattle, fleetTray, selectCapsule, type LiveRaid } from './liveRaid.js';
import { useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { useBattleTouch } from './useBattleTouch.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';
import { ForceMeter, SiegeMotion, fieldItems, fieldKey, liveScore, type SiegeMoment } from './siegeView.js';
import { fleetReport, outcomeOf } from './outcome.js';
import { RaidEnd } from './RaidEnd.js';
import { practiceBattle, practiceSession } from './tutorial.js';

/**
 * THE PRACTICE RAID (notebook §10.7, step 4.9; meydan plan 2026-12-06). The live raid's screen on a pirate outpost
 * with five lent Swarms, run on the phone alone: pick a side and a formation, attack; nothing is sent, nothing is
 * won or lost but the lesson.
 */
export function PracticeRaidScreen({ session = practiceSession, start = practiceBattle, onDone }: {
  session?: () => LiveRaid;
  /** "Attack": begins the battle on the phone (the practice outpost by default). */
  start?: (s: LiveRaid) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [live] = useState(session);
  const [, setFrame] = useState(0);
  const [over, setOver] = useState(false);
  // Choosing the side is looking at the base: the camera starts over it.
  const [focus, setFocus] = useState<Focus | null>(() => ({ x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight).min }));
  // The battle's picture stays while the cargo rocket lifts off; the end screen comes after.
  const ended = useLiftoffHold(over);
  const siege = live.siege;
  const battle = live.battle;
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const meter = useMemo(() => new ForceMeter(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const items = useMemo(() => fieldItems(live.layout, siege), [live, siege, fieldState]);
  const inSiege = useRef(false);
  const [stage, setStage] = useState<{ id: number; text: string } | null>(null);
  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    if (battle?.finished) { if (!over) { setOver(true); playSound('rankup'); } return; }
    // The fleet that won the field flies in: the camera goes with it to the base, once.
    if (battle?.phase === 'ENTRY' && !inSiege.current) {
      inSiege.current = true;
      setFocus(fieldFocus(live, LOOK_DEEP.advance));
      setStage((was) => ({ id: (was?.id ?? 0) + 1, text: t('base2.battle.siege') }));
    }
    if (moments.some((m) => m.kind === 'FALL') || (battle?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [battle, over, t]);
  const redraw = () => { setFrame((n) => n + 1); };
  const { hands, word } = useBattleTouch(() => (over ? null : live), () => {
    redraw();
  });
  const attack = () => {
    start(live);
    setStage((was) => ({ id: (was?.id ?? 0) + 1, text: t('base2.battle.field') }));
    setFocus(fieldFocus(live, MEYDAN.depth / 2));
    playSound('launch');
    redraw();
  };
  const score = siege && battle ? liveScore(siege) : null;
  const force = battle ? meter.observe(battleForce(battle)) : null;
  const tray = battle ? fleetTray(live).map((f) => ({ ship: f.ship, left: f.alive, level: f.level })) : [];
  const scouting = live.phase === 'SCOUT';
  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move} hands={hands} focus={focus} reach={FIELD_REACH}>
        {!ended && (
          <Suspense fallback={null}>
            <SiegeLayer motion={siegeMotion} live={live} onFrame={onFrame} />
          </Suspense>
        )}
      </BaseScene>
      {!over && (
        <BattleHud tray={tray} selected={live.chosenType} onSelect={(ship) => { chooseType(live, ship); redraw(); }}
          capsules={battle ? capsuleTrayOf(live) : []} selectedCapsule={live.selectedCapsule} onSelectCapsule={(capsule) => { selectCapsule(live, capsule); redraw(); }}
          word={word ?? stage}
          pickText={scouting ? scoutPick(live, t) : null}
          clock={score ? { label: t('base2.live.ends'), value: countdown(score.secondsLeft * 1000) } : null}
          score={score} force={force} haul={null} hint={null}
          plan={scouting ? scoutPlan(live, t, {
            side: (side) => { chooseSide(live, side); redraw(); },
            confirm: () => { confirmSide(live); setFocus(fieldFocus(live, LOOK_DEEP.lineUp)); redraw(); },
            formation: (f) => { chooseFormation(live, f); redraw(); },
            attack,
          }) : null}
          out={battle ? { label: t('base2.live.end'), ask: true, onOut: () => { endBattle(live); setOver(true); } }
            : { label: t('base2.live.retreat'), ask: false, onOut: onDone }} />
      )}
      <ArrivalCurtain />
      {ended && (
        <RaidEnd outcome={outcomeOf({ stars: score?.stars ?? 0, percent: score?.percent ?? 0 })} trophies={false}
          fleet={battle ? fleetReport(live.fleet, live.fleet, fleetAfterBattle(live.fleet, battleResult(battle))) : []} onDone={onDone} />
      )}
    </div>
  );
}

/** The camera over the chosen side's field, `deep` tiles out from the base, at the widest view. */
function fieldFocus(live: LiveRaid, deep: number): Focus {
  const at = fieldToWorld(live.side, MEYDAN.width / 2, deep);
  return { x: at.x - FIELD, z: at.y - FIELD, zoom: zoomRange(window.innerWidth, window.innerHeight).min };
}
