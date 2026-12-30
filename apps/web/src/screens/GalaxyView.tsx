import { econWithTech, storageCapacity } from '@astera/rules/base2d';
import { useBaseGame } from '../v2base/baseGame.js';
import { useV2Base } from '../v2base/baseQuery.js';
import { PushAsk } from '../v2base/PushAsk.js';
import { V2_ART } from '../ui/assets.js';
import { useBaseFocus } from '../v2base/useBaseFocus.js';
import { fleetAttacksAlone } from '@astera/rules/base2d';
import { FoughtCall, OrbitCall, OrbitPill, orbitCall } from '../v2base/OrbitCall.js';
import { raidStatus } from '../v2base/raidModel.js';
import { raidPhase } from '../lib/nowLine.js';
import { useStarterGoal, useStarterLesson } from '../starter/tutorial/visualGoal.js';
import { rocksHeld, rockSheetStaysOpen, sightLesson, useTelescopeReveal } from '../starter/tutorial/sightLesson.js';
import { useSheetWait } from '../starter/tutorial/sheetWait.js';
import { setRockSheet } from '../starter/tutorial/rockSheet.js';
import { setTargetSheet } from '../starter/tutorial/targetSheet.js';
import { preloadHero } from '../starter/heroPreload.js';
import { lendFocusClose } from '../starter/tutorial/focusClose.js';
import { useLaunchSheet } from '../starter/tutorial/launchSheet.js';
import { DirectorStage } from '../starter/director/DirectorStage.js';
import { useStarterScenes } from '../starter/director/useStarterScenes.js';
import { RADAR_LESSON_SCENE, radarLessonShowsRadar, weldingBays } from '../starter/director/scenes.js';
import { useDirector } from '../starter/director/director.js';
import { RADAR_LESSON_CONTACT } from '../starter/director/radarLesson.js';
import { useRadarLessonContact } from '../starter/director/useRadarLesson.js';
import { bottomSurface, selectionGone } from '../starter/bottomSurface.js';
import { applyCosmeticTrial, type CosmeticTrial } from '../galaxy/cosmeticTrial.js';
import { CosmeticTrialBar } from './CosmeticTrialBar.js';
import { baseApplies, cosmeticById, isScenarioActive, planetSkinStatus, type CosmeticId } from '@astera/rules';
import { SilentSpaceNotice } from '../shell/SilentSpaceNotice.js';
import { useReturnStatus, useApplyToReturn } from '../api/returnQueries.js';
import { useRequest } from '../lib/useRequest.js';
import { useSensorReach } from '../lib/useSensorReach.js';
import { ViewChip, ViewSheet } from '../v2/hud/ViewSheet.js';
import { Sheet as V2Sheet } from '../v2/kit/Sheet.js';
import { artIconSrc } from '../game-ui/index.js';
import { ATMOSPHERE } from '../ui/atmosphere.js';
import { ContextSlot } from '../v2/hud/ContextSlot.js';
import { bellState } from '../lib/bell.js';
import { capabilities } from '../platform/runtime.js';
import { ChatDoor, DailyChip, EventChips, GalaxyReadout, GiftChip, HomeChip, HudTools, ShopChip, SignalBell, type GalaxyTarget } from '../v2/hud/GalaxyCorners.js';
import { outpostFinderTargets } from '../starter/outpostTargets.js';
import type { MainSky } from '../api/starterSchemas.js';
import { mainSkyPoints } from '../galaxy/mainSky.js';
import { gateOf } from '../starter/gate.js';
import { UniverseChip } from '../starter/UniverseChip.js';
import { JumpCall, jumpCallQuiet } from '../starter/JumpCall.js';
import { useDepartures, useInbound, useMainSky, useUniverse } from '../starter/queries.js';
import { departuresWatched, inboundWatched } from '../galaxy/watchedFlights.js';
import { currentJump, markGameDrawn, useJump } from '../starter/jump.js';
import { MainGalaxyRow } from '../starter/MainGalaxyRow.js';
import { holdShare } from '../starter/hold.js';
import { contactRail } from '../galaxy/contactRail.js';
import { beamsNow } from '../galaxy/mainSky.js';
import { rockLine, rockReachMinutes } from '../lib/rockReach.js';
import { salvageReachMinutes } from '../lib/salvageReach.js';
import { hasOtherShip, nearestRock, nearestShip } from '../starter/neighbour.js';
import { dailyQuestsKey } from '../lib/dailyQuests.js';
import { freshestWreck, nearestPirate, probeTarget, type RewardGate } from '../lib/rewardGates.js';
import { huntStage } from '../starter/hunt.js';
import { ObjectiveLine } from '../starter/ObjectiveLine.js';
import { OutpostOutcome, useOutpostOutcome } from '../starter/OutpostOutcome.js';
import { followLaunch, ownCraft } from '../starter/followLaunch.js';
import { UnlockMoment } from '../starter/UnlockMoment.js';
import { JUMP_ITEM, VesselScreen } from '../starter/VesselScreen.js';
import { BaseSwitch, type BaseView } from '../v2/hud/BaseSwitch.js';
import { arenaCredential } from '../arena/access.js';
import { useApi } from '../api/context.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { arrivalQuery } from '../starter/queries.js';
import { MainHudTour, hasSeenMainHudTour, markMainHudTourSeen, nextHudTourStep, type HudTourStep } from '../starter/MainHudTour.js';
import { hudStageOf } from '../starter/hudStage.js';
import { NewcomerScenarioCard } from '../starter/NewcomerScenarioHost.js';
import { keys } from '../api/keys.js';
import { activeEvents, slotSuggestion } from '../lib/contextSlot.js';
import { SeasonLockProvider } from '../session/seasonLock.js';
import { VIEW, hpRadiationApplies, mainOffsetOf, vesselHull, type VesselFact, type VesselModule, type VesselSystem } from '@astera/rules';
import { NextSeason } from '../ui/NextSeason.js';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { monumentFinderTargets } from '../galaxy/monuments.js';
import { BaseSignalChip, SignalFocusHost } from './BaseSignalHud.js';
import { PirateFleetChip, PirateFleetFocusHost } from './PirateFleetHud.js';
import { firstSignal } from '../lib/baseSignal.js';
import { UnknownSignalHud } from './UnknownSignalHud.js';
import { subscribeUnknownSignal } from '../lib/unknownSignal.js';
import { subscribeClanAlarm } from '../lib/clanAlarmDoor.js';
import { activeClanAlarms } from '../lib/clanAlarm.js';
import { createIdempotencyKey } from '../api/client.js';
import {
  miningSceneData,
  useGalaxy,
  useSkins,
  useGalaxyEvents,
  useIntel,
  useHarvest,
  useMine,
  useRecallFlight,
  useRecallMining,
  useFleetArrivals,
  useMining,
  useMiningArrivals,
  usePending,
  usePirates,
  usePlanet,
  useClanBadge,
  useClanWar,
  useClanWarActions,
  useReports,
  useSeason,
  useSetRival,
  useTraffic,
  useContactWindows,
  useLaunchDeathStar,
  useSettlement,
  useCapsuleStock,
  useMonuments,
  useBaseSignals,
  useUnknownSignals,
  useUnknownSignalActions,
  useUnknownSignalDetail,
  useNewcomerScenario,
  useCollect,
  useNotifications,
  useDailyQuests,
  useGiftWaiting,
} from '../api/queries.js';
import type {
  AsteroidView,
  Contact,
  GalaxyPlanet,
  HistoricalSeasonResult,
  MiningRun,
  MiningView,
  RivalMark,
} from '../api/schemas.js';
import { GalaxyCanvas } from '../galaxy/GalaxyCanvas.jsx';
import {
  AsteroidFocus,
  DebrisFocus,
  ContactFocus,
  PirateFocus,
  PlanetFocus,
  MonumentFocus,
  IntergalacticConvoyFocus,
  TradeFocus,
  RunFocus,
  ThreadFocus,
  minutesLeftFor,
  type Focus,
} from '../galaxy/FocusPanel.jsx';
import { threadKey } from '../galaxy/threadKey.js';
import { MonumentSheet } from './MonumentSheet.js';
import { monumentPendingThreads } from '../lib/monumentFlights.js';
import { flightRecallInput } from '../lib/flights.js';
import type { PlanetGroup } from '../lib/directives.js';
import { haptic } from '../lib/haptics.js';
import { collectState, haulAtBase, haulAtHome, type HaulHome } from '../lib/collect.js';
import { worksAt } from '../lib/projection.js';
import { playSound } from '../lib/sound.js';
import { serverNow } from '../lib/clock.js';
import { readDismissed, rememberDismissed } from '../lib/slotMemory.js';
import type { ChatChannel } from './ChatScreen.js';
import { activeTradeShip } from '../lib/trade.js';
import { compact } from '../lib/format.js';
import { knownPirateContacts, pirateTargetName } from '../lib/galaxyTargets.js';
import { activeIntergalacticConvoy, convoyOpportunity } from '../lib/intergalacticConvoy.js';
import {
  flightModifiers,
  planTradeRoute,
} from '../lib/navigation.js';
import { outOfBandAbove, ownPeakCore } from '../lib/band.js';
import { clanTargetDecision } from '../lib/clanTarget.js';
import { launchFault } from '../lib/faults.js';
import { minuteTick, minutesLeft, useNow } from '../lib/time.js';
import {
  HULLS,
  MOBILE_HULLS,
  distance,
  engagementEndsAt,
  fleetCount,
  UNAIDED,
  transferCargoCapacity,
  type Fleet,
  type MobileHullId,
  type ResearchProjectId,
} from '@astera/rules';
import { LaunchSheet } from './LaunchSheet.jsx';
import { TradeSheet } from './TradeSheet.jsx';
import { SettlementSheet } from './SettlementSheet.js';
import { TransferSheet } from './TransferSheet.js';
import { ClanSupportSheet, type SupportHost } from './ClanSupportSheet.js';
import { WorldsPanel } from './WorldsPanel.js';
import { PlanetScreen, TAB_OF } from './PlanetScreen.jsx';
import { MoonPanel } from './MoonPanel.js';
import { MOON_WARP_DURATION_MS, type MoonGateWarpEvent } from '../galaxy/MoonGateWarpFx.js';
import { MOON_SCAN_DURATION_MS, type MoonScanFxEvent, type MoonScanRouteFx } from '../galaxy/MoonScanFx.js';
import type { MoonHopFxItem } from '../galaxy/MoonActivityFx.js';
import { researchNeedWorld } from '../lib/researchNeed.js';
import { ResearchPanel } from './ResearchPanel.js';
import { IntelScreen } from './IntelScreen.jsx';
import { BattleReportDoor, type ReportDoors } from './BattleReports.jsx';
import { RewardsScreen, type RewardsTab } from './RewardsScreen.jsx';
import { AnnouncementsScreen } from './AnnouncementsScreen.js';
import { FeedbackScreen } from './FeedbackScreen.js';
import { DonateScreen } from './DonateScreen.js';
import { MenuPanel, type MenuPage } from '../shell/MenuPanel.jsx';
import { SeasonArchiveScreen } from './SeasonArchiveScreen.js';
import { LeaderboardScreen } from './LeaderboardScreen.js';
import { Waiting } from '../ui/kit/index.js';
import { describe, useToast } from '../ui/Toast.js';
import { GALAXY_ASSETS, usePreload } from '../lib/preload.js';
import { JUMP_OPEN_GRACE_MS, useOpeningCover } from '../lib/openingCover.js';
import { useTellUncovered } from '../lib/tellUncovered.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { useArrivals } from '../session/useArrivals.js';
import { HitboxLegend } from '../galaxy/hitboxDebug.jsx';
import { CommanderLegacy } from '../legacy/LegacyPeek.js';
import { LegacyRevealHost } from '../legacy/AwardReveal.js';
import { useAttentionBusy } from '../shell/attention/store.js';
import {
  SeasonRecap,
  seasonRecapShowsPrimaryAction,
  useSeasonRecapOpening,
} from './SeasonRecap.jsx';
import { ApiError } from '../api/client.js';
import { useWorld } from '../api/world.js';
import { coreClocks } from '../galaxy/coreLevelUp.js';
import { shotsOf } from '../galaxy/probeShots.js';
import {
  controlledWorldId,
  runForPlanetTarget,
} from '../galaxy/scene.js';
import {
  focusIdentity,
  focusTapDecision,
  homeKeyTarget,
  planetFocusRailVisible,
  planetFocusSelection,
} from '../galaxy/follow.js';
import {
  reconcileOwnInterceptionImpacts,
  reconcileOwnInterceptions,
} from '../galaxy/ownCraft.js';
import type { StripFocus } from '../lib/airborne.js';
import {
  keepsPlanetGroup,
  returnsToMenu,
  rivalMenuRows,
  type PanelFocusRequest,
} from '../shell/panelRoute.js';
import type { ReachRing } from '../galaxy/SensorRings.jsx';
import { planetsWithClanPresence } from '../galaxy/clanPresence.js';
import { useCommanderShip } from '../api/commanderShip.js';
import { homewardShip, parkedShip } from '../galaxy/parkedShip.js';
import { GalaxyEventsGuide } from './GalaxyEventsGuide.js';
import { FpsReadout } from '../ui/FpsReadout.js';
import { setPerfExtra } from '../lib/perfSession.js';
import type { CountryCode } from '@astera/rules';

/** Clan command is a large, infrequent room; keep it out of the first galaxy bundle. */
/**
 * The empty sensor list, once. See the note at its use: this screen rerenders on a
 * clock, so a literal `[]` in the render body is a new prop every second.
 */
const NO_SENSORS: readonly ReachRing[] = [];
const NO_ROCKS: readonly AsteroidView[] = [];
const NO_CONTACTS: readonly Contact[] = [];
/** A focus that follows a flight is watched, not acted on. */
const WATCHING: ReadonlySet<Focus['kind']> = new Set(['run', 'thread', 'interception', 'interceptionImpact']);

const BaseLaunchSheet = lazy(async () => ({ default: (await import('../v2base/BaseLaunchSheet.js')).BaseLaunchSheet }));
const ClanScreen = lazy(async () => {
  const module = await import('./ClanScreen.jsx');
  return { default: module.ClanScreen };
});

/** The Komutan gemisi hangar draws a 3D bay; it and the arena's styles load only when opened. */
const HangarPanel = lazy(async () => {
  const module = await import('../arena/hangar/HangarPanel.js');
  return { default: module.HangarPanel };
});

const IntergalacticConvoySheet = lazy(async () => {
  const module = await import('./IntergalacticConvoySheet.jsx');
  return { default: module.IntergalacticConvoySheet };
});

/** Tiptap is admin-only and must not enter every commander's first galaxy bundle. */
const AdminPanel = lazy(async () => import('./AdminPanel.js'));
const SkinsScreen = lazy(async () => import('./SkinsScreen.js'));
const SkinInventoryScreen = lazy(async () => import('./SkinInventoryScreen.js'));
const WikiScreen = lazy(async () => { const module = await import('./WikiScreen.js'); return { default: module.WikiScreen }; });

/**
 * THE GALAXY IS THE GAME. D20.
 *
 * There is no longer anywhere else to be. The canvas is mounted once and never
 * unmounted, it fills everything between the resource header and the in-flight
 * strip, and every other surface in the game — your own planet, its four decision
 * groups, the intel centre, a neighbour's dossier, an asteroid, a squadron in
 * transit — opens over it.
 *
 * The tab bar is gone. It was the last thing insisting the map was a place you
 * VISIT, and D1 has said since the design phase that the information game "makes
 * the 3D galaxy an interface rather than a target list".
 *
 * FOCUS IS THE PRIMITIVE. The first tap selects and frames an object — following,
 * if it moves — while the second tap on that same object opens its detail. For a
 * world the commander controls, that second tap opens management instead.
 */

/**
 * WHICH SHEET WAS OPEN, AS A NUMBER THE PERFORMANCE RECORDING CAN CARRY. Admin
 * only (2026-09-19): a sample's context is numbers, and the second recording froze
 * for 745 ms with "a sheet" open and no way to say which. 0 is none; the rest are
 * their place in this list plus one, and the list only ever grows at the end.
 */
export const PERF_PANEL_CODES = [
  'planet', 'research', 'intel', 'report', 'leaderboard', 'clan', 'chat', 'chronicle',
  'rewards', 'announcements', 'feedback', 'donate', 'skin-shop', 'skin-inventory', 'admin',
  'recap', 'menu', 'return', 'wiki', 'ship', 'profile', 'moon',
] as const;
const NO_LANDMARKS: MainSky['monuments'] = [];
const NO_CLOUDS: MainSky['clouds'] = [];

export const perfPanelCode = (panel: Panel): number =>
  panel === null ? 0 : PERF_PANEL_CODES.indexOf(panel) + 1;

export type Panel = 'planet' | 'moon' | 'research' | 'ship' | 'intel' | 'report' | 'leaderboard' | 'clan' | 'chat' | 'chronicle' | 'rewards' | 'announcements' | 'feedback' | 'donate' | 'skin-shop' | 'skin-inventory' | 'admin' | 'recap' | 'menu' | 'return' | 'wiki' | 'profile' | null;

/**
 * WHICH SHELF INSIDE A PANEL, WHEN THE PANEL ALONE IS NOT AN ANSWER. D121.
 *
 * A panel is a place; the Intel centre holds two lists in it, and "a battle
 * report arrived" pointed at the place and dropped the reader on the other one.
 * Only `intel` has shelves today, so this is deliberately its two tabs and not a
 * general routing scheme nobody has asked for.
 *
 * The `report` panel names one too, and means it as a FALLBACK: a battle
 * notification opens its own report directly (owner instruction), and lands on
 * this shelf only when that exact fight cannot be found.
 */
/** A shelf inside a page: Intel's probes or battles, the store's gems. */
export type PanelStop = 'probes' | 'battles' | 'gems' | 'friends';

