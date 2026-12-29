import { describe, expect, it } from 'vitest';
import i18n from '../src/i18n/index.js';

/**
 * THE COMPOSER'S HINT STANDS ON ONE LINE (owner 2026-12-29: "placeholderlar bir alt satıra iniyor"). At 350 px the slot holds
 * 26 letters; a commander's name alone may take them all, and the room's own header already says who is written to.
 */
const LETTERS = 26;
const HINTS = ['chat.placeholder', 'chat.dm.placeholder', 'clan.chat.placeholder'] as const;

describe.each(['tr', 'en', 'de', 'es', 'fr', 'ja'])('the composer in %s', (lng) => {
  it.each(HINTS)('fits %s on one line', async (key) => {
    await i18n.loadLanguages(lng);
    const text = i18n.getFixedT(lng)(key);
    expect(text).not.toBe(key);
    expect(text).not.toContain('{{');
    // A Japanese letter is as wide as two of ours.
    expect(text.length * (lng === 'ja' ? 2 : 1)).toBeLessThanOrEqual(LETTERS);
  });
});
