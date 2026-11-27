import { describe, expect, it } from 'vitest';
import { COMBAT, fleetValue, gradeDefence } from '../src/index.js';

/**
 * THE ONE GRADE (step 2.1b-9, B17). The live rule, D173, lifted out of both resolvers so the
 * 2D adapter grades with it too instead of a copy.
 */
describe('gradeDefence', () => {
  const line = { PIKE: 10 };
  const before = fleetValue(line);

  it('is DECISIVE when nothing stands and the shield is down or there was no line', () => {
    expect(gradeDefence(before, {}, 0).grade).toBe('DECISIVE');
    expect(gradeDefence(0, {}, 500).grade).toBe('DECISIVE');
  });

  it('is not DECISIVE while the shield holds over a line that was there', () => {
    expect(gradeDefence(before, {}, 1).grade).toBe('PARTIAL');
  });

  it('is PARTIAL from the threshold share of the line destroyed, REPELLED below it', () => {
    const lost = (n: number) => gradeDefence(before, { PIKE: 10 - n }, 0).grade;
    const atThreshold = Math.ceil(10 * COMBAT.partialThreshold);
    expect(lost(atThreshold)).toBe('PARTIAL');
    expect(lost(atThreshold - 1)).toBe('REPELLED');
  });

  it('is REPELLED when the attack could not fight at all', () => {
    expect(gradeDefence(before, {}, 0, true).grade).toBe('REPELLED');
    expect(gradeDefence(0, {}, 0, true)).toEqual({ grade: 'REPELLED', lossRatio: 0 });
  });
});
