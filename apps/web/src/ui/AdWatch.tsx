import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useRewardedAd } from '../api/ads.js';
import { ApiError } from '../api/client.js';
import { keys } from '../api/keys.js';
import { Dialog, GameButton, Glyph } from '../game-ui/index.js';
import { describeError } from '../i18n/errors.js';
import { adRewardOf, type AdReward } from '../lib/adReward.js';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import type { RewardedPhase } from '../lib/rewardedAd.js';
import { playSound } from '../lib/sound.js';
import { RESOURCE_ART, V2_ART } from './assets.js';
import { useToast } from './Toast.js';

const VOID_REASONS = ['HOURLY_CAP', 'DAILY_CAP', 'PLACEMENT_DAILY_CAP', 'PLACEMENT_COOLDOWN', 'MIN_GAP', 'CONTEXT_INVALID', 'RETIRED', 'UNDELIVERABLE'] as const;
const voidReason = (reason: string) => VOID_REASONS.find((known) => known === reason) ?? 'other';
const NATIVE_FAILURES = ['NO_FILL', 'CONSENT', 'UNAVAILABLE', 'NOT_READY', 'FAILED'] as const;
const nativeFailure = (code: string) => NATIVE_FAILURES.find((known) => known === code);

/** What a watch that paid nothing says: confirmed later, closed early, not counted, or failed. */
function resultText(phase: RewardedPhase, t: TFunction): string | null {
  switch (phase.kind) {
    case 'pending': return t('ads.pending');
    case 'skipped': return t('ads.skipped');
    case 'void': return t('ads.void', { reason: t(`ads.voidReason.${voidReason(phase.reason)}`) });
    case 'failed': {
      const known = nativeFailure(phase.code);
      return known ? t(`ads.failed.${known}`) : describeError(new ApiError(phase.code, '', 0));
    }
    default: return null;
  }
}

export interface AdRequest {
  placement: string;
  context: Record<string, unknown>;
  onGranted?: ((outcome: Record<string, unknown>) => void) | undefined;
}
interface AdWatch {
  /** The placement whose ad is opening, playing or being confirmed. */
  running: string | null;
  start: (request: AdRequest) => void;
}
const AdWatchContext = createContext<AdWatch | null>(null);

/**
 * EVERY REWARDED AD'S ONE WINDOW (owner 2026-12-22: "loading state düzgün mü, kazanılan şey gösteriliyor mu?"). The
 * watch lives here and not in the press that asked for it: a speedup that ends its job takes that press off the
 * screen, and the prize went unseen with it. The window says the ad is loading (it can be called off), then that
 * Google is confirming it (the player may go on), and then shows what the server really paid.
 */