export function GalaxyView({
  panel,
  onPanel,
  panelStop,
  panelFocus,
  focusRequest,
  craftFocusRequest,
  commander,
  country,
  isAdmin = false,
  pastResult,
  onSignOut,
  onCountryChange,
  onReplayAcademy,
  onGuideOn,
  onEnterArena,
  onPlacementLost,
  onFocused,
  onSceneReady,
  onUncovered,
  planetGroup,
  openWide,
  wideDistance,
  frameTelescope = false,
  openingHome = false,
  coachFocus = null,
  coachTap = null,
  allowFocus,
  goHome,
  worldsRequest,
  homeRequest,
  centerRequest,
  clearRequest,
  onOpenChat,
  onOpenBell,
  showChat = true,
  showGuidance = true,
}: {
  /** Opened from the header, which is the only chrome left outside the canvas. */
  panel: Panel;
  /**
   * The shelf and the fight travel with the panel, because the report door falls
   * back to the Intel centre and has to be able to say where.
   */
  onPanel: (panel: Panel, stop?: PanelStop, reportMissionId?: string) => void;
  /**
   * Which shelf the panel should open on, with a counter so the same one twice
   * still lands — a second battle notification must not be swallowed because the
   * Intel centre is already showing battles and the reader has since moved off it.
   */
  panelStop?: { stop: PanelStop; request: number; reportMissionId?: string } | null;
  /** A notification that names a world, a tab and a row. Koloni arızaları. */
  panelFocus?: PanelFocusRequest | null;
  /** A route from an already-revealed identity back to its world. */
  /** A world to frame, from outside the galaxy; `dossier` opens its dossier as well (M4). */
  focusRequest?: { planetId: string; request: number; dossier?: boolean; select?: boolean } | null;
  /** A route from the permanent in-flight sheet to a craft already on the disc. */
  craftFocusRequest?: { focus: StripFocus; request: number } | null;
  /** Who is signed in. Shown on the one surface that is about you rather than the world. */
  commander: string;
  country?: CountryCode;
  /** Operations access comes from the server's out-of-band username allow-list. */
  isAdmin?: boolean;
  /** The newest permanent record, still readable after its world was wiped. D87. */
  pastResult?: HistoricalSeasonResult | null;
  onSignOut: () => void;
  onCountryChange?: (country: CountryCode) => Promise<void>;
  onReplayAcademy?: () => void;
  /** The starter guide is off on this account; the menu offers it back (plan F3). */
  onGuideOn?: () => void;
  /** F1–F7 prototype entry; absent in the public build and in the Academy. */
  onEnterArena?: () => void;
  /** Safety net when the rollover broadcast was missed while this tab slept. */
  onPlacementLost?: () => void;
  /**
   * What the player just selected, reported to whoever is watching. D56.
   *
   * READ-ONLY, AND ONLY THE ONBOARDING LISTENS. The rehearsal's beats advance on
   * what the player DID — tapping their own world, then a neighbour — rather than
   * on a "next" button, and the honest way to know is to be told. Focus itself
   * stays owned here: a beat that could MOVE the camera would be a tutorial
   * playing itself, which is the thing this whole flow exists not to be.
   */
  onFocused?: (focus: Focus | null) => void;
  /** The first rendered galaxy is visible after its loading cover. */
  onSceneReady?: () => void;
  /** The opening screen is gone, whatever was under it: the galaxy, or the base over a galaxy not drawn yet. */
  onUncovered?: (uncovered: boolean) => void;
  /** Which decision group the planet panel opens on, when something else decides. */
  planetGroup?: PlanetGroup;
  /** Open on the whole disc with nothing selected, for the rehearsal. D56. */
  openWide?: boolean;
  /** Exact range for a scripted wide re-frame; used by the rehearsal's neighbourhood beat. */
  wideDistance?: number;
  /** Explicit training exercise: frame the owned world's complete sight sphere. */
  /**
   * ACADEMY ONLY: FLY THE CAMERA ONTO A SUBJECT AND DRAW NO RAIL FOR IT.
   *
   * The mission lessons need the commander to LOOK at the pirate, the rock or the
   * world before they are asked to attack it — and then to tap it. A rail opening
   * over the subject is the one thing that cannot happen there: it covers the
   * target the lesson is pointing at, and it offers a commitment the lesson has
   * not reached yet.
   *
   * `interception` already establishes that a focus kind may be camera-only
   * (`FocusPanel`'s union says so in as many words). This is the same idea reached
   * from outside: while it is set, the subject is followed and every information
   * rail stays shut.
   */
  coachFocus?: { focus: Focus; request: number; inspect?: boolean } | null;
  /** Academy: an invisible hit area pinned to whatever `coachFocus` is showing. */
  coachTap?: { label: string; onTap: () => void } | null;
  frameTelescope?: boolean;
  /** Explicit scripted entrance; ordinary navigation keeps its own camera. */
  openingHome?: boolean;
  /** Which worlds may be selected. Absent means all of them, which is the game. */
  allowFocus?: (planetId: string) => boolean;
  /**
   * Bumped from outside to fly the camera to the player's own world. D56.
   *
   * The same path the header's own control takes, deliberately: the selection is
   * cleared first and then the signal is raised, because a subject still being
   * tracked drags the camera straight back and the flight appears to do nothing.
   */
  goHome?: number;
  /**
   * Bumped from outside to open the Worlds sheet: the v2 shell's world mark (B1).
   * The disc's own transfer mark that used to open it is gone with `DiscControls`.
   */
  worldsRequest?: number;
  /**
   * Bumped from outside to fly home the way the disc's Home mark did (D163): clear
   * the focus, focus the active world — so the next tap on it opens management —
   * and raise the home signal. The v2 dock's Galaxy tab, pressed while lit.
   * `goHome` is the Academy's flight (D56), which leaves nothing focused.
   */
  homeRequest?: number;
  /**
   * E11 · K10, the desk keyboard. Space: bring what is selected back into frame, or fly
   * home with nothing selected. Esc with no page open: let go of the selection.
   */
  centerRequest?: number;
  clearRequest?: number;
  /** Open chat as its own page on a given room: the war room's "Clan chat" (E9). */
  onOpenChat?: (channel?: ChatChannel, draft?: string) => void;
  /** The bell's sheet, held by the shell: the bell sits left of the chat (owner, 2026-11-14). */
  onOpenBell?: () => void;
  /** Hidden in the pre-account rehearsal, where no commander identity exists. */
  showChat?: boolean;
  /** The scripted lesson owns guidance during training. */
  showGuidance?: boolean;
}) {
  // The admin performance recorder notes which sheet was open that second.
  useEffect(() => { setPerfExtra('panel', perfPanelCode(panel)); }, [panel]);
  const { t, i18n } = useTranslation();
  const api = useApi();
  const queryClient = useQueryClient();
  const applyToReturn = useApplyToReturn();
  const galaxy = useGalaxy();
  const cosmetics = useSkins();
  const [cosmeticTrial, setCosmeticTrial] = useState<CosmeticTrial | null>(null);
  const [menuPage, setMenuPage] = useState<MenuPage>('home');
  useEffect(() => {
    if (panel !== 'menu' && !returnsToMenu(panel)) setMenuPage('home');
  }, [panel]);
  const [shopSelection, setShopSelection] = useState<CosmeticId | undefined>();
  const planet = usePlanet();
  /** On a v2 server the world's page is its base, a screen of its own over this one (`BaseGame.tsx`). */
  const game = useBaseGame();
  const baseGame = game !== null;
  /** The commander stands on the base: of the galaxy's own furniture only the tools both share are drawn (K5). */
  const onBase = game?.onBase === true;
  const ship = planet.data?.vessel;
  const gate = gateOf(ship);
  // A ship has no main-galaxy seat to come back to, so this is the main game's question only.
  const returnStatus = useReturnStatus(showChat && planet.data !== undefined && !gate.aboard);
  const mainSkyAnswer = useMainSky(ship !== undefined).data;
  // Read by every ship: a neighbour's jump is in everyone's sky (owner, 2026-11-09). The board and its
  // beams stay behind the survey, as before.
  const departures = useDepartures(ship !== undefined).data?.departures;
  const intelOpen = gate.open('intel');
  const beamClock = useNow(30_000);
  const beams = useMemo(() => (intelOpen ? beamsNow(departures ?? [], beamClock) : []), [intelOpen, departures, beamClock]);
  // Everyone sees a jump (owner, 2026-11-09): the neighbours watch a ship leave, the main galaxy one come in.
  const inbound = useInbound(ship === undefined && planet.data !== undefined).data?.inbound;
  const watched = useMemo(() => (ship
    ? departuresWatched(departures ?? [], mainOffsetOf(ship.galaxy.ordinal), beamClock)
    : inboundWatched(inbound ?? [], beamClock)), [ship, departures, inbound, beamClock]);
  // This ship's own jump flies in this view (owner, 2026-11-09).
  const jump = useJump();
  const [mainRowOpen, setMainRowOpen] = useState(false);
  const [atUniverseLimit, setAtUniverseLimit] = useState(false);
  const [universeAsked, setUniverseAsked] = useState(false);
  const [universeOpen, setUniverseOpen] = useState(false);
  const universe = useUniverse(universeAsked).data;
  const universeAvailable = universe !== undefined && (universe.galaxies.length > 0 || universe.mine !== null);
  const reachUniverseLimit = useCallback((at: boolean): void => {
    setAtUniverseLimit(at);
    if (at) setUniverseAsked(true);
  }, []);
  const openUniverse = useCallback((): void => { if (universeAvailable) setUniverseOpen(true); }, [universeAvailable]);
  const closeUniverse = useCallback((): void => { setUniverseOpen(false); }, []);
  const mainSkyRead = mainSkyAnswer?.points;
  const mainSky = useMemo(() => mainSkyPoints(mainSkyRead ?? []), [mainSkyRead]);
  const intel = useIntel();
  const season = useSeason();
  const monumentCatalog = useMonuments(hpRadiationApplies(planet.data?.rulesetVersion ?? 0));
  const personalSignals = useUnknownSignals(!baseGame);
  const nearSignals = useBaseSignals(baseGame).data;
  const pirateFleets = galaxy.data?.pirates;
  const newcomerScenario = useNewcomerScenario(!ship);
  const scenario = newcomerScenario.data?.scenario ?? null;
  const arrivalPending = useQuery({ ...arrivalQuery(api), enabled: !ship && scenario?.step === 'LANDING' }).data?.arrival ?? null;
  const [hudTourDone, setHudTourDone] = useState(hasSeenMainHudTour);
  const [hudTourStep, setHudTourStep] = useState<HudTourStep>(0);
  // Progressive HUD reveal during the opening Landing -> HUD Tour sequence (-1 = landing modal, 0..3 = tour steps, 4 = all open).
  const hudStage = hudStageOf({ aboard: Boolean(ship), step: scenario?.step ?? null, arrivalPending: arrivalPending !== null,
    tourDone: hudTourDone, tourStep: hudTourStep });
  useEffect(() => {
    if (hudStage < 4) {
      document.documentElement.dataset.hudStage = String(hudStage);
    } else {
      delete document.documentElement.dataset.hudStage;
    }
    return () => { delete document.documentElement.dataset.hudStage; };
  }, [hudStage]);
  const furnaceOverload = Boolean(!ship && planet.data?.planet.newcomerBoostUntil && planet.data.planet.newcomerBoostUntil.getTime() > serverNow());
  const signalActions = useUnknownSignalActions();
  const pending = usePending();
  const traffic = useTraffic();
  const mining = useMining();
  const reports = useReports();
  const setRival = useSetRival();
  const mine = useMine();
  const harvest = useHarvest();
  const recallMining = useRecallMining();
  const recallFlight = useRecallFlight();
  const settlement = useSettlement();
  const capsuleStock = useCapsuleStock();
  const deathStar = useLaunchDeathStar();
  const { activePlanetId, capitalPlanetId, worlds, selectPlanet } = useWorld();
  // Own worlds' Core levels and queued upgrades: a finished one steps its world up on the map.
  const cores = useMemo(() => coreClocks(worlds), [worlds]);
  // Not before intel has loaded: an empty first read would mark nothing seen and replay the window.
  const probeShots = useMemo(() => (intel.data || traffic.data ? shotsOf(intel.data, traffic.data) : undefined), [intel.data, traffic.data]);
  // The clan mark on the disc needs to know whether there is a clan layer at all,
  // and whether anything is waiting inside it. Same read the menu row used.
  const clanBadge = useClanBadge();
  const say = useToast();
  const now = useNow(5_000);
  // F2: clanmate worlds under a raid, ringed on the map from the reader's own bell.
  const bell = useNotifications();
  const rewardsWaiting = useGiftWaiting();
  /** The day's quests have a key of their own beside the gift (owner 2026-11-24); it opens the sheet on the Daily tab. */
  const dailyQuests = useDailyQuests(!baseGame);
  const dailyKey = baseGame ? null : dailyQuestsKey(dailyQuests.data);
  const [rewardsTab, setRewardsTab] = useState<RewardsTab>();
  // Any other way into the rewards leaves the tab to the sheet: the daily key sets its own just before it opens it.
  useEffect(() => { if (panel !== 'rewards') setRewardsTab(undefined); }, [panel]);
  const clanAlarms = useMemo(() => activeClanAlarms(bell.data?.notifications ?? [], now), [bell.data, now]);
  /**
   * THE SKY ANSWERS THE EVENT. Owner instruction, D149.
   *
   * A shower is announced by a caption in the corner and by rocks arriving over
   * the next hour — neither of which a player notices on the second they open the
   * disc. `Meteors` triples its shooting stars while this is true and drops back
   * the moment it is not, so the whole sky says something is happening.
   *
   * READ OFF THE SAME FIVE-SECOND TICK the rest of this screen already runs on:
   * the payload carries only ACTIVE events, and the end of one is a clock, so this
   * needs no timer of its own and adds no render.
   */
  const galaxyEvents = useGalaxyEvents();
  /*
    NARROWED ON KIND, which it was not. D154 gives the extra shooting stars to an
    ASTEROID SHOWER, and `/api/galaxy/events` has published a second kind since
    D156 — so a trade window was quietly tripling the meteor pool as well. The
    sky is a statement about rocks arriving; a merchant is not one.
  */
  const meteorShower = (galaxyEvents.data?.events ?? [])
    .some((event) => event.kind === 'ASTEROID_SHOWER' && now < event.endsAt.getTime());
  /**
   * THE MERCHANT, AND THE PROP THAT WAS NEVER PASSED. D156.
   *
   * `GalaxyCanvas` has mounted `<TradeShip>` since slice 2a and its `tradeShip`
   * default is `null`, so the ship was never drawn and nothing anywhere errored —
   * the feature simply was not in the galaxy. `activeTradeShip` narrows the union
   * (`filter` does not) and drops a window that has already shut, so the disc, the
   * chip, the rail and the sheet all read one answer.
   */
  const tradeShip = useMemo(
    () => activeTradeShip(galaxyEvents.data?.events, now),
    [galaxyEvents.data, now],
  );
  const intergalacticConvoy = useMemo(
    () => activeIntergalacticConvoy(galaxyEvents.data?.events, now),
    [galaxyEvents.data, now],
  );
  const [requestedPlanetGroup, setRequestedPlanetGroup] = useState<PlanetGroup | null>(null);
  /** The project a Base door asked research for; the map opens on it (E8). */
  const [researchFocus, setResearchFocus] = useState<ResearchProjectId | null>(null);
  /** The row a notification asked for, cleared the moment the sheet has used it. */
  const [requestedItem, setRequestedItem] = useState<string | null>(null);

  /*
    A REQUESTED TAB BELONGS TO THE PANEL IT WAS MADE FOR. D183.

    This read `panel === null`, and a reader rarely closes anything: Intel's
    "install a Telescope" asks for the orbit, the reader crosses to the Signals
    shelf, then taps a world of their own — the panel never passed through `null`,
    so the orbit request was still standing and the sheet opened on a tab nobody
    had asked for that time. `keepsPlanetGroup` is the single statement of it.
  */
  useEffect(() => {
    if (!keepsPlanetGroup(panel)) {
      setRequestedPlanetGroup(null);
      setRequestedItem(null);
    }
  }, [panel]);

  /*
    THE THREE MOVES OF A FAULT NOTIFICATION, IN ORDER. Owner instruction:
    *"ekran -> ilgili koloniye geçmeli -> menü açmalı -> filo tabını acıp tershaneye
    gelmeli."*

    Keyed on `request` rather than on the payload, so the SAME fault announced twice —
    two colonies losing the same thing, or a reader coming back to a row they already
    visited — lands both times. `nextPanelFocus` is what increments it, and it returns
    null for every navigation that carries no focus, which is what clears a stale one.
  */
  useEffect(() => {
    if (!panelFocus) return;
    if (panelFocus.planetId && panelFocus.planetId !== activePlanetId) {
      selectPlanet(panelFocus.planetId);
    }
    if (panelFocus.group) setRequestedPlanetGroup(panelFocus.group as PlanetGroup);
    setRequestedItem(panelFocus.itemId ?? null);
    /*
      KEYED ON THE REQUEST AND ON NOTHING ELSE. Reacting to `activePlanetId` would re-run
      this the moment the selection it just made lands, and re-assert a tab the reader
      may already have moved off — the exact failure D183 records for the group request.
    */
  }, [panelFocus?.request]);

  /**
   * WAKE UP WHEN SOMETHING LANDS. D48.
   *
   * Both lists are polled on a timer, and a timer is the wrong instrument for an
   * instant the payload already names. Every leg is drawn by an interpolation that
   * CLAMPS, so a craft whose payload is thirty seconds stale is not missing — it is
   * parked on its destination: a squadron hanging over a world it has already
   * finished fighting, a drill sitting at a point its rock left half a minute ago.
   */
  useMiningArrivals(mining.statusData?.runs);
  useFleetArrivals(pending.data?.pending);
  /**
   * AND ASK FOR THE NEXT BEARING WINDOW WHEN THE CURRENT ONE RUNS OUT.
   *
   * A stranger's craft is drawn inside a published window; when it ends the client
   * has no more motion to interpolate and coasts on a guess. This asks for the next
   * one, and — unlike a real arrival — it refetches `traffic` and nothing else,
   * because nothing else can have changed. See `useContactWindows`.
   */
  /**
   * ONE ARRAY IDENTITY, BECAUSE THIS SCREEN RERENDERS ON A CLOCK. D53.
   *
   * `?? []` here minted a fresh empty array every render whenever the server had
   * not sent any — which re-ran the crossing solve and handed `GalaxyCanvas` a new
   * prop each tick, the exact rebuild the stable-prop rule exists to stop. A
   * module-level empty is the same array for ever.
   */
  const sensors = galaxy.data?.sensors ?? NO_SENSORS;
  useContactWindows(traffic.data?.contacts, sensors);

  const [focus, setFocus] = useState<Focus | null>(null);
  const focusedSignalId = focus?.kind === 'unknownSignal' ? focus.id : null;
  const signalDetail = useUnknownSignalDetail(baseGame ? null : focusedSignalId, !personalSignals.data?.signals.some(row => row.id === focusedSignalId));
  const signalData = useMemo(() => signalDetail.data && focusedSignalId && !personalSignals.data?.signals.some(row => row.id === focusedSignalId)
    ? { ...personalSignals.data, signals: [...personalSignals.data?.signals ?? [], signalDetail.data.signal] } : personalSignals.data,
    [personalSignals.data, signalDetail.data, focusedSignalId]);
  const signalDetected = useCallback(() => { say(t('unknownSignal.detected')); }, [say, t]);
  useEffect(() => subscribeUnknownSignal(id => { onPanel(null); setFocus({ kind: 'unknownSignal', id }); }), [onPanel]);
  useEffect(() => { signalActions.send.reset(); signalActions.recall.reset(); }, [focusedSignalId]);
  const [clanInitialTab, setClanInitialTab] = useState<'overview' | 'war'>('overview');
  const clanWar = useClanWar(clanBadge.data?.membership?.role === 'LEADER'
    && (focus?.kind === 'planet' || focus?.kind === 'monument'));
  const clanWarActions = useClanWarActions();
  const [transferTargetId, setTransferTargetId] = useState<string | null>(null);
  /** Klan Savunma Desteği: the clanmate world the send sheet is open for. */
  const [supportHost, setSupportHost] = useState<SupportHost | null>(null);
  // F2 E1: the bell's clan alarm opens the support sheet aimed at the clanmate's world.
  useEffect(() => subscribeClanAlarm((call) => {
    onPanel(null);
    setSupportHost({
      planetId: call.hostPlanetId, planetName: call.hostPlanetName,
      ownerName: call.hostName ?? t('clanSupport.alarmClanmate'),
      alarm: { id: call.alarmId, arriveAt: call.arriveAt },
    });
  }), [onPanel, t]);
  /** The commander whose Legacy showcase a tap on their name over a world opened. */
  const [legacyOf, setLegacyOf] = useState<{ playerId: string; name: string } | null>(null);
  /** The active source, kept separate from the focused transfer destination. */
  const [transferOriginId, setTransferOriginId] = useState<string | null>(null);
  const [worldsOpen, setWorldsOpen] = useState(false);
  /**
   * WHETHER THE BOUNDARIES ARE DRAWN AT ALL. Owner instruction, third version.
   *
   * IT WAS A SET OF WORLDS AND IT IS NOW ONE FLAG EACH, and the history is worth
   * the paragraph because both earlier versions were reported as bugs.
   *
   *   1. ONE FLAG FOR THE WHOLE GALAXY, when only the ACTIVE world's radar was
   *      ever drawn. Pressing the telescope hid four shells and pressing the radar
   *      hid one — two adjacent switches with two different reaches.
   *   2. A SET KEYED BY WORLD, which fixed that by making each switch act on the
   *      active world alone. It was consistent and it was not what anybody wanted:
   *      a player who takes the glass off does not mean "off here", they mean off.
   *
   * So the switch is global again, and the thing that made version 1 wrong is
   * fixed at the other end instead — the radar now draws for EVERY world that has
   * one, so both switches cover the same ground. One press, every world.
   *
   * BOTH START OFF. They used to start drawn, on the reasoning that nobody should
   * have to discover the boundaries by finding a switch. The owner's call is the
   * other way: the galaxy is the subject, and the instruments are something you
   * ask for. `SensorToggles` keeps its struck-through glyph precisely so an unlit
   * switch reads as "off", not as "missing".
   *
   * Remember each device's choice across reloads. Both start off only when there
   * is no saved preference; unavailable storage falls back to this visit's state.
   */
  const lesson = useStarterLesson();
  const starterGoal = useStarterGoal();
  const sight = sightLesson(lesson);
  const reveal = useTelescopeReveal(lesson);
  const heldRocks = rocksHeld(lesson);
  // In the lessons that pick a target the camera goes first, and the sheet a breath after (items 20, 21).
  const sheetHeld = useSheetWait(lesson, focus);
  const rockOpen = focus?.kind === 'asteroid' && !sheetHeld;
  useEffect(() => { setRockSheet(rockOpen); return () => { setRockSheet(false); }; }, [rockOpen]);
  // A world, rock or other target open in the focus card: the player is acting on it, and what comes up
  // meanwhile waits for it, the guide's next step and the director's scenes alike (owner phone playtest 2026-11-19).
  const targetOpen = focus !== null && !WATCHING.has(focus.kind);
  useEffect(() => { setTargetSheet(targetOpen); return () => { setTargetSheet(false); }; }, [targetOpen]);
  // The ship's own painting, fetched while the galaxy is up: there when its page opens (owner phone playtest 2026-11-19).
  const shipHull = ship ? vesselHull(ship.id) : null;
  useEffect(() => { if (shipHull) preloadHero(shipHull); }, [shipHull]);
  const [showTelescopeReach, setShowTelescopeReach] = useSensorReach('telescope');
  const [showRadarReach, setShowRadarReach] = useSensorReach('radar');
  const [eventsGuideOpen, setEventsGuideOpen] = useState(false);
  /**
   * THE RADAR SWITCH ONLY EXISTS IF THERE IS A RADAR. Owner instruction.
   *
   * A telescope switch is always meaningful — the naked-eye neighbourhood is free
   * and every commander has one — but a radar circle is hardware, and a control
   * that draws nothing when pressed teaches that the pair is decorative. `detect`
   * is above zero exactly when a world is running a working, Uplink-gated Radar,
   * so this asks the same question the drawing does.
   */
  const hasRadar = sensors.some((post) => post.detect > 0);

  /**
   * Whether the focus rail is expanded. Reset to closed on every new selection —
   * a panel that stayed open as the player swept from world to world would undo
   * the whole point of it opening closed.
   */
  const [detail, setDetail] = useState(false);
  // The first signal ever says what to do with it until its card is opened (owner 2026-12-26).
  const baseSignals = useMemo(() => (nearSignals
    ? { signals: nearSignals.signals, hint: !(detail && focusedSignalId !== null) && nearSignals.signals.some((signal) => signal.status === 'open' && firstSignal(signal.id)) } : undefined),
    [nearSignals, focusedSignalId, detail]);
  const [attacking, setAttacking] = useState(false);
  const [fleetLeft, setFleetLeft] = useState(false);
  // STARTER ONLY (owner playtest 2026-11-06): a probe, fleet or Prospector leaving the ship takes the
  // camera with it. Both reads must have answered first, or what was already out would look new.
  const followed = useRef<Set<string> | null>(null);
  const pendingThreads = pending.data?.pending;
  const miningRuns = mining.statusData?.runs;
  useEffect(() => {
    if (!ship || pendingThreads === undefined || miningRuns === undefined) return;
    const next = followLaunch(followed.current, ownCraft(pendingThreads, miningRuns));
    followed.current = next.seen;
    if (next.focus) { setFocus(next.focus); setDetail(false); }
  }, [ship, pendingThreads, miningRuns]);
  /**
   * Which pirate the commitment sheet is open against. D150.
   *
   * Held by ID rather than by the contact itself because the pirate's roster,
   * deadline and rendezvous keep changing. The list can also shrink when a
   * pirate dies, so the sheet always reads the current server entry.
   */
  const [attackingPirateId, setAttackingPirateId] = useState<string | null>(null);
  /**
   * The caller's own fog-filtered sightings, for the disc tally and the pirate launch
   * sheet. D150. Live (traffic pace) only while that sheet is open.
   */
  const pirateList = usePirates({ live: attackingPirateId !== null });
  /**
   * WHERE THE OPEN SHEET WOULD SEND THE WING IT HAS SELECTED. D155.
   *
   * Lifted out of `LaunchSheet` because the rendezvous is a point in the GALAXY
   * and the sheet is a panel over it — the disc is what has to draw it, and the
   * player is choosing hulls at the moment they need to see where those hulls
   * would go. The sheet reports it and clears it on the way out, so a mark can
   * never outlive the decision it belongs to.
   */
  const [aim, setAim] = useState<{ x: number; y: number; z: number } | null>(null);
  /**
   * Whether the merchant's commitment sheet is open. D156.
   *
   * A boolean rather than an id, because there is exactly one merchant in the
   * galaxy at a time and the sheet is rendered from the LIVE payload — so a window
   * that shuts while the sheet is open takes the sheet with it, which is the honest
   * behaviour for an appointment nobody can extend.
   */
  const [trading, setTrading] = useState(false);
  const [strikingConvoy, setStrikingConvoy] = useState(false);
  const [settlingTargetId, setSettlingTargetId] = useState<string | null>(null);
  const [homeSignal, setHomeSignal] = useState(0);
  /** A system that just came back: the camera goes home and its bay beats (onboarding design §5.3). */
  const [awaken, setAwaken] = useState<{ system: VesselSystem; module?: VesselModule; key: number } | undefined>(undefined);
  /** The galaxy is clear for the director (plan 2026-11-18, Faz 5.1): no page, launch or trade over it. */
  const launchingNow = useLaunchSheet();
  const onAwaken = useCallback((system: VesselSystem, module?: VesselModule) => {
    setAwaken((last) => ({ system, ...(module ? { module } : {}), key: (last?.key ?? 0) + 1 }));
    setHomeSignal((n) => n + 1);
  }, []);
  const [centerSignal, setCenterSignal] = useState(0);
  const reportedLostPlacement = useRef(false);
  useEffect(() => {
    if (
      reportedLostPlacement.current ||
      !(season.error instanceof ApiError) ||
      season.error.code !== 'NO_PLANET'
    ) return;
    reportedLostPlacement.current = true;
    onPlacementLost?.();
  }, [onPlacementLost, season.error]);

  /**
   * THE ONE ENDING, ONCE. D86.
   *
   * The season event invalidates this existing query through `shard:season`; no
   * second result request and no polling loop is introduced. Local storage only
   * remembers that this person closed this season's ceremony — it never stores an
   * outcome. `shownRecap` also prevents repeated effects before storage settles.
   */
  const openSeasonRecap = useCallback(() => {
    onPanel('recap');
  }, [onPanel]);
  /** Where a battle notification lands when its own report cannot be found. */
  const openBattleList = useCallback(() => {
    onPanel('intel', 'battles');
  }, [onPanel]);
  const recapResult = season.data?.result ?? pastResult;
  useSeasonRecapOpening(
    season.data?.result ? season.data.status : pastResult ? 'frozen' : undefined,
    recapResult,
    openSeasonRecap,
  );

  /**
   * FLY HOME WHEN SOMEBODY OUTSIDE ASKS. D56.
   *
   * Skips the very first value so a mount does not count as a request — the rig
   * already frames the opening, and re-triggering it here would fight that with an
   * ease starting from the frame it just set.
   */
  useRequest(goHome, () => {
    setFocus(null);
    setTransferOriginId(null);
    setHomeSignal((n) => n + 1);
  });
  const [viewOpen, setViewOpen] = useState(false);
  /**
   * The context slot's closed cards (B3), kept here because the slot unmounts under every page,
   * and on this device for an event (owner, 2026-09-24: a closed event card came back on every
   * return to the game) — `lib/slotMemory.ts`.
   */
  const [slotDismissed, setSlotDismissed] = useState<ReadonlySet<string>>(() => readDismissed(serverNow()));
  /** The element the scene lends over the active world; the collect bubble is portalled into it. */

  /**
   * THE DISC COMES UP UNDER A COVER, NOT AFTER ONE. Owner decision.
   *
   * Eleven models have to arrive and decode before the galaxy is smooth, and on a
   * phone that is a second or two of a half-built scene: worlds without their
   * instruments, rocks popping in, a stutter as each hull lands. The canvas is
   * mounted and working the whole time this is up — the cover hides the jank
   * rather than delaying the work, which is the point of it being an overlay and
   * not a gate.
   */
  const assets = usePreload(GALAXY_ASSETS);

  /**
   * AND THE COVER STAYS UNTIL THERE IS A GALAXY UNDER IT. Owner decision.
   *
   * It used to come off on `assets.ready && !galaxy.isPending`, and both halves
   * were early. `assets.ready` means the BYTES arrived — the models still have to
   * be parsed, compiled and uploaded, which is the part a phone shows as worlds
   * popping in one at a time. And `galaxy` is one of four payloads the first frame
   * is drawn from: without `planet` there is no home to centre on, without
   * `season` the rocks cannot be placed on their orbits at all, and without
   * `mining` there is no rock field and no wreckage. The disc was uncovered and
   * then visibly assembled itself.
   *
   * So three things now have to be true: the files are in, every first-paint
   * payload has SETTLED, and the canvas has painted a frame with all of it in
   * (`onReady` — see `FirstSceneFrame`).
   *
   * SETTLED, NOT SUCCEEDED. A failed request must open the door: the surfaces
   * below degrade on their own, and a loading screen that outlives the network is
   * a game nobody can reach.
   */
  const [drawn, setDrawn] = useState(false);
  const dataSettled =
    !galaxy.isPending && !planet.isPending && !season.isPending && !mining.isPending;
  // Reached by a jump, the player is on their own world under the flight's last frame: open soon.
  const [byJump] = useState(() => { const landing = currentJump(); return landing?.inGame === true && landing.stage === 'reveal'; });
  const covered = useOpeningCover(assets.ready && dataSettled && drawn, undefined, byJump && assets.ready && dataSettled ? JUMP_OPEN_GRACE_MS : null);
  // A scene waits for the sky: under the opening cover, a sheet or a launch its shots would play to no one.
  const directorLive = !covered && panel === null && !launchingNow && !trading && !mainRowOpen && !targetOpen;
  // The opening cover, or a card, sheet or launch of the player's own: nothing opens over it by itself (plan 2026-11-20 §5.5).
  useAttentionBusy('galaxy', covered || targetOpen || legacyOf !== null || launchingNow || trading || mainRowOpen);
  // A jump's last frame waits over this view until it has drawn whole.
  useEffect(() => { if (!covered) markGameDrawn(); }, [covered]);
  useTellUncovered(covered, onUncovered);
  useEffect(() => { if (drawn && !covered) onSceneReady?.(); }, [drawn, covered, onSceneReady]);


  // The opening cover owns one seven-second deadline from mount.

  /**
   * THE SOONEST THIS WORLD COULD BE ALONGSIDE THE MERCHANT, AND IT IS A BEST CASE.
   *
   * Solved with the FASTEST CARRIER standing here, because a convoy with no hold
   * is not a trade — so the honest upper bound on opportunity is the quickest
   * craft that could actually carry something. The sheet then quotes the exact
   * minute for the wing actually picked, off the same solver, exactly as the
   * pirate rail and its sheet already split the question.
   *
   * `null` says the appointment cannot be kept from here, and the rail writes that
   * refusal out rather than letting the line quietly disappear.
   */
  /*
    THE SOLVE IS PRICED IN MINUTES, SO IT DEPENDS ON THE MINUTE. D166.

    `now` really is needed — the merchant is on a moving orbit and the rendezvous
    it is solved against moves with it — but the memo listed the raw tick, which
    advances every five seconds and can therefore never hit. That ran a scan plus a
    bisection over a three-hour horizon twelve times a minute, on the main thread
    beside the 3D scene, to produce a figure printed in whole minutes.
  */
  const tradeMinute = minuteTick(now);
  const tradeReach = useMemo(() => {
    if (!tradeShip || !planet.data || !season.data) return null;
    const home = planet.data;
    const carriers = MOBILE_HULLS.filter(
      (hull) => (home.fleet[hull] ?? 0) > 0 && transferCargoCapacity({ [hull]: 1 }, UNAIDED.tech) > 0,
    );
    const quickest = carriers.reduce<MobileHullId | null>(
      (best, hull) => (best === null || HULLS[hull].speed > HULLS[best].speed ? hull : best),
      null,
    );
    if (quickest === null) return null;
    const route = planTradeRoute(
      home.planet.position,
      { orbit: tradeShip.orbit, expiresAtMinute: tradeShip.expiresAtMinute },
      (tradeMinute * 60_000 - season.data.startsAt.getTime()) / 60_000,
      { [quickest]: 1 },
      home.fleet,
      home.ground,
      flightModifiers(home),
    );
    return route?.oneWayMinutes ?? null;
  }, [tradeShip, planet.data, season.data, tradeMinute]);

  // The strike sheet's own fleet and clock (convoy 2×, d6b7f46d): only ships that can be sent, from now.
  const convoyAccess = useMemo(
    () => convoyOpportunity(intergalacticConvoy, planet.data, season.data?.startsAt, now),
    [intergalacticConvoy, planet.data, season.data?.startsAt, now],
  );

  const planets = useMemo(() => planetsWithClanPresence(galaxy.data), [galaxy.data]);
  const trialWorlds = useMemo(() => planets.filter(world => world.isOwned && world.intel !== 'UNKNOWN'), [planets]);
  const trialBoostUntil = worlds.find(world => world.planet.id === cosmeticTrial?.planetId)?.planet.productionBoostUntil ?? null;
  const trialStatus = planetSkinStatus(trialBoostUntil, new Date(now));
  const displayPlanets = useMemo(() => applyCosmeticTrial(planets, cosmeticTrial, trialStatus), [planets, cosmeticTrial, trialStatus]);
  useEffect(() => {
    if (cosmeticTrial && (panel !== null || !trialWorlds.some(world => world.id === cosmeticTrial.planetId))) setCosmeticTrial(null);
  }, [panel, cosmeticTrial, trialWorlds]);
  useEffect(() => {
    if (!cosmeticTrial) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setCosmeticTrial(null); };
    window.addEventListener('keydown', escape);
    return () => { window.removeEventListener('keydown', escape); };
  }, [cosmeticTrial]);
  /*
    WHAT A BATTLE REPORT IS HANDED, from a notification or from Intel's list (M4): whether
    the other side is a colony (its loyalty line), the mark it wears, and — in a clan only —
    the door that tells the clan: clan chat, opened with the report's line as a draft.
  */
  const reportDoors: ReportDoors = {
    onFocusMonument: (id) => { onPanel(null); setFocus({ kind: 'monument', id }); setDetail(true); setAttacking(false); },
    onFocusPlanet: (planetId: string) => {
      onPanel(null);
      focusPlanet(planetId);
      setDetail(true);
    },
    colonyOf: (planetId: string) => planets.find((world) => world.id === planetId)?.kind === 'COLONY',
    rivalOf: (planetId: string) => season.data?.rivals.find((mark) => mark.planetId === planetId)?.slot ?? null,
    ...(onOpenChat && clanBadge.data?.membership
      ? { onShare: (line: string) => { onOpenChat('clan', line); } }
      : {}),
  };
  /**
   * CAMERA HOME COMES FROM THE DISC IT MOVES OVER.
   *
   * Multi-world selection made `planet.data` and `galaxy.data` two independently
   * refreshing views of the active world. Using the former to aim at a body drawn
   * from the latter let one stale frame send Home to coordinates with no rendered
   * planet. Resolve the active id inside the exact array the canvas renders.
   */
  const activeWorldPosition = useMemo(
    () => planets.find((world) => world.id === activePlanetId)?.position
      ?? planet.data?.planet.position,
    [activePlanetId, planet.data, planets],
  );
  const miningScene = useMemo(
    () => miningSceneData(mining.fieldData, mining.statusData),
    [mining.fieldData, mining.statusData],
  );
  const asteroids = reveal.rocks ? miningScene.asteroids : NO_ROCKS;
  const runs = miningScene.runs;
  const wrecks = miningScene.debris;
  // The monument payload carries the server-time snapshot used for its flight
  // visibility.  Rebuilding this array on the five-second HUD clock made the
  // 3D fleet tree churn even though no flight data had changed; countdown text
  // is derived from each thread's arrival instant where it is displayed.
  const monumentThreads = useMemo(() => monumentPendingThreads(monumentCatalog.data), [monumentCatalog.data]);
  const threads = useMemo(() => [...pending.data?.pending ?? [], ...monumentThreads], [pending.data, monumentThreads]);
  // The radar's lesson flies a staged contact of this client's own (owner phone playtest 2026-11-18, item 28).
  const lessonContact = useRadarLessonContact(sensors[0]);
  const contacts = useMemo(() => {
    const live = reveal.fleets ? traffic.data?.contacts ?? NO_CONTACTS : NO_CONTACTS;
    return lessonContact ? [...live, lessonContact] : live;
  }, [reveal.fleets, traffic.data, lessonContact]);
  // In the radar's lesson the small sphere that sees opens alone, then the large one that hears comes on round it.
  const playing = useDirector();
  const radarLesson = playing?.scene.id === RADAR_LESSON_SCENE ? playing.beat.id : null;
  /* The corner lists pirates the Telescope has identified, including remembered ones.
     Radar-only returns stay anonymous on the disc and outside this named tally. */
  const knownPirates = useMemo(() => knownPirateContacts(contacts), [contacts]);
  // The target list's flight times move by the minute, not by the HUD's five-second clock.
  const minuteNow = season.data ? Math.floor((now - season.data.startsAt.getTime()) / 60_000) : 0;

  /** THE FIRST SESSION, DIRECTED (plan 2026-11-18 §5): the ship's changes become scenes on the galaxy. */
  const starterRock = useMemo(() => (ship && asteroids.length > 0 ? nearestRock(asteroids, activeWorldPosition, minuteNow) : null),
    [ship, asteroids, activeWorldPosition, minuteNow]);
  const awakenBay = useCallback((system: VesselSystem, module?: VesselModule) => { setAwaken((last) => ({ system, ...(module ? { module } : {}), key: (last?.key ?? 0) + 1 })); }, []);
  const welding = useMemo(() => (ship ? weldingBays(ship.queue, now) : []), [ship, now]);
  const starterProbing = (pendingThreads ?? []).some(thread => thread.kind === 'probe');
  const starterProbed = useMemo(() => {
    const latest = (intel.data?.probeReports ?? []).reduce<{ targetPlanetId: string; targetName: string; at: Date } | null>((last, report) => (!last || report.at > last.at ? report : last), null);
    return ship && latest ? { id: latest.targetPlanetId, name: latest.targetName } : null;
  }, [ship, intel.data?.probeReports]);
  const shownLook = useStarterScenes({
    ship, shipOpen: panel === 'planet', onCloseShip: () => { onPanel(null); }, nearestRockId: starterRock ?? null,
    probing: starterProbing, probeTarget: starterProbed, onAwaken: awakenBay,
  });
  const findableTargets = useMemo<GalaxyTarget[]>(() => [
      ...monumentFinderTargets(galaxy.data?.monuments ?? [], t),
      ...outpostFinderTargets(planets, t),
      ...asteroids.map((rock, index) => ({
        kind: 'asteroid' as const,
        id: rock.id,
        label: `${t('focus.run.targetRock', { level: rock.level })} #${String(index + 1)}`,
        // Ore, crystal share and the Prospector's real flight: the comparison takes no taps (player test D-05).
        detail: rockLine(rock, rockReachMinutes(activeWorldPosition, mining.statusData?.craftSpeed ?? 0, rock, minuteNow)),
      })),
      ...knownPirates.map((contact) => {
        const pirate = pirateList.data?.pirates.find((candidate) => candidate.id === contact.id);
        const name = pirate ? pirateTargetName(pirate) : null;
        return {
          kind: 'contact' as const,
          id: contact.id,
          label: name?.key === 'pirate.name'
            ? t(name.key, { level: name.level, callsign: name.callsign })
            : t('focus.contact.titlePirate'),
          detail: pirate
            ? t('galaxy.targetMinutes', { count: Math.ceil(pirate.expiresInMinutes) })
            : contact.level === undefined ? '' : t('pirate.eyebrow', { level: contact.level }),
        };
      }),
      ...wrecks.map((field) => ({
        kind: 'debris' as const,
        id: field.id,
        label: field.planetId === null
          ? t('focus.debris.titleUnknown')
          : t('focus.debris.titleOver', { planet: planets.find((world) => world.id === field.planetId)?.name ?? '' }),
        detail: t('galaxy.targetResources', { amount: compact(field.alloy + field.crystal + field.deuterium) }),
      })),
    ], [galaxy.data?.monuments, season.data?.monumentHonorees, asteroids, knownPirates, pirateList.data?.pirates, planets, t, wrecks,
      activeWorldPosition, mining.statusData?.craftSpeed, minuteNow]);
  const interceptions = useMemo(() => traffic.data?.interceptions ?? [], [traffic.data]);
  const interceptionImpacts = useMemo(
    () => traffic.data?.interceptionImpacts ?? [],
    [traffic.data],
  );
  const controlledPlanetIds = useMemo(
    () => new Set(planets.filter((world) => world.isOwned).map((world) => world.id)),
    [planets],
  );

  /**
   * An interceptor is not a pending mission: it lives for eight seconds in the
   * participant/Telescope traffic projection. Focus a newly appearing one only
   * when its defended target is one of this commander's worlds. That includes a
   * colony without changing the active management world, and excludes the enemy
   * battery that happens to destroy this commander's outgoing Death Star.
   */
  const seenOwnInterceptions = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (traffic.data === undefined || galaxy.data === undefined) return;
    const result = reconcileOwnInterceptions(
      seenOwnInterceptions.current,
      interceptions,
      controlledPlanetIds,
      serverNow(),
    );
    seenOwnInterceptions.current = result.seen;
    if (!result.focus) return;
    setFocus(result.focus);
    setTransferOriginId(null);
    setDetail(false);
    setAttacking(false);
  }, [controlledPlanetIds, galaxy.data, interceptions, traffic.data]);

  /**
   * If the short launch scene was missed, centre the defending commander on the
   * collision when its public effect arrives. Attackers and witnesses retain
   * their camera. The distinct collision focus also closes the race where launch
   * focus was recorded but its short traffic row vanished before the rig read it.
   */
  const seenOwnInterceptionImpacts = useRef<ReadonlySet<string> | null>(null);
  useEffect(() => {
    if (traffic.data === undefined) return;
    const result = reconcileOwnInterceptionImpacts(
      seenOwnInterceptionImpacts.current,
      interceptionImpacts,
    );
    seenOwnInterceptionImpacts.current = result.seen;
    if (!result.focus) return;
    setFocus(result.focus);
    setTransferOriginId(null);
    setDetail(false);
    setAttacking(false);
  }, [interceptionImpacts, traffic.data]);

  /** Academy: a camera move the lesson asked for, with no rail behind it. */
  const handledCoachFocus = useRef<number | null>(null);
  useEffect(() => {
    if (!drawn || !coachFocus) return;
    if (handledCoachFocus.current === coachFocus.request && focusIdentity(focus) === focusIdentity(coachFocus.focus)) return;
    handledCoachFocus.current = coachFocus.request;
    setFocus(coachFocus.focus);
    setTransferOriginId(null);
    setDetail(false);
    setAttacking(false);
  }, [coachFocus, drawn, focus]);

  const handledCraftFocusRequest = useRef<number | null>(null);
  useEffect(() => {
    if (
      !craftFocusRequest
      || handledCraftFocusRequest.current === craftFocusRequest.request
    ) return;
    const requested = craftFocusRequest.focus;
    /*
      THE CRAFT HAS TO STILL BE THERE. Three kinds now: a mining run, one of your
      own threads, and — since the inbound warning became pressable — a public
      contact on the disc, which is exactly the state a tap on a foreign fleet
      produces. D163.
    */
    const exists = requested.kind === 'monument' ? (galaxy.data?.monuments ?? []).some((row) => row.id === requested.id)
      : requested.kind === 'asteroid' ? asteroids.some((a) => a.id === requested.id)
      : requested.kind === 'run'
        ? runs.some((run) => run.id === requested.id && run.status !== 'done')
        : requested.kind === 'contact'
          ? contacts.some((c) => c.id === requested.id)
          : threads.some((thread, index) => threadKey(thread, index) === requested.key && thread.path);
    if (!exists) return;
    handledCraftFocusRequest.current = craftFocusRequest.request;
    setFocus(requested);
    setTransferOriginId(null);
    setDetail(requested.kind === 'monument' || requested.kind === 'asteroid');
    setAttacking(false);
  }, [craftFocusRequest, runs, threads, contacts, asteroids, galaxy.data?.monuments]);

  /**
   * EVERY PROP THE DISC TAKES IS STABLE. D53.
   *
   * This component holds a clock, so it re-renders on a timer whether or not
   * anything about the galaxy has changed. That is meant to be free — React
   * reconciles, nothing below it sees a changed prop, nothing is rebuilt.
   *
   * `contacts` is memoised for the same reason rather than because it churns —
   * React Query's structural sharing keeps it stable while the payload is
   * unchanged, but only while `traffic.data` is DEFINED; the `?? []` fallback
   * before the first fetch was a fresh array each time.
   */
  const onReady = useCallback(() => {
    setDrawn(true);
  }, []);
  const onFocus = useCallback(
    (next: Focus | null) => {
      // The radar lesson's craft is only shown: there is nothing behind it to open.
      if (next?.kind === 'contact' && next.id === RADAR_LESSON_CONTACT) return;
      setCosmeticTrial(null);
      if (next) haptic('tap');
      const ownedId = next?.kind === 'planet' ? controlledWorldId(planets, next.id) : null;
      const decision = focusTapDecision(focus, next, ownedId);
      if (decision.kind === 'manage') {
        selectPlanet(decision.planetId);
        setFocus(null);
        setTransferOriginId(null);
        setDetail(false);
        setAttacking(false);
        onPanel('planet');
        onFocused?.(next);
        return;
      }
      setTransferOriginId(planetFocusSelection(activePlanetId, ownedId).transferOriginId);
      if (decision.detail) setCenterSignal(signal => signal + 1);
      setFocus(decision.focus);
      setDetail(decision.detail);
      setAttacking(false);
      onFocused?.(next);
    },
    [activePlanetId, focus, onFocused, onPanel, planets, selectPlanet],
  );
  const focusPlanet = useCallback(
    (planetId: string, intent: 'focus' | 'select' = 'focus') => {
      const target = planets.find((candidate) => candidate.id === planetId);
      if (!target) return;
      game?.toGalaxy();
      const next: Focus = { kind: 'planet', id: planetId };
      const ownedId = controlledWorldId(planets, planetId);
      const selection = planetFocusSelection(activePlanetId, ownedId, intent);
      setTransferOriginId(selection.transferOriginId);
      if (selection.activePlanetId !== null && selection.activePlanetId !== activePlanetId) {
        selectPlanet(selection.activePlanetId);
      }
      setFocus(next);
      setDetail(false);
      setAttacking(false);
      onFocused?.(next);
    },
    [activePlanetId, game, onFocused, planets, selectPlanet],
  );
  const handledFocusRequest = useRef<number | null>(null);
  useEffect(() => {
    if (!focusRequest || handledFocusRequest.current === focusRequest.request) return;
    if (!planets.some((candidate) => candidate.id === focusRequest.planetId)) return;
    handledFocusRequest.current = focusRequest.request;
    focusPlanet(focusRequest.planetId, focusRequest.select === true ? 'select' : 'focus');
    if (focusRequest.dossier) setDetail(true);
  }, [focusPlanet, focusRequest, planets]);

  /**
   * REFETCH THE MOMENT ANYTHING LANDS.
   *
   * Every list here draws its craft by interpolating between two timestamps, and
   * that interpolation clamps — so a craft whose list has gone stale does not turn
   * for home or disappear, it sits on its target. See `useArrivals`; the instants
   * are gathered here because this is the one place that holds all four lists.
   *
   * A mining run's next event is its arrival on the way out and its landing on the
   * way back, so both are offered and the hook takes whichever is sooner.
   */
  useArrivals(
    useMemo(
      () => [
        planet.data?.vacationUntil,
        ...threads.map((t) => t.arriveAt),
        /**
         * AND THE INSTANT THE BATTLE IS ACTUALLY SETTLED. D44, D45.
         *
         * A raid reaches its target at `arriveAt` and is decided ten seconds
         * later, and only `arriveAt` was offered here. So the one refetch an
         * attacker got landed while the mission was still in flight and nothing
         * had happened yet: the strip still counted a fleet that was over its
         * target, the report did not exist, and the next refresh was whenever a
         * poll or a focus event came along. The player watched the bombardment
         * play out and the interface never acknowledged it.
         *
         * A return leg lands at `arriveAt` with no window at all, and a probe has
         * none either — only an outbound fleet is going to fight.
         */
        ...threads
          .filter((t) => t.kind === 'fleet' && t.leg === 'outbound')
          .map((t) => new Date(engagementEndsAt(t.arriveAt.getTime()))),
        ...runs.map((r) => (r.status === 'returning' ? r.homeAt : r.arriveAt)),
        /**
         * AND SOMEBODY ELSE'S BATTLE, WHICH IS NOW EVERYBODY'S. D52.
         *
         * A bystander has no pending thread of their own, so nothing here was ever
         * armed for a raid they are only WATCHING — their traffic list arrived on a
         * poll, which was that many seconds of a squadron hanging over a world with
         * its volley finished. Both edges are offered: the landing, so the
         * bombardment starts on the instant, and the settlement, so the wreck of it
         * clears the moment the server says so.
         *
         * These stay in the FULL refresh while a contact's plain window end does
         * not (D72): a battle resolving really does move the planet, the reports
         * and the debris on `mining`, where a bearing window expiring moves only
         * `traffic`.
         */
        ...(traffic.data?.contacts ?? []).flatMap((c) =>
          c.engagement ? [c.engagement.arriveAt, c.engagement.endsAt] : [],
        ),
      ],
      [threads, runs, traffic.data, planet.data?.vacationUntil],
    ),
  );

  const pirateTarget = focus?.kind === 'pirateFleet' ? pirateFleets?.find((fleet) => fleet.id === focus.id) : undefined;
  const selected = focus?.kind === 'planet' ? planets.find((p) => p.id === focus.id) : undefined;
  const selectedClanId = selected?.clan?.id;
  const clanTarget = clanTargetDecision({
    leader: clanBadge.data?.membership?.role === 'LEADER',
    available: clanWar.data?.available === true,
    realForeignPlayer: selected?.controller?.kind === 'PLAYER'
      && selected.intel !== 'UNKNOWN' && selected.isOwned !== true,
    sameClan: selectedClanId !== undefined
      && selectedClanId === clanBadge.data?.membership?.clanId,
    operationOpen: clanWar.data?.operation != null
      && clanWar.data.operation.status !== 'COMPLETED',
    seasonEndsAt: season.data?.endsAt ?? null,
    now,
  });
  const transferOrigin = transferOriginId === null
    ? undefined
    : worlds.find((world) => world.planet.id === transferOriginId);
  const focusedPlanet = selected?.isOwned && transferOrigin ? transferOrigin : planet.data;
  const showPlanetFocus = selected
    ? planetFocusRailVisible(selected.isOwned === true, transferOriginId)
    : false;
  /** Something on the disc has the screen (B3): the context slot yields, the event chips step aside. */
  const focusGone = selectionGone(focus, {
    runs: runs.map(run => run.id),
    threads: threads.map((thread, index) => threadKey(thread, index)),
    contacts: (traffic.data?.contacts ?? []).filter(contact => contact.effectOnly !== true).map(contact => contact.id),
  });
  const slotSelected = showPlanetFocus || (focus !== null && !focusGone && !(focus.kind === 'planet' && focus.id === activePlanetId));
  const hudTourActive = hudStage >= 0 && hudStage < 4 && panel === null && !slotSelected;
  const showOnboarding = !ship && scenario !== null && isScenarioActive(scenario.step)
    && !(scenario.step === 'LANDING' && arrivalPending !== null);
  const settlementInFlight = selected !== undefined && threads.some((thread) =>
    thread.kind === 'settlement'
    && thread.leg === 'outbound'
    && thread.targetPlanetId === selected.id);

  const close = (): void => {
    setFocus(null);
    onFocused?.(null);
    setTransferOriginId(null);
    setDetail(false);
    setAttacking(false);
    setTrading(false);
    setStrikingConvoy(false);
    setSettlingTargetId(null);
  };
  useBaseFocus(focusIdentity(focus), close);
  // The guide puts the report's card away with this same close (owner 2026-11-18, item 12).
  useEffect(() => lendFocusClose(close));

  // The shell's requests, answered once each (`useRequest`): see `homeRequest`.
  /** K6: the Base's pages (Planet | Moon | Research | Ship), one switch apart. */
  const openBase = (view: BaseView): void => {
    setResearchFocus(null);
    onPanel(view === 'world' ? 'planet' : view === 'moon' ? 'moon' : view === 'ship' ? 'ship' : 'research');
  };
  const moonsAvailable = season.data?.features?.moons === true;
  const arenaAvailable = onEnterArena !== undefined;
  const commanderShip = useCommanderShip(arenaAvailable || baseGame);
  const park = parkedShip(commanderShip.data, Date.now());
  const homeward = homewardShip(commanderShip.data, Date.now());

  // Private owner-only 3D VFX queues for Moon Gate warps & Gözcü scans (never shared with other players).
  const [moonWarps, setMoonWarps] = useState<readonly MoonGateWarpEvent[]>([]);
  const [moonScans, setMoonScans] = useState<readonly MoonScanFxEvent[]>([]);
  const triggerMoonWarp = useCallback((fromPlanetId: string, toPlanetId: string, jumped: Fleet) => {
    const id = `warp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const rarity = galaxy.data?.moons?.rarity[fromPlanetId] ?? planet.data?.moon?.rarity ?? 'COMMON';
    const event: MoonGateWarpEvent = {
      id,
      fromPlanetId,
      toPlanetId,
      startedAtMs: serverNow(),
      shipCount: fleetCount(jumped),
      rarity,
    };
    setMoonWarps((prev) => [...prev, event]);
    window.setTimeout(() => {
      setMoonWarps((prev) => prev.filter((item) => item.id !== id));
    }, MOON_WARP_DURATION_MS + 400);
  }, [galaxy.data?.moons?.rarity, planet.data?.moon?.rarity]);

  const triggerMoonScan = useCallback((
    fromPlanetId: string,
    targetPlanetId: string,
    pierced: boolean,
    routes?: readonly MoonScanRouteFx[],
  ) => {
    const id = `scan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const event: MoonScanFxEvent = {
      id,
      fromPlanetId,
      targetPlanetId,
      startedAtMs: serverNow(),
      pierced,
      ...(routes && routes.length > 0 ? { routes } : {}),
    };
    setMoonScans((prev) => [...prev, event]);
    window.setTimeout(() => {
      setMoonScans((prev) => prev.filter((item) => item.id !== id));
    }, MOON_SCAN_DURATION_MS + 400);
  }, []);

  const moonHops = useMemo<readonly MoonHopFxItem[]>(() => {
    const allOwned = planet.data ? [planet.data, ...worlds] : worlds;
    const seen = new Set<string>();
    const out: MoonHopFxItem[] = [];
    for (const w of allOwned) {
      const moves = w.moon?.moves;
      if (!moves || moves.length === 0) continue;
      for (const mv of moves) {
        if (seen.has(mv.id)) continue;
        if (mv.kind === 'HOP_UP' || mv.kind === 'HOP_DOWN') {
          seen.add(mv.id);
          out.push({
            id: mv.id,
            planetId: w.planet.id,
            direction: mv.kind === 'HOP_UP' ? 'UP' : 'DOWN',
            arriveAtMs: mv.arriveAt.getTime(),
          });
        }
      }
    }
    return out;
  }, [planet.data, worlds]);

  const moonBuildPlanetIds = useMemo<readonly string[]>(() => {
    const allOwned = planet.data ? [planet.data, ...worlds] : worlds;
    const ids = new Set<string>();
    for (const w of allOwned) {
      if (w.queues?.CONSTRUCTION.some((q) => q.kind === 'MOON')) {
        ids.add(w.planet.id);
      }
    }
    return [...ids];
  }, [planet.data, worlds]);

  const tryCosmetic = (cosmeticId: CosmeticId): void => {
    const item = cosmeticById(cosmeticId);
    if (item?.category !== 'PLANET' && item?.category !== 'RING') return;
    const target = trialWorlds.find(world => world.id === activePlanetId) ?? trialWorlds[0];
    if (!target) return;
    close();
    onPanel(null);
    focusPlanet(target.id);
    setCenterSignal(n => n + 1);
    setShopSelection(cosmeticId);
    setCosmeticTrial({ planetId: target.id, cosmeticId, enabled: true });
  };

  /** The first probe's target: the closest ship that is not yours (onboarding design §5.2). */
  /** A reward goal's Go (plan 2026-11-06 §7.1 R6): the map for an act, the world's own row for a building. */
  const goToReward = (gate: RewardGate): void => {
    if (gate.kind === 'intel') { onPanel('intel'); return; }
    if (gate.kind === 'hangar') { onPanel('ship'); return; }
    if (gate.kind === 'build') { setRequestedPlanetGroup(gate.group); setRequestedItem(gate.item); onPanel('planet'); return; }
    onPanel(null);
    game?.toGalaxy();
    if (gate.kind === 'galaxy') return;
    if (gate.kind === 'probe') {
      const id = probeTarget(planets, activeWorldPosition);
      if (id) focusPlanet(id);
    } else if (gate.kind === 'mine') {
      const minutes = season.data ? (now - season.data.startsAt.getTime()) / 60_000 : 0;
      const id = nearestRock(asteroids, activeWorldPosition, minutes);
      if (id) { setFocus({ kind: 'asteroid', id }); setDetail(true); }
    } else if (gate.kind === 'salvage') {
      const id = freshestWreck(wrecks);
      if (id) { setFocus({ kind: 'debris', id }); setDetail(true); }
    } else {
      const prey = nearestPirate(pirateList.data?.pirates);
      if (prey) setFocus({ kind: 'contact', id: prey.id });
    }
  };
  const focusNeighbour = (): void => {
    const id = nearestShip(planets, activePlanetId ?? '', activeWorldPosition);
    if (id) focusPlanet(id);
  };
  const focusRock = (): void => {
    const minutes = season.data ? (now - season.data.startsAt.getTime()) / 60_000 : 0;
    const id = nearestRock(asteroids, activeWorldPosition, minutes);
    if (id) { setFocus({ kind: 'asteroid', id }); setDetail(true); }
  };
  /** A lock's "Show" for an event: the ship's page steps aside for the galaxy, at the place it is done. */
  const goDo = (fact: VesselFact): void => {
    onPanel(null);
    if (fact === 'FIRST_MINING_SENT' || fact === 'FIRST_MINING_RETURN') focusRock();
    else if (fact === 'FIRST_PROBE_REPORT') focusNeighbour();
  };
  /** Home, the disc's old mark (D163): clear the focus, focus the active world, raise the home signal. */
  const flyHome = (): void => {
    if (activePlanetId === null) return;
    close();
    focusPlanet(activePlanetId);
    setHomeSignal((n) => n + 1);
  };
  /** The Home chip (owner 2026-11-17): frames the active world; pressed again, steps to your next world. */
  const homeKey = (): void => {
    const target = homeKeyTarget(focus, activePlanetId, worlds.map((world) => world.planet.id).filter((id) => planets.some((planet) => planet.id === id)));
    if (!target?.next) { flyHome(); return; }
    close();
    focusPlanet(target.planetId, 'select');
    setHomeSignal((n) => n + 1);
  };
  useRequest(homeRequest, flyHome);
  useRequest(worldsRequest, () => { setWorldsOpen(true); });
  useRequest(centerRequest, () => {
    if (focus === null) flyHome();
    else setCenterSignal((n) => n + 1);
  });
  useRequest(clearRequest, () => { if (focus !== null) close(); });

  /**
   * CHAT'S BUTTON, LOW ON THE RIGHT (owner, 2026-09-24): back where it was, above the dock,
   * where a thumb reaches it — people chat live, and it keeps them coming back. It rides the
   * context slot's corner so it stands above a card and never under one.
   */
  const chatButton = showGuidance && showChat && gate.open('chat') && hudStage >= 3
    ? <div data-hud-tour="dock"><ChatDoor onOpen={() => { onPanel('chat'); }} /></div>
    : null;
  /**
   * THE BELL, LEFT OF THE CHAT (owner, 2026-11-14): "Zil butonunu galaksi ekranında sağ
   * alttaki chat butonunun soluna taşısak". The strip above the top bar went and the menu took
   * the bell's place; the two ride together wherever the chat stood, and the bell stands
   * alone on a ship whose chat has not opened yet. Only the shell holds the bell's sheet.
   */
  const bellButton = onOpenBell ? <SignalBell {...bellState(bell.data?.notifications ?? [], now)} onOpen={onOpenBell} /> : null;
  /* H1 (owner 2026-11-16): off a ship the bell joins the galaxy's tools on the right; aboard, it keeps the corner. */
  const cornerBell = ship ? bellButton : null;
  const cornerButtons = cornerBell || chatButton
    ? <div data-corner-buttons="" className="pointer-events-auto flex items-center gap-2">{cornerBell}{chatButton}</div>
    : null;
  /** Daily activity and the galaxy's objects (top right). */
  // The online count is hidden for now (owner 2026-11-16, H1): the finds lead the corner.
  const galaxyReadout = {
    counts: {
      worlds: planets.length,
      fleetsAway: windowsOpen(planets),
      rocks: asteroids.length,
      pirates: knownPirates.length,
      wrecks: wrecks.length,
      monuments: galaxy.data?.monuments?.length ?? 0,
      ...(ship ? { ships: planets.filter(world => world.body === 'VESSEL').length, outposts: planets.filter(world => world.body === 'OUTPOST').length } : {}),
    },
  };
  /** A fleet of yours over its target is called here (v2 H1). */
  const called = game ? orbitCall(game.raids) : null;
  const fought = game?.fought ?? null;
  const attacksAlone = fleetAttacksAlone(useV2Base(game !== null).data?.doc ?? {});
  const raids = game?.raids;
  /** Your raids whose battle is on: their fleets wear the attack sign over the base (owner 2026-12-24). */
  const fighting = useMemo(() => new Set((raids ?? []).filter((r) => r.role === 'ATTACKER' && r.status === 'ACTIVE').map((r) => r.missionId)), [raids]);
  const calledIndex = threads.findIndex((thread) => thread.id === called?.missionId);
  const lookAtCalled = () => {
    const index = calledIndex;
    const thread = threads[index];
    if (!thread) return;
    setFocus({ kind: 'thread', key: threadKey(thread, index) });
    setDetail(true);
  };
  /** The context slot draws at the foot while the season is live and no page is open. */
  const slotShown = showGuidance && Boolean(planet.data) && panel === null && !cosmeticTrial && season.data?.status === 'live' && !ship;
  // A raid's result ends the watch of a flight, so the result is seen where the flight was (F4f).
  const outcome = useOutpostOutcome();
  const landed = outcome.current?.id;
  const following = focus?.kind === 'thread';
  const ended = useRef<string | null>(null);
  useEffect(() => {
    if (!landed || ended.current === landed) return;
    ended.current = landed;
    if (following) close();
  }, [landed, following, close]);
  const bottom = bottomSurface({ page: panel !== null, selected: slotSelected, destination: mainRowOpen || universeOpen, starter: ship !== undefined, context: slotShown });

  const toggle = (): void => {
    setDetail((open) => !open);
  };

  /**
   * THE WAY BACK TO THE MENU, for the surfaces the menu is the only door onto.
   *
   * Owner report: *"yanlış bir buton'a tıklayınca geri dönme yok direk
   * kapatılıyor"*. A menu tile REPLACES the menu, so closing what it opened landed
   * the reader on the disc — the price of one mis-tap was the header control plus
   * finding your place in the list again.
   *
   * `returnsToMenu` decides, so the set is a rule with a test rather than six
   * hand-written props that a seventh sheet can quietly disagree with. Spread
   * rather than passed, because a sheet with nowhere to go back to must not draw
   * the arrow at all.
   */
  const menuBack = returnsToMenu(panel) ? { onBack: () => { onPanel('menu'); } } : {};

  /** The ship's next step: the starter foot's line, and over a followed flight's card while the craft flies. */
  const nextStep = ship
    ? (ship.unlockToAnnounce
      ? <UnlockMoment vessel={ship} overGalaxy onAwaken={onAwaken} onTry={(feature) => {
          if (feature === 'intel') focusNeighbour();
          // The drive's card shows where the jump is: the ship, at its drive (owner phone playtest 2026-11-18, item 13).
          if (feature === 'migration') { setRequestedItem(JUMP_ITEM); onPanel('planet'); }
        }} />
      : <ObjectiveLine
          vessel={ship}
          fetchedAt={planet.dataUpdatedAt}
          onOpenShip={() => { onPanel('planet'); }}
          onFocusNeighbour={focusNeighbour}
          onFocusOutpost={id => { focusPlanet(id); }}
          onOpenReports={() => { onPanel('intel', 'probes'); }}
          hunt={huntStage(galaxy.data?.planets ?? [], intel.data?.probeReports ?? [], pending.data?.pending ?? [])}
          onFocusRock={focusRock}
          probing={(pending.data?.pending ?? []).some((thread) => thread.kind === 'probe')}
          mining={(mining.statusData?.runs ?? []).some((run) => run.status !== 'done')}
          // Only once the map has loaded: an unread map is not an empty galaxy.
          alone={galaxy.data !== undefined && !hasOtherShip(galaxy.data.planets, ship.id)}
        />)
    : null;

  return (
    <SeasonLockProvider locked={season.data?.status === 'frozen'} vacation={Boolean(planet.data?.vacationUntil && planet.data.vacationUntil.getTime() > now)}>
    {/* The galaxy runs under the shell's top bar as under its dock, so the bar's cut corners show space, not a flat band (owner 2026-12-08). */}
    <div data-galaxy-view="" className="absolute inset-x-0 bottom-0 top-[calc(-1*var(--v2-top-h,0px))] overflow-hidden">
      <GalaxyCanvas
        cargoRocket={baseApplies(season.data?.rulesetVersion ?? 0)}
        fighting={fighting}
        universe={{ view: universe, open: universeOpen, onLimit: reachUniverseLimit, onOpen: openUniverse, onClose: closeUniverse }}
        watched={watched}
        {...(ship && jump?.inGame && jump.stage === 'flight' && jump.world ? { flight: { jump, world: jump.world } } : {})}
        {...(ship ? { starter: { hull: vesselHull(ship.id), progress: { modules: ship.modules, facts: ship.facts }, galaxyOrdinal: ship.galaxy.ordinal, mainSky, landmarks: { monuments: mainSkyAnswer?.monuments ?? NO_LANDMARKS, clouds: mainSkyAnswer?.clouds ?? NO_CLOUDS }, beams, onMainGalaxy: () => { setMainRowOpen(true); }, onOpen: () => { onFocus({ kind: 'planet', id: ship.id }); }, awaken, directorLive, working: welding, look: shownLook } } : {})}
        cosmeticAppearance={{ engineId: cosmetics.data?.equipment?.ENGINE,
          probeId: cosmetics.data?.equipment?.PROBE, flagId: cosmetics.data?.clanFlagId ?? undefined,
          shipSkins: cosmetics.data?.equipment?.SHIP }}
        planets={displayPlanets}
        moons={galaxy.data?.moons}
        moonWarps={moonWarps}
        onSelectMoon={(planetId) => {
          if (onBase) return;
          const mine = new Set(galaxy.data?.you.planetIds ?? [galaxy.data?.you.planetId]);
          if (mine.has(planetId)) {
            if (planetId !== activePlanetId) selectPlanet(planetId);
            focusPlanet(planetId);
            onPanel('moon');
            return;
          }
          onFocus({ kind: 'planet', id: planetId });
        }}
        moonScans={moonScans}
        moonHops={moonHops}
        moonBuildPlanetIds={moonBuildPlanetIds}
        focusDistanceOverride={moonWarps.length > 0 ? 15.5 : moonScans.length > 0 ? 11.5 : undefined}
        unknownSignals={signalData?.signals}
        baseSignals={baseSignals}
        pirateFleets={pirateFleets}
        furnaceOverload={furnaceOverload}
        clanAlarms={clanAlarms}
        unknownSignalRadar={focusedSignalId ? personalSignals.data?.radar ?? undefined : undefined}
        inspectionPlanetId={cosmeticTrial?.planetId ?? (coachFocus?.inspect && coachFocus.focus.kind === 'planet' ? coachFocus.focus.id : undefined)}
        pending={threads}
        contacts={contacts}
        interceptions={interceptions}
        interceptionImpacts={interceptionImpacts}
        asteroids={asteroids}
        runs={runs}

        wrecks={wrecks}
        meteorShower={meteorShower}
        tradeShip={tradeShip}
        intergalacticConvoy={intergalacticConvoy}
        sensors={sensors}
        cores={cores}
        {...(probeShots ? { probeShots } : {})}
        {...(galaxy.data?.radiation ? { radiation: galaxy.data.radiation } : {})}
        {...(galaxy.data?.hpRadiation ? { hpRadiation: galaxy.data.hpRadiation } : {})}
        {...(galaxy.data?.monuments ? { monuments: galaxy.data.monuments } : {})}
        showTelescopeReach={!baseGame && (showTelescopeReach || sight === 'telescope' || radarLesson !== null)}
        showRadarReach={radarLesson === null ? showRadarReach : radarLessonShowsRadar(radarLesson)}
        {...(activeWorldPosition ? { homePosition: activeWorldPosition } : { homePosition: undefined })}
        activePlanetId={activePlanetId}
        aegisLevel={planet.data?.instruments.AEGIS ?? 0}
        parkedShip={park}
        homewardShip={homeward}
        onOpenShip={() => {
          if (onBase) return;
          if (game) game.openBase();
          else onPanel('ship');
        }}
        onOpenCommander={(node) => {
          if (onBase) return;
          if (node.controllerPlayerId !== undefined) setLegacyOf({ playerId: node.controllerPlayerId, name: node.owner });
        }}
        {...(season.data ? { seasonStart: season.data.startsAt } : { seasonStart: undefined })}
        rivals={season.data?.rivals ?? []}
        focus={focus}
        onReady={onReady}
        openingDataReady={dataSettled}
        openingCovered={covered}
        onFocus={(target) => {
          if (onBase) return;
          if (heldRocks && target?.kind === 'asteroid') haptic('warn');
          else onFocus(target);
        }}
        homeSignal={homeSignal}
        centerSignal={centerSignal}
        openingHome={openingHome}
        aim={aim}
        coachTap={coachTap}
        openWide={openWide ?? false}
        {...(wideDistance !== undefined ? { wideDistance } : {})}
        {...(frameTelescope || sight !== null ? { sightRadius: Math.max(0, ...sensors.map((post) => post.identify)) / VIEW.scale } : {})}
        {...(allowFocus ? { allowFocus } : {})}
      />

      {/*
        ── ONE THING PER CORNER (K1). ──────────────────────────────────────────

        The disc's caption, the sensor switches, the four marks (`DiscControls`) and
        the chat and chronicle launchers all left this layer with the v2 shell: the
        dock carries Base, Fleet, Intel and Clan (and Galaxy pressed again flies
        home), the bell carries chat and the chronicle, the world mark opens the
        Worlds sheet, and the caption and switches sit in the View sheet behind the
        one chip at top right, which the Academy hides with the sensor switches
        until its Telescope exercise (`data-sensor-toggles`).
      */}
      <div data-galaxy-top-corners="" style={{ paddingTop: 'calc(var(--v2-top-h, 0px) + var(--v2-float-h, 0px))' }} className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between px-[var(--gk-gutter)] pb-2" {...(onBase ? { 'data-on-base': game.handsOn ? 'busy' : '' } : {})}>
        {/* Under the status column the top bar's float hangs on the left (H1): the events stack below it. */}
        <div data-hud-tour="status" style={{ marginTop: 'calc(var(--v2-badges-h, 0px) + 2px)' }} className="gk-hudcol pointer-events-none flex min-w-0 flex-col items-start gap-1">
          {baseGame && <BaseSignalChip data={nearSignals} onDetected={signalDetected}
            onFocus={(id) => { onPanel(null); onFocus({ kind: 'unknownSignal', id }); }} />}
          {baseGame && pirateFleets && activeWorldPosition && <PirateFleetChip fleets={pirateFleets} from={activeWorldPosition}
            focusedId={focus?.kind === 'pirateFleet' ? focus.id : null}
            onFocus={(id) => { onPanel(null); onFocus({ kind: 'pirateFleet', id }); }} />}
          <UnknownSignalHud data={signalData} planet={planet.data} worlds={worlds}
            focusedId={focus?.kind === 'unknownSignal' ? focus.id : null}
            busy={signalActions.send.isPending || signalActions.recall.isPending}
            error={signalActions.send.error ? describe(signalActions.send.error) : signalActions.recall.error ? describe(signalActions.recall.error) : null}
            onFocus={id => { onPanel(null); onFocus({ kind: 'unknownSignal', id }); }} onClose={close} onOrigin={selectPlanet}
            onSend={(id, hull) => {
              if (!planet.data) return;
              signalActions.send.mutate({ id, originPlanetId: planet.data.planet.id, fleet: { [hull]: 1, COURIER: 1 }, key: createIdempotencyKey() },
                { onSuccess: () => { say(t('unknownSignal.sent')); }, onError: error => { say(describe(error), 'error'); } });
            }}
            onBuild={hull => { close(); onPanel('planet'); setRequestedPlanetGroup('reach'); setRequestedItem(hull === 'COURIER' && (planet.data?.buildings.SHIPYARD ?? 0) < 1 ? 'SHIPYARD' : hull); }}
            onSkins={() => { close(); onPanel('skin-inventory'); }} onDetected={() => { say(t('unknownSignal.detected')); }} />
          {/*
            THE EVENTS RUNNING NOW, with their time left (owner, 2026-09-24): the context card
            says it once and is closed; this stays. Not while something is selected — the
            selection keeps its screen (B3), and the attack pill takes this corner then.
          */}
          {showGuidance && hudStage >= 0 && season.data?.status === 'live' && !slotSelected && (
            <EventChips
              events={activeEvents(galaxyEvents.data?.events ?? [], now)}
              now={now}
              onOpen={(event) => {
                // The storm and the Yarık Saati are flown into from the hangar (owner 2026-11-27): their chips open the ship tab.
                if ((event.kind === 'ASTERIUM_STORM' || event.kind === 'RIFT_HOUR') && onEnterArena) { onPanel('ship'); return; }
                if (event.kind === 'TRADE_SHIP') setFocus({ kind: 'tradeShip', id: event.id });
                else if (event.kind === 'INTERGALACTIC_CONVOY') setFocus({ kind: 'intergalacticConvoy', id: event.id });
                else { setEventsGuideOpen(true); return; }
                setDetail(true);
              }}
            />
          )}
          <FpsReadout />
        </div>

        {/*
          THE PICK-VOLUME COLOUR KEY. Off unless `?hitboxes=1` asked for it, and it
          renders nothing at all in that state — see `galaxy/hitboxDebug`.
        */}
        <HitboxLegend />

        {/*
          `data-sensor-toggles`, not `data-disc-controls`: the chip carries the sensor
          switches now, and the Academy reveals it with them for its Telescope exercise.
        */}
        <div className="pointer-events-none flex flex-col items-end gap-1">
          {/* What is out there, at a glance (owner, 2026-09-24): back at the top right, first (H1). */}
          {!onBase && showGuidance && hudStage >= 1 && (!ship || gate.open('fleet')) && <GalaxyReadout census={Boolean(ship)} {...galaxyReadout} targets={findableTargets} onFocusTarget={onFocus} />}
          {/* Under the finds, the round keys in two columns (H1, owner 2026-11-16). */}
          {hudStage >= 2 && (
            <div data-hud-tour="tools" className="pointer-events-none flex flex-col items-end gap-0.5">
              <HudTools label={t('view.tools')}>
                {/* Owner 2026-11-16: "Telescope-Gezegen, Mağaza-Ödül, Alarm" — two to a row, the bell under them. */}
                {!onBase && gate.open('telescope') && <div data-sensor-toggles className="pointer-events-none">
                  <ViewChip layersOn={(!baseGame && showTelescopeReach) || (hasRadar && showRadarReach)} onOpen={() => { setViewOpen(true); }} />
                </div>}
                {!onBase && showGuidance && <HomeChip onHome={homeKey} aboard={gate.aboard} />}
                {!ship && showGuidance && capabilities().shopAvailable && <ShopChip onOpen={() => { onPanel('skin-shop'); }} />}
                {showGuidance && <GiftChip waiting={rewardsWaiting} onOpen={() => { onPanel('rewards'); }} />}
                {showGuidance && !ship && !baseGame && dailyKey && <DailyChip {...dailyKey} onOpen={() => { setRewardsTab('daily'); onPanel('rewards'); }} />}
                {!ship && bellButton}
              </HudTools>
              {/* Below the telescope (owner, 2026-11-09): the way out to the universe and back. */}
              {!onBase && showGuidance && <UniverseChip open={universeOpen} atLimit={atUniverseLimit} available={universeAvailable} onOpen={openUniverse} onClose={closeUniverse} />}
            </div>
          )}
        </div>
      </div>

      {viewOpen && (
        <ViewSheet
          shard={season.data?.shard ?? ''}
          {...(baseGame ? {} : { telescope: showTelescopeReach, onToggleTelescope: () => { setShowTelescopeReach((on) => !on); } })}
          {...(hasRadar
            ? { radar: showRadarReach, onToggleRadar: () => { setShowRadarReach((on) => !on); } }
            : game ? { onBuildRadar: () => { game.openShop('DEFENSE'); } } : {})}
          onOpenEvents={() => {
            setViewOpen(false);
            setEventsGuideOpen(true);
          }}
          onClose={() => { setViewOpen(false); }}
        />
      )}

      {/*
        The colour legend that used to sit down here is gone (owner decision). It
        explained the stance colours to a player who had no reason to be reading a
        key — and now that tapping a world says what it is in words, the panel is
        both the explanation and the answer.
      */}

      {/* ── focus ───────────────────────────────────────────── */}

      {!coachFocus && focus?.kind === 'monument' && !detail && galaxy.data?.monuments?.find((row) => row.id === focus.id) && (
        <MonumentFocus monument={galaxy.data.monuments.find((row) => row.id === focus.id)!}
          onInspect={() => { setDetail(true); }} onClose={close} />
      )}
      {!coachFocus && focus?.kind === 'monument' && detail && planet.data && galaxy.data && (
        <MonumentSheet key={`${focus.id}:${planet.data.planet.id}`} monumentId={focus.id} origin={planet.data} playerId={galaxy.data.you.playerId}
          clanId={clanBadge.data?.membership?.clanId ?? null} onClose={() => { setDetail(false); }}
          {...(clanBadge.data?.membership?.role === 'LEADER' && clanWar.data?.available === true && planet.data.silentSpace !== true
            && (clanWar.data.operation === null || clanWar.data.operation.status === 'COMPLETED') ? { onClanTarget: (monumentId: string) => {
              clanWarActions.monumentTarget.mutate(monumentId, { onSuccess: () => { setFocus(null); setDetail(false); setClanInitialTab('war'); onPanel('clan'); },
                onError: (error: Error) => { say(describe(error), 'error'); } });
            } } : {})} />
      )}
      {bottom === 'destination' && mainRowOpen && mainSkyAnswer && (
        <div className="pointer-events-none absolute inset-x-3 bottom-[calc(var(--v2-dock-h,0px)+0.5rem)] z-20">
          <MainGalaxyRow sky={mainSkyAnswer} now={beamClock} jumpReady={ship?.features.includes('migration') ?? false}
            road={{ repair: ship?.progress.share ?? 0, hold: ship ? holdShare(ship) : 0 }}
            onOpenShip={() => { setMainRowOpen(false); onPanel('planet'); }} onClose={() => { setMainRowOpen(false); }} />
        </div>
      )}
      {!cosmeticTrial && !coachFocus && !sheetHeld && focus?.kind === 'planet' && selected && focusedPlanet && showPlanetFocus && !attacking && (
        <PlanetFocus
          target={selected}
          planet={focusedPlanet}
          intel={intel.data}
          reports={reports.data?.reports ?? []}
          rival={reports.data?.rivals.find((rival) =>
            selected.controller?.kind === 'PLAYER'
              ? rival.playerId === selected.controller.playerId
              : rival.planetId === selected.id)}
          /*
            WHICH MARK THIS WORLD WEARS, IF ANY. D183.

            The rail reads the slot rather than a boolean so it can draw the mark's
            own colour beside the control — five identical reticles would be five
            marks and no information.
          */
          rivalSlot={rivalSlotFor(season.data?.rivals ?? [], selected)}
          now={now}
          showClanTargetAction={clanTarget.visible}
          clanTargetReason={clanTarget.reason ? t(`clanWar.${clanTarget.reason}`) : null}
          clanTargetPending={clanWarActions.target.isPending}
          onMarkClanTarget={() => {
            clanWarActions.target.mutate(selected.id, {
              onSuccess: () => {
                setClanInitialTab('war');
                close();
                onPanel('clan');
              },
              onError: (error) => { say(describe(error), 'error'); },
            });
          }}
          settlementInFlight={settlementInFlight}
          onSendSupport={() => {
            setSupportHost({ planetId: selected.id, planetName: selected.name, ownerName: selected.owner });
          }}
          onClose={close}
          onLaunched={() => {
            close();
          }}
          onAttack={() => {
            setAttacking(true);
          }}
          {...(transferOrigin ? {
            onTransfer: () => {
              setTransferTargetId(selected.id);
            },
          } : {})}
          /*
            A DISPATCH TOAST NAMES ITS DESTINATION, AND AN UNSURVEYED WORLD HAS NO
            NAME TO GIVE IT. D127. Both of these controls can now be reached on a
            world the caller cannot see — the settlement because a live claim
            window survives the fog (D112), the strike because there is no
            development gate left to stop it — so both had to stop assuming the
            payload carried a name.
          */
          onSettle={() => {
            setSettlingTargetId(selected.id);
          }}
          /*
            THE HALF OF D168 THE DISC CAN PROVE. `lib/band.ts` carries the whole
            argument; what matters here is that this screen is already holding
            every world the caller can see, so the answer costs one pass and no
            request. It only ever refuses "further developed than you" — the
            other direction is unprovable through fog and stays with the server.
          */
          outOfBand={outOfBandAbove(planets, selected)}
          ownPeakCore={ownPeakCore(planets)}
          onDeathStar={(targetBody) => {
            deathStar.mutate({ targetPlanetId: selected.id, ...(targetBody ? { targetBody } : {}) }, {
              onSuccess: () => {
                say(t('galaxy.deathStarAway', {
                  world: selected.intel === 'UNKNOWN'
                    ? t('focus.planet.unsurveyedTitle')
                    : selected.name,
                }));
                close();
              },
              onError: (error) => { say(describe(error), 'error'); },
            });
          }}
          onInstallTelescope={() => {
            onPanel('planet');
          }}
          open={detail}
          onToggle={toggle}
        />
      )}

      {!coachFocus && focus?.kind === 'debris' && (
        <DebrisFocusHost
          field={wrecks.find((d) => d.id === focus.id)}
          planets={planets}
          runs={runs}
          mining={miningScene.mining}
          homePosition={activeWorldPosition}
          busy={harvest.isPending}
          open={detail}
          onToggle={toggle}
          onClose={close}
          onSend={(fieldId, craft) => {
            harvest.mutate(
              { fieldId, craft },
              {
                onSuccess: (r) => {
                  say(
                    t('galaxy.harvestAway', {
                      count: r.craft,
                      minutes: Math.round(r.flightMinutes),
                    }),
                  );
                  close();
                },
                onError: (err) => {
                  say(describe(err), 'error');
                },
              },
            );
          }}
        />
      )}

      {baseGame && !coachFocus && !sheetHeld && focus?.kind === 'unknownSignal' && (
        <SignalFocusHost key={focus.id} id={focus.id} data={nearSignals} runs={runs} open={detail} onToggle={toggle} onClose={close} />
      )}

      {baseGame && !coachFocus && !sheetHeld && !attacking && focus?.kind === 'pirateFleet' && (
        <PirateFleetFocusHost key={focus.id} fleet={pirateFleets?.find((fleet) => fleet.id === focus.id)} loaded={galaxy.data !== undefined} open={detail} onToggle={toggle} onClose={close} onAttack={() => { setAttacking(true); }} />
      )}

      {!coachFocus && !sheetHeld && focus?.kind === 'asteroid' && season.data && (
        <AsteroidFocusHost
          rock={asteroids.find((a) => a.id === focus.id)}
          runs={runs}
          mining={miningScene.mining}
          seasonStart={season.data.startsAt}
          homePosition={activeWorldPosition}
          now={now}
          busy={mine.isPending}
          open={detail || rockSheetStaysOpen(lesson)}
          onToggle={toggle}
          onClose={close}
          onSend={(id, craft) => {
            mine.mutate(
              { asteroidId: id, craft },
              {
                onSuccess: (r) => {
                  say(
                    t('galaxy.miningAway', {
                      count: r.craft,
                      minutes: Math.round(r.flightMinutes),
                    }),
                  );
                  close();
                  // Every launch from the ship is followed, not only the first (owner playtest 2026-11-06).
                  if (ship) setFocus({ kind: 'run', id: r.runId });
                },
                onError: (err) => {
                  say(describe(err), 'error');
                },
              },
            );
          }}
        />
      )}

      {/*
        THE MERCHANT'S RAIL. D156.

        Rendered from the live event rather than from a captured object, exactly as
        the pirate rail is: an appointment that has ended takes its own surface with
        it instead of offering a launch the server would refuse.
      */}
      {!coachFocus && focus?.kind === 'tradeShip' && tradeShip?.id === focus.id && (
        <TradeFocus
          merchant={tradeShip}
          fleetAtHome={planet.data?.fleet ?? {}}
          fleetAway={planet.data?.fleetAway ?? {}}
          minutesLeft={Math.max(0, (tradeShip.endsAt.getTime() - now) / 60_000)}
          reachMinutes={tradeReach}
          launchBlock={launchFault(planet.data?.faults, 'fleet', planet.data?.silentSpace === true)}
          onClose={close}
          onTrade={() => { setTrading(true); }}
          open={detail}
          onToggle={toggle}
        />
      )}

      {!coachFocus
        && focus?.kind === 'intergalacticConvoy'
        && intergalacticConvoy?.id === focus.id
        && (
          <IntergalacticConvoyFocus
            convoy={intergalacticConvoy}
            minutesLeft={Math.max(
              0,
              (intergalacticConvoy.endsAt.getTime() - now) / 60_000,
            )}
            reachMinutes={convoyAccess.reachMinutes}
            hasCombatCraft={convoyAccess.hasCombatCraft}
            launchLocked={planet.data?.convoyLaunchLocked === true}
            occurrenceSpent={planet.data?.convoyOccurrenceSpent === true}
            launchBlock={launchFault(planet.data?.faults, 'fleet', planet.data?.silentSpace === true)}
            onClose={close}
            onRaid={() => { setStrikingConvoy(true); }}
            open={detail}
            onToggle={toggle}
          />
        )}

      {!coachFocus && focus?.kind === 'run' &&
        (() => {
          const run = runs.find((r) => r.id === focus.id);
          if (!run) return null;
          const target = run.status === 'returning' ? run.homeAt : run.arriveAt;
          /**
           * A HARVEST HAS NO ROCK. D32.
           *
           * `asteroidId` is null on a salvage run, so the rock lookup below can
           * only ever miss — and a miss is what `RunFocus` renders as "Rock has
           * passed". The field is the target, and it is in the same payload.
           */
          const field =
            run.debrisFieldId === null
              ? undefined
              : wrecks.find((d) => d.id === run.debrisFieldId);
          return (
            <RunFocus
              above={nextStep}
              run={run}
              recalling={recallMining.isPending}
              onRecall={() => {
                recallMining.mutate({ runId: run.id, ...(run.planetId ? { originPlanetId: run.planetId } : {}) }, {
                  onSuccess: () => { say(t('pendingStrip.recallStarted')); },
                  onError: (error) => { say(describe(error), 'error'); },
                });
              }}
              rock={asteroids.find((a) => a.id === run.asteroidId)}
              wreck={
                run.targetKind === 'debris'
                  ? field && {
                      planetName: planets.find((p) => p.id === field.planetId)?.name,
                      minutesLeft: field.minutesLeft,
                    }
                  : undefined
              }
              minutesRemaining={target ? minutesLeft(target, now) : 0}
              onClose={close}
              open={detail}
              onToggle={toggle}
            />
          );
        })()}

      {!coachFocus && focus?.kind === 'thread' &&
        (() => {
          const index = threads.findIndex((t, i) => threadKey(t, i) === focus.key);
          const thread = threads[index];
          // The thread landed between the tap and the render. Dropping the
          // selection is honest — there is nothing there any more.
          if (!thread) return null;
          // v2 G5: over a base, the fleet's flight is spent and the orbit's clock is the one that counts.
          const over = thread.overBase ? game?.raids.find((r) => r.missionId === thread.id && r.role === 'ATTACKER') : undefined;
          const phase = over ? raidPhase(over.status) : null;
          const orbit = over && phase && game ? {
            phase,
            waiting: phase === 'ORBIT' && over.busy,
            auto: attacksAlone,
            ...(raidStatus(over, now).canJoin ? { onJoin: () => { close(); game.attack(over); } } : {}),
            endsAt: phase === 'ORBIT' && !over.busy ? Date.parse(over.orbitExpiresAt) : null,
            ...(phase === 'ORBIT' && !over.busy ? { onAttack: () => { close(); game.attack(over); } } : {}),
            ...(phase !== 'FIGHTING' ? { onRecall: () => { game.abort(over); }, recalling: game.aborting === over.id } : {}),
          } : null;
          return (
            <ThreadFocus
              {...(orbit ? { orbit } : {})}
              above={nextStep}
              onFocusMonument={(id) => { setFocus({ kind: 'monument', id }); setDetail(true); setAttacking(false); }}
              thread={thread}
              targetMoon={thread.targetPlanetId !== undefined
                && (galaxy.data?.moons?.list.some((m) => m.planetId === thread.targetPlanetId) ?? false)
                && galaxy.data?.planets.find((w) => w.id === thread.targetPlanetId)?.kind !== 'NEUTRAL'}
              recalling={recallFlight.isPending}
              onRecall={() => {
                const input = flightRecallInput(thread);
                if (!input) return;
                recallFlight.mutate(input, {
                  onSuccess: () => { say(t('pendingStrip.recallFleetStarted')); },
                  onError: (error) => { say(describe(error), 'error'); },
                });
              }}
              /**
               * OFF THE CLOCK, NOT OFF THE PAYLOAD.
               *
               * `minutesRemaining` is computed on the server at request time and
               * rounded to a whole minute, and `pending` refetches once a minute —
               * so this rail sat on a figure that was up to a minute stale and only
               * ever moved in whole minutes, while the pending strip DIRECTLY BELOW
               * IT counted the same craft down in seconds off `arriveAt`. Two clocks
               * for one fleet, stacked, disagreeing, one of them not moving.
               *
               * `arriveAt` is the instant itself and needs no anchor — the same
               * reasoning as `arrivalOf` in the strip, which is the surface this
               * now agrees with.
               */
              minutesRemaining={minutesLeft(thread.arriveAt, now)}
              onClose={close}
              open={detail}
              onToggle={toggle}
            />
          );
        })()}

      {/* Somebody else's craft. D24: selectable, and readable up to a point. */}
      {!coachFocus && focus?.kind === 'contact' &&
        (() => {
          const contact = (traffic.data?.contacts ?? []).find((c) => c.id === focus.id);
          // A public effect outside sensor reach is not a contact the commander
          // can inspect; a stale focus may survive the boundary-crossing refetch.
          if (!contact || contact.effectOnly === true) return null;
          /*
            A PIRATE IS A TARGET, NOT A CURIOSITY. D150.

            `ContactFocus` is deliberately read-only — there is nothing a commander
            may DO to somebody else's craft. A pirate is the one contact on the disc
            that can be flown at, so it gets its own rail with the level, the
            handicap, the deadline and the button. Matched on the payload's own kind
            rather than on a separate id list, so a contact that is only a Radar
            question mark still reads as one.
          */
          if (contactRail(contact, ship !== undefined) === 'pirate') {
            return (
              <PirateFocusHost
                id={contact.id}
                onClose={close}
                onAttack={() => { setAttackingPirateId(contact.id); }}
                open={detail}
                onToggle={toggle}
              />
            );
          }
          return (
            <ContactFocus contact={contact} onClose={close} open={detail} onToggle={toggle} />
          );
        })()}

      {season.data?.status === 'frozen' && panel === null && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--v2-dock-h,86px)+0.5rem)] z-30 mx-auto flex w-full max-w-sm flex-col gap-2 px-2">
          {cornerButtons && <div className="flex justify-end">{cornerButtons}</div>}
          <NextSeason endsAt={season.data.endsAt} />
        </div>
      )}

      {/* The bell and the chat still in reach on a galaxy with no slot and no next-season card. */}
      {cornerButtons && !ship && panel === null && !slotShown && season.data?.status !== 'frozen' && (
        <div className="pointer-events-none absolute bottom-[calc(var(--v2-dock-h,86px)+0.5rem)] right-[var(--gk-gutter)] z-20">{cornerButtons}</div>
      )}

      {/* ── full surfaces, over the live galaxy ─────────────── */}

      {/*
        ── THE CONTEXT SLOT (B3): one card at the foot of the galaxy. ─────────────

        An attack coming for you, else the galaxy's events, else one suggestion — and
        while the player has something selected its own panel keeps the screen and an
        attack waits as a pill. It replaced the event chip that sat top-left and the
        `SituationGuide` card, whose rules it keeps (`slotSuggestion`): only a
        commander who came through the Academy is coached, and the shield is read
        against this host's clock (H1) — `shieldUntil: season.data.shieldUntil`.
      */}
      {hudTourActive && (
        <MainHudTour
          step={hudTourStep}
          onNext={() => {
            const next = nextHudTourStep(hudTourStep);
            if (next !== null) {
              setHudTourStep(next);
            } else {
              markMainHudTourSeen();
              setHudTourDone(true);
            }
          }}
          onSkip={() => {
            markMainHudTourSeen();
            setHudTourDone(true);
          }}
        />
      )}

      {slotShown && hudStage >= 3 && planet.data && season.data && (
        <ContextSlot
          {...(called && game ? { orbit: {
            card: <OrbitCall key={called.id} auto={attacksAlone} raid={called} world={threads[calledIndex]?.targetName} now={now} onAttack={() => { game.attack(called); }} onLook={lookAtCalled} />,
            pill: raidStatus(called, now).canAttack || raidStatus(called, now).canJoin ? <OrbitPill raid={called} now={now} onPress={() => { close(); game.attack(called); }} /> : null,
          } } : fought && game ? { orbit: {
            card: <FoughtCall key={fought.id} entry={fought} onOpen={() => { void game.seeResult?.(fought.id); }} onClose={() => { game.putAway?.(); }} />,
            pill: null,
          } } : {})}
          {...(cornerButtons ? { corner: cornerButtons } : {})}
          {...(showOnboarding ? { onboarding: <NewcomerScenarioCard /> } : {})}
          now={now}
          selected={slotSelected}
          threats={threads.filter((thread) => thread.kind === 'incoming')}
          contacts={contacts}
          events={activeEvents(galaxyEvents.data?.events ?? [], now)}
          suggestion={slotSuggestion({ planet: planet.data, galaxy: galaxy.data, intel: intel.data,
            pending: threads, held: planet.data.planet,
            shieldUntil: season.data.shieldUntil }, now, slotDismissed)}
          onPrepare={(thread) => {
            if (thread.targetPlanetId) selectPlanet(thread.targetPlanetId);
            setRequestedPlanetGroup('defend');
            onPanel('planet');
          }}
          onLook={(contactId) => {
            setFocus({ kind: 'contact', id: contactId });
            setDetail(true);
          }}
          onShowEvent={(event) => {
            if (event.kind === 'TRADE_SHIP') setFocus({ kind: 'tradeShip', id: event.id });
            else if (event.kind === 'INTERGALACTIC_CONVOY') setFocus({ kind: 'intergalacticConvoy', id: event.id });
            setDetail(true);
          }}
          onAct={({ action }) => {
            if (action.screen === 'planet') {
              if (action.planetId) selectPlanet(action.planetId);
              setRequestedPlanetGroup(action.group ?? 'grow');
              onPanel('planet');
            } else if (action.screen === 'intel') {
              onPanel('intel');
            } else {
              onPanel(null);
              if (action.planetId) focusPlanet(action.planetId);
              else setFocus(null);
            }
          }}
          onClearSelection={close}
          dismissed={slotDismissed}
          onDismiss={(keys) => {
            rememberDismissed(keys, serverNow());
            setSlotDismissed((current) => new Set([...current, ...keys]));
          }}
        />
      )}

      {/*
        THE BASE AND ITS RESEARCH (M5): the page stands under the top bar so the purse stays in
        sight while it is spent. Owner 2026-10-27: it is headed by its own art, as research is.
      */}
      {/* A selection that draws a card already took the foot (`bottomSurface`); the own ship draws none,
          so a tap on it must not hide the step the guide points at (prod 2026-11-13: 5 of 6 stuck guides). */}
      {/* The director's letterbox, over everything, while the galaxy is clear (plan 2026-11-18 §4 İ3). */}
      {ship && directorLive && <DirectorStage />}
      {ship && bottom === 'starter' && (
        <div data-starter-foot="" className="pointer-events-auto absolute inset-x-3 bottom-[calc(var(--v2-dock-h,0px)+0.5rem)] z-20">
          {cornerButtons && <div className="mb-2 flex justify-end">{cornerButtons}</div>}
          {/* A raid on an outpost that ends while the player watches is told here, over the next step (F4f). */}
          {outcome.current && <OutpostOutcome outcome={outcome.current} onDone={outcome.dismiss} onOpenShip={() => { onPanel('planet'); }} onOpenReport={(reportId) => { if (reportId) onPanel('report', 'battles', reportId); else openBattleList(); }} />}
          {/* The way out, over everything else down here: it is what the whole galaxy was for. */}
          {/* It opens the ship at the drive, as it says (item 27: it opened on the repairs while the hold had room). */}
          {/* Quiet while the guide leads elsewhere: one order at a time (items 24, 27). */}
          <JumpCall progress={{ modules: ship.modules, facts: ship.facts }} quiet={jumpCallQuiet(starterGoal)} onOpen={() => { setRequestedItem(JUMP_ITEM); onPanel('planet'); }} />
          {/* A system that just opened speaks first; once it is read, the next step takes its place. */}
          {nextStep}
        </div>
      )}
      {panel === 'planet' && planet.data?.vessel && (
        <V2Sheet
          bleed
          detents={['full']}
          headerArt={ATMOSPHERE.repair}
          lead={<img data-ship-badge src="/assets/images/starter/galaxy-badge.webp" alt="" className="size-7 rounded-full object-cover" />}
          eyebrow={t('starter.eyebrow')}
          title={planet.data.vessel.name}
          onClose={() => { onPanel(null); }}
        >
          <VesselScreen vessel={planet.data.vessel} fetchedAt={planet.dataUpdatedAt} onFact={goDo}
            {...(requestedPlanetGroup ? { focusGroup: requestedPlanetGroup } : {})}
            {...(requestedItem ? { focusItem: requestedItem } : {})} />
        </V2Sheet>
      )}
      {panel === 'planet' && planet.data && !planet.data.vessel && !baseGame && (
        <V2Sheet
          bleed
          detents={['full']}
          headerArt={ATMOSPHERE.baseWorld}
          // Stage 4.1: the kit's head, the world's own tone, over the page's own art (owner 2026-10-27).
          kit={{ tone: 'self' }}
          eyebrow={commander}
          title={planet.data.planet.name}
          titleLang="en"
          onClose={() => {
            onPanel(null);
          }}
        >
          <BaseSwitch value="world" onChange={openBase} moonAvailable={moonsAvailable} arenaAvailable={arenaAvailable} />
          <PlanetScreen
            onOpenResearch={(project) => {
              setResearchFocus(project);
              onPanel('research');
            }}
            {...(requestedPlanetGroup ?? planetGroup
              ? { focusGroup: requestedPlanetGroup ?? planetGroup }
              : {})}
            {...(requestedItem ? { focusItem: requestedItem } : {})}
          />
        </V2Sheet>
      )}

      {panel === 'moon' && moonsAvailable && planet.data && !planet.data.vessel && (
        <V2Sheet
          bleed
          detents={['full']}
          headerArt={ATMOSPHERE.baseWorld}
          kit={{ tone: 'self' }}
          eyebrow={commander}
          title={planet.data.planet.name}
          titleLang="en"
          onClose={() => {
            onPanel(null);
          }}
        >
          <BaseSwitch value="moon" onChange={openBase} moonAvailable={moonsAvailable} arenaAvailable={arenaAvailable} />
          <MoonPanel
            key={planet.data.planet.id}
            planet={planet.data}
            moonsEnabled={moonsAvailable}
            synthesisEnabled={season.data?.features?.synthesis === true}
            otherMoons={(() => {
              const p = planet.data;
              const fromWorlds = worlds
                .filter((w) => w.planet.id !== p.planet.id && w.moon !== null && w.moon !== undefined)
                .map((w) => ({
                  planetId: w.planet.id,
                  name: w.planet.name,
                  position: w.planet.position,
                  rarity: w.moon!.rarity,
                  dockFree: w.moon!.dockFree,
                  dockCapacity: w.moon!.dockCapacity,
                  gateReadyAt: w.moon!.gateReadyAt,
                  closedUntil: w.moon!.closedUntil,
                }));
              if (fromWorlds.length > 0) return fromWorlds;
              const g = galaxy.data;
              if (!g?.moons) return [];
              const mine = new Set(g.you.planetIds ?? [g.you.planetId]);
              return g.planets
                .filter((w) => w.id !== p.planet.id && mine.has(w.id) && g.moons?.rarity[w.id])
                .map((w) => ({
                  planetId: w.id,
                  name: w.name,
                  position: w.position,
                  rarity: g.moons!.rarity[w.id]!,
                }));
            })()}
            scanTargets={(() => {
              const g = galaxy.data;
              const p = planet.data;
              if (!g || !p.moon) return [];
              const mine = new Set(g.you.planetIds ?? [g.you.planetId]);
              return g.planets
                .filter((w) => !mine.has(w.id) && w.name.trim().length > 0)
                .map((w) => {
                  const isPlayer = w.controller?.kind === 'PLAYER';
                  const ownerLabel = w.controller?.kind === 'PLAYER'
                    ? w.controller.displayName
                    : undefined;
                  return {
                    planetId: w.id,
                    name: w.name,
                    distance: distance(p.planet.position, w.position),
                    isPlayer,
                    ...(ownerLabel ? { ownerLabel } : {}),
                  };
                })
                .filter((w) => w.distance <= p.moon!.scanRange)
                .sort((a, b) => Number(b.isPlayer) - Number(a.isPlayer) || a.distance - b.distance);
            })()}
            worldNames={new Map((galaxy.data?.planets ?? []).map((w) => [w.id, w.name]))}
            onOpenResearch={() => { onPanel('research'); }}
            onRefresh={() => {
              void queryClient.invalidateQueries({ queryKey: keys.planet });
              void queryClient.invalidateQueries({ queryKey: keys.planets });
              void queryClient.invalidateQueries({ queryKey: keys.galaxy });
            }}
            onOrderMoon={(id) => api.orderMoon(id)}
            onHop={(id, dir, fl) => api.hopMoonFleet(id, dir, fl)}
            onJump={(id, toId, fl) => api.jumpMoonFleet(id, toId, fl)}
            onScan={(id, targetId) => api.scanFromMoon(id, targetId)}
            onJumpStarted={(fromId, toId, fl) => {
              triggerMoonWarp(fromId, toId, fl);
              onPanel(null);
              onFocus(null);
            }}
            onScanVisual={(fromId, targetId, pierced, routes) => {
              triggerMoonScan(fromId, targetId, pierced, routes);
            }}
            onWatchTarget={(targetId) => {
              const p = planet.data;
              if (p.moon) triggerMoonScan(p.planet.id, targetId, p.moon.scanPierces);
              onPanel(null);
              onFocus({ kind: 'planet', id: targetId });
            }}
          />
        </V2Sheet>
      )}

      {eventsGuideOpen ? (
        <GalaxyEventsGuide onClose={() => { setEventsGuideOpen(false); }} />
      ) : null}

      {/*
        RESEARCH. Its own panel because the levels are the COMMANDER's since T7, and
        `PlanetScreen` is about one world. `onNeed` is what carries a refusal back
        to the surface that can answer it: the only build gate research has is the
        Command Core, and the Core is on the planet sheet.
      */}
      {panel === 'research' && (
        <V2Sheet
          bleed
          detents={['full']}
          headerArt={ATMOSPHERE.research}
          kit={{ art: artIconSrc('nav-research'), tone: 'self' }}
          eyebrow={t('research.eyebrow')}
          title={t('research.title')}
          onClose={() => {
            setResearchFocus(null);
            onPanel(null);
          }}
        >
          {/* Bled like the world page, so the switch keeps one width and one gutter on all three (owner 2026-11-17, ek-13). */}
          <BaseSwitch value="research" onChange={openBase} moonAvailable={moonsAvailable} arenaAvailable={arenaAvailable} />
          <div className="gk-sheet__pad">
          <ResearchPanel
            {...(researchFocus === null ? {} : { focus: researchFocus })}
            onNeed={(id) => {
              // A Core shortfall is the capital's to fix, whichever world is open (D209).
              const world = researchNeedWorld(id, capitalPlanetId);
              if (world !== null && world !== activePlanetId) selectPlanet(world);
              onPanel('planet');
              setRequestedPlanetGroup(TAB_OF[id] ?? 'grow');
            }}
          />
          </div>
        </V2Sheet>
      )}

      {panel === 'ship' && onEnterArena && (
        <V2Sheet bleed detents={['full']} headerArt={ATMOSPHERE.commanderShip} kit={{ art: artIconSrc('cos-ship'), tone: 'self' }} eyebrow={commander} title={t('arena.nav')} onClose={() => { onPanel(null); }}>
          <BaseSwitch value="ship" onChange={openBase} moonAvailable={moonsAvailable} arenaAvailable />
          <Suspense fallback={null}><HangarPanel credential={() => arenaCredential(api)} onEnter={onEnterArena}
            onSpent={() => { for (const queryKey of [keys.planet, keys.commanderShip]) void queryClient.invalidateQueries({ queryKey }); }} /></Suspense>
        </V2Sheet>
      )}

      {returnStatus.data && <SilentSpaceNotice
        key={`${returnStatus.data.placement?.playerId ?? ''}:${String(returnStatus.data.placement?.version ?? 0)}`}
        data={returnStatus.data}
        open={panel === 'return'}
        allowAutomatic={panel === null}
        onClose={() => { onPanel(null); }}
        onApply={() => applyToReturn.mutateAsync(returnStatus.data.placement!.version)}
      />}

      {panel === 'menu' && (
        <V2Sheet
          detents={['full']}
          kit={{ tone: 'self' }}
          eyebrow={t('galaxy.panelCommanderEyebrow')}
          title={t(menuPage === 'home' ? 'menu.navigation.title' : `menu.navigation.${menuPage}`)}
          {...(menuPage === 'home' ? {} : { onBack: () => { setMenuPage('home'); } })}
          onClose={() => {
            onPanel(null);
          }}
        >
          <MenuPanel
            commander={commander}
            page={menuPage}
            onPageChange={setMenuPage}
            galaxy={season.data?.shardName ?? null}
            shard={season.data?.shard ?? null}
            endsAt={season.data?.endsAt ?? null}
            ended={season.data?.status === 'frozen'}
            inSilentSpace={returnStatus.data?.placement?.role === 'WAITING'}
            hasSeasonResult={recapResult != null}
            seasonless={baseGame}
            /*
              EVERY MARK, IN SLOT ORDER, WITH ITS WORLD RESOLVED WHERE THERE IS ONE.
              D183.

              A mark whose world is not on the disc is `lost` — reclaimed, wiped, or
              simply outside this payload — and gets a row that clears THAT mark. The
              single-mark version sent `null`, which now empties the whole set and
              would throw four bookmarks away to tidy one.
            */
            rivals={rivalMenuRows(season.data?.rivals ?? [], planets)}
            onFocusRival={(planetId) => {
              onPanel(null);
              focusPlanet(planetId);
            }}
            onClearRival={(planetId) => {
              setRival.mutate(planetId, {
                onSuccess: () => { say(t('menu.rivalCleared')); },
                onError: (error) => { say(describe(error), 'error'); },
              });
            }}
            onOpen={onPanel}
            onSignOut={onSignOut}
            country={country}
            onCountryChange={onCountryChange}
            {...(onReplayAcademy ? { onReplayAcademy } : {})}
            {...(onGuideOn ? { onGuideOn } : {})}
            isAdmin={isAdmin}
          />
        </V2Sheet>
      )}

      {panel === 'wiki' && (
        <V2Sheet detents={['full']} {...menuBack} eyebrow="Astera Online" title="Wiki" headerArt={ATMOSPHERE.intel} kit={{ tone: 'self' }} bleed onClose={() => { onPanel(null); }}>
          <Suspense fallback={<p className="p-6 text-v2-ink-2">Wiki…</p>}>
            <WikiScreen language={i18n.resolvedLanguage} />
          </Suspense>
        </V2Sheet>
      )}

      {panel === 'rewards' && (
        <V2Sheet
          detents={['full']}
          {...menuBack}
          eyebrow={t('rewards.eyebrow')}
          kit={{ art: artIconSrc('gift') }}
          title={t('rewards.title')}
          onClose={() => {
            onPanel(null);
          }}
        >
          <RewardsScreen commander={commander} onGo={goToReward} {...(panelStop?.stop === 'friends' ? { initialTab: 'friends' as const } : rewardsTab ? { initialTab: rewardsTab } : {})} />
        </V2Sheet>
      )}

      {panel === 'leaderboard' && (
        <V2Sheet
          detents={['full']}
          bleed
          {...menuBack}
          eyebrow={t('leaderboard.eyebrow')}
          headerArt={ATMOSPHERE.season}
          kit={{ art: baseGame ? V2_ART.trophy : artIconSrc('menu-ranking'), tone: 'self' }}
          title={t(baseGame ? 'leaderboard.trophyTitle' : 'leaderboard.title')}
          onClose={() => {
            onPanel(null);
          }}
        >
          {/* The base game has no past seasons to browse (owner 2026-12-18): only its live trophy ranking. */}
          {baseGame ? (
            <LeaderboardScreen
              onFocusPlanet={(planetId) => {
                onPanel(null);
                focusPlanet(planetId);
              }}
            />
          ) : (
            <SeasonArchiveScreen
              onFocusPlanet={(planetId) => {
                onPanel(null);
                focusPlanet(planetId);
              }}
            />
          )}
        </V2Sheet>
      )}

      {panel === 'announcements' && (
        <V2Sheet
          detents={['full']}
          {...menuBack}
          eyebrow={t('community.announcements.eyebrow')}
          headerArt={ATMOSPHERE.announcements}
          kit={{ tone: 'self' }}
          title={t('community.announcements.title')}
          onClose={() => { onPanel(null); }}
        >
          <AnnouncementsScreen />
        </V2Sheet>
      )}

      {panel === 'feedback' && (
        <V2Sheet
          detents={['full']}
          {...menuBack}
          eyebrow={t('community.feedback.eyebrow')}
          headerArt={ATMOSPHERE.feedback}
          kit={{ art: artIconSrc('hud-chat'), tone: 'self' }}
          title={t('community.feedback.title')}
          onClose={() => { onPanel(null); }}
        >
          <FeedbackScreen />
        </V2Sheet>
      )}

      {panel === 'donate' && (
        <V2Sheet
          detents={['full']}
          {...menuBack}
          eyebrow={t('galaxy.panelCommanderEyebrow')}
          title={t('community.donate.menuLabel')}
          kit={{ art: artIconSrc('star') }}
          onClose={() => { onPanel(null); }}
        >
          <DonateScreen />
        </V2Sheet>
      )}

      {cosmeticTrial && <CosmeticTrialBar trial={cosmeticTrial} worlds={trialWorlds}
        onSelect={id => {
          if (!trialWorlds.some(world => world.id === id)) return;
          setCosmeticTrial(current => current ? { ...current, planetId: id } : null);
          close(); focusPlanet(id); setCenterSignal(n => n + 1);
        }}
        onCompare={() => { setCosmeticTrial(current => current ? { ...current, enabled: !current.enabled } : null); }}
        onEnd={() => { setCosmeticTrial(null); }}
        onShop={() => { setCosmeticTrial(null); onPanel('skin-shop'); }} />}

      {panel === 'skin-shop' && (
        <V2Sheet
          detents={['full']}
          fill
          bleed
          {...menuBack}
          kit={{ art: artIconSrc('menu-shop'), tone: 'self' }}
          eyebrow={t('skins.collection')}
          title={t('menu.skinsShopLabel')}
          onClose={() => { onPanel(null); }}
        >
          <Suspense fallback={<Waiting>{t('menu.skinsShopLabel')}</Waiting>}>
            <SkinsScreen commander={commander} initialId={shopSelection} {...(panelStop?.stop === 'gems' ? { initialSection: 'gems' as const } : {})} onTry={trialWorlds.length ? tryCosmetic : undefined} onOpenInventory={() => { onPanel('skin-inventory'); }} />
          </Suspense>
        </V2Sheet>
      )}

      {panel === 'skin-inventory' && (
        <V2Sheet
          detents={['full']}
          fill
          bleed
          {...menuBack}
          kit={{ art: artIconSrc('cos-planet'), tone: 'self' }}
          eyebrow={t('skins.collection')}
          title={t('menu.skinsInventoryLabel')}
          onClose={() => { onPanel(null); }}
        >
          <Suspense fallback={<Waiting>{t('menu.skinsInventoryLabel')}</Waiting>}>
            <SkinInventoryScreen onOpenShop={() => { onPanel('skin-shop'); }} {...(baseGame ? { onOpenGems: () => { onPanel('skin-shop', 'gems'); } } : {})} />
          </Suspense>
        </V2Sheet>
      )}

      {isAdmin && panel === 'admin' && (
        <V2Sheet
          detents={['full']}
          contained
          bleed
          {...menuBack}
          eyebrow={t('community.admin.eyebrow')}
          title={t('community.admin.title')}
          onClose={() => { onPanel(null); }}
        >
          <Suspense fallback={<Waiting>{t('community.admin.title')}</Waiting>}>
            <AdminPanel />
          </Suspense>
        </V2Sheet>
      )}

      {panel === 'clan' && (
        // D5: the Gözlemevi sheet; its body scrolls, so the clan tabs stay pinned on top.
        <V2Sheet
          bleed
          detents={['fit']}
          placement="page"
          eyebrow={t(baseGame ? 'clan.outside.v2Eyebrow' : 'clan.outside.eyebrow')}
          headerArt={ATMOSPHERE.clan}
          kit={{ art: artIconSrc('menu-clan'), tone: 'self' }}
          title={t('clan.title')}
          onClose={() => { setClanInitialTab('overview'); onPanel(null); }}
        >
          <Suspense fallback={<Waiting>{t('clan.waiting')}</Waiting>}>
            <ClanScreen
              initialTab={clanInitialTab}
              {...(onEnterArena ? { arena: { credential: () => arenaCredential(api), onEnter: onEnterArena } } : {})}
              {...(onOpenChat ? { onOpenClanChat: () => { onOpenChat('clan'); } } : {})}
            />
          </Suspense>
        </V2Sheet>
      )}

      {/*
        THE REPORT ITSELF, WITH NO ROOM AROUND IT. Owner instruction.

        A notification about a fight opens that fight. `BattleReportDoor` draws
        nothing until it knows whether the report is there, and hands back to the
        battles list when it is not — so the reader either gets the report they
        asked for or the list it would have been in, and never a blank sheet.
      */}
      {panel === 'report' && panelStop?.reportMissionId !== undefined && (
        <BattleReportDoor
          missionId={panelStop.reportMissionId}
          onClose={() => {
            onPanel(null);
          }}
          onUnavailable={openBattleList}
          /* E6: "Yeniden saldır" goes back to the raided world, its dossier open. */
          onAttackAgain={(planetId) => {
            onPanel(null);
            focusPlanet(planetId);
            setDetail(true);
          }}
          {...reportDoors}
        />
      )}

      {panel === 'intel' && (
        // D4: the Gözlemevi sheet, as tall as its shelf and a page only when it must be.
        <V2Sheet
          bleed
          detents={['fit']}
          placement="page"
          eyebrow={t('galaxy.panelIntelEyebrow')}
          headerArt={ATMOSPHERE.intel}
          kit={{ tone: 'self' }}
          title={t('galaxy.panelIntelTitle')}
          onClose={() => {
            onPanel(null);
          }}
        >
          <IntelScreen
            {...(panelStop && panelStop.stop !== 'gems' && panelStop.stop !== 'friends' ? { open: { ...panelStop, stop: panelStop.stop } } : {})}
            {...reportDoors}
            rivals={rivalMenuRows(season.data?.rivals ?? [], planets)}
            onFocusRival={(planetId) => {
              onPanel(null);
              focusPlanet(planetId);
            }}
            onOpenDossier={(planetId) => {
              onPanel(null);
              focusPlanet(planetId);
              setDetail(true);
            }}
            onOpenOrbit={() => {
              setRequestedPlanetGroup('orbit');
              onPanel('planet');
            }}
          />
        </V2Sheet>
      )}

      {panel === 'recap' && recapResult && (
        <SeasonRecap
          result={recapResult}
          galaxy={season.data?.result
            ? (season.data.shardName ?? season.data.shard)
            : (pastResult?.shardName ?? '')}
          {...(season.data?.result ? { players: season.data.players } : {})}
          {...(season.data?.endsAt ? { endsAt: season.data.endsAt } : {})}
          showPrimaryAction={seasonRecapShowsPrimaryAction(season.data)}
          onClose={() => {
            onPanel(null);
          }}
        />
      )}


      <PushAsk moment={fleetLeft ? 'fleet' : null} onClose={() => { setFleetLeft(false); }} />
      {baseGame && panel !== 'recap' && attacking && pirateTarget && planet.data && (
        <div data-launch-sheet>
          <Suspense fallback={null}>
            <BaseLaunchSheet planet={planet.data} target={pirateTarget} title={pirateTarget.name} leavesAt={pirateTarget.leavesAt}
              onClose={() => { setAttacking(false); }} onLaunched={() => { close(); setFleetLeft(true); }} />
          </Suspense>
        </div>
      )}
      {panel !== 'recap' && attacking && selected && planet.data && (
        // Marked for the onboarding gate (D56): it is opened BY a gated control,
        // so sealing it would trap the player inside the commitment they were
        // told to make.
        <div data-launch-sheet>
        {baseGame ? (
          <Suspense fallback={null}>
            <BaseLaunchSheet planet={planet.data} target={selected} title={selected.intel === 'UNKNOWN' ? t('focus.planet.unsurveyedTitle') : selected.name}
              {...(selected.kind === 'NEUTRAL' && selected.neutralBase ? { neutral: true } : {})}
              onClose={() => { setAttacking(false); }} onLaunched={() => { close(); setFleetLeft(true); }} />
          </Suspense>
        ) : <LaunchSheet
          target={{ kind: 'world', world: selected }}
          planet={planet.data}
          intel={intel.data}
          reports={reports.data?.reports ?? []}
          onClose={() => {
            setAttacking(false);
          }}
          onLaunched={() => {
            close();
          }}
        />}
        </div>
      )}

      {/*
        THE SAME SHEET, AGAINST THE OTHER KIND OF TARGET. D150.

        Rendered from the current list rather than from a captured object, so a
        destroyed or expired pirate takes its commitment surface with it. A pirate
        already discovered by Telescope stays on this list outside live sight.
      */}
      {panel !== 'recap' && attackingPirateId !== null && planet.data && (() => {
        const target = pirateList.data?.pirates
          .find((candidate) => candidate.id === attackingPirateId);
        if (!target) return null;
        return (
          <div data-launch-sheet>
            <LaunchSheet
              target={{ kind: 'pirate', pirate: target }}
              planet={planet.data}
              onAim={setAim}
              onClose={() => { setAttackingPirateId(null); }}
              onLaunched={() => {
                setAttackingPirateId(null);
                close();
              }}
            />
          </div>
        );
      })()}

      {/*
        THE CONVOY SHEET. D156 · D155.

        `onAim` goes to the same single mark the raid sheets publish, so the point
        where the convoy would meet the merchant is drawn on the disc while the
        decision is open and gone the moment it closes.
      */}
      {panel !== 'recap' && trading && tradeShip && planet.data && season.data && (
        <TradeSheet
          merchant={tradeShip}
          seasonStart={season.data.startsAt}
          planet={planet.data}
          onAim={setAim}
          onClose={() => { setTrading(false); }}
          onLaunched={() => {
            setTrading(false);
            close();
          }}
        />
      )}

      {panel !== 'recap'
        && strikingConvoy
        && intergalacticConvoy
        && planet.data
        && season.data
        && (
          <Suspense fallback={null}>
            <IntergalacticConvoySheet
              event={intergalacticConvoy}
              seasonStart={season.data.startsAt}
              planet={planet.data}
              onAim={setAim}
              onClose={() => { setStrikingConvoy(false); }}
              onLaunched={() => {
                setStrikingConvoy(false);
                close();
              }}
            />
          </Suspense>
        )}

      {panel !== 'recap'
        && settlingTargetId !== null
        && selected?.id === settlingTargetId
        && focusedPlanet && (
        <SettlementSheet
          target={selected}
          planet={focusedPlanet}
          now={now}
          pending={settlement.isPending}
          onClose={() => { setSettlingTargetId(null); }}
          capsuleStock={capsuleStock}
          onConfirm={(capsules) => {
            settlement.mutate({ targetPlanetId: selected.id, capsules }, {
              onSuccess: () => {
                say(t('galaxy.settlementAway', {
                  world: selected.intel === 'UNKNOWN'
                    ? t('focus.planet.unsurveyedTitle')
                    : selected.name,
                }));
                close();
              },
              onError: (error) => { say(describe(error), 'error'); },
            });
          }}
        />
      )}

      {panel !== 'recap' && worldsOpen && (
        <WorldsPanel
          worlds={worlds}
          activePlanetId={activePlanetId}
          capitalPlanetId={capitalPlanetId}
          onSelect={(id) => { focusPlanet(id, 'select'); }}
          onTransfer={(originPlanetId, targetPlanetId) => {
            /*
              THE ACTIVE WORLD DOES NOT MOVE, and neither does the camera subject
              acquire a new one. `close()` first because a focus rail left standing
              would keep reading its own origin out of the state this is about to
              overwrite; the later setters win in the same batch.
            */
            close();
            setTransferOriginId(originPlanetId);
            setTransferTargetId(targetPlanetId);
            setWorldsOpen(false);
          }}
          onClose={() => { setWorldsOpen(false); }}
        />
      )}

      {panel !== 'recap' && transferTargetId && transferOrigin && (() => {
        /**
         * YOUR OWN WORLD ANSWERS FOR ITSELF. Owner report: pressing "send here" on
         * a freshly settled colony closed the worlds sheet and opened nothing.
         *
         * The destination used to be looked up in `galaxy.data` — the PUBLIC disc
         * projection, which is fogged, shared across every commander on the shard,
         * and served from a replica-local cache invalidated by bus events. A world
         * that cache has not heard about yet is simply missing from it, and this
         * gate then rendered `null`: a button that does nothing, with nothing on
         * screen to say why, which is the failure D141 exists to stop.
         *
         * `worlds` comes from `/api/planets`, which takes an UPDATE lock and reads
         * the database inside the request. For a world the commander controls it
         * cannot be stale, and it already carries the id, the name and the position
         * this sheet needs. The disc payload stays as the fallback for a
         * destination that is not yours.
         */
        const owned = worlds.find((world) => world.planet.id === transferTargetId);
        const contact = planets.find((world) => world.id === transferTargetId);
        const target = owned
          ? {
              id: owned.planet.id,
              name: owned.planet.name,
              position: owned.planet.position,
            }
          : contact;
        return target ? (
          <TransferSheet
            key={target.id}
            target={target}
            {...(owned ? { targetPlanet: owned } : {})}
            planet={transferOrigin}
            onClose={() => { setTransferTargetId(null); }}
            onLaunched={() => {
              setTransferTargetId(null);
              close();
            }}
          />
        ) : null;
      })()}

      {panel !== 'recap' && supportHost && (
        <ClanSupportSheet
          host={supportHost}
          worlds={worlds}
          onClose={() => { setSupportHost(null); }}
          onSent={(world) => {
            setSupportHost(null);
            close();
            say(t('clanSupport.sent', { world }), 'info');
          }}
        />
      )}

      {/*
        A WON PIECE IS SHOWN ONCE, WITH CEREMONY — but never over a sheet, a selection, the
        opening cover or a lesson: it waits until the galaxy is the player's again.
      */}
      {!baseGame && <LegacyRevealHost ready={showGuidance && !onBase && !covered && panel === null && focus === null && legacyOf === null} />}
      {!baseGame && !onBase && legacyOf && (
        <CommanderLegacy key={legacyOf.playerId} source={{ kind: 'player', playerId: legacyOf.playerId }} name={legacyOf.name}
          onClose={() => { setLegacyOf(null); }} />
      )}

      <LoadingScreen visible={covered} immediateExit
          caption={
            !dataSettled
              ? t('loading.sweeping')
              : !assets.ready
                ? t('loading.charting')
                : t('loading.raising')
          }
          {...(dataSettled && !assets.ready ? { progress: assets.progress } : {})}
        />
    </div>
    </SeasonLockProvider>
  );
}

