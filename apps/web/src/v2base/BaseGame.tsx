import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import type { RaidView } from '../api/v2Schemas.js';
import { serverNow } from '../lib/clock.js';
import { whenIdle } from '../lib/idle.js';
import { coverGalaxy } from '../lib/galaxyCover.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { useToast } from '../ui/Toast.js';
import { LoadingScreen } from '../shell/LoadingScreen.js';
import { LiveRaidScreen } from './LiveRaidScreen.js';
import { ReplayScreen } from './ReplayScreen.js';
import { ScoutScreen, type ScoutTarget } from './ScoutScreen.js';
import { VisitScreen, type VisitTarget } from './VisitScreen.js';
import { MockBattle } from './MockBattle.js';
import { refusalKey } from './names.js';
import { timedRefusal } from '../i18n/errors.js';
import type { StoredResource } from '@astera/rules/base2d';
import type { ShopTab } from './shopModel.js';
import type { ArmyTab } from './ArmySheet.js';
import { setBaseSeason } from '../i18n/names.js';
import { BaseGameContext, BaseScreenContext, type BaseGame, type ChallengePage, type MockFight } from './baseGame.js';
import type { PushDestination } from '../platform/push.js';
import { orbitCall } from './OrbitCall.js';
import { nextRefresh, unfinishedRaid } from './raidModel.js';
import { refusalOf, type Refusal } from './useBaseCommand.js';
import { V2Shell } from './V2Shell.js';
import { GemPurchases } from './GemPurchases.js';
import { ShareReward } from './share/ShareReward.js';
import { ShareStudio } from './share/ShareStudio.js';
import { useShareReturn } from './share/useShareReturn.js';
import type { BattleShare } from '../api/battleShareSchemas.js';
import { useSkins } from '../api/queries.js';
import { OwnSkins } from './shipSkin.js';

/**
 * THE BASE GAME OVER THE OLD GALAXY (owner 2026-12-03: "evren → galaksi → üs"). On a v2 server the galaxy, its
 * flights and its pages are the old ones; the commander's base is a third screen over them, and a battle or its
 * replay covers both. The base is built once, behind the galaxy, and kept: going there and back is only seen (H4).
 */
