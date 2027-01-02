import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CAPSULE_TYPES } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { keys } from '../api/keys.js';
import { useClaimVictoryChest, useVictoryChest } from '../api/queries.js';
import type { VictoryChestRewardView } from '../api/v2Schemas.js';
import { BayCard, CostLine, Glyph, InfoPeek, POD_ART, ProgressBar } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import type { RewardGate } from '../lib/rewardGates.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { roughDuration, useNow } from '../lib/time.js';
import { nativeAds } from '../platform/ads.js';
import { useAdSlot } from '../ui/AdButton.js';
import { V2_ART } from '../ui/assets.js';
import { describe, useToast } from '../ui/Toast.js';
import { RewardGems } from '../v2base/RewardGems.js';
import { TrophyRankBadge } from './TrophyRankBadge.js';

/*
  VFX brief (Phase 1 — 2.2b Daily PvP Victory Chest):
  - What happens: three segmented star lamps fill across real-player battles inside a showroom BayCard matching
    DailyQuests; at 3/3 the bay lights up to open in one press, pours guaranteed + surprise gems via RewardGems,
    and reveals the surprise bonus (with an optional 1/day Watch-style ad BayCard for extra gems).
  - Assets: V2_ART.trophy, POD_ART.open, V2_ART.gem, native BayCard + segmented ProgressBar + RewardGems.
  - Why: matches the Today room's hangar shelf language with zero duplicate chest pods under RewardStage.
*/

function VictoryChestAdBay({ adGems }: { adGems: number }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const slot = useAdSlot('v2.victory_chest', {}, () => {
    void client.invalidateQueries({ queryKey: keys.v2VictoryChest });
  });
  if (!slot.shown) return null;
  const label = slot.wait ?? t('rewards.victoryChest.adOffer', { gems: full(adGems) });
  return (
    <li>
      <BayCard
        size="wide"
        art={V2_ART.gem}
        look="var(--gk-gem)"
        title={label}
        tone="watch"
        spoken={label}
        pending={slot.busy}
        resting={slot.wait !== null}
        onPress={slot.wait ? undefined : slot.start}
        foot={<><Glyph id="play" /><b>+{full(adGems)}</b></>}
      >
        <CostLine cost={{ alloy: 0, crystal: 0, gem: adGems }} />
      </BayCard>
    </li>
  );
}

/**
 * DAILY PVP VICTORY CHEST (Phase 1 — 2.2b), mounted as a native `.rw-shelf` + `BayCard` in Rewards → Today
 * directly matching `DailyQuests` and `WatchShelf`.
 */