const windowsOpen = (planets: readonly { isSelf: boolean; fleet?: { status: string } }[]): number =>
  planets.filter((p) => !p.isSelf && p.fleet?.status === 'AWAY').length;

/**
 * The asteroid panel needs three things the panel itself should not compute:
 * how long the rock has left, whether your craft could catch it, and how many are
 * free to send. Gathered here so the panel stays a view.
 */
/**
 * THE PIRATE RAIL, FED FROM THE ONE PLACE THAT KNOWS THE PRICE. D150.
 *
 * The disc's contact carries where it is and what it flies; `/api/pirates` carries
 * the level, the deadline and the rendezvous table. Both are keyed by the same
 * opaque handle, so this joins them rather than duplicating either — and the
 * rendezvous in particular may only ever come from the server, because a second
 * numerical solver would quote a minute no launch would keep.
 */
function PirateFocusHost({
  id,
  onClose,
  onAttack,
  open,
  onToggle,
}: {
  id: string;
  onClose: () => void;
  /** Opens `LaunchSheet` against this pirate — the one commitment surface. D150. */
  onAttack: () => void;
  open: boolean;
  onToggle: () => void;
}) {
  // The focus quotes reach and opens the launch sheet: read at the traffic pace.
  const pirates = usePirates({ live: true });
  const planet = usePlanet();
  const pending = usePending();

  const pirate = pirates.data?.pirates.find((candidate) => candidate.id === id);
  if (!pirate) return null;

  // One raid per world per pirate — the server refuses a second, and offering a
  // control that cannot work teaches a rule that is not true.
  const raiding = (pending.data?.pending ?? []).some(
    (thread) => thread.kind === 'pirate' && thread.pirate?.callsign === pirate.callsign,
  );

  return (
    <PirateFocus
      pirate={pirate}
      fleetAtHome={planet.data?.fleet ?? {}}
      launchBlock={launchFault(planet.data?.faults, 'fleet', planet.data?.silentSpace === true)}
      raiding={raiding}
      open={open}
      onToggle={onToggle}
      onClose={onClose}
      onAttack={onAttack}
    />
  );
}

