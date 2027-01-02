import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { RaidLogEntry } from '../api/v2Schemas.js';
import { useApi } from '../api/context.js';
import { useVictoryChest } from '../api/queries.js';
import { GameButton } from '../game-ui/index.js';
import { serverNow } from '../lib/clock.js';
import { useRoomBefore, useV2Base } from './baseQuery.js';
import { commanderEnd } from './commanderView.js';
import type { FieldStory } from './fieldStory.js';
import { attackWon, loggedFleet, outcomeOf, rocketFull } from './outcome.js';
import { RaidEnd } from './RaidEnd.js';
import { findMoment } from './replayMoment.js';
import { replayOf } from './replay.js';
import { MoreLoot } from './MoreLoot.js';
import { avengerOf, raidShowsTrophies } from './raidModel.js';

/** The report card of a battle nobody saw: fought again behind the card, in slices; none until it is known, or for an older engine's. */
function useStory({ id, result }: RaidLogEntry): FieldStory | undefined {
  const api = useApi();
  const { data } = useQuery({ queryKey: ['v2', 'replay', id], queryFn: () => api.v2Replay(id), staleTime: Infinity });
  const [story, setStory] = useState<FieldStory>();
  const won = attackWon(result), end = result?.ticks ?? null;
  useEffect(() => {
    if (!data || !replayOf(id, data)) return;
    const stop = new AbortController();
    const make = () => {
      const live = replayOf(id, data);
      if (!live) throw new Error('an older engine fought this battle');
      return live;
    };
    void findMoment(make, { team: 'ATTACK', won, end }, stop.signal).then((found) => { if (found && !stop.signal.aborted) setStory(found.story); });
    return () => { stop.abort(); };
  }, [id, data, won, end]);
  return story;
}

/** How a battle the fleet fought on its own ended (owner 2026-12-26): the raid's end screen, read from the battle log, and the battle to watch. */
export function AutoRaidEnd({ entry, onWatch, onWatchMoment, onDone }: { entry: RaidLogEntry; onWatch: () => void; onWatchMoment: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const { result } = entry;
  const story = useStory(entry);
  const homeMs = result?.homeAt === undefined ? undefined : Math.max(0, Date.parse(result.homeAt) - serverNow());
  // Opened once the haul is home, nothing is known of the room it found.
  const room = useRoomBefore(!homeMs);
  const heroEnd = commanderEnd(useV2Base().data?.doc, result ?? {});
  const victoryChest = useVictoryChest(raidShowsTrophies(entry)).data ?? undefined;
  return createPortal(
    <div className="gk">
      <RaidEnd commander={heroEnd} victoryChest={victoryChest} outcome={outcomeOf(result)} trophies={raidShowsTrophies(entry)} avenger={avengerOf(entry, result)} fleet={loggedFleet(result?.survivors ?? [], entry.lost ?? {})} homeMs={homeMs} story={story} onWatchMoment={onWatchMoment}
        hold={result?.hold} room={room} full={rocketFull(result?.loot, result?.hold)}
        more={<MoreLoot raidId={entry.id} />}
        offer={<GameButton tone="steel" size="sm" glyph="history" wide onPress={onWatch}>{t('base2.log.watch')}</GameButton>}
        onDone={onDone} />
    </div>,
    document.body,
  );
}
