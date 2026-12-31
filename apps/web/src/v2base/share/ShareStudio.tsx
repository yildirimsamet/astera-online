import { REFERRAL } from '@astera/rules';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client.js';
import { useApi } from '../../api/context.js';
import type { BattleShare } from '../../api/battleShareSchemas.js';
import { keys } from '../../api/keys.js';
import { Banner, GameButton, ProgressBar, RoundButton, SectionTag } from '../../game-ui/index.js';
import { describeError } from '../../i18n/errors.js';
import { isLanguage } from '../../i18n/languages.js';
import { haptic } from '../../lib/haptics.js';
import { filmLink } from '../../lib/invite.js';
import { observe } from '../../lib/playerAnalytics/runtime.js';
import { playSound } from '../../lib/sound.js';
import { chipTime, countdown, useNow } from '../../lib/time.js';
import { pastedPost, sendFilm, visitX, type ShareTo } from '../../platform/battleShare.js';
import { useNativeBack } from '../../platform/nativeBack.js';
import { SHARE_ART } from '../../ui/assets.js';
import { BattleClip } from '../BattleClip.js';
import type { FilmCard } from '../filmTitles.js';
import { useInviteActions, useReferrals } from '../invites/useReferrals.js';
import { replayKey, useBattleOf } from './battleOf.js';
import { LinkGuide } from './LinkGuide.js';
import { postFor } from './messages.js';
import { forgetSent, keepSent, sentAt } from './sentPost.js';
import { STUDIO, studioNext } from './shareFlow.js';
import { GemPrize, SHARE_STEPS, ShareDrone, ShareTrack } from './ShareTrack.js';
import { useBattleShare } from './useBattleShare.js';
import './share.css';

const HOURS = 24, HOUR_MS = 3_600_000;

/**
 * THE SHARING STUDIO (owner 2026-12-25), over everything: the battle is filmed before the commander's eyes, X opens with the
 * film and the words, the post's link is brought back, and its day is counted down. `battle` null: only the link is missing.
 */
