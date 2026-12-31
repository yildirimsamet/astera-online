import { useMemo } from 'react';
import type { SiegeState } from '@astera/rules/siege2d';
import type { Live } from './spriteModel.js';
import { powerCut } from './siegeView.js';

/** What a siege's base shows of its struck buildings (`BaseScene` `live`): the same map until another one goes dark. */
export function usePowerCut(siege: SiegeState | null): ReadonlyMap<string, Live> {
  const dark = powerCut(siege);
  return useMemo(() => new Map(dark === '' ? [] : dark.split('|').map((id) => [id, { dark: true }])), [dark]);
}