/**
 * WHICH MARK A FOCUSED WORLD WEARS, OR NULL. D183.
 *
 * The rail is handed a `GalaxyPlanet` rather than a scene node, so this asks the
 * same question `rivalSlotOf` asks of the disc and asks it the same way: the
 * COMMANDER first (a mark follows them across every world they hold, D97), the
 * world only where there is no commander to read.
 */
function rivalSlotFor(
  rivals: readonly RivalMark[],
  world: GalaxyPlanet,
): number | null {
  const holder = world.controller?.kind === 'PLAYER' ? world.controller.playerId : null;
  const mark = rivals.find((candidate) => (
    holder !== null ? candidate.playerId === holder : candidate.planetId === world.id
  ));
  return mark ? mark.slot : null;
}

/**
 * THE WORKS A HAUL COMES HOME TO (plan F5, N5), for both mining sheets: the room each resource will
 * have when the craft land, and the collect that makes more, offered only when the store can take some.
 */
function useHaulHome(): { homeFor: (reach: number | null) => (haul: { alloy: number; crystal: number; deuterium: number }) => HaulHome | null; onCollect: (() => void) | undefined; storeFull: boolean } {
  const { t } = useTranslation();
  const baseGame = useBaseGame() !== null;
  const v2Base = useV2Base(baseGame);
  const planet = usePlanet();
  const collect = useCollect();
  const say = useToast();
  const now = useNow(1_000);
  if (baseGame) {
    const doc = v2Base.data?.doc;
    const caps = doc ? storageCapacity(econWithTech(doc)) : null;
    const resources = doc?.econ.resources ?? null;
    const homeFor = (reach: number | null) => (haul: { alloy: number; crystal: number; deuterium: number }) =>
      resources && caps && reach !== null ? haulAtBase({ resources, caps }, haul) : null;
    const storeFull = Boolean(resources && caps && resources.ALLOY >= caps.ALLOY && resources.CRYSTAL >= caps.CRYSTAL);
    return { homeFor, onCollect: undefined, storeFull };
  }
  const p = planet.data?.planet;
  const fetchedAt = planet.dataUpdatedAt;
  const homeFor = (reach: number | null) => (haul: { alloy: number; crystal: number; deuterium: number }) =>
    p && reach !== null ? haulAtHome(p, fetchedAt, now, haul, reach) : null;
  if (!p) return { homeFor, onCollect: undefined, storeFull: false };
  const waiting = worksAt(p, fetchedAt, now);
  const state = collectState({
    caps: { alloy: p.bufferAlloyCap, crystal: p.bufferCrystalCap, deuterium: p.bufferDeuteriumCap },
    works: { alloy: waiting.bufferAlloy, crystal: waiting.bufferCrystal, deuterium: waiting.bufferDeuterium },
    store: { alloy: p.alloy, crystal: p.crystal, deuterium: p.deuterium },
    storeCaps: { alloy: p.alloyCap, crystal: p.crystalCap, deuterium: p.deuteriumCap },
  });
  const onCollect = state.movable >= 1 && !collect.isPending ? () => {
    haptic('commit');
    collect.mutate(undefined, {
      onSuccess: (result) => {
        playSound('cargo');
        say(t('statusBar.works.collected', { amount: compact(result.moved.alloy + result.moved.crystal + result.moved.deuterium) }));
      },
      onError: (error) => { say(describe(error), 'error'); },
    });
  } : undefined;
  return { homeFor, onCollect, storeFull: state.blocked };
}