export function AdWatchProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const toast = useToast();
  const client = useQueryClient();
  const { phase, start: play, cancel } = useRewardedAd();
  const [running, setRunning] = useState<string | null>(null);
  /** The player closed the window over this watch; its prize still comes up. */
  const [aside, setAside] = useState(false);
  const [won, setWon] = useState<{ reward: AdReward | null } | null>(null);
  const request = useRef<AdRequest | null>(null);
  const playing = useRef(false);

  const start = useCallback((next: AdRequest) => {
    if (playing.current) return;
    playing.current = true;
    request.current = next;
    setAside(false);
    setWon(null);
    setRunning(next.placement);
    void play(next.placement, next.context).finally(() => { playing.current = false; setRunning(null); });
  }, [play]);

  const answered = useRef<RewardedPhase>(phase);
  useEffect(() => {
    if (answered.current === phase) return;
    answered.current = phase;
    if (phase.kind === 'granted') {
      // Every reward here changes the base on the server (gems, stores, a job's clock): read it again.
      void client.invalidateQueries({ queryKey: keys.v2Base });
      void client.invalidateQueries({ queryKey: keys.v2VictoryChest });
      playSound('claim');
      haptic('thunk');
      request.current?.onGranted?.(phase.outcome);
      setWon({ reward: adRewardOf(phase.outcome) });
      return;
    }
    if (phase.kind === 'void' || phase.kind === 'failed') haptic('warn');
    const line = resultText(phase, t);
    if (line) toast(line, phase.kind === 'void' || phase.kind === 'failed' ? 'warn' : 'info');
  }, [client, phase, t, toast]);

  const value = useMemo(() => ({ running, start }), [running, start]);
  const close = () => { setWon(null); };
  const later = () => { setAside(true); };
  const callOff = () => { cancel(); setAside(true); };
  return (
    <AdWatchContext.Provider value={value}>
      {children}
      {won ? (
        <Dialog ribbon={t('ads.window.won')} tone="good" onBack={close}
          actions={<GameButton tone="action" wide heavy glyph="check" onPress={close}>{t('ads.window.take')}</GameButton>}>
          <Prize reward={won.reward} />
        </Dialog>
      ) : running !== null && !aside && (phase.kind === 'opening' || phase.kind === 'showing' || phase.kind === 'verifying') ? (
        <Wait key={phase.kind === 'verifying' ? 'verifying' : 'opening'} verifying={phase.kind === 'verifying'} onLeave={phase.kind === 'verifying' ? later : callOff} />
      ) : null}
    </AdWatchContext.Provider>
  );
}

export function useAdWatch(): AdWatch {
  const watch = useContext(AdWatchContext);
  if (!watch) throw new Error('useAdWatch called outside AdWatchProvider');
  return watch;
}

function Wait({ verifying, onLeave }: { verifying: boolean; onLeave: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog ribbon={t(verifying ? 'ads.window.verifying' : 'ads.window.opening')} onBack={onLeave}
      actions={<GameButton tone="ghost" wide onPress={onLeave}>{t(verifying ? 'ads.window.later' : 'ads.window.cancel')}</GameButton>}>
      <div className="gk-adwin" role="status">
        <span className="gk-adwin__turn" aria-hidden="true"><span className="gk-spin" /><Glyph id={verifying ? 'crate' : 'play'} /></span>
        <p className="gk-copy">{t(verifying ? 'ads.window.verifyingNote' : 'ads.window.openingNote')}</p>
      </div>
    </Dialog>
  );
}

const STORES = [['ALLOY', 'alloy'], ['CRYSTAL', 'crystal'], ['DEUTERIUM', 'deuterium']] as const;

/** What it paid, each thing dropping in with its figure; a line where the figure alone does not say why. */
function Prize({ reward }: { reward: AdReward | null }) {
  const { t } = useTranslation();
  if (!reward) return null;
  const gems = 'gems' in reward ? reward.gems : 0;
  const store = reward.kind === 'collector' ? reward.gained : reward.kind === 'comeback' ? reward.bonus : null;
  const note = reward.kind === 'gems_fallback' ? t('ads.window.instead')
    : reward.kind === 'speedup' ? t(reward.finished ? 'ads.window.finished' : 'ads.window.shorter') : null;
  return (
    <div className="gk-adwin">
      <ul className="gk-adwin__prizes">
        {gems > 0 && <li><img src={V2_ART.gem} alt={t('skins.gemsTab')} draggable={false} /><b className="gk-num gk-display">+{full(gems)}</b></li>}
        {store && STORES.filter(([id]) => Math.floor(store[id]) > 0).map(([id, name]) => (
          <li key={id}><img src={RESOURCE_ART[name]} alt={t(`clan.resources.${name}`)} draggable={false} /><b className="gk-num gk-display">+{full(Math.floor(store[id]))}</b></li>
        ))}
        {reward.kind === 'speedup' && <li><Glyph id="clock" /><b className="gk-num gk-display">{t('ads.speedupShort', { minutes: Math.max(1, Math.round(reward.seconds / 60)) })}</b></li>}
      </ul>
      {note !== null && <p className="gk-copy">{note}</p>}
    </div>
  );
}
