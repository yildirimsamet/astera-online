import { z } from 'zod';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { COMMUNITY_POLICY_VERSION } from '@astera/rules';
import { baseViewSchema } from '../../web/src/api/v2Schemas.js';
import { testDb } from './helpers.js';
import { v2App } from './v2helpers.js';

afterAll(async () => { await (await testDb()).close(); });

/**
 * A NEW COMMANDER ON A v2 SERVER (notebook 5.3; owner 2026-12-02 "hesap açamıyorum, galaxy full").
 * v2 has no galaxy seats and no starter ship: the front door's claim makes the account and its
 * session and nothing else; the base is founded on the first read, as for any v2 account.
 */
const claimed = z.object({ accessToken: z.string(), placement: z.null(), planet: z.null(), vessel: z.null(), applied: z.array(z.unknown()) });

describe('v2 claim', () => {
  let t: Awaited<ReturnType<typeof v2App>>;
  beforeEach(async () => { t = await v2App(); });
  afterEach(async () => { await t.close(); });

  it('opens an account with no galaxy seat to take, and the base answers its first read', async () => {
    const res = await t.app.inject({ method: 'POST', url: '/api/onboarding/claim', payload: {
      communityPolicyVersion: COMMUNITY_POLICY_VERSION, username: 'NewCommander', password: 'correct-horse-battery', step: 0,
    } });
    expect(res.statusCode, res.body).toBe(200);
    const body = claimed.parse(res.json());
    const base = await t.app.inject({ method: 'GET', url: '/api/v2/base', headers: { authorization: `Bearer ${body.accessToken}` } });
    expect(base.statusCode, base.body).toBe(200);
    expect(baseViewSchema.parse(base.json()).doc.econ.buildings.some((b) => b.type === 'COMMAND_CENTER')).toBe(true);
  });
});
