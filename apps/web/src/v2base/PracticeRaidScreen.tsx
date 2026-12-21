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
import { BattleTargetProjector, PracticeBattleCoach, type BattleLessonPhase, type ProjectorMode } from './PracticeBattleCoach.js';
import { BattleDropProjector, FormationDragGhost, useFormationCardDrag, type ScreenToTile } from './formationDrag.js';
import { practiceBattle, practiceSession } from './tutorial.js';
import { useBattleMusic } from '../lib/battleMusic.js';

/**
 * THE FIRST BATTLE (owner 2026-12-21):
 * Plays out with 2 Swarm squads + 1 Sniper vs 1 Swarm squad + 1 Sniper + Outpost, teaching:
 *  1. Formation deployment via a looping non-blocking hand animation until all ships are placed
 *  2. Mid-field freeze: select Sniper card -> focus-target Enemy Sniper
 *  3. Mid-siege freeze: select a Capsule -> drop onto the attacking army
 */
export function PracticeRaidScreen({ session = practiceSession, start = practiceBattle, onDone, clan = null }: {
  session?: () => LiveRaid;
  /** "Attack": begins the battle on the phone (the first battle outpost by default). */
  start?: (s: LiveRaid) => void;
  onDone: () => void;
  /** The practising commander's clan, for its flag. The lab mounts this outside the providers, so it is handed in, not queried. */
  clan?: { tag: string } | null;
}) {
  const [warm, setWarm] = useState(false);
  const warmed = useCallback(() => { setWarm(true); }, []);
  const { t } = useTranslation();
  const own = useContext(OwnSkins);
  const skins = useMemo(() => ({ ATTACK: own }), [own]);
  const [live] = useState(session);
  const [, setFrame] = useState(0);
  const [over, setOver] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(() => ({ x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight, FIELD_REACH).min }));

  // Interactive combat tutorial freeze state (field focus + siege capsule).
  const [fieldLesson, setFieldLesson] = useState<'IDLE' | 'ACTIVE' | 'DONE'>('IDLE');
  const [siegeLesson, setSiegeLesson] = useState<'IDLE' | 'ACTIVE' | 'DONE'>('IDLE');
  const projectedRef = useRef<DOMRect | null>(null);
  const dropProjectorRef = useRef<ScreenToTile | null>(null);

  const asked = live.phase === 'SCOUT' && live.step === 'SIDE' ? (live.asking ? live.side : 'BASE') : null;
  useEffect(() => {
    if (asked === null) return;
    setFocus(asked === 'BASE' ? { x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight, FIELD_REACH).min }
      : askFocus(live, { width: window.innerWidth }) ?? fieldFocus(live, MEYDAN.depth / 2));
  }, [asked, live]);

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
    if (battle && cameraCue(battle, inSiege.current) === 'SIEGE') {
      inSiege.current = true;
      setFocus(fieldFocus(live, LOOK_DEEP.advance));
      setStage({ id: nextWordId(), text: t('base2.battle.siege') });
    }
    // Trigger 1: Mid-field battle (~3.5s in, while own Swarms & enemy Sniper are alive) -> freeze for Swarm focus tutorial.
    if (battle?.phase === 'FIELD' && fieldLesson === 'IDLE' && battle.tick >= 100) {
      const ownSwarm = battle.field.ships.some((u) => u.alive && u.team === 'ATTACK' && u.ship === 'SWARM');
      const foeSniper = battle.field.ships.some((u) => u.alive && u.team === 'DEFENSE' && u.ship === 'SNIPER');
      if (ownSwarm && foeSniper) {
        // Clear any pre-selected Swarm card so the player explicitly taps Swarm first.
        if (live.chosenType === 'SWARM') {
          live.chosenType = null;
          live.chosen = [];
        }
        setFieldLesson('ACTIVE');
      } else {
        setFieldLesson('DONE');
      }
    }
    // Trigger 2: Siege freeze right when attacking ships reach the base and start firing on buildings.
    if (battle?.phase === 'SIEGE' && siegeLesson === 'IDLE') {
      const engaged = battle.siege.buildings.some((x) => x.hp < x.maxHp) || battle.tick - battle.siegeAt >= 360;
      if (engaged) {
        const hasAlive = battle.siege.units.some((u) => u.alive && u.team === 'ATTACK');
        const hasCapsule = capsuleTrayOf(live).some((c) => c.left > 0);
        if (hasAlive && hasCapsule) {
          setSiegeLesson('ACTIVE');
        } else {
          setSiegeLesson('DONE');
        }
      }
    }
    if (moments.some((m) => m.kind === 'FALL') || (battle?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [battle, over, t, live, fieldLesson, siegeLesson]);

  const hasFocusCmd = live.commands.some((c) => 'foes' in c);
  const hasCapsuleCmd = live.commands.some((c) => 'capsule' in c);

  // Auto-unfreeze Field lesson the moment the player issues a focus order (or if Sniper dies / phase ends).
  useEffect(() => {
    if (fieldLesson !== 'ACTIVE') return;
    if (hasFocusCmd || battle?.phase !== 'FIELD') {
      setFieldLesson('DONE');
    }
  }, [fieldLesson, hasFocusCmd, battle?.phase]);

  // Auto-unfreeze Siege lesson the moment the player drops a capsule (or siege ends).
  useEffect(() => {
    if (siegeLesson !== 'ACTIVE') return;
    if (hasCapsuleCmd || battle?.phase !== 'SIEGE') {
      setSiegeLesson('DONE');
    }
  }, [siegeLesson, hasCapsuleCmd, battle?.phase]);

  const redraw = useCallback(() => { setFrame((n) => n + 1); }, []);
  const getLive = useCallback(() => (over ? null : live), [over, live]);
  const { hands, word } = useBattleTouch(getLive, () => {
    if (fieldLesson === 'ACTIVE' && live.commands.some((c) => 'foes' in c)) setFieldLesson('DONE');
    if (siegeLesson === 'ACTIVE' && live.commands.some((c) => 'capsule' in c)) setSiegeLesson('DONE');
    redraw();
  });
  const formationDrag = useFormationCardDrag({
    getLive,
    enabled: !over && live.phase === 'SCOUT' && live.step === 'FORM',
    projectorRef: dropProjectorRef,
    onRedraw: redraw,
  });

  const attack = () => {
    if (!live.places.some((p) => p !== null)) return;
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
  // The line-up has its score, the fight its own (owner 2026-12-21).
  useBattleMusic(scouting ? 'PREPARE' : 'WAR');
  const scout = scouting ? scoutHud(live, t, {
    yes: () => { confirmSide(live); setFocus(lineUpFocus(live.side)); redraw(); },
    no: () => { cancelSide(live); redraw(); },
    attack,
  }) : null;
  const tray = scout ? scout.tray : battle ? fleetTray(live).map((f) => ({ ship: f.ship, left: f.alive, level: f.level, parts: f.parts })) : [];

  const frozen = fieldLesson === 'ACTIVE' || siegeLesson === 'ACTIVE';
  const lessonPhase: BattleLessonPhase | null = over
    ? null
    : live.phase === 'SCOUT' && live.step === 'FORM' && live.places.some((p) => p === null)
      ? 'FORMATION'
      : fieldLesson === 'ACTIVE'
        ? (live.chosenType === 'SWARM' ? 'TARGET_ENEMY' : 'PICK_SWARM')
        : siegeLesson === 'ACTIVE'
          ? (live.selectedCapsule !== null ? 'DROP_CAPSULE' : 'PICK_CAPSULE')
          : null;

  const projectorMode: ProjectorMode =
    lessonPhase === 'FORMATION' ? 'DEPLOY'
      : lessonPhase === 'TARGET_ENEMY' ? 'ENEMY_SNIPER'
        : lessonPhase === 'DROP_CAPSULE' ? 'SIEGE_ARMY'
          : null;

  return (
    <div className="v2-base">
      <BaseScene items={items} motion={move} hands={hands} focus={focus} pose={raidPose(live)} reach={FIELD_REACH} onWarm={warmed}>
        {!ended && (
          <Suspense fallback={<ScenePending />}>
            <SiegeLayer motion={siegeMotion} live={live} speed={frozen ? 0 : 1} onFrame={onFrame} clan={clan} skins={skins} />
          </Suspense>
        )}
        <BattleTargetProjector live={live} mode={projectorMode} rectRef={projectedRef} />
        <BattleDropProjector projectorRef={dropProjectorRef} />
      </BaseScene>
      {!over && (
        <BattleHud tray={tray} selected={live.chosenType} onSelect={(ship) => { chooseType(live, ship); redraw(); }} locked={cardsLocked(live)}
          onCardDragStart={formationDrag.onCardPointerDown} wasDragClick={formationDrag.wasDragClick}
          capsules={battle ? capsuleTrayOf(live) : []} selectedCapsule={live.selectedCapsule} onSelectCapsule={(capsule) => { selectCapsule(live, capsule); redraw(); }}
          word={word ?? stage}
          pickText={scout ? scout.pickText : fieldPick(live, t)}
          clock={score ? { label: t('base2.live.ends'), value: countdown(score.secondsLeft * 1000) } : null}
          score={score} force={force} haul={null} hint={null}
          plan={scout?.plan ?? null} ask={scout?.ask ?? null}
          out={battle ? { label: t('base2.live.end'), ask: true, onOut: () => { endBattle(live); setOver(true); } }
            : { label: t('base2.live.retreat'), ask: false, onOut: onDone }} />
      )}
      <FormationDragGhost drag={formationDrag.drag} />
      {warm && <PracticeBattleCoach phase={formationDrag.drag ? null : lessonPhase} projectedRef={projectedRef} />}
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
