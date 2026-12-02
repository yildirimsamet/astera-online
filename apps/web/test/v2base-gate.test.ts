import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/api/client.js';
import { gateOf } from '../src/v2base/gate.js';

/**
 * v2 STEP 4.3 (notebook §10.7). One client serves both servers: once signed in it asks for the
 * v2 base; a server running v1 has no such route (404) and the v1 game opens as before. Any other
 * failure stays in v2, where the base screen offers a retry; v1 screens would be wrong there.
 */
describe('v2 gate', () => {
  it('waits while signed out or while the first answer is on its way', () => {
    expect(gateOf({ enabled: false, hasData: false, error: null })).toBe('v1');
    expect(gateOf({ enabled: true, hasData: false, error: null })).toBe('pending');
  });

  it('opens v2 when the base comes back, and keeps it on a later failure', () => {
    expect(gateOf({ enabled: true, hasData: true, error: null })).toBe('v2');
    expect(gateOf({ enabled: true, hasData: true, error: new ApiError('NETWORK', 'down', 0) })).toBe('v2');
  });

  it('falls back to v1 only on a 404', () => {
    expect(gateOf({ enabled: true, hasData: false, error: new ApiError('NOT_FOUND', 'no route', 404) })).toBe('v1');
    expect(gateOf({ enabled: true, hasData: false, error: new ApiError('INTERNAL', 'boom', 500) })).toBe('v2');
  });
});
