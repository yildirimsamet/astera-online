import { describe, expect, it } from 'vitest';
import { PLAY_STORE_PRODUCTS } from '../packages/rules/src/index.js';
import { buildPlayIapCsv } from './play-iap-csv.js';

describe('Google Play Console IAP bulk import CSV generator', () => {
  it('generates valid Play Console CSV rows for all 55 IAP products (6 gems + 49 cosmetics)', () => {
    const csv = buildPlayIapCsv();
    const lines = csv.trim().split('\n');
    expect(lines[0]).toBe('Product ID,Published State,Purchase Type,Auto Translate,Locale; Title; Description,Auto Fill Prices,Price,Pricing Template ID');
    expect(lines.length).toBe(1 + PLAY_STORE_PRODUCTS.length);
    expect(csv).toContain('astera_gems_80,published,managed_by_android');
    expect(csv).toContain('astera_gems_14000,published,managed_by_android');
    expect(csv).toContain('astera_cosmetic_bundle,published,managed_by_android');
    expect(csv).toContain('astera_cosmetic_planet_lava,published,managed_by_android');
  });
});
