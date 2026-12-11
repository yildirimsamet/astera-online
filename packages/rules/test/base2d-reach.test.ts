import { describe, expect, it } from 'vitest';
import { KM_REACH, belowReach } from '../src/base2d/index.js';

/**
 * WHO MAY BE RAIDED (owner 2026-12-03, notebook §10): a base whose Command Center stands more than KM_REACH levels
 * under the attacker's is left alone. The server refuses the launch and the galaxy's attack key goes grey on the same rule.
 */
describe('the raid reach', () => {
  it('lets a base down to KM_REACH levels under the attacker be raided, and any above', () => {
    expect(KM_REACH).toBe(2);
    expect(belowReach(5, 3)).toBe(false);
    expect(belowReach(5, 5)).toBe(false);
    expect(belowReach(5, 9)).toBe(false);
  });
  it('leaves alone a base more than KM_REACH levels under', () => {
    expect(belowReach(5, 2)).toBe(true);
    expect(belowReach(10, 1)).toBe(true);
  });
});