export function BaseGameHost({ open, warm = false, uncovered = false, onOpen, onClose, onShowWorld, onInvites, tapped = null, onTapped, commander, children }: {
  /** The base is on screen. */
  open: boolean;
  /** The galaxy is drawn: the base may be made ready behind it. */
  warm?: boolean;
  /** The opening screen is gone: what is shown now is seen. */
  uncovered?: boolean;
  /** The commander's name, for the films they share. */
  commander: string;
  onOpen: () => void;
  onClose: () => void;
  /** The rewards, on the friends' invites. */
  onInvites?: () => void;
  /** A tapped push that opens a battle or the log (owner 2026-12-24), until `onTapped` says it was taken. */
  tapped?: PushDestination | null;
  onTapped?: () => void;
  /** The galaxy turned to one world. */
  onShowWorld?: (planetId: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const say = useToast();
  useEffect(() => {
    setBaseSeason(true);
    return () => { setBaseSeason(false); };
  }, []);
  const api = useApi();
  const client = useQueryClient();
  const raidsQuery = useQuery({ queryKey: keys.v2Raids, queryFn: () => api.v2Raids(), refetchInterval: 30_000 });
  const raids = useMemo(() => raidsQuery.data ?? [], [raidsQuery.data]);
  // The skins the commander wears on their own ships (owner 2026-12-16): base, cards and battles show them.
  const skinsQuery = useSkins();
  const ownSkins = useMemo(() => skinsQuery.data?.equipment?.SHIP ?? {}, [skinsQuery.data]);
  const [fighting, setFighting] = useState<RaidView | null>(null);
  // A page that dropped or was refreshed mid-raid goes back to its scout or battle (A); one closed here stays closed.
  const closed = useRef(new Set<string>());
  const back = fighting ? null : unfinishedRaid(raids, closed.current);
  useEffect(() => { if (back) setFighting(back); }, [back]);
  const closeFight = (raid: RaidView) => { closed.current.add(raid.id); setFighting(null); };
  const [watching, setWatching] = useState<{ id: string; mock?: { back: ChallengePage | null } } | null>(null);
  /** A battle with nothing at stake (C3); one over the week's base ends on the challenge screen, asked open again. */
  const [mock, setMock] = useState<MockFight | null>(null);
  const [challengeAsk, setChallengeAsk] = useState<ChallengePage | null>(null);
  // An orbit ends on its own second: ask again then, for the raids and for what the fleet's going home changes.
  const now = serverNow();
  const next = nextRefresh(raids, now);
  useEffect(() => {
    if (next === null) return;
    const timer = window.setTimeout(() => {
      for (const queryKey of [keys.v2Raids, keys.v2Base, keys.v2RaidLog, keys.pending, keys.planet]) void client.invalidateQueries({ queryKey });
    }, Math.max(0, next - serverNow()) + 400);
    return () => { window.clearTimeout(timer); };
  }, [next, client]);
  // A fleet that has just come over its target says so, wherever the commander is: two beeps and two light buzzes
  // (owner 2026-12-18, "dıt dıt").
  const calledId = orbitCall(raids)?.id ?? null;
  useEffect(() => {
    if (calledId === null) return;
    playSound('call');
    haptic('warn');
  }, [calledId]);
  const opener = useRef(onOpen);
  opener.current = onOpen;
  const onRefused = useCallback((r: Refusal) => {
    playSound('refuse');
    haptic('warn');
    say(timedRefusal(r.code, r.params) ?? t(`base2.refuse.${refusalKey(r.code)}`, { km: r.params?.km ?? '' }), 'warn');
  }, [say, t]);
  const turning = useMutation({
    mutationFn: (raid: RaidView) => api.v2AbortRaid(raid.id),
    onSuccess: (view) => {
      playSound('warp');
      client.setQueryData<RaidView[]>(keys.v2Raids, (list) => (list ?? []).map((r) => (r.id === view.id ? view : r)));
      void client.invalidateQueries({ queryKey: keys.pending });
    },
    onError: (error) => {
      onRefused(refusalOf(error));
      void client.invalidateQueries({ queryKey: keys.v2Raids });
    },
  });
  const { mutate: turn } = turning;
  const aborting = turning.isPending ? turning.variables.id : null;
  const attack = useCallback((raid: RaidView) => { setFighting(raid); }, []);
  const watch = useCallback((id: string) => { setWatching({ id }); }, []);
  const watchMock = useCallback((id: string, back: ChallengePage | null = null) => { setWatching({ id, mock: { back } }); }, []);
  const abort = useCallback((raid: RaidView) => { turn(raid); }, [turn]);
  const closer = useRef(onClose);
  closer.current = onClose;
  const inviter = useRef(onInvites);
  inviter.current = onInvites;
  const shower = useRef(onShowWorld);
  shower.current = onShowWorld;
  const [story, setStory] = useState<StoredResource | null>(null);
  const [shelf, setShelf] = useState<ShopTab | null>(null);
  const [armyAsk, setArmyAsk] = useState<ArmyTab | null>(null);
  const [logAsk, setLogAsk] = useState(false);
  const taker = useRef(onTapped);
  taker.current = onTapped;
  const { refetch: readRaids } = raidsQuery;
  useEffect(() => {
    if (!tapped?.open) return;
    taker.current?.();
    if (tapped.open === 'log') { setLogAsk(true); return; }
    // The fleet came over its target while the app was away: the raids at hand are older than the push.
    void readRaids().then(({ data }) => {
      const waiting = data?.find((raid) => raid.missionId === tapped.missionId && raid.role === 'ATTACKER' && raid.status === 'ORBIT_READY');
      if (waiting) setFighting((now) => now ?? waiting);
    });
  }, [tapped, readRaids]);
  const [sharing, setSharing] = useState<{ battle: BattleShare['battle'] } | null>(null);
  const share = useCallback((battle: BattleShare['battle']) => { setSharing({ battle }); }, []);
  const [handsOn, setHandsOn] = useState(false);
  const [baseTaken, setBaseTaken] = useState(true);
  const [tutorialLocked, setTutorialLocked] = useState(false);
  const [scouting, setScouting] = useState<(ScoutTarget & { title: string }) | null>(null);
  const scout = useCallback((target: ScoutTarget & { title: string }) => { setScouting(target); }, []);
  const [visiting, setVisiting] = useState<VisitTarget | null>(null);
  const [ordersFor, setOrdersFor] = useState<string | null>(null);
  const openOrders = useCallback((raidId: string) => { setOrdersFor(raidId); }, []);
  const closeOrders = useCallback(() => { setOrdersFor(null); }, []);
  useEffect(() => { if (!open) setOrdersFor(null); }, [open]);
  const value = useMemo<BaseGame>(() => ({
    raids, attack, abort, aborting, watch, fight: setMock, watchMock, share, onBase: open, handsOn: open && handsOn, tutorialLocked: open && tutorialLocked, ordersFor, openOrders, closeOrders,
    openBase: () => { opener.current(); },
    toGalaxy: () => { closer.current(); },
    showWorld: (planetId) => { shower.current?.(planetId); },
    openStore: (resource) => { opener.current(); setStory(resource); },
    openShop: (tab) => { opener.current(); setShelf(tab); },
    openArmy: (tab) => { opener.current(); setArmyAsk(tab); },
    openInvites: () => { inviter.current?.(); },
    scout, visit: setVisiting,
  }), [raids, attack, abort, aborting, watch, watchMock, share, open, handsOn, tutorialLocked, ordersFor, openOrders, closeOrders, scout]);
  // A scouted or visited base holds a GPU context of its own, as a battle does.
  const covered = fighting !== null || mock !== null || watching !== null || scouting !== null || visiting !== null || sharing !== null;
  const hidden = open || covered;
  /** Nothing else has the screen: gems may arrive, and a post's link be asked for. */
  const free = uncovered && !covered && !(open && baseTaken);
  useShareReturn(free, useCallback(() => { share(null); }, [share]));
  // Built once, then kept: rebuilding it (a new GPU context, its programs and pictures) froze a slow phone for 1.7 s.
  const [built, setBuilt] = useState(open);
  if (open && !built) setBuilt(true);
  useEffect(() => {
    if (!warm || built) return;
    return whenIdle(() => { setBuilt(true); });
  }, [warm, built]);
  useEffect(() => (hidden ? coverGalaxy('whole') : undefined), [hidden]);
  // Not under a battle: that holds a GPU context of its own.
  const base = built && !covered && (
    <Suspense fallback={open ? <div className="v2-base"><LoadingScreen caption={t('base2.loading')} /></div> : null}>
      <V2Shell shown={open} story={story} onStory={setStory} shopShelf={shelf} onShopShelf={setShelf} armyAsk={armyAsk} onArmyAsk={setArmyAsk} logAsk={logAsk} onLogAsk={setLogAsk} challengeAsk={challengeAsk} onChallengeAsk={setChallengeAsk} onHands={setHandsOn} onTaken={setBaseTaken} onTutorialLock={setTutorialLocked} />
    </Suspense>
  );
  return (
    <OwnSkins.Provider value={ownSkins}>
    <BaseGameContext.Provider value={value}>
      {/* The base lies inside the shell, over the galaxy and under its dock and pages (owner 2026-12-04, K5). */}
      <BaseScreenContext.Provider value={base}>
        {/* Kept mounted (its scene is dear to rebuild); under a battle not painted, not drawn and not reachable. */}
        <div className="v2-under" {...(hidden ? { 'data-covered': covered ? 'battle' : 'base' } : {})}>{children}</div>
      </BaseScreenContext.Provider>
      <GemPurchases ready={free} />
      <ShareReward ready={free} />
      {/* A boundary of its own: the game under it never waits for a battle's pictures. */}
      <Suspense fallback={covered ? <div className="v2-base"><LoadingScreen caption={t('base2.loading')} /></div> : null}>
        {scouting !== null && <ScoutScreen target={scouting} title={scouting.title} onClose={() => { setScouting(null); }} />}
        {visiting !== null && <VisitScreen target={visiting} onClose={() => { setVisiting(null); }} />}
        {watching !== null && <ReplayScreen raidId={watching.id} mock={watching.mock !== undefined} onClose={() => { setWatching(null); setChallengeAsk(watching.mock?.back ?? null); }} />}
        {mock && <MockBattle fight={mock} onRefused={onRefused} onDone={() => { setMock(null); if (mock.kind !== 'FRIENDLY') setChallengeAsk('ATTACK'); }} />}
        {fighting && <LiveRaidScreen raid={fighting} onRefused={onRefused} onDone={() => { closeFight(fighting); }}
          onRefit={tutorialLocked ? undefined : () => { closeFight(fighting); value.openArmy?.('SHIPYARD'); }} />}
        {sharing && <ShareStudio battle={sharing.battle} commander={commander} onClose={() => { setSharing(null); }} />}
      </Suspense>
    </BaseGameContext.Provider>
    </OwnSkins.Provider>
  );
}
