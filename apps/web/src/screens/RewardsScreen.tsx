import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ALL_REWARD_CHAIN_IDS, type AnyRewardChainId } from '@astera/rules';
import { useClaimAllRewards, useClaimReward, useDailyQuests, useGoalRewardsWaiting, usePlanet, useRewards, useWelcome } from '../api/queries.js';
import { useWorld } from '../api/world.js';
import type { RewardChainView, RewardTierView } from '../api/schemas.js';
import { compact, full } from '../lib/format.js';
import { useAccordion } from '../lib/accordion.js';
import { haptic } from '../lib/haptics.js';
import { OWN_SOUND, playSound } from '../lib/sound.js';
import { useOwnPress } from '../ui/kit/useOwnPress.js';
import { Banner, CostLine, EmptyState, GameButton, GameTabs, Glyph, InfoPeek, ProgressBar, RewardPod, artIconSrc, type GlyphId } from '../game-ui/index.js';
import { describe, useToast } from '../ui/Toast.js';
import { serverNow } from '../lib/clock.js';
import { nextRewardGoal, rewardGate, type RewardGate } from '../lib/rewardGates.js';
import { WelcomeWeek } from './WelcomeWeek.js';
import { DailyQuests } from './DailyQuests.js';
import { FreeGemsRow } from './FreeGems.js';
import { useBaseGame } from '../v2base/baseGame.js';
import type { InviteClaim } from '../api/referralSchemas.js';
import { ShareBoard } from '../v2base/share/ShareBoard.js';
import { FriendsTab } from '../v2base/invites/FriendsTab.js';
import { InviteReward } from '../v2base/invites/InviteReward.js';
import { useInvitesOpen, useReferrals } from '../v2base/invites/useReferrals.js';

const CHAIN_GLYPH: Record<AnyRewardChainId, GlyphId> = {
  PROBE: 'eye', RAID: 'attack', TROPHIES: 'ranking', CORE: 'home', SHIPYARD: 'rocket',
  REFINERY: 'fuel', EXTRACTOR: 'mine', SHIPS: 'rocket', AEGIS: 'shield',
  VAULT: 'lock', PIRATE: 'pirate', MINE: 'asteroid', SALVAGE: 'debris', SOCIAL: 'crate',
};

/** How long an opened pod keeps what was in it on show before the next one stands in its place. */
const LOOT_MS = 1800;

type KnownChain = RewardChainView & { id: AnyRewardChainId };
const known = (chain: RewardChainView): chain is KnownChain =>
  ALL_REWARD_CHAIN_IDS.some((id) => id === chain.id);

function chainCopyKey(id: AnyRewardChainId, baseGame: boolean): AnyRewardChainId | 'CORE_V2' | 'RAID_V2' {
  if (baseGame && id === 'CORE') return 'CORE_V2';
  if (baseGame && id === 'RAID') return 'RAID_V2';
  return id;
}

function PrizeLine({ alloy, crystal, deuterium = 0, gems = 0 }: { alloy: number; crystal: number; deuterium?: number; gems?: number }) {
  return (
    <CostLine
      cost={{
        alloy,
        crystal,
        ...(deuterium > 0 ? { deuterium } : {}),
        ...(gems > 0 ? { gem: gems } : {}),
      }}
    />
  );
}

/** What a claim paid, in words. A reward of gems alone names no resources. */
function grantedText(t: TFunction, { alloy, crystal, gems = 0 }: { alloy: number; crystal: number; gems?: number | undefined }): string {
  return [
    ...(alloy > 0 || crystal > 0 ? [t('rewards.granted', { alloy: compact(alloy), crystal: compact(crystal) })] : []),
    ...(gems > 0 ? [`+${compact(gems)} ${t('skins.gemsTab')}`] : []),
  ].join(' · ');
}

export type RewardsTab = 'daily' | 'goals' | 'friends';