export function ShareStudio({ battle: asked, commander, onClose }: { battle: BattleShare['battle']; commander: string; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const api = useApi();
  const queries = useQueryClient();
  const share = useBattleShare().data;
  const [{ step, film, problem }, tell] = useReducer(studioNext, asked ? STUDIO.film : STUDIO.link);
  // Come for the link alone, the last win can still be filmed: X may have been left without a post.
  const battle = asked ?? share?.battle ?? null;
  const now = useNow(30_000);
  /** How much of the film is made, 0–1. */
  const [made, setMade] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  useNativeBack(panel, onClose);
  useEffect(() => { panel.current?.focus(); }, []);
  const gems = share?.gems ?? 0;
  const pays = share?.open === true;

  const fought = useBattleOf(step === 'LINK' && !film ? null : battle?.raidId ?? null);
  const gone = step === 'FILMING' && fought?.state === 'GONE';
  useEffect(() => { if (gone) tell({ kind: 'FILMED', film: null }); }, [gone]);
  const again = async (): Promise<void> => {
    if (fought?.state === 'GONE') await queries.refetchQueries({ queryKey: replayKey(battle?.raidId ?? null) });
    setMade(0);
    tell({ kind: 'AGAIN' });
  };
  const card = useMemo<FilmCard>(() => ({
    stars: battle?.stars ?? 0,
    words: {
      field: t('share.filmField'), name: commander, foe: t('share.filmFoe'),
      victory: t(battle && battle.stars > 0 ? 'share.filmVictory' : 'share.filmFieldWon'),
      destroyed: battle && battle.stars > 0 ? t('share.filmDestroyed', { percent: battle.percent }) : null,
      turn: t('share.filmTurn'), free: t('share.filmFree'), gift: t('share.filmGift', { gems: REFERRAL.friendGems }),
    },
  }), [battle, commander, t]);

  // The commander's own invite is the link in the post; the first share opens their code.
  const code = useReferrals().data?.code ?? null;
  const { mutateAsync: openCode } = useInviteActions().openCode;
  const [pick, setPick] = useState<{ roll: number; last?: string }>(() => ({ roll: Math.random() }));
  const language = isLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'en';
  const ships = fought?.state === 'READY' ? fought.ships : 0;
  const words = useCallback((of: string) => postFor(language, { ships, percent: battle?.percent ?? 0 }, filmLink(of), pick.roll, pick.last), [language, ships, battle, pick]);
  const asking = useRef(false);
  useEffect(() => {
    if (step !== 'READY' || code !== null || asking.current) return;
    asking.current = true;
    openCode().catch(() => undefined);
  }, [step, code, openCode]);

  const onFrame = useCallback((frame: HTMLCanvasElement) => {
    const at = screen.current;
    at?.getContext('2d')?.drawImage(frame, 0, 0, at.width, at.height);
  }, []);
  const onDone = useCallback((clip: Blob | null) => {
    playSound(clip ? 'confirm' : 'refuse');
    haptic(clip ? 'commit' : 'warn');
    observe('outcome_visible', { surface: 'share_studio', code: clip ? 'filmed' : 'film_failed', ...(clip ? { value: clip.size } : {}) });
    tell({ kind: 'FILMED', film: clip });
  }, []);

  const send = async (to: ShareTo): Promise<void> => {
    if (!film) return;
    tell({ kind: 'SEND' });
    try {
      const own = code ?? (await openCode()).code;
      if (own === null) throw new Error('No invite code');
      const opened = await sendFilm(film, words(own), to);
      if (pays) keepSent();
      observe('interaction', { surface: 'share_studio', code: `opened_${opened}` });
      tell({ kind: 'OPENED', reward: pays });
    } catch (error) {
      console.error('[share]', error);
      playSound('refuse');
      tell({ kind: 'NOT_OPENED' });
    }
  };

  const hand = useMutation({ mutationFn: (url: string) => api.handInShare(url) });
  const { mutateAsync: handIn } = hand;
  const bring = useCallback(async (copied?: string): Promise<void> => {
    tell({ kind: 'HAND_IN' });
    const refuse = (why: string): void => { playSound('refuse'); haptic('warn'); observe('command_result', { surface: 'share_studio', code: why }); tell({ kind: 'REFUSED', code: why }); };
    const link = copied ?? await pastedPost().catch(() => null);
    if (link === null) { refuse('NO_LINK_COPIED'); return; }
    try {
      queries.setQueryData(keys.battleShare, await handIn(link));
      forgetSent();
      playSound('claim');
      haptic('thunk');
      observe('command_result', { surface: 'share_studio', code: 'taken' });
      tell({ kind: 'TAKEN' });
    } catch (error) {
      if (error instanceof ApiError && error.code === 'SHARE_WEEK_DONE') { forgetSent(); void queries.invalidateQueries({ queryKey: keys.battleShare }); }
      refuse(error instanceof ApiError ? error.code : 'OFFLINE');
    }
  }, [handIn, queries]);
  // Back from X with the post's link copied: it is handed in without a word. A refused one waits for the button.
  const opened = useRef(Date.now());
  const taken = useRef<string | null>(null);
  useEffect(() => {
    if (step !== 'LINK') return;
    const look = async (): Promise<void> => {
      if (document.visibilityState !== 'visible') return;
      const link = await pastedPost(sentAt() || opened.current).catch(() => null);
      if (link === null || link === taken.current) return;
      taken.current = link;
      await bring(link);
    };
    const back = (): void => { void look(); };
    back();
    document.addEventListener('visibilitychange', back);
    return () => { document.removeEventListener('visibilitychange', back); };
  }, [step, bring]);
  const toX = (): void => {
    tell({ kind: 'VISIT' });
    visitX().catch((error: unknown) => { console.error('[share]', error); });
  };

  /** Said right over the buttons, where the eye and the thumb are (owner 2026-12-25). */
  const alert = problem === null ? null
    : problem === 'NOT_OPENED' ? <Banner role="alert" tone="hostile" glyph="warn" title={t('share.notOpened')} />
      : problem === 'NO_LINK_COPIED' ? <Banner role="alert" tone="hostile" glyph="warn" title={t('share.noLinkTitle')} body={t('share.noLink')} />
        : <Banner role="alert" tone="hostile" glyph="warn" title={t('share.wrongTitle')} body={describeError(hand.error)} />;
  const track = pays || step === 'WAITING' ? (
    <ShareTrack gems={gems} at={step === 'WAITING' ? 3 : 0} />
  ) : null;

  let desk: ReactNode;
  if (step === 'FILMING') {
    const percent = Math.round(made * 100);
    desk = (<>
      <h2 className="share-studio__title gk-display">{t('share.filming')}</h2>
      <ProgressBar value={percent} max={100} tone="self" text={`${String(percent)}%`} label={t('share.filming')} />
      <p className="share-studio__line">{t('share.filmingHint')}</p>
    </>);
  } else if (step === 'FAILED') {
    desk = (<>
      <Banner tone="warn" glyph="warn" title={t('share.failed')} body={t('share.failedHint')} />
      <GameButton tone="action" wide glyph="refresh" onPress={() => { void again(); }}>{t('share.again')}</GameButton>
    </>);
  } else if (step === 'READY' || step === 'SENDING') {
    desk = (<>
      <div className="share-post gk-well">
        <SectionTag>{t('share.message')}</SectionTag>
        <GameButton size="sm" glyph="refresh" onPress={() => { setPick({ roll: Math.random(), last: words(code ?? '') }); }}>{t('share.another')}</GameButton>
        <p data-testid="share-message">{code === null ? '…' : words(code)}</p>
      </div>
      {track}
      {alert ?? (pays && <Banner glyph="eye" title={t('share.forX')} body={t('share.forXBody')} />)}
      <GameButton tone="action" heavy wide glyph="share" pending={step === 'SENDING'} onPress={() => { void send('x'); }}>{t(step === 'SENDING' ? 'share.sending' : 'share.toX')}</GameButton>
      <button type="button" className="share-studio__other" disabled={step === 'SENDING'} onClick={() => { void send('any'); }}>{t('share.toOthers')}</button>
    </>);
  } else if (step === 'LINK' || step === 'CHECKING') {
    desk = (<>
      <h2 className="share-studio__title gk-display">{t('share.linkTitle')}</h2>
      <ol className="share-path">
        {/* A step is ticked once its proof is in: the link in hand says it was shared, X having been opened does not. */}
        {SHARE_STEPS.map(({ key }, i) => {
          const at = step === 'CHECKING' ? 2 : 1;
          return (
            <li key={key} data-state={i === 1 && problem === 'NO_LINK_COPIED' ? 'wrong' : i === at ? 'now' : i < at && step === 'CHECKING' ? 'done' : 'next'} {...(i === at ? { 'aria-current': 'step' as const } : {})}>
              <b>{t(key, { gems })}</b>
              {i === at && <span>{t(i === 1 ? 'share.howCopy' : 'share.checking')}</span>}
              {i === 2 && at === 1 && <span>{t('share.howBring')}</span>}
            </li>
          );
        })}
      </ol>
      {alert}
      {step === 'CHECKING' ? <GameButton tone="action" heavy wide glyph="check" pending onPress={() => undefined}>{t('share.checking')}</GameButton> : (<>
        <GameButton tone="action" heavy wide glyph="share" onPress={toX}>{t('share.openX')}</GameButton>
        <GameButton tone="steel" wide glyph="check" onPress={() => { void bring(); }}>{t('share.copied')}</GameButton>
        {(film ?? battle) && <GameButton tone="steel" size="sm" wide glyph="refresh" onPress={() => { tell({ kind: film ? 'BACK' : 'FILM' }); }}>{t('share.notShared')}</GameButton>}
      </>)}
    </>);
  } else if (step === 'WAITING') {
    desk = <Waiting share={share} track={track} onClose={onClose} />;
  } else {
    desk = (<>
      <h2 className="share-studio__title gk-display">{t('share.shared')}</h2>
      {share && <p className="share-studio__line">{share.waiting ? t('share.lineWaiting', { time: chipTime(share.waiting.dueAt.getTime() - now) }) : t('share.sharedLine', { time: chipTime(share.resetsAt.getTime() - now) })}</p>}
      <GameButton tone="action" wide glyph="check" onPress={onClose}>{t('share.close')}</GameButton>
    </>);
  }

  return (
    <div ref={panel} className="share-studio" data-step={step} role="dialog" aria-modal="true" aria-label={t('share.title')} tabIndex={-1}>
      <header className="share-studio__bar">
        <RoundButton small glyph="back" label={t('share.close')} onPress={onClose} />
        <span className="share-studio__name gk-display">{t('share.title')}</span>
        {(pays || step === 'WAITING') && <GemPrize gems={gems} />}
      </header>
      <div className="share-studio__stage">
        {step === 'FILMING' ? (
          <div className="share-screen" data-rec>
            <canvas ref={screen} width={360} height={640} aria-hidden="true" />
            {made === 0 && <ShareDrone src={SHARE_ART.drone} />}
            <span className="share-screen__rec gk-num" aria-hidden="true">REC</span>
          </div>
        ) : step === 'LINK' || step === 'CHECKING' ? <LinkGuide film={film && <Loop film={film} />} commander={commander} />
          : film ? <Playing film={film} /> : <ShareDrone src={SHARE_ART.drone} />}
      </div>
      <div className="share-studio__desk" aria-live="polite">
        {desk}
      </div>
      {step === 'FILMING' && fought?.state === 'READY' && (
        <div className="share-studio__set">
          <BattleClip make={fought.make} card={card} {...(fought.skins ? { skins: fought.skins } : {})} onProgress={setMade} onFrame={onFrame} onDone={onDone} />
        </div>
      )}
    </div>
  );
}

/** The film as X will show it: over and over, silent until its sound is asked for. */
function Playing({ film }: { film: Blob }) {
  const { t } = useTranslation();
  const [heard, setHeard] = useState(false);
  return (
    <div className="share-screen">
      <Loop film={film} muted={!heard} label={t('share.ready')} />
      <RoundButton small glyph={heard ? 'speaker' : 'mute'} label={t(heard ? 'share.soundOff' : 'share.soundOn')} lit={heard} onPress={() => { setHeard((was) => !was); }} />
    </div>
  );
}

function Loop({ film, muted = true, label }: { film: Blob; muted?: boolean; label?: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(film);
    setSrc(url);
    return () => { URL.revokeObjectURL(url); };
  }, [film]);
  return <video src={src} autoPlay loop playsInline muted={muted} aria-label={label} />;
}

/** The post's day, hour by hour. */
function Waiting({ share, track, onClose }: { share: BattleShare | undefined; track: ReactNode; onClose: () => void }) {
  const { t } = useTranslation();
  const now = useNow();
  const left = Math.max(0, (share?.waiting?.dueAt.getTime() ?? now) - now);
  return (<>
    <h2 className="share-studio__title gk-display">{t('share.waiting')}</h2>
    <p className="share-studio__clock gk-display gk-num">{countdown(left)}</p>
    <ProgressBar value={HOURS - left / HOUR_MS} max={HOURS} segments={HOURS} tone="self" label={t('share.waiting')} />
    <p className="share-studio__line">{t('share.waitingLine', { gems: share?.gems ?? 0 })}</p>
    {track}
    <GameButton tone="action" wide glyph="check" onPress={onClose}>{t('share.close')}</GameButton>
  </>);
}
