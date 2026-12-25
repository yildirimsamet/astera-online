import { useTranslation } from 'react-i18next';
import { useChampionRank } from '../api/queries.js';
import { V2_ART } from '../ui/assets.js';
import { useBaseGame } from './baseGame.js';

const ART: Readonly<Record<number, string>> = { 1: V2_ART.champion1, 2: V2_ART.champion2, 3: V2_ART.champion3 };

/** The mark the first three of the last finished challenge week wear beside their name (C3); nothing for anybody else. */
export function ChampionMark({ playerId }: { playerId: string }) {
  const { t } = useTranslation();
  const rank = useChampionRank(playerId, useBaseGame() !== null);
  const art = rank === null ? undefined : ART[rank];
  return art === undefined ? null : <img className="v2-champion" src={art} width={18} height={18} alt={t('base2.challenge.champion', { rank })} draggable={false} />;
}
