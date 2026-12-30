import { describe, expect, it } from 'vitest';
import { starterBase } from '@astera/rules/base2d';
import { baseViewSchema } from '../src/api/v2Schemas.js';
import { commandRequest } from '../src/api/v2Commands.js';
import { newer } from '../src/v2base/baseQuery.js';
import { predict } from '../src/v2base/commands.js';

/**
 * v2 STEP 4.4 (notebook §10.7, EN-21). A press shows its result at once: the phone applies the
 * command to the base settled to the server's now, stamps that now on the guess, and sends the
 * command; the answer replaces the guess. A command the rules refuse is not sent.
 */
const T0 = Date.UTC(2026, 11, 2);
const view = baseViewSchema.parse({ km: 1, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'p1', version: 3, serverNow: T0, doc: starterBase(T0) });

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
    // The Command Center waits for the base first (owner 2026-12-15); the prediction says so, as the server would.
    expect(predict(view, { kind: 'UPGRADE', id: 'cc' }, T0)).toEqual({ ok: false, code: 'BUILD_FIRST' });
  });

  it('takes a server answer only when it is not older than what the phone holds', () => {
    expect(newer(view, { ...view, version: 4 })).toBe(true);
    expect(newer(view, { ...view, version: 3 })).toBe(true);
    expect(newer({ ...view, version: 5 }, { ...view, version: 4 })).toBe(false);
    expect(newer(undefined, view)).toBe(true);
  });

  // V-01 (review 2026-12-11, MP-02/EN-13): PLACE and MOVE must send `turned` on the wire just like LAYOUT does.
  it('carries turned on the wire for PLACE and MOVE, omitting it when unset or false', () => {
    expect(commandRequest({ kind: 'PLACE', type: 'FLEET_HANGAR', x: 10, y: 10, turned: true }))
      .toEqual({ method: 'POST', path: '/api/v2/base/place', body: { type: 'FLEET_HANGAR', x: 10, y: 10, turned: true } });
    expect(commandRequest({ kind: 'PLACE', type: 'FLEET_HANGAR', x: 10, y: 10 }))
      .toEqual({ method: 'POST', path: '/api/v2/base/place', body: { type: 'FLEET_HANGAR', x: 10, y: 10 } });
    expect(commandRequest({ kind: 'PLACE', type: 'FLEET_HANGAR', x: 10, y: 10, turned: false }))
      .toEqual({ method: 'POST', path: '/api/v2/base/place', body: { type: 'FLEET_HANGAR', x: 10, y: 10 } });

    expect(commandRequest({ kind: 'MOVE', id: 'n1', x: 7, y: 3, turned: true }))
      .toEqual({ method: 'POST', path: '/api/v2/base/move', body: { id: 'n1', x: 7, y: 3, turned: true } });
    expect(commandRequest({ kind: 'MOVE', id: 'n1', x: 7, y: 3 }))
      .toEqual({ method: 'POST', path: '/api/v2/base/move', body: { id: 'n1', x: 7, y: 3 } });
    expect(commandRequest({ kind: 'MOVE', id: 'n1', x: 7, y: 3, turned: false }))
      .toEqual({ method: 'POST', path: '/api/v2/base/move', body: { id: 'n1', x: 7, y: 3 } });

    expect(commandRequest({ kind: 'LAYOUT', moves: [{ id: 'n1', x: 7, y: 3, turned: true }] }))
      .toEqual({ method: 'POST', path: '/api/v2/base/layout', body: { moves: [{ id: 'n1', x: 7, y: 3, turned: true }] } });
  });

  it('wires Commander Ship commands and parses optional commander fields on BaseDoc', () => {
    expect(commandRequest({ kind: 'SELECT_COMMANDER', hull: 'HISAR' }))
      .toEqual({ method: 'POST', path: '/api/v2/commander/select', body: { hull: 'HISAR' } });
    expect(commandRequest({ kind: 'PROMOTE_COMMANDER' }))
      .toEqual({ method: 'POST', path: '/api/v2/commander/promote', body: {} });

    const parsed = baseViewSchema.parse({
      km: 4, trophies: 0, shieldUntil: null, guardUntil: null, planetId: 'p1', version: 4, serverNow: T0,
      doc: { ...starterBase(T0), commander: { hull: 'AKINCI', level: 2, xp: 120 }, commanderAway: true },
    });
    expect(parsed.doc.commander).toEqual({ hull: 'AKINCI', level: 2, xp: 120 });
    expect(parsed.doc.commanderAway).toBe(true);
  });
});
