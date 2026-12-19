import { z } from 'zod';
import { AD_REFUSALS } from '@astera/rules';

/** The server's answer to "may I watch an ad now, and for which rewards?" (`GET /api/ads`). */
const allowance = {
  available: z.boolean(),
  reason: z.enum(AD_REFUSALS).nullable(),
  retryAt: z.string().datetime().nullable(),
};

export const adStatusSchema = z.object({
  enabled: z.boolean(),
  adUnitId: z.string().nullable(),
  limits: z.object({ perHour: z.number().int(), perDay: z.number().int(), minGapSeconds: z.number().int() }).nullable(),
  account: z.object({
    ...allowance,
    hourLeft: z.number().int().min(0),
    dayLeft: z.number().int().min(0),
    lastWatchedAt: z.string().datetime().nullable(),
  }).nullable(),
  // Free text: a placement this build does not know yet must not break the read.
  placements: z.array(z.object({
    id: z.string(),
    ...allowance,
    remainingToday: z.number().int().min(0),
    lastWatchedAt: z.string().datetime().nullable(),
  })),
});
export type AdStatus = z.infer<typeof adStatusSchema>;

export const adTicketSchema = z.object({
  ticketId: z.string().uuid(),
  adUnitId: z.string().min(1),
  userId: z.string().min(1),
  customData: z.string().uuid(),
  expiresAt: z.string().datetime(),
});
export type AdTicket = z.infer<typeof adTicketSchema>;

export const adTicketStatusSchema = z.object({
  id: z.string().uuid(),
  placement: z.string(),
  status: z.enum(['ISSUED', 'VERIFIED', 'GRANTED', 'VOID']),
  outcome: z.record(z.unknown()).nullable(),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  verifiedAt: z.string().datetime().nullable(),
  grantedAt: z.string().datetime().nullable(),
});
export type AdTicketStatus = z.infer<typeof adTicketStatusSchema>;

export const adTestCompletionSchema = z.object({ outcome: z.string() });
