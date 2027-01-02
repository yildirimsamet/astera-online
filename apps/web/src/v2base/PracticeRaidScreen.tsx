import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { MEYDAN, battleResult, fieldToWorld, fleetAfterBattle } from '@astera/rules/siege2d';
import { ArrivalCurtain, ScenePending } from './sceneReady.js';
import { OwnSkins } from './shipSkin.js';
import { playSound } from '../lib/sound.js';
import { nextWordId } from '../game-ui/index.js';
import { countdown } from '../lib/time.js';
import { BaseScene } from './BaseScene.js';
import { BattleHud, battlePick, fieldPick, scoutHud } from './BattleHud.js';
import { battleForce, raidPose, askFocus, scoreShown } from './battleView.js';
import { BattleBanners, useSiegeOpening } from './battleMoments.js';
import { useBattleShot, useLiftoffShot } from './battleShot.js';
import type { SceneItem } from './baseView.js';
import type { Focus } from './CameraRig.js';
import { anyPlaced, cancelSide, capsuleTrayOf, cardsLocked, chooseType, confirmSide, endBattle, fleetTray, openBattle, selectCapsule, type LiveRaid } from './liveRaid.js';
import { useLiftoffHold } from './useLiftoffHold.js';
import { SiegeLayer } from './SiegeLayer.js';
import { useBattleTouch } from './useBattleTouch.js';
import { FIELD, FIELD_REACH, zoomRange } from './terrain.js';
import { ForceMeter, SiegeMotion, fieldItems, fieldKey, liveScore, type SiegeMoment } from './siegeView.js';
import { usePowerCut } from './usePowerCut.js';
import { fleetReport, outcomeOf } from './outcome.js';
import { foughtAgain, ReplayStage, type ReplayBattle } from './ReplayScreen.js';
import { RaidEnd } from './RaidEnd.js';
import { deedsOf, storyTold } from './fieldStory.js';
import { BattleTargetProjector, PracticeBattleCoach, type BattleLessonPhase, type ProjectorMode } from './PracticeBattleCoach.js';
import { BattleDropProjector, FormationDragGhost, useFormationCardDrag, type ScreenToTile } from './formationDrag.js';
import { practiceBattle, practiceSession } from './tutorial.js';
import { useBattleMusic } from '../lib/battleMusic.js';

/** What each lesson teaches, already done by the player: read from the battle itself, so a late frame cannot stop it again. */
const ordered = (s: LiveRaid): boolean => s.commands.some((c) => 'foes' in c);
const threw = (s: LiveRaid): boolean => s.commands.some((c) => 'capsule' in c);

/**
 * THE FIRST BATTLE (owner 2026-12-21):
 * Plays out with 2 Swarm squads + 1 Sniper vs 1 Swarm squad + 1 Sniper + Outpost, teaching:
 *  1. Formation deployment via a looping non-blocking hand animation until all ships are placed
 *  2. Mid-field freeze: select Sniper card -> focus-target Enemy Sniper
 *  3. Mid-siege freeze: select a Capsule -> drop onto the attacking army
 */