function AsteroidFocusHost({
  rock,
  runs,
  mining,
  seasonStart,
  homePosition,
  now,
  busy,
  open,
  onToggle,
  onClose,
  onSend,
}: {
  rock: AsteroidView | undefined;
  runs: readonly MiningRun[];
  mining: MiningView | undefined;
  seasonStart: Date;
  homePosition: { x: number; y: number; z: number } | undefined;
  now: number;
  busy: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSend: (id: string, craft: number) => void;
}) {
  const planet = usePlanet();
  const baseGame = useBaseGame() !== null;
  const { homeFor, onCollect, storeFull } = useHaulHome();
  if (!rock) return null;

  const isotopeProject = planet.data?.research.find(
    (project) => project.id === 'ISOTOPE_SPECTROMETRY',
  );
  // Research is commander-wide. Prefer its explicit project state, while a
  // research-gated composition reading is also positive proof during a rolling
  // deploy or split-query refresh. Either proof is monotonic; absence of target
  // detail must not revoke a project the commander already completed.
  const isotopeAccess = (isotopeProject?.level ?? (isotopeProject?.completed ? 1 : 0)) > 0
    || rock.deuteriumShare !== null;

  const minutesLeft = minutesLeftFor(rock, seasonStart, now);
  const speed = mining?.craftSpeed ?? 0;

  /**
   * The real interception, solved with the same function the server uses.
   *
   * It used to be a straight-line guess to where the rock is NOW, which was close
   * enough on a slow one-way path and is badly wrong on a fast orbit — a rock can
   * be on the far side of its circle by the time a craft arrives. Running the
   * actual solver means the flight time shown is the flight time you get, and the
   * button is never offered for a trip the server would refuse.
   */
  const p = planet.data?.planet;

  const minutesNow = (now - seasonStart.getTime()) / 60_000;
  const reach = rockReachMinutes(homePosition, speed, rock, minutesNow);

  return (
    <AsteroidFocus
      rock={rock}
      isotopeAccess={isotopeAccess}
      craftAvailable={baseGame ? Math.min(1, planet.data?.fleet.PROSPECTOR ?? 0) : (planet.data?.fleet.PROSPECTOR ?? 0)}
      craftHold={mining?.craftHold ?? 0}
      derrick={mining?.derrick ?? false}
      derrickHold={mining?.derrickHold ?? 0}
      minutesLeft={minutesLeft}
      reachMinutes={reach}
      atHome={homeFor(reach)}
      onCollect={onCollect}
      storeFull={storeFull}
      run={runForPlanetTarget(runs, p?.id, { kind: 'asteroid', id: rock.id })}
      /** D183: the selected world's rest, published on the private mining view. */
      craftReadyAt={mining?.craftReadyAt ?? null}
      craftCooldowns={mining?.craftCooldowns}
      launchBlock={launchFault(planet.data?.faults, 'prospector', planet.data?.silentSpace === true) ?? undefined}
      onClose={onClose}
      busy={busy}
      open={open}
      onToggle={onToggle}
      onSend={(craft) => {
        onSend(rock.id, craft);
      }}
    />
  );
}

