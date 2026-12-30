import { useTranslation } from 'react-i18next';
import { LESSON_IDS, type LessonId } from '@astera/rules/siege2d';
import { GemPrize, Glyph } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { RESOURCE_ART } from '../ui/assets.js';
import type { Lesson } from './lessonModel.js';

/** What a chapter's first win pays: on its card, and under the stars of the battle that won it. */
export function LessonPay({ reward }: { reward: Lesson['reward'] }) {
  const { t } = useTranslation();
  return (
    <p className="v2-lesson__pays">
      <span>{t('base2.lessons.pays')}</span>
      <span className="v2-lesson__sums">
        <span className="gk-num"><img src={RESOURCE_ART.alloy} alt={t('statusBar.alloyLabel')} draggable={false} />{full(reward.alloy)}</span>
        <span className="gk-num"><img src={RESOURCE_ART.crystal} alt={t('statusBar.crystalLabel')} draggable={false} />{full(reward.crystal)}</span>
        <GemPrize gems={reward.gems} />
      </span>
    </p>
  );
}

/** Under a chapter's victory (design audit 2026-12-30): its reward still waiting, and, won for the first time, what that opened. */
export function LessonPrize({ id, reward, first }: { id: LessonId; reward: Lesson['reward']; first: boolean }) {
  const { t } = useTranslation();
  const nth = LESSON_IDS.indexOf(id) + 1, next = LESSON_IDS[nth];
  return (
    <div className="v2-lessonprize">
      <LessonPay reward={reward} />
      {first && <p className="v2-lessonprize__open"><Glyph id="unlock" />{next ? t('base2.lessons.opened', { nth: nth + 1, name: t(`base2.lessons.items.${next}.name`) }) : t('base2.lessons.allWon')}</p>}
    </div>
  );
}

/** Which chapter this is and what one meets there, while its side is chosen (B3). Never what to do there (owner 2026-12-26). */
export function LessonBrief({ id }: { id: LessonId }) {
  const { t } = useTranslation();
  return (
    <div className="v2-lessonbrief">
      <span className="gk-label">{t('base2.lessons.nth', { nth: LESSON_IDS.indexOf(id) + 1 })}</span>
      <b className="gk-display">{t(`base2.lessons.items.${id}.name`)}</b>
      <span>{t(`base2.lessons.items.${id}.line`)}</span>
    </div>
  );
}
