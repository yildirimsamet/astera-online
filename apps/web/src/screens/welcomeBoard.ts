import { WELCOME_WEEK, v2WelcomeBox, welcomeBox, type CosmeticId } from '@astera/rules';

export type WelcomeCellState = 'opened' | 'ready' | 'waiting' | 'later';

export interface WelcomeHolds {
  alloy: number;
  crystal: number;
  deuterium: number;
  gems?: number;
  cosmeticId?: CosmeticId;
}

export interface WelcomeCell {
  box: number;
  state: WelcomeCellState;
  /** Fixed escalating reward held by this box; null once opened. */
  holds: WelcomeHolds | null;
  /** Cosmetic skin granted by this box (day 3 `ring-helios`, day 7 `engine-titan`). */
  cosmeticId?: CosmeticId;
  /** The next box only, while it waits. */
  readyInMs: number | null;
  /** The seventh, the grand finale box. */
  big: boolean;
}

interface WelcomeState {
  opened: number;
  box: number | null;
  readyAt: Date | null;
  preview: { alloy: number; crystal: number; deuterium?: number; gems?: number; cosmeticId?: string } | null;
}

/**
 * NEW COMMANDER 7 DAYS AS ONE BOARD (owner 2026-11-18; updated 2026-11-23, v2 2026-12-20).
 * Each box 1–7 holds a fixed escalating resource cache (plus deuterium on days 4–7,
 * modest Gems in v2, `ring-helios` on day 3, and `engine-titan` on day 7).
 */
export function welcomeBoard(state: WelcomeState | null | undefined, nowMs: number, baseGame = false): WelcomeCell[] | null {
  if (!state) return null;
  const { box: next, preview, readyAt } = state;
  return WELCOME_WEEK.rewards.map((_, index) => {
    const box = index + 1;
    const big = box === WELCOME_WEEK.boxes;
    const fixed = baseGame ? v2WelcomeBox(box) : welcomeBox(box);
    const cosmeticProp = fixed.cosmeticId ? { cosmeticId: fixed.cosmeticId } : {};
    if (next === null || box < next) {
      return { box, state: 'opened', holds: fixed, ...cosmeticProp, readyInMs: null, big };
    }
    if (box === next) {
      // Day 1 (opened === 0) is always immediately ready regardless of tiny client/server clock skew.
      const wait = state.opened === 0 || readyAt === null ? 0 : readyAt.getTime() - nowMs;
      const gems = preview?.gems ?? fixed.gems;
      const holds: WelcomeHolds = preview
        ? {
            alloy: preview.alloy,
            crystal: preview.crystal,
            deuterium: preview.deuterium ?? fixed.deuterium,
            ...(gems && gems > 0 ? { gems } : {}),
            ...(fixed.cosmeticId ? { cosmeticId: fixed.cosmeticId } : {}),
          }
        : fixed;
      return {
        box,
        state: wait > 0 ? 'waiting' : 'ready',
        holds,
        ...cosmeticProp,
        readyInMs: wait > 0 ? wait : null,
        big,
      };
    }
    return { box, state: 'later', holds: fixed, ...cosmeticProp, readyInMs: null, big };
  });
}
