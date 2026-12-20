import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { TutorialHand } from '../onboarding/TutorialHand.js';
import '../onboarding/flightSchool/school.css';
import { TUTORIAL_CHAPTERS, tutorialChapter, type TutorialStep } from './tutorial.js';

let nudgeTimer: number | null = null;

/** Briefly shakes the NPC speech bubble and double-taps the pointer hand when the player taps a locked control. */
export function nudgeV2Coach(kind: 'refuse' | 'point' = 'refuse'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  delete root.dataset.guideNudge;
  // Force reflow so rapid repeated taps re-trigger the shake animation.
  void root.offsetWidth;
  root.dataset.guideNudge = kind;
  if (nudgeTimer !== null) window.clearTimeout(nudgeTimer);
  nudgeTimer = window.setTimeout(() => {
    delete root.dataset.guideNudge;
    nudgeTimer = null;
  }, 460);
}

export interface V2TutorialCoachProps {
  step: TutorialStep;
  /** True while a sheet/dialog or 3D placement is open, so the coach stays compact at top. */
  overlayOpen: boolean;
  /** True while actively dragging/placing a new building on the 3D grid. */
  placing: boolean;
  /** True while the gem Finish Now confirmation dialog is open. */
  finishingDialog: boolean;
  /** Live seconds remaining during TRAIN_WAIT so the commander sees real production progress. */
  trainWaitLeftSec?: number | undefined;
  /** Remaining Swarm squads to queue during TRAIN_SWARM (2 -> 1). */
  swarmLeft?: number | undefined;
  /** Primary action inside the NPC speech bubble (used for INTRO "Begin" and PRACTICE "Attack"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Optional hint action when the player taps the NPC bubble itself (e.g. re-select constructing building). */
  onBubbleTap?: () => void;
}

/**
 * CoC-STYLE MALE COMMANDER NPC COACH (owner 2026-12-20).
 * Uses the existing Commander NPC portrait (`tutorial-npc.png`), typewriter speech bubble, and
 * animated pointer hand (`TutorialHand`) tracking `[data-tutorial-target="active"]`.
 */
type NpcStepKey = `base2.tutorial.npc.${TutorialStep}` | 'base2.tutorial.npc.PLACE' | 'base2.tutorial.npc.FINISH_CONFIRM';

export function V2TutorialCoach({
  step,
  overlayOpen,
  placing,
  finishingDialog,
  trainWaitLeftSec,
  swarmLeft,
  actionLabel,
  onAction,
  onBubbleTap,
}: V2TutorialCoachProps) {
  const { t } = useTranslation();
  const isIntro = step === 'INTRO';

  const messageKey: NpcStepKey = placing
    ? 'base2.tutorial.npc.PLACE'
    : finishingDialog
      ? 'base2.tutorial.npc.FINISH_CONFIRM'
      : `base2.tutorial.npc.${step}`;
  const text: string = t(messageKey, {
    ...(swarmLeft !== undefined ? { count: swarmLeft } : {}),
  });
  const advisor = t('base2.tutorial.npc.name');
  const chapter = tutorialChapter(step);

  const findTargets = useCallback((): readonly Element[] => {
    const all = Array.from(document.querySelectorAll('[data-tutorial-target="active"]'));
    return all;
  }, []);

  return createPortal(
    <>
      {isIntro && (
        <div
          className="v2-npc-scrim"
          data-testid="v2-tutorial-intro-scrim"
          onClick={() => { nudgeV2Coach('refuse'); }}
        />
      )}
      <NpcBubble
        advisor={advisor}
        text={text}
        step={step}
        chapter={chapter}
        dock={isIntro ? 'center' : overlayOpen ? 'sheet' : 'top'}
        {...(trainWaitLeftSec !== undefined ? { waitSec: trainWaitLeftSec } : {})}
        {...(actionLabel && onAction ? { actionLabel, onAction } : {})}
        {...(onBubbleTap ? { onBubbleTap } : {})}
      />
      {!isIntro && step !== 'TRAIN_WAIT' && <TutorialHand targets={findTargets} />}
    </>,
    document.body,
  );
}

function NpcBubble({
  advisor,
  text,
  step,
  chapter,
  dock,
  waitSec,
  actionLabel,
  onAction,
  onBubbleTap,
}: {
  advisor: string;
  text: string;
  step: TutorialStep;
  chapter: number;
  dock: 'center' | 'top' | 'sheet';
  waitSec?: number;
  actionLabel?: string;
  onAction?: () => void;
  onBubbleTap?: () => void;
}) {
  const { t } = useTranslation();
  const letters = Array.from(text);
  const [shown, setShown] = useState(0);
  const [prevText, setPrevText] = useState(text);
  if (prevText !== text) {
    setPrevText(text);
    setShown(0);
  }
  const complete = shown >= letters.length;

  useEffect(() => {
    if (complete) return;
    const timer = window.setInterval(() => {
      setShown((n) => Math.min(letters.length, n + 2));
    }, 32);
    return () => { window.clearInterval(timer); };
  }, [complete, letters.length]);

  const isActionStep = step === 'INTRO' || step === 'PRACTICE';

  return (
    <aside
      data-testid="v2-tutorial-coach"
      data-step={step}
      data-v2-dock={dock}
      className="school-coach v2-npc-coach"
      aria-label={advisor}
    >
      <div
        className="school-speech v2-npc-speech"
        onClick={(e) => {
          if (e.target instanceof Element && e.target.closest('button')) return;
          if (!complete) {
            setShown(letters.length);
            return;
          }
          onBubbleTap?.();
          nudgeV2Coach('point');
        }}
      >
        <div className="school-heading">
          <span>{advisor}</span>
          <span className="school-progress">{chapter}/{TUTORIAL_CHAPTERS}</span>
        </div>
        <div className="school-line" data-school-line={text} aria-live="polite">
          <p>
            {letters.slice(0, shown).join('')}
            <span aria-hidden="true" className={complete ? 'school-cursor school-cursor-done' : 'school-cursor'} />
          </p>
          {!complete && (
            <button
              type="button"
              className="school-reveal"
              aria-label={t('base2.tutorial.npc.reveal')}
              onClick={() => { setShown(letters.length); }}
            />
          )}
        </div>
        {waitSec !== undefined && (
          <div className="mt-1.5 flex items-center gap-1.5 text-caption font-semibold text-v2-self" data-testid="v2-train-wait-clock">
            <span className="inline-block size-2 animate-pulse rounded-full bg-v2-self" />
            <span className="gk-num">{t('base2.tutorial.npc.waitClock', { seconds: waitSec })}</span>
          </div>
        )}
        {actionLabel && onAction && (
          <div className="school-actions v2-npc-actions">
            <span />
            <button
              type="button"
              className="school-next"
              data-lit="true"
              data-tutorial-target={isActionStep ? 'active' : undefined}
              data-testid={`v2-tutorial-cta-${step}`}
              onClick={onAction}
            >
              {actionLabel} <span aria-hidden="true">→</span>
            </button>
          </div>
        )}
      </div>
      <div className="school-portrait v2-npc-portrait" aria-hidden="true">
        <img src="/assets/images/general/tutorial-npc.png" alt="" draggable={false} />
      </div>
    </aside>
  );
}
