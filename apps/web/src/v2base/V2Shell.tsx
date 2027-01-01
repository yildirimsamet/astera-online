import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { GRID, RAID_BOOST_PERCENT, V2_STRATEGIC_WEAPONS_ENABLED, applyCommand, canLeave, canTurn, commandCenterLevel, isBaseItemType, layoutOf, levelsOf, limitAt, nextDockPrice, settleDoc, spanOf, type BaseCommand, type BaseItemType, type StoredResource } from '@astera/rules/base2d';
import type { LessonId } from '@astera/rules/siege2d';
import { useApi } from '../api/context.js';
import { useChallenge, usePending, useWelcome } from '../api/queries.js';
import { keys } from '../api/keys.js';
import type { BaseViewWire } from '../api/v2Schemas.js';
import { SkinAssetBoundary } from '../galaxy/SkinAssetBoundary.js';
import { ActionRow, ActionTile, Banner, ContextCard, CostLine, Dialog, GameButton, RoundButton, StatusChip } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { full, percent } from '../lib/format.js';
import { chipTime, countdown } from '../lib/time.js';
import { useAppScreen } from '../lib/appHeight.js';
import { nativeMeta } from '../platform/meta.js';
import { WelcomeWeek } from '../screens/WelcomeWeek.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { V2_ART } from '../ui/assets.js';
import { ChatDoor } from '../v2/hud/GalaxyCorners.js';
import { Sheet } from '../v2/kit/Sheet.js';
import { BaseScene } from './BaseScene.js';
import { BuildingActions } from './BuildingActions.js';
import type { ActionId } from './actionModel.js';
import { beginCarry, carriedAt, carriedDoc, carryCommand, carryFits, carryTo, turnCarry, type Carry } from './carry.js';
import { costOf } from './cost.js';
import { PlaceMarks } from './PlaceMarks.js';
import { NameTagMark } from './NameTagMark.js';
import { nameTagOf } from './nameTag.js';
import { UpgradeSheet } from './UpgradeSheet.js';
import { ShopSheet } from './ShopSheet.js';
import { ArmySheet, type ArmyTab } from './ArmySheet.js';
import { armyView, readyArmy } from './armyModel.js';
import { TreeScreen } from './TreeScreen.js';
import { knownAutoRaids, unseenAlone } from './autoRaid.js';
import { newsOfRaid, readLogSeen, unseenDefences } from './battleLog.js';
import { baseMoment } from '../lib/pushAsk.js';
import { PushAsk } from './PushAsk.js';
import { RateAsk } from './RateAsk.js';
import { RaidSheet } from './RaidSheet.js';
import { ArrivalCurtain, ScenePending } from './sceneReady.js';
import { BattleLogSheet } from './BattleLogSheet.js';
import { ChallengeDoor, ChallengeSheet } from './ChallengeSheet.js';
import { firstPage } from './lessonModel.js';
import { useLessons } from './useLessons.js';
import { PracticeRaidScreen } from './PracticeRaidScreen.js';
import { V2TutorialCoach, nudgeV2Coach } from './V2TutorialCoach.js';
import {
  consumeResumePractice, knownFlags, readFlags, unsyncedMarks, tutorialBuildTarget, tutorialBuildingId, tutorialFocusControl, tutorialOn, tutorialShopTab, tutorialStep, writeFlags,
  type TutorialFlags, type TutorialStep,
} from './tutorial.js';
import { OpenChatContext, useBaseGame, type ChallengeAsk, type ChallengePage } from './baseGame.js';
import { baseAlarm } from './raidModel.js';
import { clampOrigin, fitsAt, freeSpot, ghostItem, nextWallSpot, placedOf, shelfOf, shopNews, type ShopTab } from './shopModel.js';
import { pickWallArrow, placeWallLine, previewWallCount, wallArrows, wallLineTiles, type WallPlaceSender } from './wallModel.js';
import { pickItem, roofOf } from './spriteModel.js';
import { maskAt } from './SpriteLayer.js';
import { spriteLive } from './spriteLive.js';
import type { Ghost } from './BaseScene.js';
import { nearestTile, reachOf, sceneItems, type SceneItem } from './baseView.js';
import { cardOf, clearRow, rowCardOf, selectItem, toggleRowSelection, wallRow, type Selection } from './cardModel.js';
import { draftMoves, editedDoc, layoutTrouble, type Draft } from './editModel.js';
import { itemKey, refusalKey } from './names.js';
import { BuilderSheet } from './BuilderSheet.js';
import type { Focus, Hands, Point } from './CameraRig.js';
import { sightOf } from './cameraView.js';
import { ResourceSheet } from './ResourceSheet.js';
import { collectableIds } from './resourceModel.js';
import { boostedIds, marksOf } from './siteModel.js';
import { useBaseCommand, type Refusal } from './useBaseCommand.js';
import { HangarFleet } from './HangarFleet.js';
import { InfoSheet } from './InfoSheet.js';
import { MachineLayer } from './MachineLayer.js';
import { ParkedFleet } from './ParkedFleet.js';
import { PadRocket } from './PadRocket.js';
import { PadCommander } from './PadCommander.js';
import { CommanderDoor, CommanderSheet } from './CommanderSheet.js';
import { COMMANDER_PORTRAIT } from './commanderRunway.js';
import { rocketHome } from './rocketHome.js';
import { parkedShips, type ArmyCounts, type Yard } from './parkedModel.js';
import { useV2Base } from './baseQuery.js';
import { useCleared } from './useCleared.js';
import { useRaised } from './useRaised.js';
import { RampHost } from './RampSheet.js';
import { WeaponsHost } from './WeaponsSheet.js';
import { NextGoal } from './NextGoal.js';
import { darkened } from './siegeView.js';
import { machinesOf, popStretch, productionStopped, selectHop, workMotion } from './machines.js';
import { FLY_MS, flyResource } from './flyResource.js';
import { InviteChip } from './invites/InviteChip.js';
import { HaulWatch, haulDue, haulIcons, heldHaul, releaseHaul } from './haul.js';
import { busyIds, hudOf, layoutMoment, nextChange, roomOf, serverClock, timeLeft } from './hudModel.js';
import './v2base.css';

/**
 * THE v2 GAME (notebook §10.7, step 4.3). The commander's base fills the screen under the shell's own bar, tools and
 * dock (K5); the line under the bar holds the Command Center, trophies, free builder drones and the shield. The phone settles the base each second (EN-21).
 */
const RESOURCE_NAME = { ALLOY: 'alloy', CRYSTAL: 'crystal', DEUTERIUM: 'deuterium' } as const;

/** Each resource of a haul leaves the pad this long after the one before, so none hides another. */
const HAUL_GAP_MS = 160;

/** The building a lesson asks the commander to tap, marked on the base. */
const LESSON_MARK: Readonly<Record<TutorialStep, string | null>> = {
  INTRO: null,
  REFINERY: null, FINISH_REFINERY: 'ALLOY_REFINERY',
  EXTRACTOR: null, FINISH_EXTRACTOR: 'CRYSTAL_EXTRACTOR',
  TOWER: null, FINISH_TOWER: 'BASTION',
  SHIPYARD: null, FINISH_SHIPYARD: 'SHIPYARD',
  HANGAR: null, FINISH_HANGAR: 'FLEET_HANGAR',
  COLLECT: 'ALLOY_REFINERY',
  TRAIN_SWARM: null, TRAIN_BULWARK: null, TRAIN_SNIPER: null, TRAIN_WAIT: 'SHIPYARD',
  PRACTICE: null, DOCK: null, WELCOME: null,
};

/** Pre-register sandbox bridge: runs V2Shell locally with zero server calls until the auth gate. */
export interface SandboxBridge {
  view: BaseViewWire;
  send: (cmd: BaseCommand, onRefused: (r: Refusal) => void) => boolean;
  authOpen: boolean;
  onRequestAuth: () => void;
}

/** Tiles across the screen as the camera shows the ship just chosen on its runway. */
const CHOSEN_ACROSS = 9;
/** The army shelf a building opens from its card. */
const OPENS: Partial<Record<string, { tab: ArmyTab; art: string }>> = {
  SHIPYARD: { tab: 'SHIPYARD', art: V2_ART.army }, RESEARCH_LAB: { tab: 'LAB', art: V2_ART.research },
  REPAIR_YARD: { tab: 'REPAIR', art: V2_ART.repair }, FLEET_HANGAR: { tab: 'SHIPYARD', art: V2_ART.army },
  CAPSULE_LAB: { tab: 'CAPSULES', art: V2_ART.weapons },
  MODULE_WORKSHOP: { tab: 'WORKSHOP', art: V2_ART.weapons },
};