/**
 * THE REWARDS SHEET IN TWO TABS (owner, 2026-11-24): Daily holds the day's quests, Goals the standing milestone
 * ladders and the commander's seven boxes. The daily list has its own key on the galaxy and opens there; every
 * other way in lands on the goals, as the sheet always did. Each tab carries the count of what waits behind it.
 * On v2 the day's three jobs stand there (owner 2026-12-26), without a key of their own: the tab opens first when a reward
 * waits in it and no goal does. Friends stands beside the goals where the server has invites open (owner 2026-12-23), and
 * opens first when the only reward waiting is there. With the goals alone there are no tabs at all.
 */
export function RewardsScreen({ commander, onGo, initialTab }: { commander: string; onGo?: (gate: RewardGate) => void; initialTab?: RewardsTab }) {
  const { t } = useTranslation();
  const baseGame = useBaseGame() !== null;
  const daily = useDailyQuests().data;
  const goalsWaiting = useGoalRewardsWaiting();
  const invitesOpen = useInvitesOpen();
  const invitesWaiting = useReferrals().data?.claimable ?? 0;
  const [picked, setTab] = useState<RewardsTab>(initialTab ?? (goalsWaiting > 0 ? 'goals' : baseGame && daily && daily.claimable > 0 ? 'daily' : invitesWaiting > 0 ? 'friends' : 'goals'));
  const [granted, setGranted] = useState<InviteClaim['granted'] | null>(null);
  const tabs = [
    ...(daily && daily.quests.length > 0 ? [{ id: 'daily' as const, label: t('rewards.tabs.daily'), badge: daily.claimable }] : []),
    { id: 'goals' as const, label: t('rewards.tabs.goals'), badge: goalsWaiting },
    ...(invitesOpen ? [{ id: 'friends' as const, label: t('invite.tab'), badge: invitesWaiting }] : []),
  ];
  if (tabs.length === 1) return <RewardGoals commander={commander} onGo={onGo} />;
  const tab = tabs.some(({ id }) => id === picked) ? picked : 'goals';
  return <div className="gk-rewards gk-rewards--tabs">
    <GameTabs
      label={t('rewards.tabs.label')}
      tabs={tabs}
      value={tab}
      onChange={setTab}
      ids={{ tab: (id) => `rewards-tab-${id}`, panel: (id) => `rewards-panel-${id}` }}
    />
    <div role="tabpanel" id={`rewards-panel-${tab}`} aria-labelledby={`rewards-tab-${tab}`}>
      {tab === 'daily' ? <DailyQuests onGo={onGo} /> : tab === 'friends' ? <FriendsTab live={granted === null} onClaimed={setGranted} /> : <RewardGoals commander={commander} onGo={onGo} />}
    </div>
    {granted && <InviteReward granted={granted} onDone={() => { setGranted(null); }} />}
  </div>;
}