/**
 * A wreck field, and what it would take to go and get it. D32.
 *
 * A field does not move, so this is a plain flight to a fixed point — no
 * interception solve, unlike a rock. Everything else is the asteroid host's shape,
 * because to the player it is the same kind of decision.
 */
function DebrisFocusHost({
  field,
  planets,
  runs,
  mining,
  homePosition,
  busy,
  open,
  onToggle,
  onClose,
  onSend,
}: {
  field: {
    id: string;
    /** Null for a pirate battle: the fight had no world under it. D150. */
    planetId: string | null;
    at: { x: number; y: number; z: number };
    alloy: number;
    crystal: number;
    deuterium: number;
    minutesLeft: number;
  } | undefined;
  planets: readonly { id: string; name: string; position: { x: number; y: number; z: number } }[];
  runs: readonly MiningRun[];
  mining: MiningView | undefined;
  homePosition: { x: number; y: number; z: number } | undefined;
  busy: boolean;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSend: (fieldId: string, craft: number) => void;
}) {
  const planetQuery = usePlanet();
  const baseGame = useBaseGame() !== null;
  const { homeFor, onCollect, storeFull } = useHaulHome();
  if (!field) return null;

  /*
    THE FLIGHT IS PRICED AGAINST THE FIELD, NOT AGAINST ITS WORLD. D150.

    This resolved the position by looking the planet up in the drawn list, so a
    wreck whose world was outside the caller's payload quoted no reach at all —
    and a pirate battle, which has no world, could never have quoted one. The
    field carries its own coordinates now, which is also the pair the server
    solves the harvest against.
  */
  const named = field.planetId === null
    ? undefined
    : planets.find((p) => p.id === field.planetId);
  const reach = salvageReachMinutes(homePosition, field.at, mining?.craftSpeed ?? 0, Boolean(planetQuery.data?.vessel));

  const p = planetQuery.data?.planet;

  return (
    <DebrisFocus
      field={field}
      planetName={named?.name}
      craftAvailable={baseGame ? Math.min(1, planetQuery.data?.fleet.PROSPECTOR ?? 0) : (planetQuery.data?.fleet.PROSPECTOR ?? 0)}
      craftHold={mining?.craftHold ?? 0}
      reachMinutes={reach}
      atHome={homeFor(reach)}
      onCollect={onCollect}
      storeFull={storeFull}
      run={runForPlanetTarget(runs, p?.id, { kind: 'debris', id: field.id })}
      /** The lane the rule exists for: a field over your own world. D183. */
      craftReadyAt={mining?.craftReadyAt ?? null}
      craftCooldowns={mining?.craftCooldowns}
      launchBlock={launchFault(planetQuery.data?.faults, 'prospector', planetQuery.data?.silentSpace === true) ?? undefined}
      busy={busy}
      open={open}
      onToggle={onToggle}
      onClose={onClose}
      onSend={(craft) => {
        onSend(field.id, craft);
      }}
    />
  );
}
