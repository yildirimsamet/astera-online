import { COSMETIC_IDS } from '@astera/rules';
import { z } from 'zod';

/** An invite as either side sees it (server `InviteLine`). `name` is null once that commander has left the game. */
export const inviteLineSchema = z.object({
  id: z.string().uuid(),
  name: z.string().nullable(),
  mail: z.boolean(),
  level: z.number().int(),
  state: z.enum(['STEPS', 'REVIEW', 'READY', 'CLAIMED', 'FULL', 'REFUSED']),
  tier: z.number().int().nullable(),
});
export const referralsSchema = z.object({
  code: z.string().nullable(),
  taken: z.number().int(),
  claimable: z.number().int(),
  canAccept: z.boolean(),
  friends: z.array(inviteLineSchema),
  invite: inviteLineSchema.nullable(),
});
export const inviteClaimSchema = z.object({
  granted: z.object({ gems: z.number().int(), cosmeticId: z.enum(COSMETIC_IDS).optional() }),
  referrals: referralsSchema,
});
export const inviteFromSchema = z.object({ name: z.string() });

export type InviteLine = z.infer<typeof inviteLineSchema>;
export type Referrals = z.infer<typeof referralsSchema>;
export type InviteClaim = z.infer<typeof inviteClaimSchema>;
