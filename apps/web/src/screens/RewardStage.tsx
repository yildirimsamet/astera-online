import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Banner, CostLine, GameButton, ProgressBar, RewardPod, WarnPress } from '../game-ui/index.js';
import { nextRewardGoal, rewardGate, type RewardGate } from '../lib/rewardGates.js';
import { V2_ART } from '../ui/assets.js';
import { CHAIN_LOOK, chainArt, chainCopyKey, goalText, type GoalClaims, type Purse } from './goalClaims.js';

/*
  VFX brief (owner 2026-11-18: every effect is its own event).
  - In the world: a supply capsule stands clamped on the hangar's deck. A press rattles it harder and harder until the clamps
    give; the lid blows up, hot metal is torn off the clamps and falls back to the deck, and the deck takes the knock.
  - Assets: the house capsule (`/assets/ui/icons/pod-closed.webp`, `pod-open.webp`) in the shop's hangar
    (`/assets/images/shop/showroom.webp`); the splinters are hard-edged streaks (rewards.css), no halo.
  - Why: what was earned was sealed and waiting; opening it is the moment, so the moment is a seal breaking.
*/

/** How long an opened capsule keeps what was in it on show before the next thing takes the stage. */
const LOOT_MS = 1800;
/** Where the torn metal flies, in degrees off straight up: lopsided, as a blow is. */
const SPLINTERS = [-68, -47, -31, -12, 9, 22, 41, 63, 78] as const;

export function PurseLine({ purse: { alloy, crystal, deuterium, gems } }: { purse: Purse }) {
  return <CostLine cost={{ alloy, crystal, ...(deuterium > 0 ? { deuterium } : {}), ...(gems > 0 ? { gem: gems } : {}) }} />;
}

const sum = (purses: readonly Purse[]): Purse => purses.reduce((all, one) => ({
  alloy: all.alloy + one.alloy, crystal: all.crystal + one.crystal, deuterium: all.deuterium + one.deuterium, gems: all.gems + one.gems,
}), { alloy: 0, crystal: 0, deuterium: 0, gems: 0 });

/**
 * THE FRONT OF THE REWARDS PAGE (owner 2026-12-31, in the shop's own quality): one thing on the hangar's deck. Everything
 * earned stands there as one capsule with its sum written over it, opened with one press; with nothing waiting, the goal that is
 * nearest, what it pays, and the way to it; with every goal done, just that.
 */
export function RewardStage({ goals, baseGame, onGo }: { goals: GoalClaims; baseGame: boolean; onGo?: ((gate: RewardGate) => void) | undefined }) {
  const { t } = useTranslation();
  const { chains, ready } = goals;
  // The capsule just opened keeps its loot on show for a moment, whatever the list says meanwhile; then a new one is sealed.
  const [opened, setOpened] = useState<{ purse: Purse; words: string } | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (opened === null) return undefined;
    const timer = window.setTimeout(() => { setOpened(null); setTurn((n) => n + 1); }, LOOT_MS);
    return () => { window.clearTimeout(timer); };
  }, [opened]);
  const name = (id: Parameters<typeof chainCopyKey>[0]) => t(`rewards.chains.${chainCopyKey(id, baseGame)}.name`);

  const only = ready.length === 1 ? ready[0] : undefined;
  if (opened !== null || ready.length > 0) {
    const purse = opened?.purse ?? sum(ready.map((one) => one.purse));
    const words = opened?.words ?? (only
      ? `${name(only.chain.id)}${only.chain.metric === 'grant' ? '' : ` · ${goalText(t, only.chain.metric, only.tier.goal)}`}`
      : t('rewards.stageReady', { count: ready.length }));
    const line = <PurseLine purse={purse} />;
    return (
      <section data-testid="reward-stage" data-state="ready" className="rw-stage" style={{ '--look': 'var(--gk-self)' } as CSSProperties} {...(opened ? { 'data-open': '' } : {})}>
        <div data-pod-reward className="rw-stage__say">
          <h3 className="gk-display">{words}</h3>
          {goals.overflows(purse) && !opened ? <WarnPress label={words} text={t(baseGame ? 'rewards.overCapBase' : 'rewards.overCap')}>{line}</WarnPress> : line}
        </div>
        <div className="rw-stage__pod" data-reward-claim={only?.tier.id ?? 'all'}>
          {opened && SPLINTERS.map((angle) => <i key={angle} aria-hidden="true" className="rw-splinter" style={{ '--a': `${String(angle)}deg` } as CSSProperties} />)}
          <RewardPod key={turn} label={only || opened ? t('rewards.openPod') : t('rewards.takeAll', { count: ready.length })} opened={opened !== null}
            onOpen={() => { setOpened({ purse, words }); if (only) goals.take(only.tier.id); else goals.takeAll(); }} />
        </div>
      </section>
    );
  }

  const next = nextRewardGoal(chains);
  if (!next) {
    return (
      <section data-testid="reward-stage" data-state="done" className="rw-stage" style={{ '--look': 'var(--gk-gold)' } as CSSProperties}>
        <img className="rw-stage__art" src={V2_ART.trophy} alt="" draggable={false} />
        <div className="rw-stage__words"><h3 className="gk-display">{t('rewards.allTaken')}</h3></div>
      </section>
    );
  }
  const { chain } = next;
  const tier = chain.tiers.find((one) => one.state === 'locked');
  const gate = rewardGate(chain.id);
  return (
    <section data-testid="reward-stage" data-state="next" className="rw-stage" style={{ '--look': CHAIN_LOOK[chain.id] } as CSSProperties}>
      <img className="rw-stage__art" src={chainArt(chain.id, baseGame)} alt="" draggable={false} />
      <div data-testid="reward-next" className="rw-stage__words">
        <p className="gk-label">{t('rewards.nextUp')}</p>
        <h3 className="gk-display">{name(chain.id)}</h3>
        {tier && <>
          <p className="rw-stage__line gk-num">{t('rewards.progressCount', { have: chain.progress, need: tier.goal })}</p>
          <ProgressBar value={chain.progress} max={tier.goal} tone="self" />
          <PurseLine purse={tier} />
        </>}
        {gate && onGo && <GameButton tone="action" glyph="next" onPress={() => { onGo(gate); }}>{t('rewards.go')}</GameButton>}
      </div>
    </section>
  );
}

/** Where the goals should stand while they are read, or could not be. */
export function GoalsUnread({ goals }: { goals: GoalClaims }) {
  const { t } = useTranslation();
  if (goals.isError) return <div role="alert"><Banner tone="hostile" title={t('surface.unreachable', { what: t('surface.whatRewards') })}
    action={<GameButton size="sm" glyph="refresh" onPress={goals.reload}>{t('surface.retry')}</GameButton>} /></div>;
  return <div aria-busy="true" aria-label={t('rewards.title')} className="rw-stage rw-stage--ghost" />;
}
