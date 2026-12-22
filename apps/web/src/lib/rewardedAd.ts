import type { AdTicket, AdTicketStatus } from '../api/adSchemas.js';
import { ApiError } from '../api/client.js';
import type { NativeAds } from '../platform/ads.js';

/**
 * ONE REWARDED AD, FROM A HELD PRESS TO THE SERVER'S VERDICT.
 *
 * The phone's "you earned it" never grants: it only means the reward is on its way.
 * The reward is whatever the server settled after Google confirmed the watch, read
 * back from the ticket. Google usually confirms before the ad even closes, so the
 * first read is immediate; after a minute the client stops waiting and says the
 * reward will still arrive (the server delivers it either way).
 */

export type RewardedPhase =
  | { kind: 'idle' }
  | { kind: 'opening' }
  | { kind: 'showing' }
  | { kind: 'verifying'; ticketId: string }
  | { kind: 'granted'; outcome: Record<string, unknown> }
  | { kind: 'void'; reason: string }
  | { kind: 'pending'; ticketId: string }
  | { kind: 'skipped' }
  | { kind: 'failed'; code: string; retryAt?: string };

export interface RewardedDeps {
  openTicket: (placement: string, context: Record<string, unknown>) => Promise<AdTicket>;
  ticketStatus: (ticketId: string) => Promise<AdTicketStatus>;
  /** Dev and stage stand in for Google on a test placement. */
  completeTest: (ticketId: string) => Promise<unknown>;
  ads: Pick<NativeAds, 'prepare' | 'load' | 'show'>;
  wait: (ms: number) => Promise<void>;
  now: () => number;
}

const POLL_MS = 2_000;
const VERIFY_FOR_MS = 60_000;
/** An ad that has not loaded by then will not be waited for; the phone keeps it for the next press if it still comes. */
const LOAD_FOR_MS = 20_000;

const failed = (error: unknown): RewardedPhase => {
  if (error instanceof ApiError) {
    const retryAt = error.params?.retryAt;
    return typeof retryAt === 'string' ? { kind: 'failed', code: error.code, retryAt } : { kind: 'failed', code: error.code };
  }
  const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string' ? error.code : 'FAILED';
  return { kind: 'failed', code };
};

async function verdict(deps: RewardedDeps, ticketId: string): Promise<RewardedPhase> {
  const until = deps.now() + VERIFY_FOR_MS;
  for (;;) {
    const ticket = await deps.ticketStatus(ticketId).catch(() => null);
    if (ticket?.status === 'GRANTED') return { kind: 'granted', outcome: ticket.outcome ?? {} };
    if (ticket?.status === 'VOID') {
      const reason = ticket.outcome?.reason;
      return { kind: 'void', reason: typeof reason === 'string' ? reason : 'VOID' };
    }
    if (deps.now() + POLL_MS > until) return { kind: 'pending', ticketId };
    await deps.wait(POLL_MS);
  }
}

export async function runRewardedAd(
  deps: RewardedDeps,
  request: { placement: string; context: Record<string, unknown>; testOnly: boolean; cancelled: () => boolean },
  onPhase: (phase: RewardedPhase) => void,
): Promise<RewardedPhase> {
  const end = (phase: RewardedPhase): RewardedPhase => { onPhase(phase); return phase; };
  onPhase({ kind: 'opening' });
  let ticket: AdTicket;
  try {
    ticket = await deps.openTicket(request.placement, request.context);
    const prepared = await deps.ads.prepare();
    if (!prepared.canRequestAds) return end({ kind: 'failed', code: 'CONSENT' });
    await Promise.race([deps.ads.load(ticket.adUnitId), deps.wait(LOAD_FOR_MS).then(() => { throw new Error('the ad did not load in time'); })]);
    // Called off while it loaded: the ticket was free, and nothing plays.
    if (request.cancelled()) return end({ kind: 'idle' });
    onPhase({ kind: 'showing' });
    const shown = await deps.ads.show({ adUnitId: ticket.adUnitId, userId: ticket.userId, customData: ticket.customData });
    if (!shown.earned) return end({ kind: 'skipped' });
  } catch (error) {
    return end(failed(error));
  }
  onPhase({ kind: 'verifying', ticketId: ticket.ticketId });
  if (request.testOnly) await deps.completeTest(ticket.ticketId).catch(() => undefined);
  return end(await verdict(deps, ticket.ticketId));
}
