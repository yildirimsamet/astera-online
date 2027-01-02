import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { CAPSULE_TYPES } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { keys } from '../api/keys.js';
import { useClaimVictoryChest, useVictoryChest } from '../api/queries.js';
import type { VictoryChestRewardView } from '../api/v2Schemas.js';
import { BayCard, CostLine, Glyph, InfoPeek, POD_ART, ProgressBar } from '../game-ui/index.js';
import { full, percent } from '../lib/format.js';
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
  - What happens: three segmented star lamps span the full width of the showroom plate; at 3/3 the border and full-width
    action bar light up in --gk-self to open in one tap, pouring guaranteed + surprise gems via RewardGems and revealing
    the surprise outcome (plus an optional 1/day WatchShelf-identical ad BayCard for bonus gems).
  - Assets: V2_ART.trophy, POD_ART.open, V2_ART.gem, /assets/v2base/invites/gems-100.webp, native ProgressBar + RewardGems.
  - Why: dedicated 2-column showroom plate prevents any text/art collision and matches DailyQuests + WatchShelf verbatim.
*/

function VictoryChestAdBay({ day, adGems }: { day: string; adGems: number }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const slot = useAdSlot('v2.victory_chest', { day }, () => {
    void client.invalidateQueries({ queryKey: keys.v2VictoryChest });
  });
  if (!slot.shown) return null;
  const title = t('ads.freeGems');
  return (
    <li>
      <BayCard
        size="wide"
        art="/assets/v2base/invites/gems-100.webp"
        look="var(--gk-gem)"
        title={title}
        tone="watch"
        spoken={`${title} +${full(adGems)}`}
        pending={slot.busy}
        resting={slot.wait !== null}
        onPress={slot.wait ? undefined : slot.start}
        foot={
          slot.wait === null
            ? <><Glyph id="play" /><b>{t('ads.watch')}</b><span className="rw-shelf__count gk-num">1/1</span></>
            : <><Glyph id="clock" /><b className="gk-num">{slot.wait}</b></>
        }
      >
        <span className="gk-cost__part gk-num">
          <img src={V2_ART.gem} alt="" draggable={false} />
          +{full(adGems)}
        </span>
      </BayCard>
    </li>
  );
}

/**
 * DAILY PVP VICTORY CHEST (Phase 1 — 2.2b), mounted as a native `.rw-shelf` in Rewards → Today
 * with a clean 2-column showroom plate, full-width segmented ProgressBar, and full-width bottom action strip.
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

  const isJackpot = claimedReward?.surprise.kind === 'JACKPOT';
  const look = ready || isJackpot ? 'var(--gk-gold)' : claimed ? 'var(--gk-self)' : 'var(--gk-info)';
  const title = surpriseTitle ?? t('rewards.victoryChest.starsProgress', { have: data.stars, goal: data.goal });
  const actWord = ready
    ? t('rewards.victoryChest.openNow')
    : claimed
      ? (data.adClaimed ? t('rewards.victoryChest.adDone') : t('rewards.victoryChest.claimedToday'))
      : t('rewards.victoryChest.goBattle');
  const onPress = ready ? openChest : claimed || !onGo ? undefined : () => { onGo({ kind: 'intel' }); };
  const tone = ready ? 'take' : claimed ? 'taken' : 'plain';
  const style = { '--look': look } as CSSProperties;

  const plateContent = (
    <>
      <div className="rw-plate__body">
        <div className="rw-plate__words">
          <div className="rw-plate__top">
            <TrophyRankBadge rank={data.rank} compact />
          </div>
          <span className={`rw-plate__title gk-display${isJackpot ? ' rw-plate__title--gold' : ''}`}>{title}</span>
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
            <CostLine cost={{
              alloy: data.preview.alloy,
              crystal: data.preview.crystal,
              ...(data.preview.deuterium > 0 ? { deuterium: data.preview.deuterium } : {}),
              gem: data.preview.gems,
            }} />
          )}
        </div>
        <span className="rw-plate__art" aria-hidden="true">
          <img src={claimed ? POD_ART.open : V2_ART.trophy} alt="" draggable={false} />
        </span>
        {!claimedReward && (
          <div className="rw-plate__bar">
            <ProgressBar value={data.stars} max={data.goal} segments={data.goal} tone={ready ? 'good' : 'self'} />
          </div>
        )}
      </div>
      <span className="rw-plate__foot" {...(!ready && !claimed && onGo ? { 'data-link': '' } : {})}>
        {claimed
          ? <><Glyph id="check" /><b>{actWord}</b></>
          : ready
            ? <><Glyph id="crate" /><b>{actWord}</b></>
            : <><b>{actWord}</b>{onGo && <Glyph id="next" />}</>}
      </span>
    </>
  );

  return (
    <section
      data-testid="victory-chest"
      data-state={data.state}
      className="rw-shelf vc"
      aria-label={t('rewards.victoryChest.title')}
    >
      <header className="rw-shelf__head">
        <h3 className="gk-display">{t('rewards.victoryChest.title')}</h3>
      </header>

      <ul className="rw-shelf__cards">
        <li className="rw-shelf__wide">
          {onPress ? (
            <button
              type="button"
              className="rw-plate vc__plate"
              data-tone={tone}
              style={style}
              aria-label={`${t('rewards.victoryChest.title')}. ${actWord}`}
              disabled={claim.isPending}
              {...(claim.isPending ? { 'aria-busy': true } : {})}
              onClick={onPress}
            >
              {plateContent}
            </button>
          ) : (
            <div className="rw-plate vc__plate" data-tone={tone} data-claimed-live="true" style={style}>
              {plateContent}
            </div>
          )}
        </li>
        {claimedReward && !data.adClaimed && nativeAds.available() && (
          <VictoryChestAdBay day={data.day} adGems={claimedReward.adGems} />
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
                  <b className="gk-num">{percent(row.percent / 100)}</b>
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
