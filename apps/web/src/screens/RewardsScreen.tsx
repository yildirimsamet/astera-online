import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REFERRAL } from '@astera/rules';
import { useDailyQuests, useGoalRewardsWaiting, useRewards, useTrophyRoad, useVictoryChest, useWelcome } from '../api/queries.js';
import type { InviteClaim } from '../api/referralSchemas.js';
import { BayCard, GameTabs, Glyph, artIconSrc } from '../game-ui/index.js';
import { serverNow } from '../lib/clock.js';
import { full } from '../lib/format.js';
import type { RewardGate } from '../lib/rewardGates.js';
import { canShareFilm } from '../platform/battleShare.js';
import { SHARE_ART, V2_ART } from '../ui/assets.js';
import { useBaseGame } from '../v2base/baseGame.js';
import { FriendsTab } from '../v2base/invites/FriendsTab.js';
import { InviteReward } from '../v2base/invites/InviteReward.js';
import { useInvitesOpen, useReferrals } from '../v2base/invites/useReferrals.js';
import { ShareBoard } from '../v2base/share/ShareBoard.js';
import { useBattleShare } from '../v2base/share/useBattleShare.js';
import { DailyQuests } from './DailyQuests.js';
import { chainArt, useGoalClaims, type GoalClaims } from './goalClaims.js';
import { RewardGoals } from './RewardGoals.js';
import { GoalsUnread, RewardStage } from './RewardStage.js';
import { TrophyRoadScreen } from './TrophyRoadScreen.js';
import { VictoryChestCard } from './VictoryChestCard.js';
import { WatchShelf } from './WatchShelf.js';
import { WelcomeWeek } from './WelcomeWeek.js';
import './rewards.css';

export type RewardsTab = 'today' | 'trophy' | 'boxes' | 'goals' | 'friends' | 'share';

/**
 * THE REWARDS SHEET, IN THE SHOP'S OWN QUALITY (owner 2026-12-31: "baştan sona yeniden, daha kaliteli, daha premium"). A painted
 * rail of rooms. Today is the front: the hangar's deck with everything earned in one capsule, the day's jobs, the rewards an ad
 * pays, and the ways to earn more. The goals, the week's boxes, the invites and the weekly share each have a room of their own.
 * The sheet opens on the boxes while one is ready (owner 2026-11-18), on the invites when only one of those waits, else on Today.
 */
export function RewardsScreen({ commander, onGo, initialTab }: {
  commander: string; onGo?: (gate: RewardGate) => void;
  /** The room a way in asked for; `watch` is Today with the ads' shelf in the middle. */
  initialTab?: RewardsTab | 'watch';
}) {
  const { t } = useTranslation();
  const game = useBaseGame();
  const daily = useDailyQuests();
  const goalsWaiting = useGoalRewardsWaiting();
  const goalsRead = useRewards();
  const trophyRoad = useTrophyRoad();
  const victoryChest = useVictoryChest();
  const welcome = useWelcome();
  const invitesOpen = useInvitesOpen();
  const invites = useReferrals();
  const share = useBattleShare().data;
  const [granted, setGranted] = useState<InviteClaim['granted'] | null>(null);
  const [picked, setPicked] = useState<RewardsTab | undefined>(initialTab === 'watch' ? 'today' : initialTab);

  const week = welcome.data?.welcome;
  const boxReady = week?.box != null && week.readyAt !== null && week.readyAt.getTime() <= serverNow();
  // What the goals' count adds for a ready box is the boxes' own here.
  const tiersWaiting = goalsWaiting - (boxReady ? 1 : 0);
  const chestReady = victoryChest.data?.state === 'claimable' ? 1 : 0;
  const jobsWaiting = (daily.data?.claimable ?? 0) + chestReady;
  const trophyWaiting = trophyRoad.data?.claimable ?? 0;
  const invitesWaiting = invites.data?.claimable ?? 0;
  const best: RewardsTab = boxReady
    ? 'boxes'
    : trophyWaiting > 0 && tiersWaiting === 0 && jobsWaiting === 0
      ? 'trophy'
      : invitesWaiting > 0 && tiersWaiting === 0 && jobsWaiting === 0 && trophyWaiting === 0
        ? 'friends'
        : 'today';
  // Once everything is read the room stays: taking what waited in it must not move the player to another.
  const waitingReads = [daily, goalsRead, welcome, invites, ...(game !== null ? [trophyRoad, victoryChest] : [])];
  if (picked === undefined && !waitingReads.some((read) => read.isLoading)) setPicked(best);

  const rooms = [
    { id: 'today' as const, label: t('rewards.tabs.today'), img: artIconSrc('hud-daily'), badge: jobsWaiting },
    ...(week?.box != null || picked === 'boxes' ? [{ id: 'boxes' as const, label: t('rewards.tabs.boxes'), img: artIconSrc('gift'), badge: boxReady ? 1 : 0 }] : []),
    { id: 'goals' as const, label: t('rewards.tabs.goals'), img: artIconSrc('menu-missions'), badge: tiersWaiting },
    ...(game !== null ? [{ id: 'trophy' as const, label: t('rewards.tabs.trophy'), img: V2_ART.trophy, badge: trophyWaiting }] : []),
    ...(invitesOpen ? [{ id: 'friends' as const, label: t('invite.tab'), img: artIconSrc('menu-friends'), badge: invitesWaiting }] : []),
    ...(game?.share && share && canShareFilm() ? [{ id: 'share' as const, label: t('rewards.tabs.share'), img: artIconSrc('menu-news'), badge: 0 }] : []),
  ];
  const wanted = picked ?? best;
  const room = rooms.some(({ id }) => id === wanted) ? wanted : 'today';
  const go = onGo && ((gate: RewardGate) => {
    if (game && gate.kind === 'build') { game.openBase(); return; }
    onGo(gate);
  });

  return <div data-v2-rewards className="gk-rewards rw">
    <GameTabs rail label={t('rewards.tabs.label')} value={room} onChange={setPicked}
      tabs={rooms.map(({ img, ...tab }) => ({ ...tab, art: <img src={img} alt="" draggable={false} /> }))}
      ids={{ tab: (id) => `rewards-tab-${id}`, panel: (id) => `rewards-panel-${id}` }} />
    <div role="tabpanel" id={`rewards-panel-${room}`} aria-labelledby={`rewards-tab-${room}`} className="rw-room" data-room={room}>
      {(room === 'today' || room === 'goals') && <GoalRooms room={room} commander={commander} baseGame={game !== null} arrive={initialTab === 'watch'} go={go}
        rooms={rooms.map(({ id }) => id)} onRoom={setPicked} shareGems={share?.open ? share.gems : 0} />}
      {room === 'trophy' && <TrophyRoadScreen />}
      {room === 'boxes' && <WelcomeWeek />}
      {room === 'friends' && <FriendsTab live={granted === null} onClaimed={setGranted} />}
      {room === 'share' && game?.share && <ShareBoard onShare={game.share} onBattle={go && (() => { go({ kind: 'intel' }); })} />}
    </div>
    {granted && <InviteReward granted={granted} onDone={() => { setGranted(null); }} />}
  </div>;
}

