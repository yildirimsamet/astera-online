import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CAPSULE_TYPES } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { keys } from '../api/keys.js';
import { useClaimVictoryChest, useVictoryChest } from '../api/queries.js';
import type { VictoryChestRewardView } from '../api/v2Schemas.js';
import { CostLine, GameButton, Glyph, InfoPeek, RewardPod } from '../game-ui/index.js';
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
  - What happens: three real-player battle stars light up three recessed metal sockets on the chest plate. At 3/3 the
    showroom RewardPod stands armed; tapping breaks the seal, pours the guaranteed + surprise gems and cargo via
    GemDelivery, and reveals the surprise slot badge (Extra Resources / Capsule / Gem Pouch / Commander XP / Jackpot).
  - Assets: V2_ART.star, V2_ART.starEmpty, V2_ART.trophy, V2_ART.gem, RewardPod (`pod-closed/open.webp`), RewardGems.
  - Why: makes real-player PvP raids and successful home defenses visibly pay off every day without cluttering the HUD.
*/

function VictoryChestAdPress({ adGems }: { adGems: number }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const slot = useAdSlot('v2.victory_chest', {}, () => {
    void client.invalidateQueries({ queryKey: keys.v2VictoryChest });
  });
  if (!slot.shown) return null;
  return (
    <GameButton
      tone="self"
      wide
      glyph="play"
      pending={slot.busy}
      disabledReason={slot.wait ?? null}
      onPress={slot.start}
    >
      {slot.wait ?? t('rewards.victoryChest.adOffer', { gems: full(adGems) })}
    </GameButton>
  );
}

function SurpriseBanner({ reward }: { reward: VictoryChestRewardView }) {
  const { t } = useTranslation();
  const { surprise } = reward;
  const isJackpot = surprise.kind === 'JACKPOT';
  const title = surprise.kind === 'COMMANDER_XP'
    ? t('rewards.victoryChest.surpriseTitle.COMMANDER_XP', { xp: full(surprise.commanderXp ?? 100) })
    : t(`rewards.victoryChest.surpriseTitle.${surprise.kind}`);
  const capsuleSummary = surprise.kind === 'CAPSULES' && surprise.capsules
    ? CAPSULE_TYPES.flatMap((cap) => {
      const n = surprise.capsules?.[cap] ?? 0;
      return n > 0 ? [`${t(`base2.capsules.items.${cap}.name`)} ×${String(n)}`] : [];
    }).join(' · ')
    : null;
  return (
    <div className="vc-surprise" data-jackpot={isJackpot || undefined}>
      <span className="gk-label">{t('rewards.victoryChest.surprise')}</span>
      <strong className="vc-surprise__title gk-display">
        <Glyph id={isJackpot ? 'star' : 'crate'} />
        {title}
      </strong>
      {capsuleSummary && <p className="vc-surprise__sub">{capsuleSummary}</p>}
      <CostLine cost={{
        alloy: reward.total.alloy,
        crystal: reward.total.crystal,
        ...(reward.total.deuterium > 0 ? { deuterium: reward.total.deuterium } : {}),
        ...(reward.total.gems > 0 ? { gem: reward.total.gems } : {}),
      }} />
    </div>
  );
}

/**
 * DAILY PVP VICTORY CHEST (Phase 1 — 2.2b), mounted prominently inside Rewards → Today above Daily Quests.
 */
export function VictoryChestCard({ onGo }: { onGo?: ((gate: RewardGate) => void) | undefined }) {
  const { t } = useTranslation();
  const { data } = useVictoryChest();
  const claim = useClaimVictoryChest();
  const say = useToast();
  const now = useNow(30_000);
  const [pouring, setPouring] = useState<VictoryChestRewardView | null>(null);
  const [openedNow, setOpenedNow] = useState(false);

  if (!data) return null;

  const ready = data.state === 'claimable';
  const claimed = data.state === 'claimed';
  const leftMin = Math.max(0, (data.resetsAt.getTime() - now) / 60_000);

  const openChest = () => {
    if (claim.isPending || !ready) return;
    claim.mutate(undefined, {
      onSuccess: (res) => {
        setOpenedNow(true);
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

  const look = ready ? 'var(--gk-gold)' : claimed ? 'var(--gk-good)' : 'var(--gk-info)';

  return (
    <section
      data-testid="victory-chest"
      data-state={data.state}
      className={`gk-cut vc${ready ? ' gk-cut--self' : ''}`}
      style={{ '--look': look } as CSSProperties}
      aria-labelledby="vc-title"
    >
      <header className="vc__head">
        <div className="vc__titlewrap">
          <img className="vc__icon" src={V2_ART.trophy} alt="" draggable={false} />
          <div>
            <h3 id="vc-title" className="gk-display vc__title">{t('rewards.victoryChest.title')}</h3>
            <div className="vc__meta">
              <TrophyRankBadge rank={data.rank} />
              <span className="vc__stars-text gk-num">{t('rewards.victoryChest.starsProgress', { have: data.stars, goal: data.goal })}</span>
            </div>
          </div>
        </div>
        <div className="vc__sockets" role="img" aria-label={t('rewards.victoryChest.starsProgress', { have: data.stars, goal: data.goal })}>
          {Array.from({ length: data.goal }, (_, i) => {
            const lit = i < data.stars;
            return (
              <span key={i} className="vc__socket" data-lit={lit || undefined}>
                <img src={lit ? V2_ART.star : V2_ART.starEmpty} alt="" draggable={false} />
              </span>
            );
          })}
        </div>
      </header>

      {ready ? (
        <div className="vc__stage">
          <div className="vc__preview">
            <span className="gk-label">{t('rewards.victoryChest.guaranteed')}</span>
            <CostLine cost={{
              alloy: data.preview.alloy,
              crystal: data.preview.crystal,
              ...(data.preview.deuterium > 0 ? { deuterium: data.preview.deuterium } : {}),
              gem: data.preview.gems,
            }} />
          </div>
          <div className="vc__pod">
            <RewardPod
              label={t('rewards.victoryChest.openNow')}
              opened={openedNow}
              onOpen={openChest}
            />
          </div>
        </div>
      ) : claimed && data.claimed ? (
        <div className="vc__claimed">
          <SurpriseBanner reward={data.claimed} />
          {!data.adClaimed && nativeAds.available() ? (
            <VictoryChestAdPress adGems={data.claimed.adGems} />
          ) : (
            <p className="vc__done">
              <Glyph id="check" />
              <span>{data.adClaimed ? t('rewards.victoryChest.adDone') : t('rewards.victoryChest.claimedToday')}</span>
            </p>
          )}
        </div>
      ) : (
        <div className="vc__locked">
          <div className="vc__preview">
            <span className="gk-label">{t('rewards.victoryChest.guaranteed')}</span>
            <CostLine cost={{
              alloy: data.preview.alloy,
              crystal: data.preview.crystal,
              ...(data.preview.deuterium > 0 ? { deuterium: data.preview.deuterium } : {}),
              gem: data.preview.gems,
            }} />
          </div>
          {onGo && (
            <GameButton tone="action" size="sm" glyph="attack" onPress={() => { onGo({ kind: 'intel' }); }}>
              {t('rewards.victoryChest.goBattle')}
            </GameButton>
          )}
        </div>
      )}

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
