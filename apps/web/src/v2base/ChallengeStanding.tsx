import { useTranslation } from 'react-i18next';
import { useChallenge } from '../api/queries.js';

/** Under the stars of an attack that counts (C3): the place it leaves the commander in this week and the attacks left. */
export function ChallengeStanding() {
  const { t } = useTranslation();
  const { data, isFetching, isError } = useChallenge();
  // The read after the attack failed: what is held is from before it, and no line is better than a wrong one.
  if (isError) return null;
  const said = data && !isFetching
    ? [...(data.mine ? [t('base2.challenge.place', { rank: data.mine.rank })] : []), t('base2.challenge.attacks', { left: Math.max(0, data.attacks.max - data.attacks.used), max: data.attacks.max })].join(' · ')
    : '…';
  return <p role="status" className="gk-inote gk-inote--plate gk-num">{said}</p>;
}
