import { z } from 'zod';

/** What a watched ad paid, as the server settled it (`adPlacements.ts`): read back from the ticket, never from the press. */
const amount = z.number().nonnegative();
const store = z.object({ ALLOY: amount, CRYSTAL: amount, DEUTERIUM: amount });
const adRewardSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('gems'), gems: amount }),
  z.object({ kind: z.literal('gems_fallback'), gems: amount }),
  z.object({ kind: z.literal('speedup'), seconds: amount, finished: z.boolean() }),
  z.object({ kind: z.literal('collector'), gained: store }),
  z.object({ kind: z.literal('comeback'), bonus: store }),
]);
export type AdReward = z.infer<typeof adRewardSchema>;

/** Null for a reward this client does not know: it is still paid, and the window says only that it came. */
export function adRewardOf(outcome: Record<string, unknown>): AdReward | null {
  const parsed = adRewardSchema.safeParse(outcome);
  return parsed.success ? parsed.data : null;
}
