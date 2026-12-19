import { expect, it } from 'vitest';
import { transferEventDisposition } from '../src/services/transferReferences.js';

it('leaves a rewarded-ad settle where it is: the ledger is the account\'s, not the galaxy\'s', () => {
  expect(transferEventDisposition('ad_settle', 'pending', 200, 100)).toBe('KEEP');
  expect(transferEventDisposition('ad_settle', 'processing', 90, 100)).toBe('KEEP');
  expect(transferEventDisposition('ad_settle', 'done', 90, 100)).toBe('KEEP');
});
