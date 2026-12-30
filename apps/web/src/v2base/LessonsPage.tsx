import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CAPSULE_TYPES } from '@astera/rules/base2d';
import { lessonSetup, type LessonId } from '@astera/rules/siege2d';
import { ApiError } from '../api/client.js';
import type { LessonsView } from '../api/v2Schemas.js';
import { EmptyState, GameButton, GemPrize, Glyph, SkillOrb } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { haptic } from '../lib/haptics.js';
import { RESOURCE_ART, V2_ART } from '../ui/assets.js';
import { describe, useToast } from '../ui/Toast.js';
import { CAPSULE_ART } from './art.js';
import type { MockFight } from './baseGame.js';
import { lentFleet, lessonAt, waitingWon, wonBefore, type Lesson } from './lessonModel.js';
import { RewardGems } from './RewardGems.js';
import { ShipChips } from './ShipChips.js';
import { homePlanet, useClaimLesson, useLessons } from './useLessons.js';

/**
 * THE TEACHING BATTLES' PAGE (v2 growth phase 11), beside the week's challenge on one sheet. The list stands on the next
 * one to win; under its name are its situation and what is lent. What to do there is for the player to find: no word of
 * this page says it.
 */
export function useLessonsPage(shown: boolean, onFight: (fight: MockFight) => void, first: LessonId | null = null): { body: ReactNode; footer: ReactNode; gift: ReactNode } {
  const { t } = useTranslation();
  const lessons = useLessons(shown);
  const [picked, setPicked] = useState(first);
  const [paid, setPaid] = useState<{ id: LessonId; reward: Lesson['reward'] } | null>(null);
  const view = lessons.data;
  if (!shown) return { body: null, footer: null, gift: null };
  if (!view) return {
    body: lessons.isError
      ? <EmptyState art={V2_ART.challenge} title={t('base2.unreachable')} body="" action={<GameButton tone="action" onPress={() => { void lessons.refetch(); }}>{t('base2.retry')}</GameButton>} />
      : <p className="gk-label">{t('base2.loading')}</p>,
    footer: null, gift: null,
  };
  const at = picked ?? lessonAt(view);
  const { state } = view.lessons.find((l) => l.id === at)!;
  const again = wonBefore(view, at);
  return {
    body: <LessonList view={view} at={at} onPick={setPicked} onPaid={(id, reward) => { setPaid({ id, reward }); }} />,
    footer: (
      <GameButton tone={again ? 'steel' : 'action'} size="lg" wide named glyph={state === 'locked' ? 'lock' : again ? 'refresh' : 'attack'}
        disabledReason={state === 'locked' ? firstOf(view, at, t) : null} onPress={() => { onFight({ kind: 'LESSON', id: at }); }}>
        {t(again ? 'base2.mock.again' : 'base2.live.attack')}
      </GameButton>
    ),
    gift: paid && (
      <RewardGems gems={paid.reward.gems} title={t('base2.lessons.won', { name: t(`base2.lessons.items.${paid.id}.name`) })}
        line={`+${full(paid.reward.alloy)} ${t('statusBar.alloyLabel')} · +${full(paid.reward.crystal)} ${t('statusBar.crystalLabel')}`} onDone={() => { setPaid(null); }} />
    ),
  };
}

/** What opens a shut lesson: the win before it. */
const firstOf = ({ lessons }: LessonsView, id: LessonId, t: TFunction): string => {
  const before = lessons[lessons.findIndex((l) => l.id === id) - 1];
  return before ? t('base2.lessons.first', { name: t(`base2.lessons.items.${before.id}.name`) }) : '';
};

/** A list let go still runs this long. */
const PULL_MS = 1_000;

