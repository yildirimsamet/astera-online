import { describe, expect, it } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import { baseViewSchema } from '../src/api/v2Schemas.js';
import { newer, predict } from '../src/v2base/commands.js';

/**
 * v2 STEP 4.4 (notebook §10.7, EN-21). A press shows its result at once: the phone applies the
 * command to the base settled to the server's now, stamps that now on the guess, and sends the
 * command; the answer replaces the guess. A command the rules refuse is not sent.
 */
const T0 = Date.UTC(2026, 11, 2);
const view = baseViewSchema.parse({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, sector: { x: 0, y: 0 }, version: 3, serverNow: T0, doc: starterBase(T0) });

describe('v2 predicted commands', () => {
  it('applies a command to the base as of now and stamps that now', () => {
    const r = predict(view, { kind: 'CLEAR', id: view.doc.obstacles[0]!.id }, T0 + 5_000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.view.serverNow).toBe(T0 + 5_000);
    expect(r.view.doc.obstacles[0]?.clearEndsAt).toBeGreaterThan(T0 + 5_000);
    expect(r.view.version).toBe(3);
  });

  it('hands back the refusal and leaves the base alone', () => {
    expect(predict(view, { kind: 'UPGRADE', id: 'cc' }, T0)).toEqual({ ok: false, code: 'NOT_ENOUGH' });
  });

  it('takes a server answer only when it is not older than what the phone holds', () => {
    expect(newer(view, { ...view, version: 4 })).toBe(true);
    expect(newer(view, { ...view, version: 3 })).toBe(true);
    expect(newer({ ...view, version: 5 }, { ...view, version: 4 })).toBe(false);
    expect(newer(undefined, view)).toBe(true);
  });
});
