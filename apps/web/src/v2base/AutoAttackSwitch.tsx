import { useTranslation } from 'react-i18next';
import { ORBIT_MS, autoAttacks, fleetAttacksAlone } from '@astera/rules/base2d';
import { Toggle } from '../game-ui/index.js';
import { duration } from '../lib/time.js';
import { useV2Base } from './baseQuery.js';
import { useBaseCommand } from './useBaseCommand.js';
import { useSayRefusal } from './useSayRefusal.js';

/**
 * What the fleet does if nobody commands it within its wait (owner 2026-12-26): one setting of the base, wherever it is shown.
 * `out`: for the fleet already over its target. `flight`: minutes until one about to leave is there, told with the rest (owner 2026-12-31).
 */
export function AutoAttackSwitch({ out = false, flight = 0 }: { out?: boolean; flight?: number }) {
  const { t } = useTranslation();
  const doc = useV2Base().data?.doc;
  const send = useBaseCommand(useSayRefusal());
  if (!doc) return null;
  const on = out ? fleetAttacksAlone(doc) : autoAttacks(doc);
  const minutes = ORBIT_MS / 60_000;
  const sub = flight > 0 ? t(on ? 'base2.auto.launchOn' : 'base2.auto.launchOff', { minutes, time: duration(flight) }) : t(on ? 'base2.auto.on' : 'base2.auto.off', { minutes });
  return (
    <Toggle checked={on} label={t('base2.auto.title')} sub={sub}
      onChange={(next) => { send({ kind: 'AUTO_ATTACK', on: next }); }} />
  );
}
