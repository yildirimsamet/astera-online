import { useTranslation } from 'react-i18next';
import { trophyRankFor, type TrophyRankId } from '@astera/rules/base2d';
import { Glyph } from '../game-ui/index.js';
import './trophyRank.css';

/**
 * COMPACT METALLIC TROPHY RANK INSIGNIA (2.2a).
 * Renders the commander's prestige rank pill (`SCOUT` → `GALAXY_LEGEND`), or hides `UNRANKED` when `compact` is set
 * (e.g. on Leaderboard rows so unranked seats stay clean).
 */
export function TrophyRankBadge({
  rank,
  trophies,
  compact = false,
}: {
  rank?: TrophyRankId;
  trophies?: number;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const id: TrophyRankId = rank ?? trophyRankFor(trophies ?? 0).id;
  if (compact && id === 'UNRANKED') return null;
  return (
    <span className="tr-rank" data-rank={id} data-compact={compact || undefined}>
      <Glyph id={id === 'GALAXY_LEGEND' || id === 'STAR_ADMIRAL' ? 'star' : 'shield'} />
      <span>{t(`rewards.trophyRoad.ranks.${id}`)}</span>
    </span>
  );
}