/** The server owns progress and credits. This surface makes the next act and payout legible. */
function RewardGoals({ commander, onGo }: { commander: string; onGo?: ((gate: RewardGate) => void) | undefined }) {
  const { t } = useTranslation();
  const game = useBaseGame();
  const baseGame = game !== null;
  const handleGo = onGo
    ? (gate: RewardGate) => {
        if (game && gate.kind === 'build') { game.openBase(); return; }
        onGo(gate);
      }
    : undefined;
  const { data, isPending, isError, refetch } = useRewards();
  const welcome = useWelcome().data?.welcome;
  const boxReady = welcome?.box != null && welcome.readyAt !== null && welcome.readyAt.getTime() <= serverNow();
  // Opening the box must not move the board: it would be built anew, without the moment of what was won.
  const [boardFirst, setBoardFirst] = useState(false);
  if (boxReady && !boardFirst) setBoardFirst(true);
  const planet = usePlanet();
  const { capitalPlanetId, worlds } = useWorld();
  const claim = useClaimReward();
  const claimAll = useClaimAllRewards();
  const say = useToast();
  const ladder = useAccordion('rewards', []);

  const chains = useMemo(() => {
    const rows = (data?.chains ?? []).filter(known);
    // The community bonus remains pinned (owner); ready goals retain server order within their group.
    const social = rows.filter((chain) => chain.metric === 'grant');
    const goals = rows.filter((chain) => chain.metric !== 'grant');
    return [...social, ...goals.filter((chain) => chain.tiers.some((tier) => tier.state === 'claimable')),
      ...goals.filter((chain) => !chain.tiers.some((tier) => tier.state === 'claimable'))];
  }, [data]);

  // The pod just opened keeps its loot on show for a moment, whatever the list says meanwhile.
  const [opened, setOpened] = useState<RewardTierView | null>(null);
  useEffect(() => {
    if (opened === null) return;
    const timer = window.setTimeout(() => { setOpened(null); }, LOOT_MS);
    return () => { window.clearTimeout(timer); };
  }, [opened]);

  if (isError) return <div role="alert" className="gk-rewards gk-rewards--state">
    <Banner tone="hostile" title={t('surface.unreachable', { what: t('surface.whatRewards') })}
      action={<GameButton size="sm" glyph="refresh" onPress={() => { void refetch(); }}>{t('surface.retry')}</GameButton>} />
  </div>;
  if (isPending) return <div aria-busy="true" aria-label={t('rewards.title')} className="gk-rewards gk-rewards--state">
    {[0, 1, 2].map((index) => <div key={index} className="gk-well gk-rewards__ghost" />)}
  </div>;
  if (chains.length === 0) return <div data-v2-rewards className="gk-rewards gk-rewards--state">
    <EmptyState art={artIconSrc('gift')} title={t('rewards.empty')} body={t('rewards.emptyHint')}
      action={<GameButton glyph="refresh" onPress={() => { void refetch(); }}>{t('surface.retry')}</GameButton>} />
  </div>;

  // Credits go to the capital even while a colony is selected. Overflow is per single claim.
  const held = capitalPlanetId
    ? worlds.find((world) => world.planet.id === capitalPlanetId)?.planet
    : planet.data?.planet;
  const tiers = chains.flatMap((chain) => chain.tiers);
  const taken = tiers.filter((tier) => tier.state === 'claimed').length;
  const ready = tiers.filter((tier) => tier.state === 'claimable');
  const overflowing = held !== undefined && ready.some((tier) =>
    held.alloy + tier.alloy > held.alloyCap || held.crystal + tier.crystal > held.crystalCap);
  const onClaim = (id: string) => {
    haptic('commit');
    claim.mutate(id, {
      onSuccess: (result) => {
        say(grantedText(t, result.granted));
      },
      onError: (error) => { say(describe(error), 'error'); },
    });
  };
  // Every waiting tier in one move (plan 2026-11-06 §7.1 R4): the pod opens on the sum, with a sound and a knock.
  const onClaimAll = () => {
    haptic('thunk');
    claimAll.mutate(undefined, {
      onSuccess: (result) => {
        playSound('unseal');
        setOpened({
          id: 'all',
          goal: 0,
          alloy: result.granted.alloy,
          crystal: result.granted.crystal,
          deuterium: result.granted.deuterium,
          gems: result.granted.gems,
          state: 'claimed',
        });
        say(grantedText(t, result.granted));
      },
      onError: (error) => { say(describe(error), 'error'); },
    });
  };
  // R3: with nothing waiting, the panel still says what to do next, and goes there (R6).
  const next = onGo ? nextRewardGoal(chains) : null;
  const nextGate = next ? rewardGate(next.chain.id) : null;
  const pod = opened ?? ready[0];
  // E5: the claim being taken spins; every other claim rests until it lands, rather than spinning too.
  const claiming = claim.isPending ? claim.variables : claimAll.isPending ? 'all' : null;
  const podChain = pod ? chains.find((chain) => chain.tiers.some((tier) => tier.id === pod.id)) : undefined;

  return <div data-v2-rewards className="gk-rewards">
    {/* The badge that led here counts these: taking them all stays under the title while the list scrolls (G-16). */}
    {opened === null && ready.length > 1 && <div className="gk-rewards__all">
      <GameButton tone="self" wide heavy glyph="crate" pending={claimAll.isPending}
        disabledReason={claim.isPending ? t('rewards.takeAll', { count: ready.length }) : null}
        onPress={onClaimAll}>{t('rewards.takeAll', { count: ready.length })}</GameButton>
    </div>}
    {/* A ready commander box is what the gift icon called for: it stands first; a waiting one below (owner 2026-11-18). */}
    {boardFirst && <WelcomeWeek />}
    {pod && <div className="gk-rewards__pod">
      {(podChain !== undefined || pod.id === 'all') && <div data-pod-reward className="gk-cut gk-cut--self gk-rewards__podname">
        <div className="gk-rewards__podrow">
          <span className="gk-label gk-rewards__podkey">{t('rewards.podTask')}:</span>
          <span className="gk-rewards__podval gk-display">
            <Glyph id={podChain ? CHAIN_GLYPH[podChain.id] : 'crate'} />
            <span>{podChain ? `${t(`rewards.chains.${chainCopyKey(podChain.id, baseGame)}.name`)}${podChain.metric === 'grant' ? '' : ` · ${goalText(t, podChain.metric, pod.goal)}`}` : t('rewards.summaryReady')}</span>
          </span>
        </div>
        <div className="gk-rewards__podrow">
          <span className="gk-label gk-rewards__podkey">{t('rewards.podPrize')}:</span>
          <PrizeLine alloy={pod.alloy} crystal={pod.crystal} deuterium={pod.deuterium} gems={pod.gems} />
        </div>
      </div>}
      <RewardPod key={pod.id} label={t('rewards.openPod')} opened={opened !== null}
        onOpen={() => { setOpened(pod); onClaim(pod.id); }}>
        <PrizeLine alloy={pod.alloy} crystal={pod.crystal} deuterium={pod.deuterium} gems={pod.gems} />
      </RewardPod>
    </div>}
    <dl className="gk-cmdr__cells gk-well gk-rewards__sum">
      <div className="gk-cmdr__cell" {...(ready.length > 0 ? { 'data-on': '' } : {})}>
        <dt className="gk-label gk-cmdr__label"><Glyph id="crate" />{t('rewards.summaryReady')}</dt>
        <dd className="gk-cmdr__value gk-display gk-num">{full(ready.length)}</dd>
      </div>
      <div className="gk-cmdr__cell">
        <dt className="gk-label gk-cmdr__label"><Glyph id="check" />{t('rewards.summaryClaimed')}</dt>
        <dd className="gk-cmdr__value gk-display gk-num">{full(taken)} / {full(tiers.length)}</dd>
      </div>
    </dl>
    {!boardFirst && <WelcomeWeek />}
    {game?.share && <ShareBoard onShare={game.share} onBattle={handleGo && (() => { handleGo({ kind: 'intel' }); })} />}
    <FreeGemsRow />
    {next && nextGate && handleGo && <div data-testid="reward-next">
      <Banner tone="info" variant="strip" glyph={CHAIN_GLYPH[next.chain.id]}
        title={t('rewards.next', { name: t(`rewards.chains.${chainCopyKey(next.chain.id, baseGame)}.name`), count: next.left })}
        action={<GoButton onGo={() => { handleGo(nextGate); }} />} />
    </div>}
    <p className="gk-copy">{t('rewards.intro')}</p>
    {overflowing && <Banner tone="warn" title={t(baseGame ? 'rewards.overCapBase' : 'rewards.overCap')} />}
    <ul className="gk-rewards__list">
        {chains.map((chain) => chain.metric === 'grant'
          ? <SocialCard key={chain.id} chain={chain} commander={commander} claiming={claiming} onClaim={onClaim} />
          : <GoalCard key={chain.id} chain={chain} baseGame={baseGame} expanded={ladder.isOpen(chain.id)} onToggle={() => { ladder.toggle(chain.id); }} claiming={claiming} onClaim={onClaim} onGo={handleGo} />)}
    </ul>
  </div>;
}