export function PracticeRaidScreen({ session = practiceSession, start = practiceBattle, lessons = true, brief = null, prize, onAgain, onFought, onDone, clanFlag = null }: {
  session?: () => LiveRaid;
  /** "Attack": begins the battle on the phone (the first battle outpost by default). */
  start?: (s: LiveRaid) => void;
  /** The first battle's stops and pointers; off where a commander practises what they already know. */
  lessons?: boolean;
  /** What battle this is, said while the side is chosen. */
  brief?: ReactNode;
  /** What winning it pays, still to be taken (`RaidEnd`). */
  prize?: { told: ReactNode; label: string; onTake: () => void } | undefined;
  /** "Try again" at the end, with the battle just fought (its fleet and line-up). */
  onAgain?: (fought: LiveRaid) => void;
  /** The battle has ended: once, with the tick it was ended by hand at. */
  onFought?: (fought: LiveRaid, endTick?: number) => void;
  onDone: () => void;
  /** The practising commander's clan's standard. The lab mounts this outside the providers, so it is handed in, not queried. */
  clanFlag?: string | null;
}) {
  const [warm, setWarm] = useState(false);
  const warmed = useCallback(() => { setWarm(true); }, []);
  const { t } = useTranslation();
  const own = useContext(OwnSkins);
  const skins = useMemo(() => ({ ATTACK: own }), [own]);
  const [live] = useState(session);
  const [, setFrame] = useState(0);
  const [over, setOver] = useState(false);
  /** The breaking moment is being watched; the result waits under it, kept. */
  const [replayed, setReplayed] = useState<ReplayBattle | null>(null);
  const [focus, setFocus] = useState<Focus | null>(() => ({ x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight, FIELD_REACH).min }));

  // Interactive combat tutorial freeze state (field focus + siege capsule).
  const [fieldLesson, setFieldLesson] = useState<'IDLE' | 'ACTIVE' | 'DONE'>(lessons ? 'IDLE' : 'DONE');
  const [siegeLesson, setSiegeLesson] = useState<'IDLE' | 'ACTIVE' | 'DONE'>(lessons ? 'IDLE' : 'DONE');
  const projectedRef = useRef<DOMRect | null>(null);
  const dropProjectorRef = useRef<ScreenToTile | null>(null);

  const asked = live.phase === 'SCOUT' && live.step === 'SIDE' ? (live.asking ? live.side : 'BASE') : null;
  useEffect(() => {
    if (asked === null) return;
    setFocus(asked === 'BASE' ? { x: 0, z: 0, zoom: zoomRange(window.innerWidth, window.innerHeight, FIELD_REACH).min }
      : askFocus(live, { width: window.innerWidth }) ?? fieldFocus(live, MEYDAN.depth / 2));
  }, [asked, live]);

  const siege = live.siege;
  const battle = live.battle;
  const rocket = (battle?.siegeAt ?? -1) >= 0;
  const ended = useLiftoffHold(over, rocket ? 'ROCKET' : null);
  const shoot = useBattleShot(useCallback(() => live, [live]), setFocus);
  useLiftoffShot(over && rocket, shoot);
  // Tried again, the fleet already stands in its line-up: the camera starts over it.
  useEffect(() => { if (live.phase === 'SCOUT' && live.step === 'FORM') shoot('LINE_UP'); }, [live, shoot]);
  const siegeMotion = useMemo(() => new SiegeMotion(), []);
  const meter = useMemo(() => new ForceMeter(), []);
  const move = useMemo(() => {
    const of = siegeMotion.of(siege);
    return (item: SceneItem, seconds: number) => of(item, seconds, performance.now());
  }, [siegeMotion, siege]);
  const fieldState = siege ? fieldKey(siege) : '';
  const lights = usePowerCut(siege);
  const items = useMemo(() => fieldItems(live.layout, siege), [live, siege, fieldState]);
  const { observe: watchPhase, word: opening } = useSiegeOpening(shoot);
  const [stage, setStage] = useState<{ id: number; text: string } | null>(null);

  const onFrame = useCallback((moments: readonly SiegeMoment[]) => {
    if (battle?.finished) { setOver(true); return; }
    if (battle) watchPhase(battle);
    // Trigger 1: Mid-field battle (~3.5s in, while own Swarms & enemy Sniper are alive) -> freeze for Swarm focus tutorial.
    if (battle?.phase === 'FIELD' && fieldLesson === 'IDLE' && battle.tick >= 100) {
      const ownSwarm = battle.field.ships.some((u) => u.alive && u.team === 'ATTACK' && u.ship === 'SWARM');
      const foeSniper = battle.field.ships.some((u) => u.alive && u.team === 'DEFENSE' && u.ship === 'SNIPER');
      if (ownSwarm && foeSniper && !ordered(live)) {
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
        if (hasAlive && hasCapsule && !threw(live)) {
          setSiegeLesson('ACTIVE');
        } else {
          setSiegeLesson('DONE');
        }
      }
    }
    if (moments.some((m) => m.kind === 'FALL') || (battle?.tick ?? 0) % 8 === 0) setFrame((n) => n + 1);
  }, [battle, live, watchPhase, fieldLesson, siegeLesson]);

  const hasFocusCmd = ordered(live);
  const hasCapsuleCmd = threw(live);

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

  /** Where the commander ended it by hand. */
  const endTick = useRef<number | undefined>(undefined);
  const tell = useRef(onFought);
  tell.current = onFought;
  useEffect(() => { if (over) tell.current?.(live, endTick.current); }, [over, live]);

  const redraw = useCallback(() => { setFrame((n) => n + 1); }, []);
  const getLive = useCallback(() => (over ? null : live), [over, live]);
  const { hands, word, barred } = useBattleTouch(getLive, () => {
    if (fieldLesson === 'ACTIVE' && ordered(live)) setFieldLesson('DONE');
    if (siegeLesson === 'ACTIVE' && threw(live)) setSiegeLesson('DONE');
    redraw();
  });
  const formationDrag = useFormationCardDrag({
    getLive,
    enabled: !over && live.phase === 'SCOUT' && live.step === 'FORM',
    projectorRef: dropProjectorRef,
    onRedraw: redraw,
    onBarred: barred,
  });

  const attack = () => {
    if (!anyPlaced(live)) return;
    start(live);
    openBattle(live);
    // Nobody to meet it: the battle is at the siege already, and `useSiegeOpening` opens it there.
    if (live.battle?.phase === 'FIELD') {
      setStage({ id: nextWordId(), text: t('base2.battle.field') });
      shoot('FIELD');
    }
    playSound('launch');
    redraw();
  };

  const score = siege && scoreShown(live) ? liveScore(siege) : null;
  const force = battle ? meter.observe(battleForce(battle)) : null;
  const scouting = live.phase === 'SCOUT';
  // The line-up has its score, the fight its own (owner 2026-12-21).
  useBattleMusic(scouting ? 'PREPARE' : 'WAR');
  const scout = scouting ? scoutHud(live, t, {
    yes: () => { confirmSide(live); shoot('LINE_UP'); redraw(); },
    no: () => { cancelSide(live); redraw(); },
    attack,
  }) : null;
  const tray = scout ? scout.tray : battle ? fleetTray(live).map((f) => ({ ship: f.ship, left: f.alive, level: f.level, parts: f.parts })) : [];

  const frozen = fieldLesson === 'ACTIVE' || siegeLesson === 'ACTIVE';
  const lessonPhase: BattleLessonPhase | null = over || !lessons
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

  if (replayed) return <ReplayStage battle={replayed} from="MOMENT" viewer="ATTACK" clanFlag={clanFlag} home={t('base2.log.moment.back')} onClose={() => { setReplayed(null); }} />;

  return (
    <div className="v2-base">
      <BaseScene items={items} live={lights} motion={move} hands={hands} focus={focus} pose={raidPose(live)} reach={FIELD_REACH} onWarm={warmed}>
        {!ended && (
          <Suspense fallback={<ScenePending />}>
            <SiegeLayer motion={siegeMotion} live={live} speed={frozen ? 0 : 1} onFrame={onFrame} clanFlag={clanFlag} skins={skins} />
          </Suspense>
        )}
        <BattleTargetProjector live={live} mode={projectorMode} rectRef={projectedRef} />
        <BattleDropProjector projectorRef={dropProjectorRef} />
      </BaseScene>
      {!over && (
        <BattleHud tray={tray} selected={live.chosenType} onSelect={(ship) => { chooseType(live, ship); redraw(); }} locked={cardsLocked(live)}
          onCardDragStart={formationDrag.onCardPointerDown} wasDragClick={formationDrag.wasDragClick}
          capsules={battle ? capsuleTrayOf(live) : []} selectedCapsule={live.selectedCapsule} onSelectCapsule={(capsule) => { selectCapsule(live, capsule); redraw(); }}
          word={word ?? (opening?.key === 'siege' ? { id: opening.id, text: t('base2.battle.siege') } : stage)}
          pickText={scout ? scout.pickText : lessonPhase === null ? battlePick(live, t) : fieldPick(live, t)}
          clock={score ? { label: t('base2.live.ends'), value: countdown(score.secondsLeft * 1000) } : null}
          score={score} force={force} haul={null} hint={null}
          plan={scout?.plan ?? null} ask={scout?.ask ?? null}
          out={battle ? { label: t('base2.live.end'), ask: true, onOut: () => { endTick.current = endBattle(live).endTick; setOver(true); }, ...(onAgain ? { note: t('base2.mock.endNote') } : {}) }
            : { label: t(onAgain ? 'base2.mock.back' : 'base2.live.retreat'), ask: false, onOut: onDone }} />
      )}
      {live.phase === 'SCOUT' && live.step === 'SIDE' && brief}
      <FormationDragGhost drag={formationDrag.drag} />
      {!ended && <BattleBanners opening={opening} score={score} />}
      {warm && <PracticeBattleCoach phase={formationDrag.drag ? null : lessonPhase} projectedRef={projectedRef} />}
      <ArrivalCurtain warm={warm} />
      {ended && (() => {
        const fought = battle ? battleResult(battle) : null;
        return (
          <RaidEnd story={storyTold(live, 'ATTACK', (score?.stars ?? 0) > 0)} onWatchMoment={() => { setReplayed(foughtAgain(live, { result: fought ?? score, skins })); }} deeds={deedsOf(live.tally, 'ATTACK')} outcome={outcomeOf({ stars: fought?.stars ?? score?.stars ?? 0, percent: fought?.percent ?? score?.percent ?? 0, ...(fought ? { commandCenterDestroyed: fought.commandCenterDestroyed, ccDamagePct: fought.ccDamagePct } : {}) })} trophies={false} mock={onAgain !== undefined}
            prize={prize} onAgain={onAgain && (() => { onAgain(live); })}
            fleet={battle && fought ? fleetReport(live.fleet, live.fleet, fleetAfterBattle(live.fleet, fought)) : []} onDone={onDone} />
        );
      })()}
    </div>
  );
}

/** The camera over the chosen side's field, `deep` tiles out from the base, at the widest view. */
function fieldFocus(live: LiveRaid, deep: number): Focus {
  const at = fieldToWorld(live.side, MEYDAN.width / 2, deep);
  return { x: at.x - FIELD, z: at.y - FIELD, zoom: zoomRange(window.innerWidth, window.innerHeight).min };
}
