import { afterAll, describe, expect, it } from 'vitest';
import { ApiError } from '../src/api/client.js';
import { describeError } from '../src/i18n/errors.js';
import i18n from '../src/i18n/index.js';
import { LANGUAGES } from '../src/i18n/languages.js';

/**
 * AN EARLY QUIT (owner 2026-12-08): giving up in a battle's first 30 s upsets the fleet for an hour and keeps that
 * player off limits for four. Every language says so before the press, on the result and when a launch is refused.
 */
afterAll(async () => { await i18n.changeLanguage('en'); });
describe('early quit copy', () => {
  for (const language of LANGUAGES) {
    it(`explains the cost and the bans in ${language}`, async () => {
      await i18n.changeLanguage(language);
      const until = '2026-12-08T15:30:00.000Z';
      for (const code of ['FLEET_UPSET', 'TARGET_QUIT']) {
        const message = describeError(new ApiError(code, 'server fallback', 409, { until }));
        expect(message).not.toBe(i18n.t('errors.unknown'));
        expect(message).not.toContain(until);
        expect(message).not.toContain('{{');
      }
      // Three fights with one player in a day (owner 2026-12-22): how many, in how long, and when it opens.
      const limit = describeError(new ApiError('TARGET_RAID_LIMIT', 'server fallback', 409, { until }));
      expect(limit).toMatch(/3/);
      expect(limit).toMatch(/24/);
      expect(limit).not.toContain('{{');
      expect(limit).not.toContain(until);
      const mate = describeError(new ApiError('TARGET_CLANMATE', 'server fallback', 409, {}));
      expect(mate).toBe(i18n.t('base2.refuse.TARGET_CLANMATE'));
      expect(mate).not.toContain('base2.');
      expect(i18n.t('base2.raid.aborted.CLANMATE')).not.toContain('base2.');
      for (const key of ['attackUpset', 'attackQuitTarget'] as const) {
        const line = i18n.t(`focus.planet.${key}`, { duration: '42m' });
        expect(line).toContain('42m');
        expect(line).not.toContain('{{');
      }
      for (const key of ['quitNote', 'quitNoteNeutral', 'quitRow', 'quitRowNeutral'] as const) {
        const line = i18n.t(`base2.live.${key}`);
        expect(line).not.toBe(`base2.live.${key}`);
        expect(line).toMatch(/1/);
      }
    });
  }
  it('a malformed end reads as unknown, not an invalid date', async () => {
    await i18n.changeLanguage('en');
    expect(describeError(new ApiError('FLEET_UPSET', '', 409, { until: 'bad' }))).toBe(i18n.t('errors.unknown'));
  });
});
