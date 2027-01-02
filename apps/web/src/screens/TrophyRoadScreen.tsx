import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { CAPSULE_TYPES, type CapsuleType } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useClaimTrophyStop, useTrophyRoad } from '../api/queries.js';
import type { TrophyRoadClaimed } from '../api/v2Schemas.js';
import { Banner, CostLine, GameButton, Glyph, ProgressBar } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { describe, useToast } from '../ui/Toast.js';
import { RewardGems } from '../v2base/RewardGems.js';
import { SkinReveal } from './SkinReveal.js';
import { SkinStage } from './SkinStage.js';
import { TrophyRankBadge } from './TrophyRankBadge.js';
import { WELCOME_SKINS, isWelcomeSkin, type WelcomeSkinId } from './welcomeSkins.js';

/**
 * KUPA YOLU / TROPHY ROAD (Phase 1 — 2.2a):
 * 6 ranks + 10 permanent peak-trophy stops (50 → 3,000), totaling 425 one-time gems and 4 exclusive,
 * non-purchasable prestige looks rendered live in 3D via `SkinStage` and celebrated via `SkinReveal`.
 */
export function TrophyRoadScreen() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useTrophyRoad();
  const claim = useClaimTrophyStop();
  const say = useToast();
  const [revealSkin, setRevealSkin] = useState<{ id: WelcomeSkinId; granted: TrophyRoadClaimed['granted'] } | null>(null);
  const [pouring, setPouring] = useState<TrophyRoadClaimed['granted'] | null>(null);

  if (isError) {
    return (
      <div role="alert">
        <Banner
          tone="hostile"
          title={t('surface.unreachable', { what: t('rewards.trophyRoad.title') })}
          action={<GameButton size="sm" glyph="refresh" onPress={() => { void refetch(); }}>{t('surface.retry')}</GameButton>}
        />
      </div>
    );
  }
  if (isPending || !data) {
    return <div aria-busy="true" aria-label={t('rewards.trophyRoad.title')} className="rw-stage rw-stage--ghost" />;
  }

  const nextStop = data.stops.find((s) => s.trophies > data.peakTrophies) ?? null;
  const maxTrophies = data.stops[data.stops.length - 1]?.trophies ?? 3_000;

  const take = (stop: number) => {
    claim.mutate(stop, {
      onSuccess: (res) => {
        playSound(res.granted.cosmeticId ? 'rankup' : 'unseal');
        haptic('thunk');
        if (isWelcomeSkin(res.granted.cosmeticId)) {
          setRevealSkin({ id: res.granted.cosmeticId, granted: res.granted });
        } else {
          setPouring(res.granted);
        }
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'TROPHY_STOP_TAKEN') return;
        say(describe(error), 'error');
      },
    });
  };

  return (
    <div data-testid="trophy-road" className="tr-road">
      <section className="tr-hero gk-cut" style={{ '--look': 'var(--gk-gold)' } as CSSProperties}>
        <div className="tr-hero__top">
          <img className="tr-hero__crest" src={V2_ART.trophy} alt="" draggable={false} />
          <div className="tr-hero__words">
            <TrophyRankBadge rank={data.rank.id} />
            <h3 className="gk-display tr-hero__title">{t('rewards.trophyRoad.title')}</h3>
            <p className="tr-hero__sub">{t('rewards.trophyRoad.subtitle')}</p>
          </div>
        </div>

        <div className="tr-hero__figures gk-num">
          <span>
            <img src={V2_ART.trophy} alt="" draggable={false} />
            {t('rewards.trophyRoad.current', { trophies: full(data.trophies) })}
          </span>
          <span className="tr-hero__peak">
            <Glyph id="star" />
            {t('rewards.trophyRoad.peak', { peak: full(data.peakTrophies) })}
          </span>
        </div>

        <ProgressBar
          value={Math.min(data.peakTrophies, nextStop?.trophies ?? maxTrophies)}
          max={nextStop?.trophies ?? maxTrophies}
          tone="self"
          label={t('rewards.trophyRoad.title')}
          text={nextStop ? `${full(data.peakTrophies)} / ${full(nextStop.trophies)}` : `${full(data.peakTrophies)} / ${full(maxTrophies)}`}
        />

        <div className="tr-hero__rates">
          <p className="tr-hero__rate gk-num">
            <img src={V2_ART.gem} alt="" draggable={false} />
            <span>{t('rewards.trophyRoad.dailyRate', { gems: full(data.rank.dailyGems) })}</span>
          </p>
          <p className="tr-hero__next">
            {data.nextRank
              ? t('rewards.trophyRoad.nextRank', {
                rank: t(`rewards.trophyRoad.ranks.${data.nextRank.id}`),
                trophies: full(data.nextRank.minTrophies),
                gems: full(data.nextRank.dailyGems),
              })
              : t('rewards.trophyRoad.topRank')}
          </p>
          <p className="tr-hero__rule">{t('rewards.trophyRoad.peakRule')}</p>
        </div>
      </section>

      <ol className="tr-stops" aria-label={t('rewards.trophyRoad.title')}>
        {data.stops.map((stop) => {
          const ready = stop.state === 'claimable';
          const taken = stop.state === 'claimed';
          const skinId = isWelcomeSkin(stop.cosmeticId) ? stop.cosmeticId : null;
          const isTaking = claim.isPending && claim.variables === stop.trophies;
          const capsuleEntries: [CapsuleType, number][] = stop.capsules
            ? CAPSULE_TYPES.flatMap((cap) => {
              const n = stop.capsules?.[cap] ?? 0;
              return n > 0 ? [[cap, n] as [CapsuleType, number]] : [];
            })
            : [];
          return (
            <li key={stop.trophies} data-trophy-stop={stop.trophies} data-state={stop.state}>
              <article
                className={`gk-cut tr-stop${ready ? ' gk-cut--self' : ''}${skinId ? ' tr-stop--prestige' : ''}`}
                data-taken={taken || undefined}
                style={{ '--look': skinId ? 'var(--gk-gold)' : 'var(--gk-info)' } as CSSProperties}
              >
                <div className="tr-stop__head">
                  <span className="tr-stop__mark gk-num">
                    <img src={V2_ART.trophy} alt="" draggable={false} />
                    <b>{full(stop.trophies)}</b>
                  </span>
                  <div className="tr-stop__badges">
                    {stop.rank && <TrophyRankBadge rank={stop.rank} />}
                    {skinId && <span className="tr-stop__excl">{t('rewards.trophyRoad.exclusive')}</span>}
                  </div>
                  <div className="tr-stop__act">
                    {ready ? (
                      <GameButton
                        tone="action"
                        size="sm"
                        heavy
                        glyph="crate"
                        pending={isTaking}
                        disabledReason={claim.isPending && !isTaking ? t('rewards.claim') : null}
                        onPress={() => { take(stop.trophies); }}
                      >
                        {t('rewards.claim')}
                      </GameButton>
                    ) : taken ? (
                      <span className="tr-stop__done">
                        <Glyph id="check" />
                        {t('rewards.claimed')}
                      </span>
                    ) : (
                      <span className="tr-stop__locked">{t('rewards.locked')}</span>
                    )}
                  </div>
                </div>

                {skinId && (
                  <div className="tr-stop__skin">
                    <div className="tr-stop__stage">
                      <SkinStage id={skinId} live={revealSkin === null && (ready || !taken)} />
                    </div>
                    <div className="tr-stop__skinwords">
                      <p className="tr-stop__skinname gk-display">{t(WELCOME_SKINS[skinId].name)}</p>
                      <p className="tr-stop__skinwhere">{t(WELCOME_SKINS[skinId].where)}</p>
                    </div>
                  </div>
                )}

                <div className="tr-stop__rewards">
                  <CostLine cost={{
                    alloy: stop.alloy,
                    crystal: stop.crystal,
                    ...(stop.deuterium > 0 ? { deuterium: stop.deuterium } : {}),
                    gem: stop.gems,
                  }} />
                  {capsuleEntries.length > 0 && (
                    <div className="tr-stop__caps">
                      {capsuleEntries.map(([cap, n]) => (
                        <span key={cap} className="tr-stop__cap gk-num">
                          <Glyph id="crate" />
                          {t(`base2.capsules.items.${cap}.name`)} ×{String(n)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            </li>
          );
        })}
      </ol>

      {revealSkin && (
        <SkinReveal
          id={revealSkin.id}
          onClose={() => {
            const g = revealSkin.granted;
            setRevealSkin(null);
            if (g.gems > 0 || g.alloy + g.crystal > 0) setPouring(g);
          }}
        >
          <CostLine cost={{
            alloy: revealSkin.granted.alloy,
            crystal: revealSkin.granted.crystal,
            ...(revealSkin.granted.deuterium > 0 ? { deuterium: revealSkin.granted.deuterium } : {}),
            gem: revealSkin.granted.gems,
          }} />
        </SkinReveal>
      )}

      {pouring && !revealSkin && (
        <RewardGems
          gems={pouring.gems}
          cargo={{ alloy: pouring.alloy, crystal: pouring.crystal }}
          title={t('rewards.trophyRoad.title')}
          onDone={() => { setPouring(null); }}
        />
      )}
    </div>
  );
}
