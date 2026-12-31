import { describe, expect, it } from 'vitest';
import { BATTLE_SHARE, postIdIn, postedAt } from '../src/index.js';

describe('the shared battle (owner 2026-12-25)', () => {
  it('pays 50 gems for a post that stood a day', () => {
    expect(BATTLE_SHARE.gems).toBe(50);
    expect(BATTLE_SHARE.standsMs).toBe(24 * 3_600_000);
  });

  it.each([
    'https://x.com/SpaceX/status/1845442658397049011',
    'https://x.com/SpaceX/status/1845442658397049011?s=20&t=abc',
    'https://twitter.com/SpaceX/status/1845442658397049011/video/1',
    'https://mobile.twitter.com/SpaceX/status/1845442658397049011',
    'https://www.x.com/i/status/1845442658397049011',
    'x.com/SpaceX/status/1845442658397049011',
    '  Bak: https://x.com/SpaceX/status/1845442658397049011 \n',
  ])('finds the post in %s', (text) => {
    expect(postIdIn(text)).toBe('1845442658397049011');
  });

  it.each([
    '', 'SpaceX', 'https://x.com/SpaceX', 'https://x.com/SpaceX/status/', 'https://x.com/SpaceX/status/12ab',
    'https://notx.com/SpaceX/status/1845442658397049011', 'https://x.com.evil.io/SpaceX/status/1845442658397049011',
    'https://evil.io/?u=x.comSpaceX/status/1845442658397049011', 'https://x.com/SpaceX/status/18454426583970490111845442658',
    // The same post under another number would count twice.
    'https://x.com/SpaceX/status/01845442658397049011',
  ])('finds none in %j', (text) => {
    expect(postIdIn(text)).toBeNull();
  });

  it('reads from the id when the post was written', () => {
    // SpaceX, "Mechazilla has caught the Super Heavy booster!", 13 October 2024.
    expect(new Date(postedAt('1845442658397049011')).toISOString().slice(0, 10)).toBe('2024-10-13');
  });
});