function LessonList({ view, at, onPick, onPaid }: { view: LessonsView; at: LessonId; onPick: (id: LessonId) => void; onPaid: (id: LessonId, reward: Lesson['reward']) => void }) {
  const { t } = useTranslation();
  const waiting = waitingWon(homePlanet(useQueryClient()));
  const card = useRef<HTMLLIElement>(null);
  /** When a finger last pulled the list: a card that opens by itself then stays where it is. */
  const pulled = useRef(-Infinity);
  const pull = (): void => { pulled.current = performance.now(); };
  useEffect(() => { if (performance.now() - pulled.current > PULL_MS) card.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [at]);
  return (
    <>
      <p className="gk-inote">{`${t('base2.lessons.rule')} ${t('base2.challenge.loan')}`}</p>
      <ol className="v2-lessons" onPointerDown={() => { pulled.current = -Infinity; }} onTouchMove={pull} onWheel={pull}>
        {view.lessons.map((lesson, k) => {
          const { id, state } = lesson, on = id === at;
          return (
            <li key={id} ref={on ? card : null} className="gk-plate v2-lesson" data-state={state} {...(on ? { 'data-on': '' } : {})}>
              <div className="v2-lesson__row">
                <button type="button" className="v2-lesson__head" aria-expanded={on} onClick={() => { haptic('tap'); onPick(id); }}>
                  <span className="v2-lesson__n gk-display gk-num" aria-hidden="true">{k + 1}</span>
                  <b className="v2-lesson__name">{t(`base2.lessons.items.${id}.name`)}</b>
                  <span className="sr-only">{t(`base2.lessons.states.${state}`)}</span>
                  {state === 'locked' ? <Glyph id="lock" /> : state === 'claimed' ? <Glyph id="check" /> : state === 'open' && !on ? <GemPrize gems={lesson.reward.gems} /> : null}
                </button>
                {state === 'passed' && <Take lesson={lesson} onPaid={onPaid} />}
              </div>
              {on && <LessonFacts lesson={lesson} first={state === 'locked' ? firstOf(view, id, t) : null} waiting={waiting.includes(id)} />}
            </li>
          );
        })}
      </ol>
    </>
  );
}

function LessonFacts({ lesson: { id, state, reward }, first, waiting }: { lesson: Lesson; first: string | null; waiting: boolean }) {
  const { t } = useTranslation();
  const { capsules } = lessonSetup(id);
  return (
    <div className="v2-lesson__facts">
      {first !== null ? <p className="gk-inote"><Glyph id="lock" />{first}</p> : <p className="gk-sub">{t(`base2.lessons.items.${id}.line`)}</p>}
      {state !== 'claimed' && (
        <p className="v2-lesson__pays">
          <span>{t('base2.lessons.pays')}</span>
          <span className="gk-num"><img src={RESOURCE_ART.alloy} alt={t('statusBar.alloyLabel')} draggable={false} />{full(reward.alloy)}</span>
          <span className="gk-num"><img src={RESOURCE_ART.crystal} alt={t('statusBar.crystalLabel')} draggable={false} />{full(reward.crystal)}</span>
          <GemPrize gems={reward.gems} />
        </p>
      )}
      {waiting && <p className="gk-inote" data-tone="warn"><Glyph id="warn" />{t('base2.lessons.later')}</p>}
      {first === null && (
        <>
          <ShipChips named label={t('base2.challenge.fleet')} ships={lentFleet(id)} />
          <ul className="v2-challenge__capsules" aria-label={t('base2.lessons.capsules')}>
            {CAPSULE_TYPES.flatMap((c) => { const n = capsules[c] ?? 0; return n > 0 ? [<li key={c}><SkillOrb art={CAPSULE_ART[c].art} accent={CAPSULE_ART[c].color} /><span>{t(`base2.capsules.items.${c}.name`)}</span><b className="gk-num">{`×${String(n)}`}</b></li>] : []; })}
          </ul>
        </>
      )}
    </div>
  );
}

/** A won lesson's reward, asked for once however often the key is pressed. */
function Take({ lesson: { id }, onPaid }: { lesson: Lesson; onPaid: (id: LessonId, reward: Lesson['reward']) => void }) {
  const { t } = useTranslation();
  const say = useToast();
  const claim = useClaimLesson();
  const asked = useRef(false);
  const take = (): void => {
    if (asked.current) return;
    asked.current = true;
    haptic('commit');
    claim.mutate(id, {
      onSuccess: ({ granted }) => { onPaid(id, granted); },
      onError: (error) => {
        asked.current = false;
        // Taken on another phone: the list, read again, says so.
        if (!(error instanceof ApiError && error.code === 'LESSON_TAKEN')) say(describe(error), 'error');
      },
    });
  };
  return <GameButton tone="self" pending={claim.isPending} onPress={take}>{t('rewards.claim')}</GameButton>;
}
