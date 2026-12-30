import { useTranslation } from 'react-i18next';
import { ORBIT_MS, autoAttacks, fleetAttacksAlone } from '@astera/rules/base2d';
import { Toggle } from '../game-ui/index.js';
import { useV2Base } from './baseQuery.js';
import { useBaseCommand } from './useBaseCommand.js';
import { useSayRefusal } from './useSayRefusal.js';

/** What the fleet does if nobody commands it within its wait (owner 2026-12-26): one setting of the base, wherever it is shown. `out`: for the fleet already over its target. */
export function AutoAttackSwitch({ out = false }: { out?: boolean }) {
  const { t } = useTranslation();
  const doc = useV2Base().data?.doc;
  const send = useBaseCommand(useSayRefusal());
  if (!doc) return null;
  const on = out ? fleetAttacksAlone(doc) : autoAttacks(doc);
  return (
    <Toggle checked={on} label={t('base2.auto.title')} sub={t(on ? 'base2.auto.on' : 'base2.auto.off', { minutes: ORBIT_MS / 60_000 })}
      onChange={(next) => { send({ kind: 'AUTO_ATTACK', on: next }); }} />
  );
}