/** The weapon buildings: what opens each one's sheet. */
const ARMS = {
  WEAPONS_WORKSHOP: { label: 'base2.weapons.open', art: V2_ART.weapons },
  INTERCEPT_RAMP: { label: 'base2.ramp.open', art: V2_ART.ramp },
} as const;
const isArms = (type: string): type is keyof typeof ARMS => V2_STRATEGIC_WEAPONS_ENABLED && Object.hasOwn(ARMS, type);

export function V2Shell({ shown, story, onStory, shopShelf, onShopShelf, armyAsk = null, onArmyAsk, logAsk = false, onLogAsk, challengeAsk = null, onChallengeAsk, buildingAsk = null, onBuildingAsk, onHands, onTaken, onTutorialLock, sandbox }: {
  /** On screen; else kept ready behind the galaxy. */
  shown: boolean;
  /** The store whose page is open, asked for on the top bar. */
  story: StoredResource | null;
  onStory: (story: StoredResource | null) => void;
  /** The shop asked open from outside the base, on this shelf. */
  shopShelf: ShopTab | null;
  onShopShelf: (shelf: ShopTab | null) => void;
  /** The Army sheet asked open from outside the base, on this tab (the Fleet page, owner 2026-12-09 S3). */
  armyAsk?: ArmyTab | null;
  onArmyAsk?: (tab: ArmyTab | null) => void;
  /** The battle log asked open from outside the base: a tapped "your base was attacked" (owner 2026-12-24). */
  logAsk?: boolean;
  onLogAsk?: (open: boolean) => void;
  /** The weekly challenge asked open, on this page: a battle or a replay chosen there has ended (C3). */
  challengeAsk?: ChallengeAsk | null;
  onChallengeAsk?: (page: ChallengeAsk | null) => void;
  /** A building asked for from outside the base: the line that tells of a mate's help (owner 2026-12-29). */
  buildingAsk?: string | null;
  onBuildingAsk?: (id: string | null) => void;
  /** Placing, carrying or editing: the hands are on the field and the shell's dock stands aside. */
  onHands: (busy: boolean) => void;
  /** The screen is taken: the scene is not up yet, something is in hand, or the practice raid is on. */
  onTaken?: (taken: boolean) => void;
  /** Reports whether guided v2 onboarding currently locks outside shell navigation (Galaxy, Dock, TopBar). */
  onTutorialLock?: (locked: boolean) => void;
  /** Optional local sandbox bridge for pre-register onboarding. */
  sandbox?: SandboxBridge;
}) {
  // The dust parts once the scene's shaders are compiled behind it (optimisation 2026-12-18, `SceneShaders`).
  const [warm, setWarm] = useState(false);
  const warmed = useCallback(() => { setWarm(true); }, []);
  useAppScreen();
  const api = useApi();
  const { t } = useTranslation();
  const query = useV2Base(!sandbox);
  const data = sandbox ? sandbox.view : query.data;
  const dataUpdatedAt = sandbox ? sandbox.view.serverNow : query.dataUpdatedAt;
  const clock = useMemo(() => (sandbox ? (tLocal: number) => tLocal : data ? serverClock(data.serverNow, dataUpdatedAt) : null), [sandbox, data, dataUpdatedAt]);
  const [local, setLocal] = useState(() => Date.now());
  useEffect(() => {
    if (!shown) return;
    setLocal(Date.now());
    const timer = window.setInterval(() => { setLocal(Date.now()); }, 1000);
    return () => { window.clearInterval(timer); };
  }, [shown]);
  const now = clock ? clock(local) : 0;
  // A job ends on its own second, not on the next whole tick after it: the timer never sits at its end.
  const wake = data ? nextChange(data.doc, now) : null;
  useEffect(() => {
    if (!shown || wake === null) return;
    const timer = window.setTimeout(() => { setLocal(Date.now()); }, wake - now + 20);
    return () => { window.clearTimeout(timer); };
  }, [shown, wake, now]);
  const moment = data ? layoutMoment(data.doc, now) : 0;
  const baseItems = useMemo(() => (data ? sceneItems(layoutOf(settleDoc(data.doc, moment))) : []), [data, moment]);
  const [selection, setSelection] = useState<Selection>(null);
  /** The thing just tapped, and when: it hops. */
  const [picked, setPicked] = useState<{ id: string; at: number } | null>(null);
  /** The layout editor's moves, on the phone until saved; null while not editing (comparison row 20). */
  const [draft, setDraft] = useState<Draft | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [armyTab, setArmyTab] = useState<ArmyTab | null>(null);
  useEffect(() => {
    if (armyAsk === null) return;
    setArmyTab(armyAsk);
    onArmyAsk?.(null);
  }, [armyAsk, onArmyAsk]);
  /** The research tree, over the Army sheet. */
  const [treeOpen, setTreeOpen] = useState(false);
  /** The Commander Ship sheet, opened from the Command Pad. */
  const [commanderOpen, setCommanderOpen] = useState(false);
  /** The Weapons Workshop or the Interception Ramp whose sheet is open, with its level. */
  const [arming, setArming] = useState<{ type: keyof typeof ARMS; level: number } | null>(null);
  /** A new thing waiting to be put down; `turned`: a rectangle turned a quarter (owner 2026-12-11). */
  const [placing, setPlacing] = useState<{ type: BaseItemType; x: number; y: number; prev?: { x: number; y: number }; turned?: boolean } | null>(null);
  /** What the finger carries, or left standing where it does not fit. A gesture reads it before React draws it. */
  const [carry, setCarried] = useState<Carry | null>(null);
  const carried = useRef<Carry | null>(null);
  const setCarry = (next: Carry | null) => { carried.current = next; setCarried(next); };
  /** Dragging from a wall direction arrow to place a line of walls. */
  const [wallDrag, setWallDragged] = useState<{ origin: { x: number; y: number }; dir: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 }; steps: number } | null>(null);
  const wallDragRef = useRef<{ origin: { x: number; y: number }; dir: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 }; steps: number } | null>(null);
  const setWallDrag = (next: { origin: { x: number; y: number }; dir: { dx: -1 | 0 | 1; dy: -1 | 0 | 1 }; steps: number } | null) => {
    wallDragRef.current = next;
    setWallDragged(next);
  };
  const [panning, setPanning] = useState(false);
  /** Whether the base is turned away from its first facing, and a count the compass raises to turn it back. */
  const [turnedAway, setTurnedAway] = useState(false);
  const [homeView, setHomeView] = useState(0);
  /** Where the finger took a new building by, from its top-left. */
  const taken = useRef({ dx: 0, dy: 0 });
  const [raising, setRaising] = useState<string | null>(null);
  const [finishing, setFinishing] = useState<string | null>(null);
  const [buildersOpen, setBuildersOpen] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [info, setInfo] = useState<{ id: string; type: string; level: number } | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  useEffect(() => {
    if (!logAsk || !shown) return;
    setLogOpen(true);
    onLogAsk?.(false);
  }, [logAsk, shown, onLogAsk]);
  /** The page of the weekly challenge that is open. */
  const [challengePage, setChallengePage] = useState<ChallengePage | null>(null);
  /** The chapter the goal card asked for; the star key asks for none. */
  const [chapter, setChapter] = useState<LessonId | null>(null);
  /** The chapter whose reward the commander comes for, straight from its battle. */
  const [taking, setTaking] = useState<LessonId | null>(null);
  useEffect(() => {
    if (challengeAsk === null || !shown) return;
    const take = typeof challengeAsk === 'object' ? challengeAsk.take : null;
    setChapter(null);
    setTaking(take);
    setChallengePage(typeof challengeAsk === 'object' ? 'LESSONS' : challengeAsk);
    onChallengeAsk?.(null);
  }, [challengeAsk, shown, onChallengeAsk]);
  const [flags, setFlags] = useState<TutorialFlags>(readFlags);
  const [practicing, setPracticing] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  /** The first gift was opened and its sheet put away on this visit. */
  const [gifted, setGifted] = useState(false);
  const welcomeAutoShown = useRef(false);
  const hadLesson = useRef(false);
  const learn = useCallback((more: TutorialFlags) => {
    setFlags((was) => { const next = { ...was, ...more }; writeFlags(next); return next; });
  }, []);
  /** What this device learnt and what the base keeps from any other (owner 2026-12-21: no lesson twice). */
  const known = data ? knownFlags(flags, data.doc) : flags;
  const needsWelcome = !sandbox && shown && tutorialOn() && !known.skipped && !known.welcomeDone && (data ? commandCenterLevel(data.doc.econ) < 2 : false);
  const welcomeQuery = useWelcome(needsWelcome);
  const welcome = welcomeQuery.data?.welcome;
  const welcomeDoneOnServer = !sandbox && welcomeQuery.isSuccess && (!welcome || welcome.opened >= 1);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  // The stopped chip's press: why it stopped, said for a moment on the notices' layer (owner 2026-12-18).
  const [chipWhy, setChipWhy] = useState<'stopped' | 'boost' | null>(null);
  const game = useBaseGame();
  const openChat = useContext(OpenChatContext);
  const raids = game?.raids ?? [];
  const incoming = usePending(!sandbox).data?.pending;
  /** Defences fought since the log was last opened: news on its button (comparison row 13). */
  const logQuery = useQuery({ queryKey: keys.v2RaidLog, queryFn: () => api.v2RaidLog(), refetchInterval: 60_000, enabled: !sandbox });
  // Read off the phone each time: Intel's Battles tab lists the same raids and counts as having seen them.
  const unseen = unseenDefences(logQuery.data ?? [], readLogSeen());
  /** And the attacks the fleet made alone (owner 2026-12-26): news to its commander too, but nothing done to their base. */
  const unseenOwn = unseenAlone(logQuery.data ?? [], knownAutoRaids(), readLogSeen()).length;
  const raided = newsOfRaid(logQuery.data ?? [], readLogSeen(), now);
  const openLog = () => { setLogOpen(true); };
  const alarm = baseAlarm(raids, (incoming ?? []).flatMap((f) => (f.kind === 'incoming' ? [{ arriveAt: f.arriveAt.getTime() }] : [])), now);
  const alarmOf = alarm && `${alarm.phase}:${alarm.raidId ?? ''}`;
  useEffect(() => {
    if (!shown || alarmOf === null) return;
    playSound('alert');
    haptic('warn');
  }, [shown, alarmOf]);
  const onRefused = useCallback((r: Refusal) => {
    playSound('refuse');
    haptic('warn');
    setRefusal(r);
  }, []);
  // The galaxy reads the commander's world by its own request (its launch sheet: ships, deuterium). It is read again as the
  // base is left, and once more if an order was still on its way then; not at every press (state review 2026-12-23).
  const queries = useQueryClient();
  const readWorld = useCallback(() => { void queries.invalidateQueries({ queryKey: keys.planet }); }, [queries]);
  const came = useRef(shown);
  const onAnswered = useCallback(() => { if (!came.current) readWorld(); }, [readWorld]);
  const apiSend = useBaseCommand(onRefused, onAnswered);
  const send = useCallback((cmd: BaseCommand) => (sandbox ? sandbox.send(cmd, onRefused) : apiSend(cmd)), [sandbox, onRefused, apiSend]);
  const raised = useRaised(shown ? data?.doc : undefined, moment);
  const cleared = useCleared(shown ? data?.doc : undefined, moment);
  // Away, nothing stays open or in hand; coming back, the base is asked for anew.
  const { refetch } = query;
  useEffect(() => {
    if (shown) { if (!came.current && !sandbox) void refetch(); came.current = true; return; }
    if (came.current && !sandbox) readWorld();
    came.current = false;
    carried.current = null;
    wallDragRef.current = null;
    setTreeOpen(false);
    for (const clear of [setSelection, setPicked, setDraft, setArmyTab, setArming, setPlacing, setCarried, setWallDragged, setRaising, setFinishing, onStory, onShopShelf, setFocus, setInfo, setRefusal, setChallengePage]) clear(null);
    for (const close of [setShopOpen, setBuildersOpen, setLogOpen, setPracticing, setPanning, setWelcomeOpen]) close(false);
  }, [shown, sandbox, refetch, readWorld, onStory, onShopShelf]);
  useEffect(() => {
    if (!refusal) return;
    const timer = window.setTimeout(() => { setRefusal(null); }, 2600);
    return () => { window.clearTimeout(timer); };
  }, [refusal]);
  useEffect(() => {
    if (!chipWhy) return;
    const timer = window.setTimeout(() => { setChipWhy(null); }, 3600);
    return () => { window.clearTimeout(timer); };
  }, [chipWhy]);
  const busyHands = placing !== null || carry !== null || draft !== null || wallDrag !== null;
  useEffect(() => { onHands(busyHands); }, [onHands, busyHands]);
  const screenTaken = !warm || busyHands || practicing;
  // Gone (a battle took the screen), it counts as taken until it is up again.
  useEffect(() => { onTaken?.(screenTaken); return () => { onTaken?.(true); }; }, [onTaken, screenTaken]);
  const settled = data ? settleDoc(data.doc, Math.max(now, data.doc.econ.settledAt)) : null;
  const stopped = settled ? productionStopped(settled, now) : false;
  const lesson = settled && tutorialOn()
    ? tutorialStep(settled, known, welcomeDoneOnServer ? 1 : (welcome?.opened ?? 0))
    : null;
  const guided = lesson !== null && !alarm && !stopped;
  /** Asked for once the first lessons are over (C3); without an answer there is no button. */
  const challenge = useChallenge(!sandbox && settled !== null && lesson === null).data;
  const lessonsQuery = useLessons(!sandbox && settled !== null && lesson === null);
  const lessons = lessonsQuery.data;
  // The base keeps every lesson this device passed, so another device never replays it.
  const unsynced = !sandbox && data ? unsyncedMarks(flags, data.doc) : null;
  const unsyncedKey = unsynced ? JSON.stringify(unsynced) : null;
  const sentMarks = useRef<string | null>(null);
  useEffect(() => {
    if (!unsynced || unsyncedKey === sentMarks.current) return;
    sentMarks.current = unsyncedKey;
    send({ kind: 'TUTORIAL', marks: unsynced });
  }, [unsynced, unsyncedKey, send]);
  useEffect(() => { onTutorialLock?.(lesson !== null); }, [onTutorialLock, lesson]);
  const resumedPractice = useRef(false);
  useEffect(() => {
    if (sandbox || !shown || !warm || resumedPractice.current) return;
    if (lesson !== 'PRACTICE') return;
    if (consumeResumePractice()) {
      resumedPractice.current = true;
      setPracticing(true);
    }
  }, [sandbox, shown, warm, lesson]);
  const prevLessonRef = useRef(lesson);
  useEffect(() => {
    const prev = prevLessonRef.current;
    prevLessonRef.current = lesson;
    // Keep Shipyard modal open while TRAIN_WAIT ticks down; auto-close the moment the whole fleet finishes!
    if ((prev === 'TRAIN_WAIT' || prev === 'TRAIN_SNIPER') && lesson === 'PRACTICE') {
      setArmyTab(null);
    }
  }, [lesson]);
  const autoTargetId = guided && settled ? tutorialBuildingId(lesson, settled) : null;
  useEffect(() => {
    if (!shown || !warm || !guided) return;
    if (autoTargetId) {
      if (placing || shopOpen || shopShelf || armyTab || finishing) return;
      setSelection((cur) => (cur?.id === autoTargetId ? cur : selectItem(autoTargetId)));
    } else {
      // Clear stale selection/finish dialog (e.g. if a 5s/10s build finished naturally during FINISH_*)
      // so the base returns to calm and Build/Army controls are never hidden behind a leftover card.
      setSelection((cur) => (cur === null ? cur : null));
      setFinishing((cur) => (cur === null ? cur : null));
    }
  }, [shown, warm, guided, autoTargetId, placing, shopOpen, shopShelf, armyTab, finishing]);
  const canAutoOpenWelcome = !sandbox && shown && warm && !draft && !placing && !carry && !wallDrag && !selection && !armyTab && !treeOpen && arming === null && !shopOpen && !shopShelf && !(game?.ordersFor) && !logOpen && !challengePage && !buildersOpen && !story && !welcomeOpen && !alarm && !stopped;
  useEffect(() => {
    if (!canAutoOpenWelcome || lesson !== 'WELCOME' || welcomeAutoShown.current) return;
    if (welcome?.box == null) return;
    welcomeAutoShown.current = true;
    setWelcomeOpen(true);
  }, [canAutoOpenWelcome, lesson, welcome]);
  useEffect(() => {
    if (sandbox) return;
    if (lesson !== null) {
      hadLesson.current = true;
      return;
    }
    if (hadLesson.current && !known.skipped) {
      hadLesson.current = false;
      void nativeMeta.logTutorialComplete();
    }
  }, [sandbox, lesson, known.skipped]);
  /** Selects a building and turns the camera to it, once the base has been read (`go`). */
  const goer = useRef<(id: string) => void>(() => undefined);
  const read = settled !== null;
  useEffect(() => {
    if (!shown || !read || buildingAsk === null) return;
    onBuildingAsk?.(null);
    goer.current(buildingAsk);
  }, [shown, read, buildingAsk, onBuildingAsk]);

  if (!data || !settled) {
    if (!shown) return null;
    if (!query.isError) return <LoadingScreen caption={t('base2.loading')} />;
    return (
      <div className="v2-base v2-base--message">
        <Banner tone="warn" glyph="warn" title={t('base2.unreachable')}
          action={<GameButton tone="action" onPress={() => { void query.refetch(); }}>{t('base2.retry')}</GameButton>} />
      </div>
    );
  }

  const hud = hudOf(data, now);
  // While editing, the field stands as the draft has it.
  const field = draft ? editedDoc(settled, draft) : settled;
  const drawn = draft ? sceneItems(layoutOf(field)) : baseItems;
  // Under an EMP the barrier is out: its posts stand dark.
  const items = hud.empLeftMs > 0 ? darkened(drawn) : drawn;
  const trouble = draft ? layoutTrouble(settled, draft) : null;
  const moved = draft ? draftMoves(settled, draft).length : 0;
  const machines = machinesOf(settled, now, lesson === 'COLLECT' ? 0 : undefined);
  const marks = new Map(marksOf(settled, machines, now).map((m) => [m.id, m.mark]));
  const news = shopNews(settled);
  const stateOf = new Map(machines.map((m) => [m.id, m.state]));
  const motion = (item: SceneItem, seconds: number) => {
    const up = raised.find((r) => r.id === item.id);
    if (up) return { stretch: popStretch(performance.now() - up.at) };
    if (picked?.id === item.id && performance.now() - picked.at < 300) return { stretch: selectHop(performance.now() - picked.at) };
    return workMotion(stateOf.get(item.id) ?? null, seconds);
  };
  /** The stock is the commander's at once, and it is seen going there. */
  const collectAll = (resource: StoredResource, from: DOMRect, ids: readonly string[] = collectableIds(machines, resource)) => {
    let sent = 0;
    for (const id of ids) if (send({ kind: 'COLLECT', id })) sent++;
    if (sent === 0) return;
    playSound('cargo');
    haptic('tap');
    learn({ collected: true });
    if (lesson === 'COLLECT') setSelection(null);
    flyResource(RESOURCE_NAME[resource], from);
  };
  /** Over one roof a press brings in every collector of that resource: one press, not one a machine. */
  const collect = (id: string, from: DOMRect) => {
    const made = machines.find((m) => m.id === id)?.collect;
    if (made) collectAll(made.resource, from);
  };
  const go = (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    setBuildersOpen(false);
    setSelection(selectItem(id));
    setFocus({ x: item.wx, z: item.wz });
  };
  goer.current = go;
  const selectedId = selection?.id ?? null;
  const rowNow = selection?.kind === 'row' ? selection : null;
  const card = selectedId === null ? null : rowNow ? rowCardOf(settled, selectedId, rowNow.ids, now) : cardOf(settled, selectedId, now);
  const rowItems = rowNow ? items.filter((i) => rowNow.ids.includes(i.id) && i.id !== selectedId) : [];
  // A lone wall has no row; a row turns onto a perpendicular line longer than 1, or cancels back to single.
  const lineOf = selectedId === null ? null : wallRow(field, selectedId, null);
  const chooseRow = () => {
    const next = toggleRowSelection(field, selection);
    if (next !== selection) { haptic('tap'); setSelection(next); }
  };
  const selected = card ? items.find((i) => i.id === card.id) ?? null : null;
  const settledLayout = layoutOf(settled);
  const arrows = selection?.kind === 'single' && selected?.kind === 'WALL' && !placing && !carry && !draft && !wallDrag
    ? wallArrows(settledLayout, hud.km, selected.id)
    : [];
  const dragTiles = wallDrag ? wallLineTiles(settledLayout, wallDrag.origin, wallDrag.dir, wallDrag.steps) : [];
  const previewTiles = wallDrag ? dragTiles.slice(0, previewWallCount(settled, dragTiles)) : [];
  const wallHeld = previewTiles.length > 0
    ? sceneItems(previewTiles.map(({ x, y }, i) => ({ ...placedOf(`__wall_${String(i)}`, 'ENERGY_WALL', x, y), level: 1 })))
    : [];
  const live = spriteLive(settled, machines, now);
  const fitsNow = carry ? draft !== null || carryFits(field, carry) : true;
  const carriedIds = new Set(carry?.ids ?? []);
  const held = placing ? [ghostItem(placing.type, 1, placing.x, placing.y, placing.turned)].flatMap((i) => i ?? [])
    : wallDrag ? wallHeld
    : carry ? sceneItems(layoutOf(carriedDoc(field, carry))).filter((i) => carriedIds.has(i.id)) : [];
  const ghost: Ghost | null = held[0] ? {
    items: held,
    fits: placing ? fitsAt(field, placing.type, placing.x, placing.y, undefined, placing.turned) : wallDrag ? true : fitsNow,
    reach: held.length === 1 && !wallDrag ? reachOf(held[0].type) : null,
    left: carry ? items.filter((i) => carriedIds.has(i.id)) : [],
  } : null;
  const standing = carry ? items.filter((i) => !carriedIds.has(i.id)) : items;
  const tileOf = (at: Point) => nearestTile(at.wx, at.wz);
  /** A finger on one of these: on its picture, or (a thing of one tile) within reach of it. */
  const onAny = (list: readonly SceneItem[], at: Point): boolean =>
    pickItem(list, at.wx, at.wz, maskAt, sightOf(at)) !== null || list.some((i) => Math.hypot(at.wx - i.wx, at.wz - i.wz) < Math.max(1.1, i.span * 0.55));
  const chosen = selected ? [selected, ...rowItems].filter((i) => i.kind !== 'OBSTACLE') : [];
  const placeWalls = (tiles: readonly { x: number; y: number }[]) => {
    if (tiles.length === 0) return;
    let count = settled.econ.buildings.filter((b) => b.type === 'ENERGY_WALL').length;
    const limit = limitAt('ENERGY_WALL', hud.km);
    const firstId = settled.nextId;
    const sendWall: WallPlaceSender = (cmd) => {
      if (count >= limit) {
        onRefused({ code: 'WALL_LIMIT', params: { limit } });
        return false;
      }
      if (!send(cmd)) return false;
      count++;
      return true;
    };
    const { placed, stopped } = placeWallLine(tiles, sendWall);
    if (placed.length > 0) {
      const lastId = `n${String(firstId + placed.length - 1)}`;
      if (!stopped) { playSound('place'); haptic('commit'); }
      setSelection(selectItem(lastId));
      setPicked({ id: lastId, at: performance.now() });
    }
  };
  const hands: Hands = {
    panning: setPanning,
    tap: (at) => {
      if (placing) return;
      // Let go where it does not fit and left: a tap elsewhere puts it back and clears any row selection.
      if (carried.current) { setCarry(null); setSelection(clearRow); playSound('tap'); if (onAny(held, at)) return; }
      if (guided) {
        const hit = pickItem(items, at.wx, at.wz, maskAt, sightOf(at));
        if (lesson === 'COLLECT' && hit) {
          const mark = marks.get(hit.id);
          if (mark?.kind === 'collect') {
            playSound('tap');
            haptic('tap');
            collectAll(mark.resource, new DOMRect(at.sx - 12, at.sy - 12, 24, 24));
            return;
          }
        }
        if (autoTargetId && hit?.id === autoTargetId) {
          playSound('tap');
          haptic('tap');
          setPicked({ id: hit.id, at: performance.now() });
          setSelection(selectItem(hit.id));
          return;
        }
        if (autoTargetId) setSelection(selectItem(autoTargetId));
        playSound('refuse');
        haptic('warn');
        nudgeV2Coach('refuse');
        return;
      }
      if (!panning) {
        const arrow = pickWallArrow(arrows, at.wx, at.wz);
        if (arrow) { placeWalls([{ x: arrow.x, y: arrow.y }]); return; }
      }
      const hit = pickItem(items, at.wx, at.wz, maskAt, sightOf(at));
      if (hit) {
        playSound('tap');
        haptic('tap');
        setPicked({ id: hit.id, at: performance.now() });
        const mark = draft ? undefined : marks.get(hit.id);
        if (mark?.kind === 'collect') collectAll(mark.resource, new DOMRect(at.sx - 12, at.sy - 12, 24, 24));
      }
      setSelection(selectItem(hit?.id ?? null));
    },
    grip: (at) => (!panning && pickWallArrow(arrows, at.wx, at.wz) !== null) || onAny(ghost ? ghost.items : chosen, at),
    grab: (at) => {
      haptic('tap');
      const tile = tileOf(at);
      if (placing) { taken.current = { dx: tile.tx - placing.x, dy: tile.ty - placing.y }; return; }
      if (guided) return;
      if (!carried.current && !panning && selected) {
        const arrow = pickWallArrow(arrows, at.wx, at.wz);
        if (arrow) {
          setWallDrag({ origin: { x: selected.x, y: selected.y }, dir: { dx: arrow.dx, dy: arrow.dy }, steps: 1 });
          return;
        }
      }
      setCarry(beginCarry(carried.current?.ids ?? chosen.map((i) => i.id), tile, carried.current ?? undefined));
    },
    liftable: (at) => {
      if (guided) return false;
      const hit = placing || carried.current || wallDragRef.current ? null : pickItem(items, at.wx, at.wz, maskAt, sightOf(at));
      return hit !== null && hit.kind !== 'OBSTACLE';
    },
    lift: (at) => {
      const hit = pickItem(items, at.wx, at.wz, maskAt, sightOf(at));
      if (!hit) return;
      haptic('commit');
      playSound('tap');
      setSelection(selectItem(hit.id));
      setCarry(beginCarry([hit.id], tileOf(at)));
    },
    drag: (at) => {
      const tile = tileOf(at);
      if (placing) {
        const { w, h } = spanOf(placing.type, placing.turned);
        const next = clampOrigin(tile.tx - taken.current.dx, tile.ty - taken.current.dy, w, h);
        if (next.x !== placing.x || next.y !== placing.y) { haptic('tap'); playSound('tick'); setPlacing({ ...placing, ...next }); }
        return;
      }
      const wd = wallDragRef.current;
      if (wd) {
        const steps = Math.max(0, (tile.tx - wd.origin.x) * wd.dir.dx + (tile.ty - wd.origin.y) * wd.dir.dy);
        if (steps !== wd.steps) {
          const prevCount = previewWallCount(settled, wallLineTiles(settledLayout, wd.origin, wd.dir, wd.steps));
          const nextCount = previewWallCount(settled, wallLineTiles(settledLayout, wd.origin, wd.dir, steps));
          if (nextCount !== prevCount) { haptic('tap'); playSound('tick'); }
          setWallDrag({ ...wd, steps });
        }
        return;
      }
      const was = carried.current;
      if (!was) return;
      const next = carryTo(field, was, tile);
      if (next.dx === was.dx && next.dy === was.dy) return;
      haptic('tap');
      playSound('tick');
      setCarry(next);
    },
    drop: () => {
      const wd = wallDragRef.current;
      if (wd) {
        setWallDrag(null);
        placeWalls(wallLineTiles(settledLayout, wd.origin, wd.dir, wd.steps));
        return;
      }
      const c = carried.current;
      if (placing || !c) return;
      const landed = () => { const at = performance.now(); setPicked(c.ids[0] === undefined ? null : { id: c.ids[0], at }); };
      if (draft) {
        setDraft({ ...draft, ...Object.fromEntries(carriedAt(field, c).map((m) => [m.id, { x: m.x, y: m.y }])) });
        setCarry(null);
        setSelection(clearRow);
        landed();
        return;
      }
      const cmd = carryCommand(field, c);
      if (cmd) {
        setCarry(null);
        setSelection(clearRow);
        if (send(cmd)) { playSound('place'); haptic('commit'); landed(); }
      } else if (carryFits(field, c)) { setCarry(null); setSelection(clearRow); }
      else { playSound('refuse'); haptic('warn'); }
    },
  };
  const choose = (type: BaseItemType) => {
    setShopOpen(false);
    onShopShelf(null);
    const horiz = freeSpot(settled, type, false);
    const turned = !horiz && canTurn(type);
    const spot = horiz ?? (turned ? freeSpot(settled, type, true) : null);
    if (!spot) { onRefused({ code: 'BAD_PLACE' }); return; }
    setSelection(null);
    setPlacing({ type, ...spot, ...(turned ? { turned: true } : {}) });
    const { w, h } = spanOf(type, turned);
    setFocus({ x: spot.x + w / 2 - GRID.size / 2, z: spot.y + h / 2 - GRID.size / 2 });
  };
  /** Turn the new rectangle a quarter about its middle, kept inside the land. */
  const turnPlacing = () => {
    if (!placing) return;
    const was = spanOf(placing.type, placing.turned), next = spanOf(placing.type, !placing.turned);
    const at = clampOrigin(placing.x + Math.trunc((was.w - next.w) / 2), placing.y + Math.trunc((was.h - next.h) / 2), next.w, next.h);
    playSound('tick');
    haptic('tap');
    setPlacing({ ...placing, ...at, turned: !placing.turned });
  };
  const confirm = () => {
    if (!placing) return;
    if (!fitsAt(field, placing.type, placing.x, placing.y, undefined, placing.turned)) { onRefused({ code: 'BAD_PLACE' }); return; }
    const cmd: BaseCommand = placing.type === 'BUILDER_DOCK' ? { kind: 'BUY_DOCK', x: placing.x, y: placing.y }
      : placing.turned ? { kind: 'PLACE', type: placing.type, x: placing.x, y: placing.y, turned: true }
      : { kind: 'PLACE', type: placing.type, x: placing.x, y: placing.y };
    if (!send(cmd)) return;
    playSound('place');
    // CoC's wall chain: the next wall waits on the same line until the commander stops.
    const placed = cmd.kind === 'PLACE' && cmd.type === 'ENERGY_WALL' ? applyCommand(settled, cmd, now) : null;
    const next = placed?.ok ? nextWallSpot(placed.doc, { x: placing.x, y: placing.y }, placing.prev) : null;
    setPlacing(next ? { type: 'ENERGY_WALL', ...next, prev: { x: placing.x, y: placing.y } } : null);
  };
  const act = (id: ActionId) => {
    if (!card) return;
    switch (id) {
      case 'info': if (isBaseItemType(card.type)) setInfo({ id: card.id, type: card.type, level: card.level }); break;
      case 'upgrade':
        // A wall has nothing to read before its next level, and many of them go one after another.
        if (card.kind === 'WALL') {
          const pay = card.next?.pay;
          const cmd: BaseCommand = card.row
            ? (pay ? { kind: 'UPGRADE_ROW', ids: card.row, pay } : { kind: 'UPGRADE_ROW', ids: card.row })
            : (pay ? { kind: 'UPGRADE', id: card.id, pay } : { kind: 'UPGRADE', id: card.id });
          if (send(cmd)) playSound('build');
        } else setRaising(card.id);
        break;
      case 'finish': setFinishing(card.id); break;
      case 'clear': if (send({ kind: 'CLEAR', id: card.id })) playSound('build'); break;
      case 'open': {
        const to = OPENS[card.type];
        if (to) setArmyTab(to.tab);
        else if (card.type === 'COMMAND_PAD') setCommanderOpen(true);
        else if (isArms(card.type)) setArming({ type: card.type, level: card.level });
        break;
      }
      case 'row': chooseRow(); break;
      case 'gate': if (send({ kind: 'GATE', id: card.id, on: !(card.gate?.on ?? false) })) playSound('lever'); break;
      case 'turn': {
        const cmd = carryCommand(field, turnCarry(field, beginCarry([card.id], { tx: 0, ty: 0 })));
        if (!cmd) { onRefused({ code: 'BAD_PLACE' }); break; }
        if (send(cmd)) { playSound('place'); haptic('commit'); }
        break;
      }
      case 'collect': {
        const made = card.collect;
        if (!made || !send({ kind: 'COLLECT', id: card.id })) break;
        playSound('cargo');
        haptic('tap');
        learn({ collected: true });
        if (lesson === 'COLLECT') setSelection(null);
        // It flies up from the keys under the building to its purse on the top bar.
        flyResource(RESOURCE_NAME[made.resource], new DOMRect(window.innerWidth / 2, window.innerHeight - 160, 0, 0));
        break;
      }
    }
  };
  const priceOf = (type: BaseItemType) => {
    const first = levelsOf(type)[0];
    if (type === 'BUILDER_DOCK') return costOf('GEMS', nextDockPrice(settled.econ.buildings.filter((b) => b.type === 'BUILDER_DOCK').length) ?? 0);
    return first ? costOf(first.resource, first.cost) : null;
  };
  const saveLayout = () => {
    if (!draft) return;
    const moves = draftMoves(settled, draft);
    if (moves.length > 0 && !send({ kind: 'LAYOUT', moves })) return;
    if (moves.length > 0) playSound('place');
    setDraft(null);
    setSelection(null);
  };
  const shelf = card ? OPENS[card.type] : undefined;
  const activeCommanderHull = settled.commander?.hull ?? null;
  const opens = shelf ? { label: t(`base2.army.tabs.${shelf.tab}`), art: shelf.art }
    : card?.type === 'COMMAND_PAD'
      ? { label: t(activeCommanderHull ? 'base2.commander.door' : 'base2.commander.pick'), art: activeCommanderHull ? COMMANDER_PORTRAIT[activeCommanderHull] : V2_ART.army }
      : card && isArms(card.type) ? { label: t(ARMS[card.type].label), art: ARMS[card.type].art } : undefined;
  const lifting = raising === null ? null : cardOf(settled, raising, now);
  const ending = finishing === null ? null : cardOf(settled, finishing, now);
  const ordersRaid = game?.ordersFor ? raids.find((raid) => raid.id === game.ordersFor) ?? null : null;
  const ordersOpen = ordersRaid !== null;
  // A battle's screen of its own, over the shell's bar and dock.
  if (practicing) return createPortal(<PracticeRaidScreen onDone={() => { setPracticing(false); learn({ practiced: true }); }} />, document.body);
  const focusControl = guided ? tutorialFocusControl(lesson) : null;
  const lessonShopTab = guided ? tutorialShopTab(lesson) : null;
  const lessonBuildTarget = guided ? tutorialBuildTarget(lesson) : null;
  const openShopForTutorial = () => {
    if (guided && focusControl !== 'BUILD') {
      playSound('refuse');
      haptic('warn');
      nudgeV2Coach('refuse');
      return;
    }
    if (lessonShopTab) onShopShelf(lessonShopTab);
    else setShopOpen(true);
  };
  const openArmyForTutorial = () => {
    if (guided && focusControl !== 'ARMY') {
      playSound('refuse');
      haptic('warn');
      nudgeV2Coach('refuse');
      return;
    }
    setArmyTab('SHIPYARD');
  };
  const flyable = readyArmy(settled);
  const parked = parkedShips(standing, settled.army, flyable);
  // With the hangar, not with the ships: a fleet all out is seen coming home (state review 2026-12-23).
  const hangars = standing.some((i) => i.type === 'FLEET_HANGAR' && i.level > 0);
  const counts: ArmyCounts = { training: settled.training.length, army: settled.army.length };
  const yards: Yard[] = standing.filter((i) => i.type === 'SHIPYARD' && i.level > 0).map((i) => ({ wx: i.wx, wz: i.wz, roof: roofOf(i, live.get(i.id)) }));
  const pad = standing.find((i) => i.type === 'LAUNCH_PAD' && i.level > 0) ?? null;
  const commandPad = standing.find((i) => i.type === 'COMMAND_PAD' && i.level > 0) ?? null;
  const home = rocketHome(pad !== null, raids, now, incoming ?? []);
  /** The rocket is down: what it carried flies from the pad to the bar, which then counts it in. */
  const unload = (from: DOMRect) => {
    const haul = heldHaul();
    if (!haul) return;
    playSound('cargo');
    haptic('tap');
    hud.resources.filter(({ id }) => haul.loot[id] > 0).forEach(({ id, cap }, i) => {
      const fly = () => { flyResource(RESOURCE_NAME[id], from, haulIcons(haul.loot[id], cap)); };
      if (i === 0) fly();
      else window.setTimeout(fly, i * HAUL_GAP_MS);
    });
    window.setTimeout(releaseHaul, FLY_MS);
  };
  const calm = !draft && !placing && !carry && !wallDrag && !card && !armyTab && !treeOpen && !commanderOpen && arming === null && !shopOpen && !shopShelf && !ordersOpen && !logOpen && !challengePage && !buildersOpen && !story && !welcomeOpen;
  const cardOpen = shown && warm && calm && lesson === null && !alarm && !stopped;
  const markType = calm && lesson ? LESSON_MARK[lesson] : null;
  // The phone's permission is asked for here once the lessons are over and nothing else speaks (`lib/pushAsk.ts`).
  const askFor = !sandbox && shown && warm && calm && lesson === null && !alarm ? baseMoment({
    gifted,
    unseenRaids: unseen,
    jobLeftMs: Math.max(0, ...settled.econ.buildings.map((b) => (b.upgradeEndsAt ?? 0) - now)),
  }) : null;
  const marked = markType ? items.find((i) => i.type === markType) ?? null : null;
  const have = { alloy: settled.econ.resources.ALLOY, crystal: settled.econ.resources.CRYSTAL, deuterium: settled.econ.resources.DEUTERIUM, gem: settled.econ.gems };
  const toastCode = refusal?.code === 'BAD_PLACE' && refusal.params?.reason === 'OVER_LIMIT' ? 'WALL_LIMIT' : refusal?.code;
  // On the notices' own layer, over the corner tools, where every notice comes in (owner 2026-12-08).
  const toast = refusal && toastCode !== undefined ? createPortal(
    <div className="gk v2-base__toast">
      <Banner variant="toast" tone="warn" glyph="warn" title={t(`base2.refuse.${refusalKey(toastCode)}`, { km: refusal.params?.km ?? '', limit: refusal.params?.limit ?? (toastCode === 'WALL_LIMIT' ? limitAt('ENERGY_WALL', hud.km) : '') })} />
    </div>,
    document.body,
  ) : (chipWhy === 'boost' ? hud.boostLeftMs > 0 && !stopped : chipWhy !== null && stopped) && createPortal(
    <div className="gk v2-base__toast">
      {chipWhy === 'boost'
        ? <Banner variant="toast" tone="good" glyph="up" role="status" title={t('base2.boost.name')} body={t('base2.boost.body', { boostPct: RAID_BOOST_PERCENT, time: chipTime(hud.boostLeftMs) })} />
        : <Banner variant="toast" tone="warn" glyph="warn" role="status" title={t('base2.stopped.title')} body={t('base2.stopped.body')} />}
    </div>,
    document.body,
  );
  const orders = ordersRaid && <RaidSheet raid={ordersRaid} now={now} onRefused={onRefused} onAttack={() => { game?.closeOrders(); game?.attack(ordersRaid); }} onClose={() => { game?.closeOrders(); }} />;
  const overlayOpen = shopOpen || shopShelf !== null || armyTab !== null || commanderOpen || welcomeOpen || Boolean(ending?.upgrading);
  const coachAction = guided
    ? lesson === 'INTRO'
      ? { actionLabel: t('base2.tutorial.npc.startBtn'), onAction: () => { learn({ introDone: true }); } }
      : lesson === 'PRACTICE'
        ? { actionLabel: t('base2.tutorial.go'), onAction: () => { if (sandbox) sandbox.onRequestAuth(); else setPracticing(true); } }
        : lesson === 'WELCOME' && !welcomeOpen
          ? { actionLabel: t('base2.tutorial.openWelcome'), onAction: () => { setWelcomeOpen(true); } }
          : {}
    : {};
  return (
    <div className="v2-base" data-away={!shown} data-hands={busyHands}>
      <BaseScene awake={shown} items={standing} focus={focus} busy={busyIds(settled, now)} live={live} motion={motion} selected={selected ?? marked} alsoSelected={rowItems} wallArrows={arrows} panning={panning} playful={!guided} movable={!guided && chosen.length > 0}
        flagged={trouble ? items.filter((i) => trouble.has(i.id) && !carriedIds.has(i.id)) : []} ghost={ghost} grid={ghost !== null || draft !== null || wallDrag !== null} hands={hands} turned={setTurnedAway} home={homeView} onWarm={warmed}>
        {hangars && <Suspense fallback={<ScenePending />}><ParkedFleet parked={parked} counts={counts} yards={yards} /></Suspense>}
        <SkinAssetBoundary fallback={null}><Suspense fallback={<ScenePending />}><PadRocket pad={pad} home={home} onLand={unload} /></Suspense></SkinAssetBoundary>
        <Suspense fallback={null}><PadCommander pad={commandPad} hull={activeCommanderHull} away={settled.commanderAway === true} hurt={settled.commanderHurt === true} /></Suspense>
        {placing && held[0] && <PlaceMarks item={held[0]} fits={ghost?.fits ?? false} guideLock={guided} onConfirm={confirm} onCancel={() => { if (!guided) setPlacing(null); }}
          {...(canTurn(placing.type) ? { onTurn: turnPlacing } : {})} />}
        {/* The chosen building's name and level stand over it, CoC's way (owner 2026-12-09 S1); a wall line keeps its row title. */}
        {selected && card && !card.row && !carry && !wallDrag && <NameTagMark item={selected} name={t(`base2.items.${itemKey(selected.type)}`)} tag={nameTagOf(selected, settled, now)} />}
        {!ghost && !draft && <Suspense fallback={<ScenePending />}><MachineLayer raised={raised} cleared={cleared} machines={machines} marks={marks} boosted={boostedIds(settled, machines, now)} items={items} live={live} now={now} onCollect={collect} onChoose={() => { setSelection(null); setCommanderOpen(true); }} chosen={selected?.id} /></Suspense>}
      </BaseScene>
      <ArrivalCurtain warm={warm} />
      {shown && <HaulWatch due={haulDue(home, logQuery.data ?? [], now, roomOf(data, now))} />}
      <div className="v2-base__chips">
        <StatusChip glyph="star" art={V2_ART.trophy} tone="info" label={t('base2.trophies', { value: full(hud.trophies) })} value={full(hud.trophies)} />
        <StatusChip glyph="repair" tone={hud.builders.idle > 0 ? 'good' : 'warn'}
          label={t('base2.builders', { idle: hud.builders.idle, total: hud.builders.total })} value={`${String(hud.builders.idle)}/${String(hud.builders.total)}`}
          drop onPress={() => { if (guided) { playSound('refuse'); nudgeV2Coach('refuse'); return; } setBuildersOpen(true); }} />
        {hud.empLeftMs > 0 && (
          <StatusChip glyph="warn" tone="hostile" label={t('base2.weapons.emp', { time: countdown(hud.empLeftMs) })} value={`EMP ${countdown(hud.empLeftMs)}`} />
        )}
        {hud.shieldLeftMs > 0 && (
          <StatusChip glyph="shield" tone="good" label={t('base2.shield', { time: chipTime(hud.shieldLeftMs) })} value={chipTime(hud.shieldLeftMs)} />
        )}
        {hud.boostLeftMs > 0 && !stopped && (
          <StatusChip glyph="up" tone="good" label={t('base2.boost.name')} value={`+${percent(RAID_BOOST_PERCENT / 100)}`} onPress={() => { setChipWhy('boost'); }} />
        )}
        {/* Stopped collectors are a state of the base, said in its row (owner 2026-12-18: no banner over the base). */}
        {stopped && (
          <StatusChip glyph="warn" tone="warn" named label={t('base2.stopped.title')} value={t('base2.stopped.title')} onPress={() => { setChipWhy('stopped'); }} />
        )}
        {!guided && game?.openInvites && <InviteChip km={hud.km} onOpen={game.openInvites} />}
      </div>
      {toast}
      {placing && (
        <div className="v2-base__acts">
          <ActionRow title={t(`base2.items.${itemKey(placing.type)}`)} {...(priceOf(placing.type) ? { note: <CostLine cost={priceOf(placing.type) ?? { alloy: 0, crystal: 0 }} held={have} /> } : {})}>{null}</ActionRow>
        </div>
      )}
      {calm && !alarm && stopped && (
        <>
          <div className="v2-base__start">
            <GameButton tone="action" glyph="next" onPress={() => { send({ kind: 'START_PRODUCTION' }); }}>{t('base2.stopped.start')}</GameButton>
          </div>
        </>
      )}
      {/* One card between Army and Build (owner 2026-12-26): a raid nobody has read yet and that may be avenged, at any level; else what
          comes next, until Command Center 3. Stopped production has its own key there. */}
      {!sandbox && (
        <NextGoal doc={settled} raw={data.doc} moment={moment} now={now} planetId={data.planetId} log={logQuery.data ?? []} quickRaids={data.quickRaids ?? 0}
          lessons={lessonsQuery.isLoading ? undefined : lessons ?? null} onLesson={(id) => { setChapter(id); setChallengePage('LESSONS'); }}
          visible={cardOpen} raided={raided} onLog={openLog} fleetOut={home.kind === 'AWAY' || home.kind === 'RETURNING'} rocketAlone={home.kind === 'RETURNING' && home.alone === true}
          onBuild={choose} onShelf={(type) => { onShopShelf(shelfOf(type)); }} onArmy={setArmyTab} onDrones={() => { setBuildersOpen(true); }} onSelect={go}
          onWorld={(planetId) => { game?.showWorld?.(planetId); }} onRock={(asteroidId) => { game?.showRock?.(asteroidId); }} onProbes={() => { game?.openProbes?.(); }} onGalaxy={() => { game?.toGalaxy(); }} />
      )}
      {shown && warm && guided && !(sandbox?.authOpen) && (
        <V2TutorialCoach
          step={lesson}
          overlayOpen={overlayOpen}
          placing={placing !== null}
          finishingDialog={Boolean(ending?.upgrading)}
          trainWaitLeftSec={lesson === 'TRAIN_WAIT' ? Math.max(1, Math.ceil(((settled.training[settled.training.length - 1]?.readyAt ?? now) - now) / 1000)) : undefined}
          swarmLeft={lesson === 'TRAIN_SWARM' ? Math.max(1, 3 - (settled.army.filter((s) => s.ship === 'SWARM').length + settled.training.filter((q) => q.ship === 'SWARM').length)) : undefined}
          {...coachAction}
          {...(autoTargetId ? { onBubbleTap: () => { go(autoTargetId); } } : {})}
        />
      )}
      {calm && (
        <div className="v2-base__left">
          {challenge && lesson === null && <ChallengeDoor view={challenge} lessons={lessons} onOpen={() => { setChapter(null); setChallengePage(firstPage(lessons, challenge.rewards.length)); }} />}
          <div className={guided ? 'v2-tutorial-dim' : undefined}>
            <RoundButton art={V2_ART.log} label={t('base2.log.open')} count={unseen + unseenOwn} onPress={() => { if (!guided) openLog(); }} />
          </div>
          <div className={focusControl === 'ARMY' ? 'v2-tutorial__cue' : guided ? 'v2-tutorial-dim' : undefined}
            {...(focusControl === 'ARMY' ? { 'data-tutorial-cue': 'army', 'data-tutorial-target': 'active' } : {})}>
            <ActionTile size="corner" art={V2_ART.army} label={t('base2.army.open')} onPress={openArmyForTutorial} />
          </div>
        </div>
      )}
      {logOpen && <BattleLogSheet now={now} onWatch={(id) => { setLogOpen(false); game?.watch(id); }} onWatchMock={(id) => { setLogOpen(false); game?.watchMock?.(id); }}
        onShowBase={(planetId) => { setLogOpen(false); game?.showWorld?.(planetId); }} onClose={() => { setLogOpen(false); }} />}
      {challengePage && <ChallengeSheet now={now} page={challengePage} lesson={chapter} take={warm ? taking : null} onPage={setChallengePage} onFight={(battle) => { setChallengePage(null); game?.fight?.(battle); }}
        onWatch={(id, back) => { setChallengePage(null); game?.watchMock?.(id, back); }} onClose={() => { setTaking(null); setChallengePage(null); }} />}
      {orders}
      {armyTab && (
        <ArmySheet view={armyView(settled, now)} now={now} tab={armyTab} held={have}
          guideShip={guided && lesson === 'TRAIN_SWARM' ? 'SWARM' : guided && lesson === 'TRAIN_BULWARK' ? 'BULWARK' : guided && lesson === 'TRAIN_SNIPER' ? 'SNIPER' : null}
          guideWaiting={guided && lesson === 'TRAIN_WAIT'}
          onTab={setArmyTab} onOpenTree={() => { setTreeOpen(true); }} onBuild={(type) => { setArmyTab(null); onShopShelf(shelfOf(type)); }}
          onCommand={(cmd) => {
            if (send(cmd)) {
              if (cmd.kind === 'TRAIN' || cmd.kind === 'FINISH_RESEARCH' || cmd.kind === 'MAKE_CAPSULE' || cmd.kind === 'REPAIR') {
                playSound(cmd.kind === 'REPAIR' ? 'repair' : 'build');
              }
            }
          }} onClose={() => { setArmyTab(null); }} />
      )}
      {treeOpen && <TreeScreen doc={settled} now={now} held={have} onCommand={(cmd) => { if (send(cmd)) playSound('build'); }} onClose={() => { setTreeOpen(false); }} />}
      {commanderOpen && <CommanderSheet doc={settled} held={settled.econ.resources} onCommand={(cmd) => { if (send(cmd) && cmd.kind !== 'SELECT_COMMANDER') playSound('build'); }}
        onChosen={() => { setCommanderOpen(false); setSelection(null); if (commandPad) setFocus({ x: commandPad.wx, z: commandPad.wz, zoom: Math.min(window.innerWidth, window.innerHeight) / CHOSEN_ACROSS }); }}
        onPad={settled.econ.buildings.some((b) => b.type === 'COMMAND_PAD') ? undefined : () => { setCommanderOpen(false); choose('COMMAND_PAD'); }} onClose={() => { setCommanderOpen(false); }} />}
      {V2_STRATEGIC_WEAPONS_ENABLED && arming?.type === 'INTERCEPT_RAMP' && <RampHost level={arming.level} held={have} now={now} onClose={() => { setArming(null); }} />}
      {V2_STRATEGIC_WEAPONS_ENABLED && arming?.type === 'WEAPONS_WORKSHOP' && <WeaponsHost level={arming.level} planetId={data.planetId} held={have} now={now} onClose={() => { setArming(null); }} />}
      {calm && (
        <div className="v2-base__right">
          {turnedAway && !guided && <RoundButton small glyph="compass" label={t('base2.view.home')} onPress={() => { setHomeView((n) => n + 1); }} />}
          {/* The chat stands right over Build (owner 2026-12-23), as the log does over the Army. */}
          {openChat && <div className={guided ? 'v2-tutorial-dim' : undefined}><ChatDoor onOpen={() => { if (!guided) openChat(); }} /></div>}
          <div className={focusControl === 'BUILD' ? 'v2-tutorial__cue' : guided ? 'v2-tutorial-dim' : undefined}
            {...(focusControl === 'BUILD' ? { 'data-tutorial-cue': 'build', 'data-tutorial-target': 'active' } : {})}>
            <ActionTile size="corner" art={V2_ART.build} tone="action" label={t('base2.shop.open')} news={news}
              {...(news > 0 ? { spoken: `${t('base2.shop.open')} · ${t('base2.shop.news', { count: news })}` } : {})} onPress={openShopForTutorial} />
          </div>
        </div>
      )}
      {welcomeOpen && (
        <Sheet kit={{ tone: 'self', art: V2_ART.gem }} eyebrow={t('base2.tutorial.welcomeEyebrow')} title={t('base2.tutorial.welcomeTitle')}
          detents={['fit']} placement="dialog" hideClose={guided && !known.welcomeDone} onClose={() => { if (guided && !known.welcomeDone) { nudgeV2Coach('refuse'); return; } setWelcomeOpen(false); if (known.welcomeDone) setGifted(true); }}>
          <WelcomeWeek titled={false} guideClaim={guided && lesson === 'WELCOME'} onOpened={() => {
            learn({ welcomeDone: true });
            playSound('claim');
            haptic('thunk');
          }} />
        </Sheet>
      )}
      <PushAsk moment={askFor} />
      {/* A rating is asked for only where nothing else speaks: no news of a raid, no haul on its way down. Of it and the question about alerts only one comes in a visit. */}
      <RateAsk log={logQuery.data ?? []} now={now}
        calm={cardOpen && !sandbox && !panning && unseen + unseenOwn === 0 && !heldHaul() && !(home.kind === 'RETURNING' && home.homeAt - now < 10_000)} />
      {info && isBaseItemType(info.type) && (
        <InfoSheet type={info.type} level={info.level}
          {...(settled.tree ? { tree: settled.tree } : {})}
          {...(info.type === 'FLEET_HANGAR' && !canLeave(layoutOf(settled), info.id) ? { warning: t('base2.info.noWayOut') } : {})}
          {...(info.type === 'COMMAND_PAD' ? { commander: settled.commanderAway === true ? undefined : activeCommanderHull ?? undefined, foot: <CommanderDoor onOpen={() => { setInfo(null); setCommanderOpen(true); }} /> } : {})}
          {...(info.type === 'FLEET_HANGAR' ? { foot: <HangarFleet army={settled.army} view={armyView(settled, now)} /> } : {})}
          onClose={() => { setInfo(null); }} />
      )}
      {buildersOpen && <BuilderSheet doc={settled} now={now} idle={hud.builders.idle} held={have} gems={settled.econ.gems} onCommand={send} onGo={go} onClose={() => { setBuildersOpen(false); }} />}
      {story && <ResourceSheet resource={story} doc={settled} now={now} machines={machines} onClose={() => { onStory(null); }}
        onCollect={(ids) => { const from = document.querySelector(`[data-pill="${RESOURCE_NAME[story]}"]`)?.getBoundingClientRect(); onStory(null); if (from) collectAll(story, from, ids); }} />}
      {(shopOpen || shopShelf) && <ShopSheet doc={settled} idle={hud.builders.idle} held={have} {...(shopShelf ? { tab: shopShelf } : {})} guideTarget={lessonBuildTarget} onChoose={choose} onCommander={() => { setShopOpen(false); onShopShelf(null); setCommanderOpen(true); }} onClose={() => { setShopOpen(false); onShopShelf(null); }} />}
      {draft && !placing && (
        <div className="v2-base__card">
          <ContextCard tone="self" glyph="move" eyebrow={t('base2.edit.title')}
            title={trouble && trouble.size > 0 ? t('base2.edit.trouble', { count: trouble.size }) : t('base2.edit.hint')}
            // Nothing moved yet: nothing to save.
            {...(moved > 0 ? { actions: (
              <GameButton tone="action" heavy onPress={saveLayout} disabledReason={trouble && trouble.size > 0 ? t('base2.edit.fix') : null}>
                {t('base2.edit.save', { count: moved })}
              </GameButton>
            ) } : {})}
            onDismiss={() => { setDraft(null); setSelection(null); }} dismissLabel={t('base2.edit.cancel')} />
        </div>
      )}
      {card && !placing && !draft && (
        <div className="v2-base__acts">
          {carry || wallDrag ? <ActionRow title={card.level > 0 ? t('base2.card.named', { name: t(`base2.items.${itemKey(card.type)}`), level: card.level }) : t(`base2.items.${itemKey(card.type)}`)}>{null}</ActionRow>
            : <BuildingActions card={card} now={now} held={settled.econ.resources} gems={settled.econ.gems} row={card.kind === 'WALL' && (lineOf?.ids.length ?? 0) > 1}
                guideAction={guided ? (focusControl === 'FINISH' ? 'finish' : focusControl === 'COLLECT' ? 'collect' : null) : null}
                open={opens} helps={data.helps} onAction={act} />}
        </div>
      )}
      {lifting && isBaseItemType(lifting.type) && (
        <UpgradeSheet type={lifting.type} card={lifting} {...(settled.tree ? { tree: settled.tree } : {})} held={settled.econ.resources} gems={settled.econ.gems} onClose={() => { setRaising(null); }}
          onBuild={(type) => { setRaising(null); onShopShelf(shelfOf(type)); }}
          onConfirm={(pay) => {
            const cmd: BaseCommand = lifting.row
              ? (pay ? { kind: 'UPGRADE_ROW', ids: lifting.row, pay } : { kind: 'UPGRADE_ROW', ids: lifting.row })
              : (pay ? { kind: 'UPGRADE', id: lifting.id, pay } : { kind: 'UPGRADE', id: lifting.id });
            if (send(cmd)) { playSound('build'); setRaising(null); }
          }} />
      )}
      {ending?.upgrading && (
        <Dialog ribbon={t('base2.card.finish')} onBack={() => { if (guided && focusControl === 'FINISH') { nudgeV2Coach('refuse'); return; } setFinishing(null); }}
          actions={(
            <>
              <span className="grid w-full" {...(guided && focusControl === 'FINISH' ? { 'data-tutorial-target': 'active' } : {})}>
                <GameButton tone="action" wide heavy disabledReason={settled.econ.gems < ending.upgrading.finishGems ? t('base2.refuse.NOT_ENOUGH_GEMS') : null}
                  cost={<CostLine cost={costOf('GEMS', ending.upgrading.finishGems)} held={have} />}
                  onPress={() => { if (send({ kind: 'FINISH', id: ending.id })) playSound('build'); setFinishing(null); setSelection(null); }}>{t('base2.card.finish')}</GameButton>
              </span>
              {!(guided && focusControl === 'FINISH') && (
                <GameButton tone="ghost" wide onPress={() => { setFinishing(null); }}>{t('base2.place.cancel')}</GameButton>
              )}
            </>
          )}>
          <p className="m-0 text-center">{t('base2.card.finishAsk', { count: ending.upgrading.finishGems, time: countdown(timeLeft(ending.upgrading.endsAt - now)) })}</p>
        </Dialog>
      )}
    </div>
  );
}
