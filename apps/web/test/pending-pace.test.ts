import { describe, expect, it } from 'vitest';
import { launchSchema, pendingSchema } from '../src/api/schemas.js';
import { planetView } from './fixtures.js';

/**
 * THE PACE A FLIGHT FLIES AT. Spec S1 (docs/ui-v2/gozlemevi.md) + boosted launch speeds (owner 2026-12-03).
 *
 * The server states it on your own craft (`missions.pace`, 1 = full speed, 1.25 / 1.5 = paid boost)
 * so the Fleet page and launch response parse every legal rung. Optional: an inbound attack never
 * carries it, and a server that predates the field must still parse.
 */
describe('the pace on a pending thread', () => {
  const thread = { kind: 'fleet', targetName: 'Kestrel', minutesRemaining: 9, arriveAt: '2026-09-23T12:09:00Z' };

  it('reads the pace the server sends on your own flight, including boosted speeds', () => {
    expect(pendingSchema.parse({ pending: [{ ...thread, pace: 0.5 }] }).pending[0]!.pace).toBe(0.5);
    expect(pendingSchema.parse({ pending: [{ ...thread, pace: 1.25 }] }).pending[0]!.pace).toBe(1.25);
    expect(pendingSchema.parse({ pending: [{ ...thread, pace: 1.5 }] }).pending[0]!.pace).toBe(1.5);
  });

  it('parses a launch response whose pending flight flies at a boosted speed', () => {
    const parsed = launchSchema.parse({
      missionId: 'm-boost',
      arriveAt: '2026-09-23T12:06:00Z',
      exposureMinutes: 12,
      homeDefenceAfter: 0,
      pending: [{ ...thread, pace: 1.5 }],
      planet: planetView(),
    });
    expect(parsed.pending[0]!.pace).toBe(1.5);
  });

  it('parses a thread without one', () => {
    expect(pendingSchema.parse({ pending: [thread] }).pending[0]!.pace).toBeUndefined();
  });

  it('refuses a pace that is no speed at all', () => {
    expect(() => pendingSchema.parse({ pending: [{ ...thread, pace: 0 }] })).toThrow();
    expect(() => pendingSchema.parse({ pending: [{ ...thread, pace: 2 }] })).toThrow();
  });
});
