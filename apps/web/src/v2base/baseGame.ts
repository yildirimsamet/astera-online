import { createContext, useContext } from 'react';
import type { RaidView } from '../api/v2Schemas.js';

/** The base game over the old galaxy (`BaseGame.tsx`); null on a v1 server, where the old game is untouched. */
export interface BaseGame {
  raids: readonly RaidView[];
  /** Open the live raid for a fleet waiting over its target. */
  attack: (raid: RaidView) => void;
  /** Turn a fleet in orbit home without a loss; `aborting` is the raid being turned. */
  abort: (raid: RaidView) => void;
  aborting: string | null;
  watch: (raidId: string) => void;
  openBase: () => void;
}
export const BaseGameContext = createContext<BaseGame | null>(null);
export const useBaseGame = (): BaseGame | null => useContext(BaseGameContext);