/** Today and the goals read the same goals, so a claim under way in one is known to the other. */
function GoalRooms({ room, commander, baseGame, arrive, go, rooms, onRoom, shareGems }: {
  room: 'today' | 'goals'; commander: string; baseGame: boolean; arrive: boolean; go: ((gate: RewardGate) => void) | undefined;
  rooms: readonly RewardsTab[]; onRoom: (room: RewardsTab) => void; shareGems: number;
}) {
  const goals = useGoalClaims();
  if (room === 'goals') return <RewardGoals goals={goals} commander={commander} baseGame={baseGame} onGo={go} />;
  return <>
    {goals.isError || goals.isPending ? <GoalsUnread goals={goals} /> : goals.chains.length > 0 && <RewardStage goals={goals} baseGame={baseGame} onGo={go} />}
    {baseGame && <VictoryChestCard onGo={go} />}
    <DailyQuests onGo={go} />
    <WatchShelf arrive={arrive} />
    <MoreWays goals={goals} rooms={rooms} onRoom={onRoom} shareGems={shareGems} />
  </>;
}

/** An account's name keeps its own letters: Turkish capitals would dot its "i" and name somebody else. */
function Handled({ text, handle }: { text: string; handle: string }) {
  const [before = '', after = ''] = text.split(handle);
  return <>{before}<span lang="en">{handle}</span>{after}</>;
}

/** WHAT ELSE PAYS, each card a door to its room: a friend, the week's shared victory, the community's one-time bonus. */
function MoreWays({ goals, rooms, onRoom, shareGems }: { goals: GoalClaims; rooms: readonly RewardsTab[]; onRoom: (room: RewardsTab) => void; shareGems: number }) {
  const { t } = useTranslation();
  const social = goals.chains.find((chain) => chain.metric === 'grant')?.tiers.find((tier) => tier.state !== 'claimed');
  const ways: { to: RewardsTab; art: string; look: string; title: string; handle?: string; gems: number }[] = [
    ...(rooms.includes('friends') ? [{ to: 'friends' as const, art: artIconSrc('menu-friends'), look: 'var(--gk-info)', title: t('rewards.more.invite'), gems: REFERRAL.tiers[0]?.gems ?? 0 }] : []),
    ...(rooms.includes('share') && shareGems > 0 ? [{ to: 'share' as const, art: SHARE_ART.drone, look: 'var(--gk-stat-housing)', title: t('share.boardTitle'), gems: shareGems }] : []),
    ...(social ? [{ to: 'goals' as const, art: chainArt('SOCIAL', true), look: 'var(--gk-self)', title: t('rewards.chains.SOCIAL.name'), handle: t('rewards.social.handle'), gems: social.gems }] : []),
  ];
  if (ways.length === 0) return null;
  return <section data-testid="reward-more" className="rw-shelf" aria-labelledby="rw-more">
    <header className="rw-shelf__head"><h3 id="rw-more" className="gk-display">{t('rewards.more.title')}</h3></header>
    <ul className="rw-shelf__cards">
      {ways.map((way) => <li key={way.to}>
        <BayCard size={ways.length === 3 ? 'third' : 'half'} art={way.art} look={way.look} title={way.handle ? <Handled text={way.title} handle={way.handle} /> : way.title} spoken={`${way.title}. ${way.gems > 0 ? `+${full(way.gems)} ${t('skins.gemsTab')}` : ''}`}
          onPress={() => { onRoom(way.to); }} foot={<><b>{t('rewards.go')}</b><Glyph id="next" /></>}>
          {way.gems > 0 && <span className="gk-cost__part gk-num"><img src={V2_ART.gem} alt="" draggable={false} />+{full(way.gems)}</span>}
        </BayCard>
      </li>)}
    </ul>
  </section>;
}