/** To the place a goal is played (R6): the map for an act, its row for a building. */
function GoButton({ onGo }: { onGo: () => void }) {
  const { t } = useTranslation();
  return <GameButton size="sm" tone="steel" glyph="next" onPress={() => { playSound('tap'); haptic('tap'); onGo(); }}>{t('rewards.go')}</GameButton>;
}

function GoalCard({ chain, baseGame, expanded, onToggle, claiming, onClaim, onGo }: {
  chain: KnownChain; baseGame: boolean; expanded: boolean; onToggle: () => void; claiming: string | null; onClaim: (id: string) => void;
  onGo?: ((gate: RewardGate) => void) | undefined;
}) {
  const { t } = useTranslation();
  const waiting = chain.tiers.some((tier) => tier.state === 'claimable');
  const done = chain.tiers.every((tier) => tier.state === 'claimed');
  const taken = chain.tiers.filter((tier) => tier.state === 'claimed').length;
  const next = chain.tiers.find((tier) => tier.state === 'locked');
  const standing = done ? t('rewards.progressDone') : chain.metric === 'level'
    ? t('rewards.progressLevel', { have: chain.progress })
    : next ? t('rewards.progressCount', { have: chain.progress, need: next.goal }) : full(chain.progress);
  const copyKey = chainCopyKey(chain.id, baseGame);
  const name = t(`rewards.chains.${copyKey}.name`);
  // Every earned payout stays pressable; only history and later locked tiers fold away.
  const visible = expanded ? chain.tiers : chain.tiers.filter((tier) => tier.state === 'claimable' || tier === next);
  const panelId = `reward-tiers-${chain.id}`;
  const fold = useOwnPress(() => { playSound('tab'); haptic('tap'); onToggle(); });
  const gate = rewardGate(chain.id);

  return <li data-reward-chain={chain.id}>
    <article className={`gk-cut gk-reward${waiting ? ' gk-cut--self' : ''}`} {...(done ? { 'data-done': '' } : {})}>
      <div className="gk-reward__head">
        <span className="gk-reward__mark" {...(waiting ? { 'data-on': '' } : {})}><Glyph id={CHAIN_GLYPH[chain.id]} /></span>
        <div className="gk-reward__words">
          <div className="gk-reward__titleline">
            <h3 className="gk-reward__name gk-display">{name}</h3>
            <span className="gk-reward__standing gk-num" {...(waiting ? { 'data-on': '' } : {})}>{standing}</span>
            {gate && onGo && !done && <GoButton onGo={() => { onGo(gate); }} />}
          </div>
          <p className="gk-reward__tag">{t(`rewards.chains.${copyKey}.tag`)}</p>
          <div className="gk-reward__steps" role="img" aria-label={`${t('rewards.summaryClaimed')}: ${String(taken)} / ${String(chain.tiers.length)}`}>
            {chain.tiers.map((tier) => <span key={tier.id} aria-hidden="true" data-state={tier.state} />)}
          </div>
        </div>
      </div>
      <ul id={panelId} className="gk-well gk-reward__tiers">
        {visible.map((tier) => <TierRow key={tier.id} tier={tier} metric={chain.metric} progress={chain.progress} claiming={claiming} onClaim={onClaim} />)}
      </ul>
      {visible.length < chain.tiers.length || expanded ? <button type="button" {...OWN_SOUND} onPointerDown={fold.onPointerDown} onClick={fold.onClick}
        aria-expanded={expanded} aria-controls={panelId} aria-label={`${t('rewards.allMilestones')} · ${name}`}
        className="gk-reward__fold">
        <span>{t('rewards.allMilestones')}<span className="gk-reward__foldcount gk-num">{taken} / {chain.tiers.length}</span></span>
        <Glyph id={expanded ? 'up' : 'down'} />
      </button> : null}
    </article>
  </li>;
}

