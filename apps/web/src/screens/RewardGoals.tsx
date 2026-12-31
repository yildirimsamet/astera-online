import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, GameButton, Glyph, InfoPeek, RewardTrack, WarnPress, artIconSrc } from '../game-ui/index.js';
import { compact, full } from '../lib/format.js';
import { rewardGate, type RewardGate } from '../lib/rewardGates.js';
import { CHAIN_LOOK, chainArt, chainCopyKey, goalText, type GoalClaims, type KnownChain } from './goalClaims.js';
import { GoalsUnread, PurseLine } from './RewardStage.js';

/**
 * THE GOALS' OWN ROOM (owner 2026-12-31): each goal a card with its picture in a lit bay and its prizes along one road, all of
 * them in sight, the earned ones lit to be taken where they stand.
 */
export function RewardGoals({ goals, commander, baseGame, onGo }: { goals: GoalClaims; commander: string; baseGame: boolean; onGo?: ((gate: RewardGate) => void) | undefined }) {
  const { t } = useTranslation();
  const { chains, ready, taking } = goals;
  if (goals.isError || goals.isPending) return <GoalsUnread goals={goals} />;
  if (chains.length === 0) return <EmptyState art={artIconSrc('gift')} title={t('rewards.empty')} body={t('rewards.emptyHint')}
    action={<GameButton glyph="refresh" onPress={goals.reload}>{t('surface.retry')}</GameButton>} />;
  // Here each is taken by itself, so the warning is about a single one, never about a total no press takes.
  const over = ready.some((one) => goals.overflows(one.purse));
  return <>
    {(ready.length > 1 || over) && <div className="rw-goals__head">
      {ready.length > 1 && <GameButton tone="self" wide heavy glyph="crate" pending={taking === 'all'}
        disabledReason={taking !== null && taking !== 'all' ? t('rewards.takeAll', { count: ready.length }) : null}
        onPress={goals.takeAll}>{t('rewards.takeAll', { count: ready.length })}</GameButton>}
      {over && <WarnPress label={t('rewards.tabs.goals')} text={t(baseGame ? 'rewards.overCapBase' : 'rewards.overCap')}><Glyph id="crate" /></WarnPress>}
    </div>}
    <ul className="gk-rewards__list">
      {chains.map((chain) => chain.metric === 'grant'
        ? <SocialCard key={chain.id} chain={chain} commander={commander} claiming={taking} onClaim={goals.take} />
        : <GoalCard key={chain.id} chain={chain} baseGame={baseGame} taking={taking} onTake={goals.take} onGo={onGo} />)}
    </ul>
    <p className="gk-note">{t('rewards.intro')}</p>
  </>;
}

function GoalCard({ chain, baseGame, taking, onTake, onGo }: {
  chain: KnownChain; baseGame: boolean; taking: string | null; onTake: (id: string) => void; onGo?: ((gate: RewardGate) => void) | undefined;
}) {
  const { t } = useTranslation();
  const waiting = chain.tiers.some((tier) => tier.state === 'claimable');
  const taken = chain.tiers.filter((tier) => tier.state === 'claimed').length;
  const done = taken === chain.tiers.length;
  const next = chain.tiers.find((tier) => tier.state === 'locked');
  const standing = done ? t('rewards.progressDone') : chain.metric === 'level'
    ? t('rewards.progressLevel', { have: chain.progress })
    : next ? t('rewards.progressCount', { have: chain.progress, need: next.goal }) : full(chain.progress);
  const copyKey = chainCopyKey(chain.id, baseGame);
  const gate = rewardGate(chain.id);
  const prize = (amount: number, resource: string) => amount > 0 ? [`${compact(amount)} ${resource}`] : [];

  return <li data-reward-chain={chain.id}>
    <article className={`gk-cut gk-reward rw-goal${waiting ? ' gk-cut--self' : ''}`} style={{ '--look': CHAIN_LOOK[chain.id] } as CSSProperties} {...(done ? { 'data-done': '' } : {})}>
      <div className="gk-reward__head">
        <span className="rw-goal__bay"><img src={chainArt(chain.id, baseGame)} alt="" draggable={false} /></span>
        <div className="gk-reward__words">
          <h3 className="gk-reward__name gk-display">{t(`rewards.chains.${copyKey}.name`)}</h3>
          <p className="gk-reward__tag">{t(`rewards.chains.${copyKey}.tag`)}</p>
          <span className="gk-reward__standing gk-num" {...(waiting ? { 'data-on': '' } : {})}>{standing}</span>
        </div>
        {gate && onGo && !done && <GameButton size="sm" tone="steel" glyph="next" onPress={() => { onGo(gate); }}>{t('rewards.go')}</GameButton>}
      </div>
      <RewardTrack label={`${t('rewards.summaryClaimed')}: ${String(taken)} / ${String(chain.tiers.length)}`} progress={chain.progress} takeWord={t('rewards.claim')} taking={taking} onTake={onTake}
        stops={chain.tiers.map((tier) => {
          const mark = goalText(t, chain.metric, tier.goal);
          const pays = [...prize(tier.alloy, t('vocabulary.resource.alloy')), ...prize(tier.crystal, t('vocabulary.resource.crystal')),
            ...prize(tier.deuterium, t('vocabulary.resource.deuterium')), ...prize(tier.gems, t('skins.gemsTab'))].join(', ');
          return { id: tier.id, goal: tier.goal, mark, state: tier.state, prize: <PurseLine purse={tier} />, spoken: `${t('rewards.claim')}: ${mark}, ${pays}` };
        })} />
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
    <article className={`gk-cut gk-reward gk-reward--social${ready ? ' gk-cut--self' : ''}`} style={{ '--look': CHAIN_LOOK.SOCIAL } as CSSProperties}>
      <div className="gk-reward__head">
        <span className="rw-goal__bay"><img src={chainArt('SOCIAL', false)} alt="" draggable={false} /></span>
        <div className="gk-reward__words">
          <p className="gk-label">{t('rewards.social.eyebrow')}</p>
          <h3 className="gk-reward__name gk-display">{t('rewards.chains.SOCIAL.name')}</h3>
          {!taken && chain.scope === 'account' && <p className="gk-reward__tag">{t('rewards.chains.SOCIAL.tag')}</p>}
          <PurseLine purse={tier} />
        </div>
      </div>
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
        disabledReason={claiming !== null && claiming !== tier.id ? t('rewards.social.ready') : null} onPress={() => { onClaim(tier.id); }}>{t('rewards.social.ready')}</GameButton></span>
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
