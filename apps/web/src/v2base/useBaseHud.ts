import { useQuery } from '@tanstack/react-query';
import { useApi } from '../api/context.js';
import { keys } from '../api/keys.js';
import { useNow } from '../lib/time.js';
import { hudOf, serverClock, type V2Hud } from './hudModel.js';

/** The base's figures on the phone, settled to the second; null off a v2 server. */
export function useBaseHud(enabled: boolean): V2Hud | null {
  const api = useApi();
  const { data, dataUpdatedAt } = useQuery({ queryKey: keys.v2Base, queryFn: () => api.v2Base(), enabled });
  useNow(1_000);
  return enabled && data ? hudOf(data, serverClock(data.serverNow, dataUpdatedAt)(Date.now())) : null;
}