function SocialCard({ chain, commander, claiming, onClaim }: {
  chain: KnownChain; commander: string; claiming: string | null; onClaim: (id: string) => void;
}) {
  const { t } = useTranslation();
  const tier = chain.tiers[0];
  if (!tier) return null;
  const ready = tier.state === 'claimable';
  const taken = tier.state === 'claimed';
  const forever = taken && chain.scope === 'account';

  return <li data-reward-chain={chain.id}>
    <article className={`gk-cut gk-reward gk-reward--social${ready ? ' gk-cut--self' : ''}`}>
      <div className="gk-reward__head">
        <span className="gk-reward__mark" {...(ready ? { 'data-on': '' } : {})}><Glyph id="crate" /></span>
        <div className="gk-reward__words">
          <p className="gk-label">{t('rewards.social.eyebrow')}</p>
          <h3 className="gk-reward__name gk-display">{t('rewards.chains.SOCIAL.name')}</h3>
          {!taken && chain.scope === 'account' && <p className="gk-reward__tag">{t('rewards.chains.SOCIAL.tag')}</p>}
        </div>
      </div>
      <div className="gk-well gk-reward__prize"><PrizeLine alloy={tier.alloy} crystal={tier.crystal} deuterium={tier.deuterium} gems={tier.gems} /></div>
      {/* The steps are one tap away; the prize line above says what it is worth. */}
      {!taken && <InfoPeek about={t('rewards.social.how')} fact={<span className="gk-reward__tag">{t('rewards.social.howFact')}</span>}
        rule={<>
          <ol className="gk-reward__how">
            <Step n={1}>{t('rewards.social.step1')}</Step>
            <Step n={2}>{t('rewards.social.step2')}<span className="gk-reward__name-copy gk-num">{commander}</span></Step>
            <Step n={3}>{t('rewards.social.step3')}</Step>
          </ol>
          <a href={t('rewards.social.url')} target="_blank" rel="noreferrer noopener" className="gk-reward__link">
            {t('rewards.social.open')}<Glyph id="share" />
          </a>
        </>} />}
      {ready ? <span data-reward-claim={tier.id}><GameButton tone="action" size="lg" wide heavy glyph="crate" pending={claiming === tier.id}
        disabledReason={resting(claiming, tier.id, t('rewards.social.ready'))} onPress={() => { onClaim(tier.id); }}>{t('rewards.social.ready')}</GameButton></span>
        : <p className="gk-reward__after" {...(taken ? { 'data-on': '' } : {})}>
          <Glyph id={taken ? 'check' : 'clock'} />
          <span>{forever ? t('rewards.social.forever') : taken ? t('rewards.claimed') : t('rewards.social.pending')}</span>
        </p>}
    </article>
  </li>;
}

