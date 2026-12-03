import { useTranslation } from 'react-i18next';
import { BattleResult, type BattleResultRow } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { RESOURCE_ART } from '../ui/assets.js';
import { shipArt } from './kitModels.js';
import type { Outcome, fleetReport } from './outcome.js';

const ART = { ALLOY: RESOURCE_ART.alloy, CRYSTAL: RESOURCE_ART.crystal, DEUTERIUM: RESOURCE_ART.deuterium } as const;
const LABEL = { ALLOY: 'statusBar.alloyLabel', CRYSTAL: 'statusBar.crystalLabel', DEUTERIUM: 'statusBar.deuteriumLabel' } as const;

/** The end of a raid (live or practice): the kit's battle result with this raid's stars, loot and trophies. */
export function RaidEnd({ outcome, trophies = true, fleet, onDone }: {
  outcome: Outcome; trophies?: boolean; fleet: ReturnType<typeof fleetReport>; onDone: () => void;
}) {
  const { t } = useTranslation();
  const rows: BattleResultRow[] = [
    ...outcome.loot.map((l): BattleResultRow => ({ art: ART[l.resource], label: t(LABEL[l.resource]), value: l.amount, format: (n) => `+${full(n)}`, tone: 'good' })),
    ...(trophies ? [{ glyph: 'star' as const, label: t('base2.live.trophyRow'), value: Math.abs(outcome.trophies),
      format: (n: number) => `${outcome.trophies < 0 ? '−' : '+'}${full(n)}`, tone: outcome.trophies < 0 ? 'bad' as const : 'good' as const }] : []),
  ];
  return (
    <BattleResult tone={outcome.win ? 'win' : 'loss'} title={t(outcome.win ? 'base2.live.victory' : 'base2.live.defeat')}
      stars={outcome.stars} starsLabel={t('base2.live.starsOf', { stars: outcome.stars })}
      detail={t('base2.live.destroyed', { percent: outcome.percent })} rows={rows}
      ships={{ title: t('base2.live.fleet'), list: fleet.map((f) => ({ art: shipArt(f.ship), used: f.used, lost: f.lost, label: t('base2.live.shipUsed', { name: t(`base2.ships.${f.ship}`), used: f.used, lost: f.lost }) })) }}
      action={{ label: t('base2.live.home'), onPress: onDone }} />
  );
}
