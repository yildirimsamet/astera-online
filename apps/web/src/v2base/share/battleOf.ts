import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useApi } from '../../api/context.js';
import type { RaidSkins } from '../../api/v2Schemas.js';
import { fieldCount } from '../clip.js';
import type { LiveRaid } from '../liveRaid.js';
import { replayOf } from '../replay.js';

export type FilmedBattle =
  | { state: 'LOADING' } | { state: 'GONE' }
  /** `make` gives the battle at its start, each time anew; `ships`, the commander's own on the field. */
  | { state: 'READY'; make: () => LiveRaid; ships: number; skins: RaidSkins | undefined };

export const replayKey = (raidId: string | null) => ['v2', 'replay', raidId] as const;

/** A fought raid, ready to be filmed. */
export function useBattleOf(raidId: string | null): FilmedBattle | null {
  const api = useApi();
  const { data, isError } = useQuery({ queryKey: replayKey(raidId), queryFn: () => api.v2Replay(raidId!), enabled: raidId !== null, staleTime: Infinity });
  return useMemo(() => {
    if (raidId === null) return null;
    if (!data) return { state: isError ? 'GONE' : 'LOADING' };
    const first = replayOf(raidId, data);
    if (!first) return { state: 'GONE' };
    return { state: 'READY', make: () => replayOf(raidId, data)!, ships: fieldCount(first).ours.ships, skins: data.skins };
  }, [raidId, data, isError]);
}
