import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MEYDAN, battleResult, fieldToWorld, fleetAfterBattle, type BaseSide } from '@astera/rules/siege2d';
import { ArrivalCurtain, ScenePending } from './sceneReady.js';
import { OwnSkins } from './shipSkin.js';
import { playSound } from '../lib/sound.js';
import { nextWordId } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud, fieldPick, scoutHud } from './BattleHud.js';
import { LOOK_DEEP, battleForce, cameraCue, fieldFrame, raidPose, askFocus, scoreShown } from './battleView.js';
import type { SceneItem } from './baseView.js';
import type { Focus } from './CameraRig.js';
import { cancelSide, capsuleTrayOf, cardsLocked, chooseType, confirmSide, endBattle, fleetTray, selectCapsule, type LiveRaid } from './liveRaid.js';
import { useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { useBattleTouch } from './useBattleTouch.js';
import { FIELD, FIELD_REACH, lineUpZoom, zoomRange } from './terrain.js';
import { ForceMeter, SiegeMotion, fieldItems, fieldKey, liveScore, type SiegeMoment } from './siegeView.js';
import { fleetReport, outcomeOf } from './outcome.js';
import { RaidEnd } from './RaidEnd.js';
import { deedsOf, storyOf } from './fieldStory.js';
import { practiceBattle, practiceSession } from './tutorial.js';

/**
 * THE PRACTICE RAID (notebook §10.7, step 4.9; meydan plan 2026-12-06). The live raid's screen on a pirate outpost
 * with five lent Swarms, run on the phone alone: pick a side and a formation, attack; nothing is sent, nothing is
 * won or lost but the lesson.
 */
export function PracticeRaidScreen({ session = practiceSession, start = practiceBattle, onDone, clan = null }: {
  session?: () => LiveRaid;
  /** "Attack": begins the battle on the phone (the practice outpost by default). */
  start?: (s: LiveRaid) => void;
  onDone: () => void;
  /** The practising commander's clan, for its flag. The lab mounts this outside the providers, so it is handed in, not queried. */
  clan?: { tag: string } | null;
}) {
  // The dust parts once the scene's shaders are compiled behind it (optimisation 2026-12-18, `SceneShaders`).
  const [warm, setWarm] = useState(false);
  const warmed = useCallback(() => { setWarm(true); }, []);
  const { t } = useTranslation();
  const own = useContext(OwnSkins);
  const skins = useMemo(() => ({ ATTACK: own }), [own]);
  const [live] = useState(session);
  const [, setFrame] = useState(0);
  const [over, setOver] = useState(false);
  // Choosing the field: the camera over the base, pulled back till all four fields' marks show (owner 2026-12-07).
  const [focus, setFocus] = useState<Focus | null>(() => ({ x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight, FIELD_REACH).min }));
  // A touched field: the camera over it, its home fleet in sight (owner 2026-12-08); let go, back over the base.
  const asked = live.phase === 'SCOUT' && live.step === 'SIDE' ? (live.asking ? live.side : 'BASE') : null;
  useEffect(() => {
    if (asked === null) return;
    setFocus(asked === 'BASE' ? { x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight, FIELD_REACH).min }
      : askFocus(live, { width: window.innerWidth }) ?? fieldFocus(live, MEYDAN.depth / 2));
  }, [asked, live]);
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
    // The camera is the player's on the field (owner 2026-12-09 R5); the fleet that won it flies in: the camera goes
    // to the base once, then it is the player's again. The siege is named once, as the field ends (owner 2026-12-17).
    if (battle && cameraCue(battle, inSiege.current) === 'SIEGE') {
      inSiege.current = true;
      setFocus(fieldFocus(live, LOOK_DEEP.advance));
      setStage({ id: nextWordId(), text: t('base2.battle.siege') });
    }
    if (moments.some((m) => m.kind === 'FALL') || (battle?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [battle, over, t]);
  const redraw = () => { setFrame((n) => n + 1); };
  const { hands, word } = useBattleTouch(() => (over ? null : live), () => {
    redraw();
  });
  const attack = () => {
    start(live);
    setStage({ id: nextWordId(), text: t('base2.battle.field') });
    const frame = live.battle && fieldFrame(live.battle, { width: window.innerWidth, height: window.innerHeight });
    setFocus(frame ? { x: frame.x - FIELD, z: frame.y - FIELD, zoom: frame.zoom } : fieldFocus(live, MEYDAN.depth / 2));
    playSound('launch');
    redraw();
  };
  const score = siege && scoreShown(live) ? liveScore(siege) : null;
  const force = battle ? meter.observe(battleForce(battle)) : null;
  const scouting = live.phase === 'SCOUT';
  const scout = scouting ? scoutHud(live, t, {
    yes: () => { confirmSide(live); setFocus(lineUpFocus(live.side)); redraw(); },
    no: () => { cancelSide(live); redraw(); },
    attack,
  }) : null;
  const tray = scout ? scout.tray : battle ? fleetTray(live).map((f) => ({ ship: f.ship, left: f.alive, level: f.level, parts: f.parts })) : [];
  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move} hands={hands} focus={focus} pose={raidPose(live)} reach={FIELD_REACH} onWarm={warmed}>
        {!ended && (
          <Suspense fallback={<ScenePending />}>
            <SiegeLayer motion={siegeMotion} live={live} onFrame={onFrame} clan={clan} skins={skins} />
          </Suspense>
        )}
      </BaseScene>
      {!over && (
        <BattleHud tray={tray} selected={live.chosenType} onSelect={(ship) => { chooseType(live, ship); redraw(); }} locked={cardsLocked(live)}
          capsules={battle ? capsuleTrayOf(live) : []} selectedCapsule={live.selectedCapsule} onSelectCapsule={(capsule) => { selectCapsule(live, capsule); redraw(); }}
          word={word ?? stage}
          pickText={scout ? scout.pickText : fieldPick(live, t)}
          clock={score ? { label: t('base2.live.ends'), value: countdown(score.secondsLeft * 1000) } : null}
          score={score} force={force} haul={null} hint={null}
          plan={scout?.plan ?? null} ask={scout?.ask ?? null}
          out={battle ? { label: t('base2.live.end'), ask: true, onOut: () => { endBattle(live); setOver(true); } }
            : { label: t('base2.live.retreat'), ask: false, onOut: onDone }} />
      )}
      <ArrivalCurtain warm={warm} />
      {ended && (
        <RaidEnd story={storyOf(live.tally, 'ATTACK')} deeds={deedsOf(live.tally, 'ATTACK')} outcome={outcomeOf({ stars: score?.stars ?? 0, percent: score?.percent ?? 0 })} trophies={false}
          fleet={battle ? fleetReport(live.fleet, live.fleet, fleetAfterBattle(live.fleet, battleResult(battle))) : []} onDone={onDone} />
      )}
    </div>
  );
}

/** The line-up's camera: over the middle of the strip, at its one nearness (owner 2026-12-07). */
function lineUpFocus(side: BaseSide): Focus {
  const at = fieldToWorld(side, MEYDAN.width / 2, MEYDAN.depth - MEYDAN.deploy / 2);
  return { x: at.x - FIELD, z: at.y - FIELD, zoom: lineUpZoom(window.innerWidth) };
}

/** The camera over the chosen side's field, `deep` tiles out from the base, at the widest view. */
function fieldFocus(live: LiveRaid, deep: number): Focus {
  const at = fieldToWorld(live.side, MEYDAN.width / 2, deep);
  return { x: at.x - FIELD, z: at.y - FIELD, zoom: zoomRange(window.innerWidth, window.innerHeight).min };
}
