import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CLAN_LEVEL_TOP, clanGives, clanHelpTaps, clanNextGift, type ClanGift } from '@astera/rules/base2d';
import { ClanLevelBadge, Dialog, GameButton, Glyph } from '../game-ui/index.js';
import { haptic } from '../lib/haptics.js';
import { playSound } from '../lib/sound.js';
import { ClanTag } from '../ui/ClanTag.js';

/*
  VFX brief (the clan's new level, 2026-12-29):
  - What happens: the clan's old rank insignia stands on the hangar pad; the new one, heavier, drops onto the pad and knocks it
    off. The blow throws sparks off the metal and dust off the pad.
  - From the library: the ranks `clan-level/level-1…10.webp`, the pad `plinth.webp` before `stage-back.webp`, dust
    `sck-smoke-8x8`, sparks `impact-spark-3x3`.
  - Why it tells this event: a level is a rank the whole crew wears; the old one leaves for good, because a level never falls.
*/
/** The new rank touches the pad (`.gk-rankup`), and then the words come. */
const HIT_MS = 620;
const TOLD_MS = 900;
/** The empty share under each insignia's metal, so that all ten stand on the pad and none floats over it. */
const FOOT = [0.23, 0.23, 0.18, 0.13, 0.07, 0.05, 0.05, 0.05, 0.09, 0.08];
/** The last one is twice as wide as the others. */
const tall = (level: number): number => (level === CLAN_LEVEL_TOP ? 118 : 150);
const stands = (level: number): CSSProperties => ({ bottom: 40 - tall(level) * FOOT[level - 1]! });

/** What a level gives, in words; the owner's rule: never strength. */
export const giftWords = (t: TFunction, { helps, tier }: ClanGift): string =>
  [...(tier === null ? [] : [t(`clan.week.tier.${tier}`)]), ...(helps === null ? [] : [t('clan.week.helps', { count: helps })])].join(' · ');

/** A full week raised the clan (UI-07: build-up, blow, what changed). A press ends it at any moment. */
export function ClanLevelUp({ level, tag, onDone }: { level: number; tag: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [told, setTold] = useState(false);
  useEffect(() => {
    const hit = window.setTimeout(() => { playSound('landHeavy'); haptic('thunk'); }, HIT_MS);
    const tell = window.setTimeout(() => { playSound('rankup'); setTold(true); }, TOLD_MS);
    return () => { window.clearTimeout(hit); window.clearTimeout(tell); };
  }, []);
  const { helps, tier } = clanGives(level), next = clanNextGift(level);
  return createPortal(
    <Dialog ribbon={t('clanWar.level', { level })} tone="good" onBack={onDone} actions={<GameButton tone="action" heavy wide glyph="check" onPress={onDone}>{t('clan.week.up.done')}</GameButton>}>
      <div className="gk-gemdrop__stage gk-rankup" aria-hidden="true">
        <span className="gk-gemdrop__pad" />
        <span className="gk-rankup__old" style={stands(level - 1)}><ClanLevelBadge level={level - 1} label="" height={tall(level - 1)} /></span>
        <span className="gk-rankup__dust" /><span className="gk-rankup__dust" data-side="right" />
        <span className="gk-rankup__new" style={stands(level)}><ClanLevelBadge level={level} label="" height={tall(level)} /></span>
        <span className="gk-rankup__spark" />
      </div>
      <div className="gk-rankup__told" data-told={told || undefined}>
        <p className="gk-gemdrop__line">{t('clan.week.up.line')}</p>
        {tier !== null && <p className="gk-rankup__gain"><ClanTag tag={tag} tier={tier} /><span>{t(`clan.week.tier.${tier}`)}</span></p>}
        {helps !== null && <p className="gk-rankup__gain"><Glyph id="speed" /><span>{t('clan.week.up.helps')}</span><b className="gk-num">{clanHelpTaps(level - 1)} › {helps}</b></p>}
        {helps === null && tier === null && next !== null && <p className="gk-sub">{t('clan.week.next', { level: next.level, gift: giftWords(t, next) })}</p>}
      </div>
    </Dialog>,
    document.body,
  );
}
