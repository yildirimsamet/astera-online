import { ApiError } from '../api/client.js';

/**
 * WHICH GAME OPENS (notebook §10.7, step 4.3). Signed in, the client asks for the v2 base: a v1
 * server has no such route (404) and the v1 game opens; anything else stays in v2.
 */
export type Gate = 'v1' | 'v2' | 'pending';

export function gateOf({ enabled, hasData, error }: { enabled: boolean; hasData: boolean; error: unknown }): Gate {
  if (!enabled) return 'v1';
  if (hasData) return 'v2';
  if (error === null) return 'pending';
  return error instanceof ApiError && error.status === 404 ? 'v1' : 'v2';
}
