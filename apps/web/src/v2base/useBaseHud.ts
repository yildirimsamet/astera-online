import { useEffect, useRef } from 'react';
import { useNow } from '../lib/time.js';
import { nativeMeta } from '../platform/meta.js';
import { useV2Base } from './baseQuery.js';
import { hudOf, serverClock, type V2Hud } from './hudModel.js';

/** The base's figures on the phone, settled to the second; null off a v2 server. */
export function useBaseHud(enabled: boolean): V2Hud | null {
  const { data, dataUpdatedAt } = useV2Base(enabled);
  useNow(1_000);
  const hud = enabled && data ? hudOf(data, serverClock(data.serverNow, dataUpdatedAt)(Date.now())) : null;
  const prevKm = useRef<number | null>(null);
  useEffect(() => {
    if (!hud) return;
    if (prevKm.current === 1 && hud.km >= 2) void nativeMeta.logTutorialComplete();
    prevKm.current = hud.km;
  }, [hud]);
  return hud;
}
