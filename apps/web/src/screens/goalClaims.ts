import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ALL_REWARD_CHAIN_IDS, type AnyRewardChainId } from '@astera/rules';
import { useClaimAllRewards, useClaimReward, usePlanet, useRewards } from '../api/queries.js';
import type { RewardChainView, RewardTierView } from '../api/schemas.js';
import { useWorld } from '../api/world.js';
import { artIconSrc } from '../game-ui/index.js';
import { compact } from '../lib/format.js';
import { playSound } from '../lib/sound.js';
import { BUILDING_ART, HULL_ART, V2_ART } from '../ui/assets.js';
import { describe, useToast } from '../ui/Toast.js';
import { itemArt } from '../v2base/art.js';

export type KnownChain = RewardChainView & { id: AnyRewardChainId };
export interface Purse { alloy: number; crystal: number; deuterium: number; gems: number }

const known = (chain: RewardChainView): chain is KnownChain => ALL_REWARD_CHAIN_IDS.some((id) => id === chain.id);

/** The words of a goal: the base game raises its own Command Center and wins its raids. */
export function chainCopyKey(id: AnyRewardChainId, baseGame: boolean): AnyRewardChainId | 'CORE_V2' | 'RAID_V2' {
  if (baseGame && id === 'CORE') return 'CORE_V2';
  if (baseGame && id === 'RAID') return 'RAID_V2';
  return id;
}

/** Each goal's picture: the thing it is about. */
export function chainArt(id: AnyRewardChainId, baseGame: boolean): string {
  const plain = artIconSrc('menu-missions');
  switch (id) {
    case 'CORE': return baseGame ? itemArt('COMMAND_CENTER') : BUILDING_ART.CORE ?? plain;
    case 'REFINERY': case 'EXTRACTOR': case 'VAULT': case 'SHIPYARD': return BUILDING_ART[id] ?? plain;
    case 'AEGIS': return plain;
    case 'SHIPS': return HULL_ART.DART ?? plain;
    case 'TROPHIES': return V2_ART.trophy;
    case 'PROBE': return artIconSrc('cos-probe');
    case 'MINE': return artIconSrc('cos-miner');
    case 'SALVAGE': return artIconSrc('cargo');
    case 'SOCIAL': return artIconSrc('gift');
    case 'RAID': case 'PIRATE': return artIconSrc('cos-ship');
  }
}

/** The colour each goal's bay is lit in. */
export const CHAIN_LOOK: Record<AnyRewardChainId, string> = {
  PROBE: 'var(--gk-crystal)', RAID: 'var(--gk-tile-ships-hi)', PIRATE: 'var(--gk-tile-ships-hi)', TROPHIES: 'var(--gk-gold)', CORE: 'var(--gk-info)', SOCIAL: 'var(--gk-self)',
  MINE: 'var(--gk-alloy)', SALVAGE: 'var(--gk-alloy)', REFINERY: 'var(--gk-alloy)', EXTRACTOR: 'var(--gk-crystal)', VAULT: 'var(--gk-stat-storage)',
  AEGIS: 'var(--gk-info)', SHIPYARD: 'var(--gk-stat-housing)', SHIPS: 'var(--gk-stat-housing)',
};

/** A goal in its chain's own unit: a level, or a count. */
export const goalText = (t: TFunction, metric: string, goal: number): string => metric === 'level' ? t('rewards.goalLevel', { n: goal }) : t('rewards.goalCount', { n: goal });

/** What a claim paid, in words. A reward of gems alone names no resources. */
export function purseText(t: TFunction, { alloy, crystal, gems = 0 }: { alloy: number; crystal: number; gems?: number | undefined }): string {
  return [
    ...(alloy > 0 || crystal > 0 ? [t('rewards.granted', { alloy: compact(alloy), crystal: compact(crystal) })] : []),
    ...(gems > 0 ? [`+${compact(gems)} ${t('skins.gemsTab')}`] : []),
  ].join(' · ');
}

const purseOf = (tier: RewardTierView): Purse => ({ alloy: tier.alloy, crystal: tier.crystal, deuterium: tier.deuterium, gems: tier.gems });

/**
 * THE GOALS AS A ROOM OF THE REWARDS SHEET NEEDS THEM: read once, ordered, with the two ways to take what is earned. The server
 * owns the progress and the credit; `taking` is the claim under way, one at a time (a tier's id, or 'all').
 */
export function useGoalClaims() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useRewards();
  const claim = useClaimReward();
  const claimAll = useClaimAllRewards();
  const say = useToast();
  const planet = usePlanet();
  const { capitalPlanetId, worlds } = useWorld();
  // Credits go to the capital even while a colony is selected.
  const held = capitalPlanetId ? worlds.find((world) => world.planet.id === capitalPlanetId)?.planet : planet.data?.planet;

  const chains = useMemo(() => {
    const rows = (data?.chains ?? []).filter(known);
    // The community bonus stays pinned (owner); ready goals keep the server's order within their group.
    const waits = (chain: KnownChain) => chain.tiers.some((tier) => tier.state === 'claimable');
    const goals = rows.filter((chain) => chain.metric !== 'grant');
    return [...rows.filter((chain) => chain.metric === 'grant'), ...goals.filter(waits), ...goals.filter((chain) => !waits(chain))];
  }, [data]);
  const ready = chains.flatMap((chain) => chain.tiers.filter((tier) => tier.state === 'claimable').map((tier) => ({ chain, tier, purse: purseOf(tier) })));

  const settled = {
    onSuccess: ({ granted }: { granted: { alloy: number; crystal: number; gems?: number | undefined } }) => { playSound('unseal'); say(purseText(t, granted)); },
    onError: (error: Error) => { say(describe(error), 'error'); },
  };
  return {
    chains, ready, isPending, isError,
    reload: () => { void refetch(); },
    taking: claim.isPending ? claim.variables : claimAll.isPending ? 'all' : null,
    take: (id: string) => { claim.mutate(id, settled); },
    takeAll: () => { claimAll.mutate(undefined, settled); },
    /** One press's purse would pass a store's cap: it is added all the same, and the player is told. */
    overflows: (purse: Purse) => held !== undefined && (held.alloy + purse.alloy > held.alloyCap || held.crystal + purse.crystal > held.crystalCap),
  };
}
export type GoalClaims = ReturnType<typeof useGoalClaims>;
