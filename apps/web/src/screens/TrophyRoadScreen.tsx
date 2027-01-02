import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { CAPSULE_TYPES, type CapsuleType } from '@astera/rules/base2d';
import { ApiError } from '../api/client.js';
import { useClaimTrophyStop, useTrophyRoad } from '../api/queries.js';
import type { TrophyRoadClaimed, TrophyRoadView } from '../api/v2Schemas.js';
import { Banner, CostLine, GameButton, Glyph, InfoPeek, POD_ART } from '../game-ui/index.js';
import { trackReach } from '../game-ui/RewardTrack.js';
import { compact, full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { V2_ART } from '../ui/assets.js';
import { describe, useToast } from '../ui/Toast.js';
import { RewardGems } from '../v2base/RewardGems.js';
import { SkinReveal } from './SkinReveal.js';
import { SkinStage } from './SkinStage.js';
import { TrophyRankBadge } from './TrophyRankBadge.js';
import { WELCOME_SKINS, isWelcomeSkin, type WelcomeSkinId } from './welcomeSkins.js';
import './welcome.css';

interface PrestigeEntry {
  trophies: number;
  skinId: WelcomeSkinId;
  state: 'locked' | 'claimable' | 'claimed';
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/**
 * PRESTIGE SHOWCASE (reuses WelcomeWeek / FriendsTab `.ww-show` verbatim):
 * Displays the 4 exclusive Trophy Road cosmetics live in 3D with switcher thumbnails on the right.
 */
function PrestigeStage({ entries, live }: { entries: readonly PrestigeEntry[]; live: boolean }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<WelcomeSkinId | null>(null);
  const featured =
    entries.find((e) => e.state === 'claimable')
    ?? entries.find((e) => e.state === 'locked')
    ?? entries[entries.length - 1];
  const shown = entries.find((e) => e.skinId === picked) ?? featured;
  if (!shown) return null;
  const skin = WELCOME_SKINS[shown.skinId];
  const farState = shown.state === 'claimed' ? 'owned' : shown.state === 'claimable' ? 'ready' : 'later';
  const farWord = shown.state === 'claimed'
    ? t('rewards.welcome.owned')
    : shown.state === 'claimable'
      ? t('rewards.welcome.openNow')
      : full(shown.trophies);

  return (
    <div data-testid="trophy-stage" className="ww-show tr-show">
      <SkinStage id={shown.skinId} live={live} />
      <p className="ww-show__tag gk-label">{t('rewards.trophyRoad.exclusive')}</p>
      <div className="ww-show__picks">
        {entries.map((entry) => (
          <button
            key={entry.skinId}
            type="button"
            className="ww-show__pick"
            aria-pressed={entry.skinId === shown.skinId}
            aria-label={`${t(WELCOME_SKINS[entry.skinId].name)} · ${full(entry.trophies)}`}
            onClick={() => { playSound('tab'); haptic('tap'); setPicked(entry.skinId); }}
          >
            <img src={WELCOME_SKINS[entry.skinId].art} alt="" draggable={false} />
            {entry.state === 'claimed'
              ? <Glyph id="check" />
              : <span className="gk-num">{compact(entry.trophies)}</span>}
          </button>
        ))}
      </div>
      <div className="ww-show__told">
        <div className="ww-show__words">
          <h4 className="ww-show__name gk-display gk-outlined">{t(skin.name)}</h4>
          <p className="ww-show__where">{t(skin.where)}</p>
        </div>
        <span className="ww-show__far" data-state={farState}>{farWord}</span>
      </div>
    </div>
  );
}

/**
 * KUPA YOLU / TROPHY ROAD (Phase 1 — 2.2a):
 * Native `.ww-show` live 3D prestige showcase, `.gk-well` rank summary, and an exact-segment vertical
 * progress rail connecting 10 showroom reward plates (50 → 3,000) with zero text/art overlap.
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

  const prestigeEntries: PrestigeEntry[] = data.stops.flatMap((stop) =>
    isWelcomeSkin(stop.cosmeticId) ? [{ trophies: stop.trophies, skinId: stop.cosmeticId, state: stop.state }] : [],
  );
  const reach = trackReach(data.stops.map((s) => s.trophies), data.peakTrophies);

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
      {prestigeEntries.length > 0 && <PrestigeStage entries={prestigeEntries} live={revealSkin === null} />}

      <SummaryWell data={data} />

      <ol
        className="tr-path"
        aria-label={t('rewards.trophyRoad.title')}
        style={{ '--reach': reach } as CSSProperties}
      >
        {data.stops.map((stop, idx) => {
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
          const art = skinId ? WELCOME_SKINS[skinId].art : taken ? POD_ART.open : POD_ART.closed;
          const look = skinId ? 'var(--gk-gold)' : stop.rank ? 'var(--gk-self)' : 'var(--gk-info)';
          const skinName = skinId ? t(WELCOME_SKINS[skinId].name) : null;
          const rankName = stop.rank ? t(`rewards.trophyRoad.ranks.${stop.rank}`) : null;
          const spoken = `${full(stop.trophies)} · ${skinName ?? rankName ?? full(stop.trophies)} · ${t(ready ? 'rewards.claim' : taken ? 'rewards.claimed' : 'rewards.locked')}`;

          // Exact per-segment rail fill so connectors align pixel-perfectly to every diamond center with zero drift.
          const prevStop = idx > 0 ? data.stops[idx - 1] : undefined;
          const nextStop = idx < data.stops.length - 1 ? data.stops[idx + 1] : undefined;
          const prevFrac = prevStop ? clamp01((data.peakTrophies - prevStop.trophies) / Math.max(1, stop.trophies - prevStop.trophies)) : 0;
          const nextFrac = nextStop ? clamp01((data.peakTrophies - stop.trophies) / Math.max(1, nextStop.trophies - stop.trophies)) : 0;
          const topFill = clamp01((prevFrac - 0.5) * 2);
          const botFill = clamp01(nextFrac * 2);

          const tone = ready ? 'take' : taken ? 'taken' : 'plain';
          const plateStyle = { '--look': look } as CSSProperties;
          const plateContent = (
            <>
              <div className="rw-plate__body">
                <div className="rw-plate__words">
                  <div className="rw-plate__top">
                    <span className="tr-stop__mark gk-display gk-num">
                      <img src={V2_ART.trophy} alt="" draggable={false} />
                      {full(stop.trophies)}
                    </span>
                    {stop.rank && <TrophyRankBadge rank={stop.rank} compact />}
                  </div>
                  {skinName && <span className="rw-plate__title rw-plate__title--gold gk-display">{skinName}</span>}
                  <CostLine cost={{
                    alloy: stop.alloy,
                    crystal: stop.crystal,
                    ...(stop.deuterium > 0 ? { deuterium: stop.deuterium } : {}),
                    gem: stop.gems,
                  }} />
                  {capsuleEntries.length > 0 && (
                    <p className="tr-path__caps gk-num">
                      {capsuleEntries.map(([cap, n]) => `${t(`base2.capsules.items.${cap}.name`)} ×${String(n)}`).join(' · ')}
                    </p>
                  )}
                </div>
                <span className="rw-plate__art" aria-hidden="true">
                  <img src={art} alt="" draggable={false} />
                </span>
              </div>
              <span className="rw-plate__foot">
                {taken
                  ? <><Glyph id="check" /><b>{t('rewards.claimed')}</b></>
                  : ready
                    ? <><Glyph id="crate" /><b>{t('rewards.claim')}</b></>
                    : <span className="gk-num">{t('rewards.locked')}</span>}
              </span>
            </>
          );

          return (
            <li
              key={stop.trophies}
              className="tr-path__row"
              data-trophy-stop={stop.trophies}
              data-state={stop.state}
              data-milestone={skinId || stop.rank ? 'true' : undefined}
            >
              <div className="tr-path__rail" aria-hidden="true">
                {prevStop && <span className="tr-path__seg tr-path__seg--top" style={{ '--fill': topFill } as CSSProperties} />}
                {nextStop && <span className="tr-path__seg tr-path__seg--bot" style={{ '--fill': botFill } as CSSProperties} />}
                <span className="tr-path__node">
                  {taken ? <Glyph id="check" /> : ready ? <Glyph id="crate" /> : skinId ? <Glyph id="star" /> : null}
                </span>
              </div>
              <div className="tr-path__bay">
                {ready ? (
                  <button
                    type="button"
                    className="rw-plate"
                    data-tone={tone}
                    style={plateStyle}
                    aria-label={spoken}
                    disabled={claim.isPending && !isTaking}
                    {...(isTaking ? { 'aria-busy': true } : {})}
                    onClick={() => { take(stop.trophies); }}
                  >
                    {plateContent}
                  </button>
                ) : (
                  <div className="rw-plate" data-tone={tone} style={plateStyle}>
                    {plateContent}
                  </div>
                )}
              </div>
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

function SummaryWell({ data }: { data: TrophyRoadView }) {
  const { t } = useTranslation();
  const nextText = data.nextRank
    ? t('rewards.trophyRoad.nextRank', {
      rank: t(`rewards.trophyRoad.ranks.${data.nextRank.id}`),
      trophies: full(data.nextRank.minTrophies),
      gems: full(data.nextRank.dailyGems),
    })
    : t('rewards.trophyRoad.topRank');
  return (
    <div className="gk-well tr-summary">
      <div className="tr-summary__top">
        <TrophyRankBadge rank={data.rank.id} />
        <span className="tr-summary__gems gk-num">
          <img src={V2_ART.gem} alt="" draggable={false} />
          +{full(data.rank.dailyGems)}
        </span>
      </div>
      <div className="tr-summary__nums gk-num">
        <span>
          <img src={V2_ART.trophy} alt="" draggable={false} />
          {full(data.trophies)}
        </span>
        <span className="tr-summary__peak">
          <Glyph id="star" />
          {t('rewards.trophyRoad.peak', { peak: full(data.peakTrophies) })}
        </span>
      </div>
      <InfoPeek
        about={t('rewards.trophyRoad.title')}
        fact={<span className="tr-summary__next">{nextText}</span>}
        rule={
          <div className="tr-summary__rules">
            <p className="gk-copy">{t('rewards.trophyRoad.subtitle')}</p>
            <p className="gk-copy">{t('rewards.trophyRoad.peakRule')}</p>
            <p className="gk-copy">{t('rewards.trophyRoad.dailyRate', { gems: full(data.rank.dailyGems) })}</p>
          </div>
        }
      />
    </div>
  );
}
