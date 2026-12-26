import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGES } from '../src/i18n/languages.js';
import { MESSAGES, postFor } from '../src/v2base/share/messages.js';
import { forgetSent, keepSent, sentWaiting } from '../src/v2base/share/sentPost.js';

const LINK = 'https://asteraonline.space/i/ABCD2345';
const battle = { ships: 96, percent: 87 };
/** X counts a link as 23, and a letter of Chinese, Japanese or Korean, or an emoji, as two. */
const weight = (text: string): number => Array.from(text.replace(/https?:\/\/\S+/gu, 'x'.repeat(23))).reduce((n, c) => n + (c.codePointAt(0)! > 0x10ff ? 2 : 1), 0);

describe('the words of a shared battle (owner 2026-12-25)', () => {
  it.each(LANGUAGES)('has ten different ones in %s, each short enough for X', (language) => {
    const said = MESSAGES[language];
    expect(said).toHaveLength(10);
    expect(new Set(said).size).toBe(10);
    for (const roll of said.keys()) {
      const post = postFor(language, battle, LINK, (roll + 0.5) / 10);
      expect(post).not.toMatch(/[{}]/u);
      // The owner's order (2026-12-25). The space after the name closes it: X lays its list of accounts over the film while one is being written.
      expect(post.endsWith(`\n\n🌐 ${LINK}\n\n@JoinAstera `)).toBe(true);
      expect(weight(post)).toBeLessThanOrEqual(280);
    }
  });

  it('takes one by chance, so posts are not all the same', () => {
    const posts = Array.from({ length: 10 }, (_, i) => postFor('tr', battle, LINK, (i + 0.5) / 10));
    expect(new Set(posts).size).toBe(10);
  });

  it('never repeats the one before it', () => {
    const first = postFor('en', battle, LINK, 0.05);
    expect(postFor('en', battle, LINK, 0.05, first)).not.toBe(first);
  });

  it('counts the ships only when there is more than one', () => {
    for (const language of LANGUAGES) for (let i = 0; i < 20; i++) expect(postFor(language, { ships: 1, percent: 87 }, 'link', i / 20)).not.toMatch(/(?<!\d)1(?!\d)/u);
  });

  it('says nothing of the base when only the field was won', () => {
    for (let i = 0; i < 20; i++) expect(postFor('en', { ships: 96, percent: 0 }, LINK, i / 20)).not.toContain('%');
  });
});

describe('a post sent, its link not brought back yet', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers({ now: new Date('2026-12-25T10:00:00Z') }); return () => { vi.useRealTimers(); }; });
  it('is remembered for a week on this phone, as long as the server takes it, or until its link is in', () => {
    expect(sentWaiting()).toBe(false);
    keepSent();
    expect(sentWaiting()).toBe(true);
    vi.setSystemTime(new Date('2027-01-01T09:00:00Z'));
    expect(sentWaiting()).toBe(true);
    vi.setSystemTime(new Date('2027-01-01T11:00:00Z'));
    expect(sentWaiting()).toBe(false);
    keepSent();
    forgetSent();
    expect(sentWaiting()).toBe(false);
  });
});
