import type { ReplayFrom } from './ReplayScreen.js';
import { createContext, useContext, type ReactNode } from 'react';
import { DEATH_STAR } from '@astera/rules';
import { BASE_EMP_MINUTES, type CapsuleCounts, type StoredResource } from '@astera/rules/base2d';
import type { ChallengePick, LessonId } from '@astera/rules/siege2d';
import type { BattleShare } from '../api/battleShareSchemas.js';
import type { ChallengeView, RaidLogEntry, RaidView } from '../api/v2Schemas.js';
import type { ShopTab } from './shopModel.js';
import type { ArmyTab } from './ArmySheet.js';
import type { ScoutTarget } from './ScoutScreen.js';
import type { VisitTarget } from './VisitScreen.js';

/**
 * A battle with nothing at stake (C3): an attack on the week's challenge base, practice over it (on the phone alone), a
 * friendly battle over a clan mate's base, the battle a dropped page comes back to, or a teaching battle (on the phone alone).
 */
export type MockFight =
  | { kind: 'CHALLENGE'; view: ChallengeView; pick: ChallengePick }
  | { kind: 'PRACTICE'; view: ChallengeView; pick: ChallengePick }
  | { kind: 'FRIENDLY'; playerId: string; name: string; capsules: CapsuleCounts }
  | { kind: 'RESUME'; id: string }
  | { kind: 'LESSON'; id: LessonId };

/** Where the challenge screen opens: the teaching battles, the week's attack side, or this or last week's list. */
export type ChallengePage = 'LESSONS' | 'ATTACK' | 'THIS' | 'LAST';

/** What the challenge screen is asked to open on: a page, or a chapter just won, its reward taken at once. */
export type ChallengeAsk = ChallengePage | { take: LessonId };

/** The base game over the old galaxy (`BaseGame.tsx`); null on a v1 server, where the old game is untouched. */
export interface BaseGame {
  raids: readonly RaidView[];
  /** Open the live raid for a fleet waiting over its target, or join the battle it fights alone. */
  attack: (raid: RaidView) => void;
  /** Turn a fleet in orbit home without a loss; `aborting` is the raid being turned. */
  abort: (raid: RaidView) => void;
  aborting: string | null;
  /** `from`: at its start, or just before its breaking moment (v2 growth phase 5). */
  watch: (raidId: string, from?: ReplayFrom) => void;
  /** An attack the fleet made on its own whose result is not seen yet (owner 2026-12-26); test hosts may leave these out. */
  fought?: RaidLogEntry | null;
  /** Open the result of such an attack, by its raid; false when the log has none. */
  seeResult?: (raidId: string) => Promise<boolean>;
  /** Put the card of `fought` away unopened. */
  putAway?: () => void;
  /** A battle with nothing at stake, over everything, and one of them watched again; test hosts may leave them out. */
  fight?: (battle: MockFight) => void;
  /** `back`: the page of the challenge screen it was chosen on, which it ends on. */
  watchMock?: (id: string, back?: ChallengePage) => void;
  /** Film a won battle and share it (owner 2026-12-25), over everything; null: only the link of one shared before. */
  share?: (battle: BattleShare['battle']) => void;
  openBase: () => void;
  /** Leave the base, and any page over it, for the galaxy. */
  toGalaxy: () => void;
  /** Leave the base for the galaxy and look at one world there; test hosts may leave it out. */
  showWorld?: (planetId: string) => void;
  /** The same for one asteroid, its card open on Mine; test hosts may leave it out. */
  showRock?: (asteroidId: string) => void;
  /** The base is where the commander stands (a page may lie over it). */
  onBase: boolean;
  /** A store's own page, on the base: what fills it and what it keeps. */
  openStore: (resource: StoredResource) => void;
  /** The base's shop, open on one shelf (the galaxy's view offers a radar this way, owner 2026-12-07). */
  openShop: (tab: ShopTab) => void;
  /** The base's Army sheet, open on one tab (the Fleet page's At home goes there, owner 2026-12-09 S3); test hosts may leave it out. */
  openArmy?: (tab: ArmyTab) => void;
  /** The rewards on their Invites tab; only where the game has that page. */
  openInvites?: () => void;
  /** Intelligence, on the reports the probes brought home; test hosts may leave it out. */
  openProbes?: () => void;
  /** The base as the commander's probe saw it, over everything (owner 2026-12-16); test hosts may leave it out. */
  scout?: (target: ScoutTarget & { title: string }) => void;
  /** A clan mate's base as it stands now, over everything (owner 2026-12-26); test hosts may leave it out. */
  visit?: (target: VisitTarget) => void;
  /** A battle, a replay, a scouted or a visited base is over everything: nothing under it opens or takes a key; test hosts may leave it out. */
  covered?: boolean;
  /** The base's own hands are busy (placing, moving, editing): the dock and the tools stand aside. */
  handsOn: boolean;
  /** Guided v2 onboarding is active: lock Galaxy, other dock tabs, and top-bar shortcuts until finished. */
  tutorialLocked?: boolean;
  /** The raid whose orders sheet is open on the base: the fleet strip under the bar opens it, the shell draws it. */
  ordersFor: string | null;
  openOrders: (raidId: string) => void;
  closeOrders: () => void;
}
/** The base's screen, for the shell to lay over the galaxy and under its pages and dock. */
export const BaseScreenContext = createContext<ReactNode>(null);
export const BaseGameContext = createContext<BaseGame | null>(null);
/** Opens the chat page over the base: the shell's own, and null where there is no shell (the first visit's base). */
export const OpenChatContext = createContext<(() => void) | null>(null);
/** How long a Death Star's EMP lasts in this game: over a base (owner 2026-12-03), or over an old world. */
export const useEmpMinutes = (): number => (useContext(BaseGameContext) ? BASE_EMP_MINUTES : DEATH_STAR.empMinutes);
export const useBaseGame = (): BaseGame | null => useContext(BaseGameContext);
