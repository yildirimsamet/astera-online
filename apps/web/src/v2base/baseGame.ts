import { createContext, useContext } from 'react';
import { DEATH_STAR } from '@astera/rules';
import { BASE_EMP_MINUTES } from '@astera/rules/base2d';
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
/** How long a Death Star's EMP lasts in this game: over a base (owner 2026-12-03), or over an old world. */
export const useEmpMinutes = (): number => (useContext(BaseGameContext) ? BASE_EMP_MINUTES : DEATH_STAR.empMinutes);
export const useBaseGame = (): BaseGame | null => useContext(BaseGameContext);
