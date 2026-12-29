import { useTranslation } from 'react-i18next';
import { RAID_BOOST_PERCENT } from '@astera/rules/base2d';
import type { DefenceReport as Report } from '../api/v2Schemas.js';
import { CostLine, Glyph, StatusChip, type GlyphId, type StatusTone } from '../game-ui/index.js';
import { countdown, duration } from '../lib/time.js';
import './v2base.css';

/**
 * THE DEFENCE REPORT (Faz 5 G8; DI-02: the defender can name what the raid cost and what it gave). Under a defence in the
 * battle log: the shield, guard and faster production it granted, each with its time left (what has run out is not shown;
 * the guard follows the shield, so it shows once the shield is down);
 * the home ships shot down, with what rebuilding them costs and takes; and the loot lost, as a share of the most the
 * raid could have taken.
 */
type Amounts = Report['lootLost'];
export const costOf = (r: Amounts) => ({ alloy: r.ALLOY, crystal: r.CRYSTAL, deuterium: r.DEUTERIUM });
export const total = (r: Amounts): number => r.ALLOY + r.CRYSTAL + r.DEUTERIUM;
const GRANTS: readonly { key: 'shield' | 'guard' | 'boost'; glyph: GlyphId; tone: StatusTone }[] = [
  { key: 'shield', glyph: 'shield', tone: 'good' },
  { key: 'guard', glyph: 'lock', tone: 'info' },
  { key: 'boost', glyph: 'up', tone: 'good' },
];

export function DefenceReport({ report, now }: { report: Report; now: number }) {
  const { t } = useTranslation();
  const until = { shield: report.shieldUntil, guard: report.guardUntil, boost: report.boostUntil };
  const leftOf = (at: string | undefined): number => (at === undefined ? 0 : Date.parse(at) - now);
  const shielded = leftOf(until.shield) > 0;
  const live = GRANTS.flatMap((g) => {
    const left = leftOf(until[g.key]);
    return left > 0 && !(g.key === 'guard' && shielded) ? [{ ...g, left }] : [];
  });
  const ships = Object.values(report.wrecks).reduce((n, c) => n + c, 0);
  const lost = total(report.lootLost);
  const cap = total(report.lootCap);
  return (
    <span className="v2-defence">
      {live.length > 0 && (
        <span className="v2-defence__grants">
          {live.map((g) => (
            <StatusChip key={g.key} glyph={g.glyph} tone={g.tone} label={t('base2.log.defence.granted')}
              value={t(`base2.log.defence.${g.key}`, { boostPct: RAID_BOOST_PERCENT })} until={countdown(g.left)} />
          ))}
        </span>
      )}
      {ships > 0 && (
        <span className="v2-defence__line">
          <span>{t('base2.log.defence.wrecks', { count: ships })}</span>
          <CostLine cost={costOf(report.rebuild.cost)}
            time={<span className="gk-cost__time"><Glyph id="clock" />{duration(report.rebuild.seconds / 60)}</span>} />
        </span>
      )}
      <span className="v2-defence__line">
        {lost > 0 ? (
          <>
            <span>{t('base2.log.defence.loot')}</span>
            <CostLine cost={costOf(report.lootLost)} />
            <span>{t('base2.log.defence.lootShare', { share: Math.round((100 * lost) / Math.max(1, cap)) })}</span>
          </>
        ) : <span>{t('base2.log.defence.lootNone')}</span>}
      </span>
    </span>
  );
}