export function VictoryChestCard({ onGo }: { onGo?: ((gate: RewardGate) => void) | undefined }) {
  const { t } = useTranslation();
  const { data } = useVictoryChest();
  const claim = useClaimVictoryChest();
  const say = useToast();
  const now = useNow(30_000);
  const [pouring, setPouring] = useState<VictoryChestRewardView | null>(null);

  if (!data) return null;

  const ready = data.state === 'claimable';
  const claimed = data.state === 'claimed';
  const leftMin = Math.max(0, (data.resetsAt.getTime() - now) / 60_000);

  const openChest = () => {
    if (claim.isPending || !ready) return;
    claim.mutate(undefined, {
      onSuccess: (res) => {
        playSound(res.granted.surprise.kind === 'JACKPOT' ? 'rankup' : 'unseal');
        haptic('thunk');
        setPouring(res.granted);
      },
      onError: (error) => {
        if (error instanceof ApiError && (error.code === 'VICTORY_CHEST_TAKEN' || error.code === 'VICTORY_CHEST_LOCKED')) return;
        say(describe(error), 'error');
      },
    });
  };

  const claimedReward = claimed ? data.claimed : null;
  const surpriseTitle = claimedReward
    ? claimedReward.surprise.kind === 'COMMANDER_XP'
      ? t('rewards.victoryChest.surpriseTitle.COMMANDER_XP', { xp: full(claimedReward.surprise.commanderXp ?? 100) })
      : t(`rewards.victoryChest.surpriseTitle.${claimedReward.surprise.kind}`)
    : null;
  const capsuleSummary = claimedReward?.surprise.kind === 'CAPSULES' && claimedReward.surprise.capsules
    ? CAPSULE_TYPES.flatMap((cap) => {
      const n = claimedReward.surprise.capsules?.[cap] ?? 0;
      return n > 0 ? [`${t(`base2.capsules.items.${cap}.name`)} ×${String(n)}`] : [];
    }).join(' · ')
    : null;

  const look = ready ? 'var(--gk-gold)' : claimed ? 'var(--gk-good)' : 'var(--gk-info)';
  const title = surpriseTitle ?? t('rewards.victoryChest.starsProgress', { have: data.stars, goal: data.goal });
  const actWord = ready
    ? t('rewards.victoryChest.openNow')
    : claimed
      ? (data.adClaimed ? t('rewards.victoryChest.adDone') : t('rewards.victoryChest.claimedToday'))
      : t('rewards.victoryChest.goBattle');

  return (
    <section
      data-testid="victory-chest"
      data-state={data.state}
      className="rw-shelf vc"
      aria-label={t('rewards.victoryChest.title')}
    >
      <header className="rw-shelf__head">
        <h3 className="gk-display">{t('rewards.victoryChest.title')}</h3>
        <TrophyRankBadge rank={data.rank} compact />
      </header>

      <ul className="rw-shelf__cards">
        <li>
          <BayCard
            size="wide"
            art={claimed ? POD_ART.open : V2_ART.trophy}
            look={look}
            title={title}
            tone={ready ? 'take' : claimed ? 'taken' : 'plain'}
            spoken={`${t('rewards.victoryChest.title')}. ${actWord}`}
            pending={claim.isPending}
            onPress={ready ? openChest : claimed || !onGo ? undefined : () => { onGo({ kind: 'intel' }); }}
            foot={
              claimed
                ? <><Glyph id="check" /><b>{actWord}</b></>
                : ready
                  ? <><Glyph id="crate" /><b>{actWord}</b></>
                  : <><b className="gk-num">{actWord}</b>{onGo && <Glyph id="next" />}</>
            }
          >
            {claimedReward ? (
              <>
                {capsuleSummary && <span className="vc__caps gk-num">{capsuleSummary}</span>}
                <CostLine cost={{
                  alloy: claimedReward.total.alloy,
                  crystal: claimedReward.total.crystal,
                  ...(claimedReward.total.deuterium > 0 ? { deuterium: claimedReward.total.deuterium } : {}),
                  ...(claimedReward.total.gems > 0 ? { gem: claimedReward.total.gems } : {}),
                }} />
              </>
            ) : (
              <>
                <CostLine cost={{
                  alloy: data.preview.alloy,
                  crystal: data.preview.crystal,
                  ...(data.preview.deuterium > 0 ? { deuterium: data.preview.deuterium } : {}),
                  gem: data.preview.gems,
                }} />
                <ProgressBar value={data.stars} max={data.goal} segments={data.goal} tone={ready ? 'good' : 'self'} />
              </>
            )}
          </BayCard>
        </li>
        {claimedReward && !data.adClaimed && nativeAds.available() && (
          <VictoryChestAdBay adGems={claimedReward.adGems} />
        )}
      </ul>

      <InfoPeek
        about={t('rewards.victoryChest.about')}
        fact={
          <span className="dq__fact gk-num">
            <Glyph id="clock" />
            {t('rewards.daily.resets', { time: roughDuration(leftMin) })}
          </span>
        }
        rule={
          <div className="vc__odds">
            <p className="gk-copy">{t('rewards.victoryChest.rule')}</p>
            <ul className="vc__oddslist">
              {data.odds.map((row) => (
                <li key={row.kind}>
                  <span>{t(`rewards.victoryChest.oddsLabel.${row.kind}`)}</span>
                  <b className="gk-num">%{String(row.percent)}</b>
                </li>
              ))}
            </ul>
            <p className="vc__pity gk-num">{t('rewards.victoryChest.pity', { have: data.pity, max: data.pityMax })}</p>
          </div>
        }
      />

      {pouring && (
        <RewardGems
          gems={pouring.total.gems}
          cargo={{ alloy: pouring.total.alloy, crystal: pouring.total.crystal }}
          title={t('rewards.victoryChest.title')}
          onDone={() => { setPouring(null); }}
        />
      )}
    </section>
  );
}
