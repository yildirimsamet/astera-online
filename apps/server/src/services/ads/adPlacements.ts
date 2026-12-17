import { z } from 'zod';
import type { AdPlacementId } from '@astera/rules';
import type { Tx } from '../../db/client.js';

/**
 * WHAT EACH WATCH-TO-EARN PLACEMENT DOES, ONE HANDLER PER PLACEMENT.
 *
 * The caps live in `@astera/rules` (`AD_PLACEMENTS`); this is the game side. A new
 * placement is a rules entry, a handler here and an offer on screen — nothing in
 * the ticket, verification or ledger code changes.
 */

/** Who watched, and the seat the reward aims at (null for an account without one). */
export interface AdSeat {
  accountId: string;
  playerId: string | null;
}

export type AdGrantResult =
  /** The reward landed; `outcome` is what the player got, as the client shows it. */
  | { kind: 'granted'; outcome: Record<string, unknown> }
  /** The reward can never land; `reason` is what the player is told. */
  | { kind: 'void'; reason: string }
  /** Not now (vacation, maintenance); the worker tries again later. */
  | { kind: 'retry'; reason: string };

export interface AdPlacementHandler {
  /** The placement's target, parsed from the ticket request. */
  context: z.ZodType<Record<string, unknown>>;
  /** A refusal code when the reward could not apply, checked BEFORE an ad is shown. */
  precondition: (tx: Tx, seat: AdSeat, context: Record<string, unknown>, now: Date) => Promise<string | null>;
  /**
   * Must be total. A target that vanished while the ad played answers `void` or a
   * stated substitute; it never throws a watched ad away silently.
   */
  grant: (tx: Tx, seat: AdSeat, context: Record<string, unknown>, now: Date) => Promise<AdGrantResult>;
}

/** Dev and stage only: proves the whole path and moves nothing in the world. */
const testSignal: AdPlacementHandler = {
  context: z.object({}).strict(),
  precondition: () => Promise.resolve(null),
  grant: () => Promise.resolve({ kind: 'granted', outcome: { kind: 'test' } }),
};

export const AD_HANDLERS: Record<AdPlacementId, AdPlacementHandler> = {
  'test.signal': testSignal,
};
