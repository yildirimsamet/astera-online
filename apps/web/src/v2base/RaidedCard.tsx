import { useTranslation } from 'react-i18next';
import type { RaidLogEntry } from '../api/v2Schemas.js';
import { GoalCard } from '../game-ui/index.js';
import { full } from '../lib/format.js';
import { countdown } from '../lib/time.js';
import { planetArt } from '../ui/assets.js';
import { total } from './DefenceReport.js';

/**
 * A RAID ON THE BASE, STILL UNREAD (owner 2026-12-26). It takes the goal's place while its raider may be avenged: who came, what
 * they took and how long the revenge stands. The press opens the battle log, where the key to the raider is; read, it goes.
 */
export function RaidedCard({ raid, now, onOpen }: { raid: RaidLogEntry; now: number; onOpen: () => void }) {
  const { t } = useTranslation();
  const lost = raid.result?.defence ? Math.floor(total(raid.result.defence.lootLost)) : 0;
  const tag = t('base2.revenge.tag');
  const title = lost > 0 ? t('base2.revenge.took', { name: raid.opponent, amount: full(lost) }) : t('base2.revenge.hit', { name: raid.opponent });
  const line = t('base2.revenge.left', { time: countdown(Date.parse(raid.revengeUntil ?? '') - now) });
  return (
    <div className="v2-base__goal" data-raided={raid.id}>
      <GoalCard tag={tag} title={title} line={line} art={planetArt(raid.opponentPlanetId ?? raid.planetId)} tone="hostile" spoken={`${tag}: ${title}. ${line}`} onPress={onOpen} />
    </div>
  );
}
