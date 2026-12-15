import { afterAll, describe, expect, it } from 'vitest';
import i18n from '../src/i18n/index.js';
import { cardClock } from '../src/lib/time.js';

/**
 * A SHIP CARD'S TRAINING TIME FITS ITS ROW (owner 2026-12-15: "gemi kartlarındaki statlar iç içe girmiş"). Three
 * figures share a card about 100 px wide; "1 dk 08 sn" ran into the hull and fire figures. Under 100 seconds the card
 * counts in seconds, as short as "45 sn"; whole minutes and longer keep their usual shape.
 */
describe('a ship card\'s clock', () => {
  afterAll(async () => { await i18n.changeLanguage('en'); });
  for (const lang of ['tr', 'en'] as const) {
    it(`counts seconds under 100 s (${lang})`, async () => {
      await i18n.changeLanguage(lang);
      expect(cardClock(45)).toBe(i18n.t('units.seconds', { s: 45 }));
      expect(cardClock(68)).toBe(i18n.t('units.seconds', { s: 68 }));
      expect(cardClock(99)).toBe(i18n.t('units.seconds', { s: 99 }));
    });
  }

  it('is never longer than a hundred seconds written out', async () => {
    await i18n.changeLanguage('tr');
    for (const s of [30, 60, 68, 75, 99, 120, 3600, 7200]) expect(cardClock(s).length, String(s)).toBeLessThanOrEqual(7);
  });
});
