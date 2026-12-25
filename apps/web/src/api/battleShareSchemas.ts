import { z } from 'zod';

/** `GET /api/v2/battle-share`: where this commander's weekly share stands (`services/v2/battleShare.ts`). */
export const battleShareSchema = z.object({
  gems: z.number(),
  /** The next week opens. */
  resetsAt: z.coerce.date(),
  /** This week's gems can still be earned. */
  open: z.boolean(),
  /** The last post was not found when its day was over; it, or another, can be handed in. */
  lost: z.boolean(),
  waiting: z.object({ url: z.string(), dueAt: z.coerce.date() }).nullable(),
  /** Paid, and not shown yet. */
  unseen: z.object({ id: z.string(), gems: z.number() }).nullable(),
  /** The last won battle that can still be filmed. */
  battle: z.object({ raidId: z.string(), stars: z.number(), percent: z.number() }).nullable(),
});
export type BattleShare = z.infer<typeof battleShareSchema>;