function Step({ n, children }: { n: number; children: ReactNode }) {
  return <li className="gk-reward__step">
    <span className="gk-reward__stepno gk-num">{n}</span>
    <div className="min-w-0">{children}</div>
  </li>;
}

function TierRow({ tier, metric, progress, claiming, onClaim }: {
  tier: RewardTierView; metric: string; progress: number; claiming: string | null; onClaim: (id: string) => void;
}) {
  const { t } = useTranslation();
  const claimed = tier.state === 'claimed';
  const ready = tier.state === 'claimable';
  const target = goalText(t, metric, tier.goal);
  const reach = tier.goal > 0 ? Math.max(0, Math.min(1, progress / tier.goal)) : 1;

  return <li data-reward-tier={tier.id} data-state={tier.state} className="gk-reward__tier">
    <div className="gk-reward__tierline">
      <span className="gk-reward__target gk-display gk-num">{target}</span>
      <span className="gk-reward__state gk-num" {...(ready ? { 'data-on': '' } : {})}>
        {ready ? t('rewards.waiting', { count: 1 }) : claimed ? t('rewards.claimed') : t('rewards.toGo', { count: Math.max(0, tier.goal - progress) })}
      </span>
    </div>
    <div className="gk-reward__tierline">
      <PrizeLine alloy={tier.alloy} crystal={tier.crystal} deuterium={tier.deuterium} gems={tier.gems} />
      {ready && <span data-reward-claim={tier.id}><GameButton size="sm" tone="action" heavy glyph="crate" pending={claiming === tier.id}
        disabledReason={resting(claiming, tier.id, t('rewards.claim'))} onPress={() => { onClaim(tier.id); }}>{t('rewards.claim')}</GameButton></span>}
    </div>
    {!claimed && !ready && <span data-tier-reach className="gk-reward__reach"><ProgressBar value={reach} max={1} tone="crystal" /></span>}
  </li>;
}

/** A goal in its chain's own unit: a level, or a count. */
function goalText(t: TFunction, metric: string, goal: number): string {
  return metric === 'level' ? t('rewards.goalLevel', { n: goal }) : t('rewards.goalCount', { n: goal });
}

/** While another claim is being taken, this one rests under its own name: pressable again once that lands. */
function resting(claiming: string | null, id: string, label: string): string | null {
  return claiming !== null && claiming !== id ? label : null;
}
