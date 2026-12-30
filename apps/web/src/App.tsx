import { TrainingDoor } from './onboarding/TrainingDoor.js';
import { onlineManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { gameCovered, sceneOwnsSession, useJump, useJumpPressed } from './starter/jump.js';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { settleDoc } from '@astera/rules/base2d';
import { useAnalyticsScreen } from './lib/playerAnalytics/useAnalyticsScreen.js';
import { useTranslation } from 'react-i18next';
import { useSession } from './session/useSession.js';
import { useEventStream } from './session/useEventStream.js';
import { useLiveAlerts } from './session/useLiveAlerts.js';
import { ArenaGate } from './arena/ArenaGate.js';
import { canEnterArena, canOpenArenaSandbox } from './arena/flags.js';
import { canOpenStarterPreview } from './starter/preview.js';
import { arenaCredential, useArenaAccess } from './arena/access.js';
import { arenaDoor, pageStorage, takeArenaDoor } from './arena/freshEntry.js';
import { roomyRenderer } from './arena/room.js';
import { useApi } from './api/context.js';
import { ApiError } from './api/client.js';
import { v2BaseQuery } from './v2base/baseQuery.js';
import { gateOf } from './v2base/gate.js';
import { atGalaxy, opened, shownPanel, type Place } from './v2base/place.js';
import { knownFlags, readFlags, tutorialOn, tutorialStep } from './v2base/tutorial.js';
import { LandingScreen } from './screens/LandingScreen.jsx';
const StarterPreview = lazy(() => import('./starter/StarterPreview.js'));
const BattleSimulator = lazy(() => import('./battle-simulator/BattleSimulator.js').then(module => ({ default: module.BattleSimulator })));
const ServersScreen = lazy(() => import('./screens/ServersScreen.jsx').then(module => ({ default: module.ServersScreen })));
import type { Panel, PanelStop } from './screens/GalaxyView.jsx';
const BaseGameHost = lazy(() => import('./v2base/BaseGame.js').then(module => ({ default: module.BaseGameHost })));
const GalaxyView = lazy(() => import('./screens/GalaxyView.jsx').then(module => ({ default: module.GalaxyView })));
import { LoadingScreen } from './shell/LoadingScreen.js';
import { LiveUpdateGate, UpdateReadyCard } from './shell/LiveUpdate.js';
import { useAmbientMusic, useOpeningQuiet } from './lib/music.js';
import { useSoundEffects } from './lib/sound.js';
import { WorldProvider } from './api/world.js';
import { LocalAlertSync } from './shell/LocalAlertSync.js';
import type { PushDestination } from './platform/push.js';
import { PushDeviceSync } from './shell/PushDeviceSync.js';
import { PushOpenRoute } from './shell/PushOpenRoute.js';
import { BlockedScreen } from './shell/BlockedScreen.js';
const ArrivalHost = lazy(() => import('./starter/ArrivalHost.js').then(module => ({ default: module.ArrivalHost })));
const NewcomerScenarioLock = lazy(() => import('./starter/NewcomerScenarioHost.js').then(module => ({ default: module.NewcomerScenarioLock })));
const GameShell = lazy(() => import('./v2/shell/GameShell.js').then(module => ({ default: module.GameShell })));
import { WebLandingGate } from './landing/public/WebLandingGate.js';
import { runtime } from './platform/runtime.js';
import { useUpdateRequired } from './platform/updateGate.js';
import { UpdateRequired } from './shell/UpdateRequired.js';
import { useMaintenance } from './platform/maintenanceGate.js';
import { MaintenanceScreen } from './shell/MaintenanceScreen.js';
import { dismissProfile, leaveProfile, useProfileRoute } from './shell/profileRoute.js';
import { ProfileHost } from './shell/ProfileHost.js';
import { commanderKnownHere } from './lib/returning.js';
import { arrivedByInvite } from './lib/invite.js';
import { installProfile } from './brand/installProfile.js';
import { InviteArrival } from './v2base/invites/InviteArrival.js';
import { InviteRedeem } from './v2base/invites/InviteRedeem.js';
import type { StripFocus } from './lib/airborne.js';
import { AppNotice } from './shell/AppNotice.js';
import {
  nextPanelFocus,
  nextPanelStop,
  type PanelFocusRequest,
  type PanelStopRequest,
} from './shell/panelRoute.js';

/**
 * THREE SCREENS, ONE OF WHICH IS THE GAME.
 *
 * `landing` and `servers` exist to get a player to the third and are never seen
 * again inside a season (D21). The third is the whole product:
 *
 * The galaxy, framed by the Gözlemevi shell (`v2/shell/GameShell.tsx`): the top bar
 * and the Now line above it, five labelled tabs below it (K1). The galaxy never
 * closes — every tab but Galaxy opens a page over it, and the dock stays one press
 * from any page. What must be true at all times still is: what you are holding
 * (the meters), what is coming soonest (the Now line), and what is in the air
 * (the Fleet tab's ring) — Design Law #1, "every session must end with something
 * in flight", kept visible.
 *
 * THE RETURN OVERLAY IS GONE. D23.
 *
 * "While you were gone" was a full-screen modal on the way in, and on a phone it
 * fired far more often than the absence it described: backgrounding a browser tab
 * evicts the page, coming back remounts the app, and the app cold-started into the
 * overlay again — after ninety seconds away, over and over. An interruption that
 * frequent stops being news and becomes a door to close, which is worse than
 * nothing because it trains the player to dismiss the one surface the design
 * wanted them to read.
 *
 * The news itself did not go anywhere. Every line it carried is an event, and
 * events live in Signals, where the beacon pulses until they are read and they can
 * be read when the player chooses rather than before they are allowed in. What is
 * still in flight is on the Now line and the Fleet tab, permanently — a stronger reading
 * of Design Law #1 than a screen shown once and dismissed.
 */
function SessionApp() {
  const profileOpen = useProfileRoute();
  /**
   * THE WHOLE TREE SUBSCRIBES TO THE LANGUAGE HERE, AND ONLY HERE.
   *
   * `useTranslation` re-renders its component when `languageChanged` fires, and
   * nothing below this is memoised — so one subscription at the root repaints
   * every screen at once. That is what lets `format.ts`, `time.ts` and the
   * `i18n/names.ts` lookups stay plain functions instead of hooks: they read the
   * live instance, and the render that reads them is already happening.
   */
  const { t } = useTranslation();
  const {
    session,
    authenticate,
    chooseServer,
    signOut,
    retry,
    rehearse,
    leaveRehearsal,
    signInInstead,
    loginFromRehearsal,
    claim,
    updateCountry,
    setStarterGuide,
    rollover,
  } = useSession({ autoTraining: location.pathname !== '/profile' });
  const ready = session.phase === 'ready';
  const [academyReplay, setAcademyReplay] = useState(false);
  // A page loaded afresh to go into the Yarık, or back out of it (`freshEntry`, S22 32-bit Chrome).
  const [door] = useState(() => takeArenaDoor(pageStorage()));
  const [arenaOpen, setArenaOpen] = useState(door === 'enter');
  const api = useApi();
  /** v2 (notebook §10.7, 4.3): signed in, ask for the v2 base; a v1 server's 404 keeps the v1 game. */
  const signedIn = session.phase === 'servers' || session.phase === 'ready';
  const queries = useQueryClient();
  const v2Probe = useQuery({
    ...v2BaseQuery(api, queries), enabled: signedIn,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
  const gate = gateOf({ enabled: signedIn, hasData: v2Probe.data !== undefined, error: v2Probe.error });
  const arenaAllowed = useArenaAccess(api, ready && gate === 'v1');

  /**
   * ABOVE EVERY EARLY RETURN IN THIS COMPONENT, and it has to be.
   *
   * The score runs for the whole session — the front door, the rehearsal and the
   * galaxy are one continuous piece of music, not three. Called from a branch it
   * would unmount and remount on every phase change, which restarts the track
   * from the top each time a player signs in.
   */
  useOpeningQuiet(session.phase === 'starting' || session.phase === 'rehearsing' || session.phase === 'ready');
  useAmbientMusic();
  useSoundEffects();

  const jump = useJump();
  const pressed = useJumpPressed();
  const onShip = session.phase === 'ready' && Boolean(session.me.vessel);
  // From the press the stream says nothing: it would move the session under the scene (playtest 2026-11-09).
  useEventStream(ready && !academyReplay && !sceneOwnsSession(jump, pressed, onShip), rollover);
  // The session moves to the planet under the last beat of the jump, so the fade lands on the real thing.
  // Until it stands there the ship is not drawn: its screens would only ask a server that has moved on.
  const covered = gameCovered(jump, onShip);
  // While the ship flies in the galaxy view, that view stays as it was pressed: nothing is read under it.
  // The server has moved the commander on, and a read now would answer for a ship that has left.
  const flyingHere = jump?.inGame === true && jump.stage === 'flight';
  useEffect(() => {
    if (!flyingHere) return;
    // The sheet the press was made in steps aside: the flight is the galaxy view itself.
    setPlace(atGalaxy());
    onlineManager.setOnline(false);
    return () => { onlineManager.setOnline(true); };
  }, [flyingHere]);
  useEffect(() => {
    if (jump?.stage !== 'reveal' || jump.replay || session.phase !== 'ready' || !session.me.vessel) return;
    setPlace(atGalaxy());
    rollover();
  }, [jump?.stage, jump?.replay, rollover, session]);
  useLiveAlerts(ready && !academyReplay);

  const [place, setPlace] = useState<Place>({ panel: door === 'leave' ? 'ship' : null, base: false });
  // Brand-new v2 commanders (onboarding active, KM 1) land straight on their 3D base so Step 1 starts immediately.
  const autoOpenedBase = useRef(false);
  useEffect(() => {
    if (!signedIn) { autoOpenedBase.current = false; return; }
    if (!ready || gate !== 'v2' || !v2Probe.data || autoOpenedBase.current) return;
    autoOpenedBase.current = true;
    if (!tutorialOn()) return;
    const settled = settleDoc(v2Probe.data.doc, Math.max(Date.now(), v2Probe.data.doc.econ.settledAt));
    if (tutorialStep(settled, knownFlags(readFlags(), v2Probe.data.doc)) !== null) {
      setPlace((current) => (current.base || current.panel !== null ? current : { panel: null, base: true }));
    }
  }, [signedIn, ready, gate, v2Probe.data]);
  const panel = shownPanel(place);
  const toGalaxy = useCallback(() => { setPlace(atGalaxy()); }, []);
  const analyticsToken = useCallback(() => api.accessToken, [api]);
  const analyticsSceneReady = useAnalyticsScreen(arenaOpen ? 'arena' : session.phase, 'me' in session ? session.me.accountId : null, analyticsToken, panel, academyReplay);
  const [galaxyDrawn, setGalaxyDrawn] = useState(false);
  const [uncovered, setUncovered] = useState(false);
  const sceneReady = useCallback(() => { setGalaxyDrawn(true); analyticsSceneReady(); }, [analyticsSceneReady]);
  /**
   * WHICH SHELF THE PANEL OPENS ON, WHEN THE CALLER KNOWS. D121.
   *
   * Owned here rather than in `GalaxyView` because the request comes from the
   * header — `Signals` sits in `StatusBar`, outside the canvas — and this is the
   * lowest place both of them can see. The counter is what makes a second battle
   * notification land after the reader has already moved off the battles tab.
   */
  const [panelStop, setPanelStop] = useState<PanelStopRequest | null>(null);
  /**
   * WHICH WORLD, WHICH TAB, WHICH ROW — for a notification that names all three.
   *
   * Beside `panelStop` and owned here for the same reason: `Signals` lives in the header,
   * outside the canvas, and this is the lowest place both it and `GalaxyView` can see.
   */
  const [panelFocus, setPanelFocus] = useState<PanelFocusRequest | null>(null);
  const openPanel = (
    next: Panel,
    stop?: PanelStop,
    reportMissionId?: string,
    focus?: { planetId?: string; group?: string; itemId?: string },
  ): void => {
    dismissProfile();
    setPanelStop((current) => nextPanelStop(current, stop, reportMissionId));
    setPanelFocus((current) => nextPanelFocus(current, focus));
    setPlace((current) => opened(current, next, gate === 'v2'));
  };
  const [tapped, setTapped] = useState<PushDestination | null>(null);
  const [planetFocus, setPlanetFocus] = useState<{ planetId: string; request: number; dossier?: boolean; select?: boolean } | null>(null);
  const [craftFocus, setCraftFocus] = useState<{ focus: StripFocus; request: number } | null>(null);
  const focusPlanet = (planetId: string, options?: { dossier?: boolean; select?: boolean }): void => {
    dismissProfile();
    toGalaxy();
    setPlanetFocus((current) => ({
      planetId,
      request: (current?.request ?? 0) + 1,
      ...(options?.dossier ? { dossier: true } : {}),
      // A world row in the desk outline SELECTS the world, as the Worlds sheet does.
      ...(options?.select ? { select: true } : {}),
    }));
  };
  const focusCraft = (focus: StripFocus): void => {
    dismissProfile();
    toGalaxy();
    setCraftFocus((current) => ({ focus, request: (current?.request ?? 0) + 1 }));
  };

  /**
   * D23. Every transition between screens shows the same frame.
   *
   * There is no measurable fraction here — the wait is a round trip to a server,
   * not a list of files — so the rail sweeps rather than fills. Saying "62%" of a
   * request nobody can decompose would be the exact dishonesty `LoadingScreen`
   * refuses.
   */
  const publicWeb = (import.meta.env.VITE_ASTERA_PLATFORM ?? 'web') === 'web' && runtime() === 'web';
  if (covered) return null;
  if (session.phase === 'starting' && publicWeb && !commanderKnownHere()) return <WebLandingGate restoring onAuthenticate={authenticate} onBegin={rehearse} />;
  if (session.phase === 'starting') {
    return <LoadingScreen caption={t('loading.contact')} />;
  }

  if (session.phase === 'landing') {
    const FrontDoor = publicWeb ? WebLandingGate : LandingScreen;
    return (
      <FrontDoor restoring={false}
        onAuthenticate={authenticate}
        {...(session.securityNotice ? { securityNotice: session.securityNotice } : {})}
        {...(session.loginEmail ? { loginEmail: session.loginEmail } : {})}
        onBegin={rehearse}
        {...(session.open === undefined ? {} : { open: session.open })}
        {...(session.error === undefined ? {} : { error: session.error })}
      />
    );
  }

  /**
   * THE REHEARSAL OWNS THE WHOLE SCREEN, INCLUDING ITS OWN API AND CACHE. D56.
   *
   * It is not wrapped in the app's providers on purpose: everything it holds
   * describes a planet that does not exist, and the session that follows must
   * never read a byte of it.
   */
  if (session.phase === 'rehearsing') {
    return (
      <TrainingDoor
        onClaim={claim}
        onLogin={loginFromRehearsal}
        onSignIn={signInInstead}
        onLeave={leaveRehearsal}
      />
    );
  }

  if (gate === 'pending') return <LoadingScreen caption={t('loading.contact')} />;

  if (session.phase === 'servers') {
    return (
      <ServersScreen
        displayName={session.me.displayName}
        latestResult={session.me.latestResult}
        onChoose={(code) => {
          void chooseServer(code);
        }}
        onSignOut={() => {
          void signOut();
        }}
        {...(session.error === undefined ? {} : { error: session.error })}
      />
    );
  }

  if (session.phase === 'blocked') {
    if (publicWeb) return <LandingScreen onAuthenticate={authenticate} onBegin={rehearse} error={session.message} onRetry={retry} />;
    return <BlockedScreen message={session.message} onRetry={retry} />;
  }

  if (academyReplay) return <TrainingDoor replay onClaim={() => Promise.reject(new Error('REPLAY_ONLY'))}
    onSignIn={() => { setAcademyReplay(false); }} onLeave={() => { setAcademyReplay(false); }} />;

  const through = (way: 'enter' | 'leave'): 'page' | 'reload' => arenaDoor(way, { roomy: roomyRenderer(), storage: pageStorage(), reload: () => { location.reload(); } });
  if (arenaOpen) return <ArenaGate credential={() => arenaCredential(api)} onLeave={() => { if (through('leave') === 'page') { setArenaOpen(false); setPlace({ panel: 'ship', base: false }); } }} />;

  /*
    THE GÖZLEMEVİ SHELL (docs/ui-v2/gozlemevi.md, F2): top bar and Now line above
    the galaxy, the dock below it, the bell and the Fleet page on top. It replaced
    `StatusBar` and `PendingStrip` here; the rehearsal still draws those until F2.6.
  */
  const shell = (
    <GameShell
      isAdmin={session.me.isAdmin}
      accountId={session.me.accountId}
      commander={session.me.displayName}
      guideOff={session.me.starterGuideOff}
      onGuideOff={() => { void setStarterGuide(true); }}
      panel={profileOpen ? 'profile' : panel}
      onPanel={openPanel}
      onFocusPlanet={focusPlanet}
      onFocusCraft={focusCraft}
      galaxy={({ homeRequest, worldsRequest, centerRequest, clearRequest, onPanel, onOpenChat, onOpenBell }) => (
        <>
        <GalaxyView
          onSceneReady={sceneReady}
          onUncovered={setUncovered}
          panel={profileOpen ? 'profile' : panel}
          onPanel={onPanel}
          panelStop={panelStop}
          panelFocus={panelFocus}
          focusRequest={planetFocus}
          craftFocusRequest={craftFocus}
          commander={session.me.displayName}
          country={session.me.country}
          isAdmin={session.me.isAdmin}
          pastResult={session.me.latestResult}
          onSignOut={() => {
            void signOut();
          }}
          onCountryChange={updateCountry}
          onPlacementLost={rollover}
          {...(gate === 'v2' ? {} : { onReplayAcademy: () => { toGalaxy(); setAcademyReplay(true); } })}
          {...(session.me.vessel && session.me.starterGuideOff ? { onGuideOn: () => { toGalaxy(); void setStarterGuide(false); } } : {})}
          onEnterArena={gate !== 'v2' && !session.me.vessel && canEnterArena(import.meta.env, arenaAllowed)
            ? () => { if (through('enter') === 'page') { toGalaxy(); setArenaOpen(true); } } : undefined}
          homeRequest={homeRequest}
          worldsRequest={worldsRequest}
          centerRequest={centerRequest}
          clearRequest={clearRequest}
          onOpenChat={onOpenChat}
          onOpenBell={onOpenBell}
        />
        {gate !== 'v2' && !session.me.vessel && <ArrivalHost onPanel={onPanel} onFocusContact={(id) => {
          // The first hunt on the map: the pirate's own rail, with its attack (plan 2026-11-13 §4.7).
          toGalaxy();
          setCraftFocus((current) => ({ focus: { kind: 'contact', id }, request: (current?.request ?? 0) + 1 }));
        }} />}
        {gate !== 'v2' && !session.me.vessel && <NewcomerScenarioLock />}
        {profileOpen && <ProfileHost name={session.me.displayName} country={session.me.country} onCountryChange={updateCountry}
          onSignOut={() => { dismissProfile(); void signOut(); }} onBack={leaveProfile} />}
        </>
      )}
    />
  );
  return (
    <WorldProvider>
      <LocalAlertSync v2={gate === 'v2'} base={v2Probe.data} />
      {gate === 'v2' && <InviteRedeem />}
      <PushDeviceSync />
      <PushOpenRoute onOpen={(to) => { openPanel(to.panel, to.stop, undefined, { planetId: to.planetId }); setTapped(to); }} />
      {gate === 'v2' ? (
        <Suspense fallback={<LoadingScreen caption={t('base2.loading')} />}>
          <BaseGameHost commander={session.me.displayName} warm={galaxyDrawn} uncovered={uncovered} open={place.base} onOpen={() => { openPanel('planet'); }} onClose={toGalaxy} onShowWorld={focusPlanet} onShowRock={(id) => { focusCraft({ kind: 'asteroid', id }); }} onInvites={() => { openPanel('rewards', 'friends'); }} onProbes={() => { openPanel('intel', 'probes'); }} tapped={tapped} onTapped={() => { setTapped(null); }}>{shell}</BaseGameHost>
        </Suspense>
      ) : shell}
    </WorldProvider>
  );
}

const MigrationSequence = lazy(() => import('./galaxy/MigrationSequence.js').then(module => ({ default: module.MigrationSequence })));

/** Above the session and not inside it: the game unmounts under it and comes back as a planet. */
function JumpScene() {
  const jump = useJump();
  return jump && <MigrationSequence jump={jump} />;
}

/** Heavy game branches load after the public page has become useful. */
export function App() {
  const { t } = useTranslation();
  const [sandbox, setSandbox] = useState(() => canOpenArenaSandbox(import.meta.env, location.search));
  const [simulator, setSimulator] = useState(() => new URLSearchParams(location.search).get('simulator') === '1');
  /** An invite link in an Android browser: the app or the browser, before the game starts. */
  const [arriving, setArriving] = useState(() => arrivedByInvite() && runtime() === 'web' && installProfile().os === 'android');
  const updateRequired = useUpdateRequired();
  const maintenance = useMaintenance();
  if (canOpenStarterPreview(import.meta.env, location.search)) return <Suspense fallback={null}><StarterPreview /></Suspense>;
  if (simulator) return <Suspense fallback={<LoadingScreen caption={t('simulator.stageLoading')} />}><BattleSimulator onLeave={() => {
    const url = new URL(location.href); url.searchParams.delete('simulator'); history.replaceState(null, '', url);
    setSimulator(false);
  }} /></Suspense>;
  if (sandbox) return <ArenaGate onLeave={() => {
    const url = new URL(location.href);
    url.searchParams.delete('arena');
    history.replaceState(null, '', url);
    setSandbox(false);
  }} />;
  // A rules change (426) in the app first looks for the release that brings the new rules (OTA F3).
  // Its own key: the game's gate has already opened, and React would otherwise keep it, unchecked.
  if (updateRequired) return <LiveUpdateGate key="update-required" retryMs={30_000}><UpdateRequired /></LiveUpdateGate>;
  if (maintenance) return <MaintenanceScreen endsAt={maintenance.endsAt} />;
  if (arriving) return <InviteArrival onPlay={() => { setArriving(false); }} />;
  return <LiveUpdateGate key="game">
    <Suspense fallback={null}><JumpScene /></Suspense><Suspense fallback={<LoadingScreen caption={t('loading.contact')} />}><SessionApp /></Suspense>
    <UpdateReadyCard />
    {/* Android only: terms, privacy and Agree on the first launch; Agree starts the Meta SDK (K-7 revised). */}
    <AppNotice />
  </LiveUpdateGate>;
}
