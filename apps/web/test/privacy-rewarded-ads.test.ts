import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The Android app can show rewarded ads through Google Mobile Ads. Play reviews the
 * privacy policy against the SDK's data use, so both language versions say what is
 * sent, that watching is optional, and where the ad privacy choice is reopened.
 */
const page = (name: string) => readFileSync(resolve(import.meta.dirname, '../public', name), 'utf8');

describe('the privacy policy covers Android monetization and attribution SDKs', () => {
  it.each([
    ['privacy.html', /Google Mobile Ads/, /Advertising ID/, /optional/i, /Ad privacy/, /RevenueCat/, /Meta SDK/],
    ['gizlilik-politikasi.html', /Google Mobile Ads/, /Reklam Kimliği/, /isteğe bağlı/i, /Reklam gizliliği/, /RevenueCat/, /Meta SDK/],
  ])('%s', (name, ...expected) => {
    const html = page(name);
    for (const pattern of expected) expect(html).toMatch(pattern);
  });
});

/** Owner 2026-12-18 (K-7 revised): the Meta paragraph says when the SDK starts and how the Advertising ID is turned off. */
describe('the privacy policy states the Meta Advertising ID rule as the app runs it', () => {
  it.each([
    ['privacy.html', /<strong>Notice<\/strong> window/, /Campaign ad ID/, /disabled by default/i, /RevenueCat reports each verified purchase/i],
    ['gizlilik-politikasi.html', /Önemli bilgi/, /Kampanya reklam kimliği/, /varsayılan olarak kapalı/i, /RevenueCat üzerinden bir kez bildirilir/i],
  ])('%s', (name, notice, settingsRow, staleRule, staleMetaSales) => {
    const html = page(name);
    expect(html).toMatch(notice);
    expect(html).toMatch(settingsRow);
    expect(html).not.toMatch(staleRule);
    expect(html).not.toMatch(staleMetaSales);
  });
});
